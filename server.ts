import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type MapId = 'arena' | 'rooftop' | 'docks' | 'desert' | 'snow' | 'factory';
type TeamId = 'blue' | 'red';
type TeamSize = 1 | 2 | 3 | 4 | 5;

const ALL_MAP_IDS: MapId[] = ['arena', 'rooftop', 'docks', 'desert', 'snow', 'factory'];
const VALID_MAPS = new Set<MapId>(ALL_MAP_IDS);

interface CharacterAppearance {
  skinTone: string;
  eyeColor: string;
  hairColor: string;
  expression: string;
  headgear: string;
  outfitColor: string;
  visorGlow: string;
}

const VALID_SKIN_TONES = new Set(['light', 'peach', 'tan', 'bronze', 'deep']);
const VALID_EYE_COLORS = new Set(['blue', 'emerald', 'amber', 'crimson', 'obsidian']);
const VALID_HAIR_COLORS = new Set(['dark', 'brown', 'blonde', 'silver', 'red']);
const VALID_EXPRESSIONS = new Set(['smirk', 'focused', 'scar', 'fierce']);
const VALID_HEADGEAR = new Set(['helmet', 'visor', 'beret', 'bandana', 'crown']);
const VALID_OUTFIT_COLORS = new Set([
  'team',
  'cobalt',
  'crimson',
  'emerald',
  'gold',
  'violet',
  'shadow',
]);
const VALID_VISOR_GLOWS = new Set(['cyan', 'orange', 'emerald', 'magenta', 'gold']);

const DEFAULT_APPEARANCE: CharacterAppearance = {
  skinTone: 'light',
  eyeColor: 'blue',
  hairColor: 'dark',
  expression: 'smirk',
  headgear: 'helmet',
  outfitColor: 'team',
  visorGlow: 'cyan',
};

function sanitizeAppearance(raw: unknown): CharacterAppearance {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APPEARANCE };
  const r = raw as Record<string, unknown>;
  return {
    skinTone:
      typeof r.skinTone === 'string' && VALID_SKIN_TONES.has(r.skinTone)
        ? r.skinTone
        : DEFAULT_APPEARANCE.skinTone,
    eyeColor:
      typeof r.eyeColor === 'string' && VALID_EYE_COLORS.has(r.eyeColor)
        ? r.eyeColor
        : DEFAULT_APPEARANCE.eyeColor,
    hairColor:
      typeof r.hairColor === 'string' && VALID_HAIR_COLORS.has(r.hairColor)
        ? r.hairColor
        : DEFAULT_APPEARANCE.hairColor,
    expression:
      typeof r.expression === 'string' && VALID_EXPRESSIONS.has(r.expression)
        ? r.expression
        : DEFAULT_APPEARANCE.expression,
    headgear:
      typeof r.headgear === 'string' && VALID_HEADGEAR.has(r.headgear)
        ? r.headgear
        : DEFAULT_APPEARANCE.headgear,
    outfitColor:
      typeof r.outfitColor === 'string' && VALID_OUTFIT_COLORS.has(r.outfitColor)
        ? r.outfitColor
        : DEFAULT_APPEARANCE.outfitColor,
    visorGlow:
      typeof r.visorGlow === 'string' && VALID_VISOR_GLOWS.has(r.visorGlow)
        ? r.visorGlow
        : DEFAULT_APPEARANCE.visorGlow,
  };
}

interface PlayerConn {
  id: string;
  ws: WebSocket;
  name: string;
  team: TeamId;
  slotIndex: number;
  hp: number;
  alive: boolean;
  parrying: boolean;
  appearance: CharacterAppearance;
}

interface Room {
  code: string;
  mapId: MapId;
  teamSize: TeamSize;
  hostId: string;
  players: Map<string, PlayerConn>;
  scores: { blue: number; red: number };
  roundNumber: number;
  phase: 'lobby' | 'mapVote' | 'countdown' | 'playing' | 'roundEnd' | 'matchEnd';
  roundTimer: number;
  isPublic: boolean;
  tickInterval: ReturnType<typeof setInterval> | null;
  roundTimeout: ReturnType<typeof setTimeout> | null;
  voteOptions: MapId[];
  mapVotes: Map<string, MapId>;
  voteTimeLeft: number;
  voteResolved: boolean;
}

const ROUNDS_TO_WIN = 5;
const ROUND_DURATION = 90;
const rooms = new Map<string, Room>();
const socketToPlayer = new Map<WebSocket, { room: Room; playerId: string }>();
let playerSeq = 1;

function nextPlayerId(): string {
  return `p_${playerSeq++}_${Math.random().toString(36).slice(2, 6)}`;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function parseMapId(raw: unknown): MapId {
  return typeof raw === 'string' && VALID_MAPS.has(raw as MapId) ? (raw as MapId) : 'arena';
}

function parseTeamSize(raw: unknown): TeamSize {
  const n = Math.round(Number(raw));
  if (n >= 1 && n <= 5) return n as TeamSize;
  return 1;
}

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().slice(0, 16);
  return cleaned || fallback;
}

function sendJson(ws: WebSocket | null | undefined, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastRoom(room: Room, payload: Record<string, unknown>, excludeId?: string): void {
  for (const p of room.players.values()) {
    if (p.id !== excludeId) {
      sendJson(p.ws, payload);
    }
  }
}

function getTeamPlayers(room: Room, team: TeamId): PlayerConn[] {
  const list: PlayerConn[] = [];
  for (const p of room.players.values()) {
    if (p.team === team) list.push(p);
  }
  return list;
}

function reassignSlotIndices(room: Room): void {
  let b = 0;
  let r = 0;
  for (const p of room.players.values()) {
    if (p.team === 'blue') {
      p.slotIndex = b++;
    } else {
      p.slotIndex = r++;
    }
  }
}

function chooseBalancedTeam(room: Room): TeamId | null {
  const blueCount = getTeamPlayers(room, 'blue').length;
  const redCount = getTeamPlayers(room, 'red').length;
  if (blueCount >= room.teamSize && redCount >= room.teamSize) return null;
  if (blueCount <= redCount && blueCount < room.teamSize) return 'blue';
  if (redCount < room.teamSize) return 'red';
  return 'blue';
}

function serializePlayers(room: Room) {
  return Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    team: p.team,
    slotIndex: p.slotIndex,
    isHost: p.id === room.hostId,
    appearance: p.appearance,
  }));
}

function broadcastLobbyState(room: Room): void {
  reassignSlotIndices(room);
  const players = serializePlayers(room);

  for (const p of room.players.values()) {
    sendJson(p.ws, {
      type: 'room:state',
      roomCode: room.code,
      mapId: room.mapId,
      teamSize: room.teamSize,
      phase: room.phase,
      playerId: p.id,
      playerTeam: p.team,
      isHost: p.id === room.hostId,
      players,
      scores: room.scores,
      roundNumber: room.roundNumber,
    });
  }
}

function clearRoomTimers(room: Room): void {
  if (room.tickInterval) {
    clearInterval(room.tickInterval);
    room.tickInterval = null;
  }
  if (room.roundTimeout) {
    clearTimeout(room.roundTimeout);
    room.roundTimeout = null;
  }
}

function countAlive(room: Room, team: TeamId): number {
  let c = 0;
  for (const p of room.players.values()) {
    if (p.team === team && p.alive) c++;
  }
  return c;
}

function sumTeamHp(room: Room, team: TeamId): number {
  let total = 0;
  for (const p of room.players.values()) {
    if (p.team === team && p.alive) total += p.hp;
  }
  return total;
}

function pickRandomVoteOptions(count = 3): MapId[] {
  const pool = [...ALL_MAP_IDS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function tallyRoomVotes(room: Room): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const id of room.voteOptions) counts[id] = 0;
  for (const mapId of room.mapVotes.values()) {
    if (counts[mapId] !== undefined) counts[mapId]++;
  }
  return counts;
}

function resolveMapVote(room: Room): void {
  if (room.phase !== 'mapVote' || room.voteResolved) return;
  room.voteResolved = true;
  clearRoomTimers(room);

  const counts = tallyRoomVotes(room);
  let maxVotes = -1;
  let leaders: MapId[] = [];
  for (const id of room.voteOptions) {
    const c = counts[id] ?? 0;
    if (c > maxVotes) {
      maxVotes = c;
      leaders = [id];
    } else if (c === maxVotes) {
      leaders.push(id);
    }
  }
  const winner =
    leaders.length > 0
      ? leaders[Math.floor(Math.random() * leaders.length)]
      : room.voteOptions[0] || room.mapId;
  room.mapId = winner;

  broadcastRoom(room, {
    type: 'match:mapVoteResult',
    winnerMapId: winner,
    votes: counts,
    roundNumber: room.roundNumber,
  });

  room.roundTimeout = setTimeout(() => {
    if (
      room.phase !== 'mapVote' ||
      getTeamPlayers(room, 'blue').length === 0 ||
      getTeamPlayers(room, 'red').length === 0
    ) {
      return;
    }
    startRound(room);
  }, 1500);
}

function startMapVote(room: Room): void {
  clearRoomTimers(room);
  room.phase = 'mapVote';
  room.voteOptions = pickRandomVoteOptions(3);
  room.mapVotes.clear();
  room.voteTimeLeft = 8;
  room.voteResolved = false;

  const counts = tallyRoomVotes(room);
  broadcastRoom(room, {
    type: 'match:mapVoteStart',
    options: room.voteOptions,
    votes: counts,
    durationSec: room.voteTimeLeft,
    roundNumber: room.roundNumber,
    scores: room.scores,
    totalVoters: room.players.size,
  });

  room.tickInterval = setInterval(() => {
    if (room.phase !== 'mapVote' || room.voteResolved) return;
    room.voteTimeLeft--;
    broadcastRoom(room, {
      type: 'match:mapVoteUpdate',
      votes: tallyRoomVotes(room),
      timeLeft: Math.max(0, room.voteTimeLeft),
      totalVoters: room.players.size,
    });
    if (room.voteTimeLeft <= 0) {
      resolveMapVote(room);
    }
  }, 1000);
}

function startRound(room: Room): void {
  clearRoomTimers(room);
  reassignSlotIndices(room);
  room.phase = 'countdown';
  room.roundTimer = ROUND_DURATION;
  for (const p of room.players.values()) {
    p.hp = 100;
    p.alive = true;
    p.parrying = false;
  }

  broadcastRoom(room, {
    type: 'match:roundStart',
    roundNumber: room.roundNumber,
    scores: room.scores,
    mapId: room.mapId,
    teamSize: room.teamSize,
    countdownSec: 3,
    players: serializePlayers(room),
  });

  room.roundTimeout = setTimeout(() => {
    if (room.phase !== 'countdown') return;
    room.phase = 'playing';
    broadcastRoom(room, {
      type: 'match:go',
      roundNumber: room.roundNumber,
      roundTimer: room.roundTimer,
    });

    room.tickInterval = setInterval(() => {
      if (room.phase !== 'playing') return;
      room.roundTimer--;
      broadcastRoom(room, { type: 'match:timer', roundTimer: room.roundTimer });
      if (room.roundTimer <= 0) {
        const blueAlive = countAlive(room, 'blue');
        const redAlive = countAlive(room, 'red');
        if (blueAlive > redAlive) {
          finishRound(room, 'blue', 'Süre Doldu — Mavi Takım Üstün');
        } else if (redAlive > blueAlive) {
          finishRound(room, 'red', 'Süre Doldu — Kırmızı Takım Üstün');
        } else {
          const blueHp = sumTeamHp(room, 'blue');
          const redHp = sumTeamHp(room, 'red');
          if (blueHp > redHp) {
            finishRound(room, 'blue', 'Süre Doldu — Daha Yüksek Toplam Can');
          } else if (redHp > blueHp) {
            finishRound(room, 'red', 'Süre Doldu — Daha Yüksek Toplam Can');
          } else {
            finishRound(room, null, 'Süre Doldu — Berabere');
          }
        }
      }
    }, 1000);
  }, 2700);
}

function finishRound(room: Room, winnerTeam: TeamId | null, reason: string): void {
  if (room.phase !== 'playing') return;
  clearRoomTimers(room);

  if (winnerTeam === 'blue') room.scores.blue++;
  else if (winnerTeam === 'red') room.scores.red++;

  const matchOver =
    room.scores.blue >= ROUNDS_TO_WIN || room.scores.red >= ROUNDS_TO_WIN;
  room.phase = matchOver ? 'matchEnd' : 'roundEnd';

  broadcastRoom(room, {
    type: 'match:roundEnd',
    winnerTeam,
    reason,
    scores: room.scores,
    matchOver,
    roundNumber: room.roundNumber,
  });

  if (!matchOver) {
    room.roundTimeout = setTimeout(() => {
      if (
        getTeamPlayers(room, 'blue').length === 0 ||
        getTeamPlayers(room, 'red').length === 0
      ) {
        return;
      }
      room.roundNumber++;
      startMapVote(room);
    }, 2800);
  }
}

function startMatch(room: Room): void {
  if (
    getTeamPlayers(room, 'blue').length === 0 ||
    getTeamPlayers(room, 'red').length === 0
  ) {
    return;
  }
  room.scores = { blue: 0, red: 0 };
  room.roundNumber = 1;
  startMapVote(room);
}

function removePlayerFromRoom(ws: WebSocket): void {
  const entry = socketToPlayer.get(ws);
  if (!entry) return;
  const { room, playerId } = entry;
  socketToPlayer.delete(ws);

  const removed = room.players.get(playerId);
  if (!removed) return;
  room.players.delete(playerId);

  if (room.players.size === 0) {
    clearRoomTimers(room);
    rooms.delete(room.code);
    return;
  }

  // Reassign host if needed
  if (room.hostId === playerId) {
    const first = room.players.values().next().value as PlayerConn | undefined;
    if (first) room.hostId = first.id;
  }

  reassignSlotIndices(room);

  const blueCount = getTeamPlayers(room, 'blue').length;
  const redCount = getTeamPlayers(room, 'red').length;
  const inActiveMatch =
    room.phase === 'mapVote' ||
    room.phase === 'countdown' ||
    room.phase === 'playing' ||
    room.phase === 'roundEnd';

  if (inActiveMatch && (blueCount === 0 || redCount === 0)) {
    clearRoomTimers(room);
    room.phase = 'lobby';
    room.scores = { blue: 0, red: 0 };
    room.roundNumber = 1;
    broadcastRoom(room, {
      type: 'room:playerLeft',
      id: playerId,
      name: removed.name,
      returnedToLobby: true,
      message: `${removed.name} ayrıldı ve rakip takım boşaldı. Lobiye dönüldü.`,
    });
    broadcastLobbyState(room);
    return;
  }

  if (inActiveMatch) {
    broadcastRoom(room, {
      type: 'room:playerLeft',
      id: playerId,
      name: removed.name,
      returnedToLobby: false,
      message: `${removed.name} maçtan ayrıldı.`,
    });

    if (room.phase === 'playing') {
      if (countAlive(room, removed.team) === 0) {
        const oppTeam: TeamId = removed.team === 'blue' ? 'red' : 'blue';
        finishRound(room, oppTeam, `${removed.name} ayrıldı — Takım Elendi`);
      }
    }
    return;
  }

  broadcastLobbyState(room);
}

async function bootstrap() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: msg.ts });
        return;
      }

      if (type === 'room:create') {
        removePlayerFromRoom(ws);
        const code = generateRoomCode();
        const mapId = parseMapId(msg.mapId);
        const teamSize = parseTeamSize(msg.teamSize);
        const name = sanitizeName(msg.name, 'Oyuncu 1');
        const appearance = sanitizeAppearance(msg.appearance);
        const playerId = nextPlayerId();

        const player: PlayerConn = {
          id: playerId,
          ws,
          name,
          team: 'blue',
          slotIndex: 0,
          hp: 100,
          alive: true,
          parrying: false,
          appearance,
        };

        const room: Room = {
          code,
          mapId,
          teamSize,
          hostId: playerId,
          players: new Map([[playerId, player]]),
          scores: { blue: 0, red: 0 },
          roundNumber: 1,
          phase: 'lobby',
          roundTimer: ROUND_DURATION,
          isPublic: Boolean(msg.isPublic),
          tickInterval: null,
          roundTimeout: null,
          voteOptions: [],
          mapVotes: new Map(),
          voteTimeLeft: 0,
          voteResolved: false,
        };
        rooms.set(code, room);
        socketToPlayer.set(ws, { room, playerId });
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:quickMatch') {
        removePlayerFromRoom(ws);
        const name = sanitizeName(msg.name, 'Oyuncu');
        const appearance = sanitizeAppearance(msg.appearance);
        const mapId = parseMapId(msg.mapId);
        const teamSize = parseTeamSize(msg.teamSize);

        // Prefer open public lobby matching exact teamSize, else any open public lobby
        let openRoom: Room | null = null;
        for (const r of rooms.values()) {
          if (
            r.isPublic &&
            r.phase === 'lobby' &&
            r.teamSize === teamSize &&
            r.players.size < r.teamSize * 2
          ) {
            openRoom = r;
            break;
          }
        }
        if (!openRoom) {
          for (const r of rooms.values()) {
            if (r.isPublic && r.phase === 'lobby' && r.players.size < r.teamSize * 2) {
              openRoom = r;
              break;
            }
          }
        }

        if (openRoom) {
          const team = chooseBalancedTeam(openRoom);
          if (team) {
            const playerId = nextPlayerId();
            openRoom.players.set(playerId, {
              id: playerId,
              ws,
              name,
              team,
              slotIndex: 0,
              hp: 100,
              alive: true,
              parrying: false,
              appearance,
            });
            socketToPlayer.set(ws, { room: openRoom, playerId });
            broadcastLobbyState(openRoom);
            if (openRoom.players.size >= openRoom.teamSize * 2) {
              startMatch(openRoom);
            }
            return;
          }
        }

        // Create a new public room
        const code = generateRoomCode();
        const playerId = nextPlayerId();
        const room: Room = {
          code,
          mapId,
          teamSize,
          hostId: playerId,
          players: new Map([
            [
              playerId,
              {
                id: playerId,
                ws,
                name,
                team: 'blue',
                slotIndex: 0,
                hp: 100,
                alive: true,
                parrying: false,
                appearance,
              },
            ],
          ]),
          scores: { blue: 0, red: 0 },
          roundNumber: 1,
          phase: 'lobby',
          roundTimer: ROUND_DURATION,
          isPublic: true,
          tickInterval: null,
          roundTimeout: null,
          voteOptions: [],
          mapVotes: new Map(),
          voteTimeLeft: 0,
          voteResolved: false,
        };
        rooms.set(code, room);
        socketToPlayer.set(ws, { room, playerId });
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:join') {
        removePlayerFromRoom(ws);
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `"${code}" kodlu oda bulunamadı.` });
          return;
        }
        if (room.phase !== 'lobby' && room.phase !== 'matchEnd') {
          sendJson(ws, { type: 'room:error', message: 'Bu odada maç şu an devam ediyor.' });
          return;
        }
        const team = chooseBalancedTeam(room);
        if (!team) {
          sendJson(ws, {
            type: 'room:error',
            message: `Bu oda dolu (${room.teamSize}v${room.teamSize} — ${room.players.size}/${room.teamSize * 2}).`,
          });
          return;
        }
        const playerId = nextPlayerId();
        const name = sanitizeName(msg.name, `Oyuncu ${room.players.size + 1}`);
        const appearance = sanitizeAppearance(msg.appearance);
        room.players.set(playerId, {
          id: playerId,
          ws,
          name,
          team,
          slotIndex: 0,
          hp: 100,
          alive: true,
          parrying: false,
          appearance,
        });
        socketToPlayer.set(ws, { room, playerId });
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:leave') {
        removePlayerFromRoom(ws);
        return;
      }

      const entry = socketToPlayer.get(ws);
      if (!entry) return;
      const { room, playerId } = entry;
      const me = room.players.get(playerId);
      if (!me) return;

      if (type === 'room:updateProfile') {
        if (typeof msg.name === 'string') {
          me.name = sanitizeName(msg.name, me.name);
        }
        if (msg.appearance && typeof msg.appearance === 'object') {
          me.appearance = sanitizeAppearance(msg.appearance);
        }
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:setMap') {
        if (room.phase !== 'lobby' || room.hostId !== me.id) return;
        room.mapId = parseMapId(msg.mapId);
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:setTeamSize') {
        if (room.phase !== 'lobby' || room.hostId !== me.id) return;
        const nextSize = parseTeamSize(msg.teamSize);
        const blueCount = getTeamPlayers(room, 'blue').length;
        const redCount = getTeamPlayers(room, 'red').length;
        if (nextSize < Math.max(blueCount, redCount)) {
          sendJson(ws, {
            type: 'room:error',
            message: `Mevcut takımlarda ${Math.max(blueCount, redCount)} oyuncu var, format daha fazla küçültülemez.`,
          });
          return;
        }
        room.teamSize = nextSize;
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:switchTeam') {
        if (room.phase !== 'lobby') return;
        const targetTeam: TeamId = me.team === 'blue' ? 'red' : 'blue';
        if (getTeamPlayers(room, targetTeam).length >= room.teamSize) {
          sendJson(ws, {
            type: 'room:error',
            message: `${targetTeam === 'blue' ? 'Mavi' : 'Kırmızı'} takım dolu (${room.teamSize}/${room.teamSize}).`,
          });
          return;
        }
        me.team = targetTeam;
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:startMatch') {
        if (room.hostId !== me.id) {
          sendJson(ws, { type: 'room:error', message: 'Sadece oda kurucusu maçı başlatabilir.' });
          return;
        }
        const blueCount = getTeamPlayers(room, 'blue').length;
        const redCount = getTeamPlayers(room, 'red').length;
        if (blueCount === 0 || redCount === 0) {
          sendJson(ws, {
            type: 'room:error',
            message: 'Maç için her iki takımda da en az 1 oyuncu olmalı.',
          });
          return;
        }
        if (room.phase === 'lobby' || room.phase === 'matchEnd') {
          startMatch(room);
        }
        return;
      }

      if (type === 'match:voteMap') {
        if (room.phase !== 'mapVote' || room.voteResolved) return;
        const chosen = parseMapId(msg.mapId);
        if (!room.voteOptions.includes(chosen)) return;
        room.mapVotes.set(me.id, chosen);
        broadcastRoom(room, {
          type: 'match:mapVoteUpdate',
          votes: tallyRoomVotes(room),
          timeLeft: Math.max(0, room.voteTimeLeft),
          totalVoters: room.players.size,
        });
        if (room.mapVotes.size >= room.players.size) {
          if (room.roundTimeout) clearTimeout(room.roundTimeout);
          room.roundTimeout = setTimeout(() => resolveMapVote(room), 650);
        }
        return;
      }

      if (type === 'player:state') {
        me.parrying = Boolean(msg.parrying);
        broadcastRoom(
          room,
          {
            type: 'peer:state',
            id: me.id,
            x: Number(msg.x) || 0,
            y: Number(msg.y) || 0,
            z: Number(msg.z) || 0,
            yaw: Number(msg.yaw) || 0,
            sliding: Boolean(msg.sliding),
            parrying: me.parrying,
            weaponId: String(msg.weaponId || 'ar'),
          },
          me.id,
        );
        return;
      }

      if (type === 'player:shoot') {
        if (room.phase !== 'playing' || !me.alive) return;
        broadcastRoom(
          room,
          {
            type: 'peer:shoot',
            id: me.id,
            weaponId: String(msg.weaponId || 'ar'),
            from: msg.from,
            to: msg.to,
            colorHex: Number(msg.colorHex) || 0xf97316,
          },
          me.id,
        );
        return;
      }

      if (type === 'player:grenade') {
        if (room.phase !== 'playing' || !me.alive) return;
        broadcastRoom(
          room,
          {
            type: 'peer:grenade',
            id: me.id,
            team: me.team,
            pos: msg.pos,
            vel: msg.vel,
            kind: msg.kind === 'flash' ? 'flash' : 'frag',
          },
          me.id,
        );
        return;
      }

      if (type === 'player:hit') {
        if (room.phase !== 'playing' || !me.alive) return;
        const targetId = String(msg.targetId || '');
        const target = room.players.get(targetId);
        if (!target || !target.alive || target.team === me.team) return;

        const rawDmg = Number(msg.damage) || 0;
        const dmg = Math.max(1, Math.min(140, Math.round(rawDmg)));
        const headshot = Boolean(msg.headshot);
        const weaponName = String(msg.weaponName || 'Silah').slice(0, 32);
        const isGrenade = weaponName === 'El Bombası' || weaponName === 'Flaş Bombası';

        if (target.parrying && !isGrenade) {
          target.parrying = false;
          const reflectDmg = 32;
          me.hp = Math.max(0, me.hp - reflectDmg);
          if (me.hp <= 0) me.alive = false;

          broadcastRoom(room, {
            type: 'combat:parry',
            parrierId: target.id,
            attackerId: me.id,
            reflectDmg,
            attackerHp: me.hp,
            attackerAlive: me.alive,
          });

          if (!me.alive && countAlive(room, me.team) === 0) {
            finishRound(room, target.team, `${target.name} · Katana Parry ile Raundu Aldı!`);
          }
          return;
        }

        target.hp = Math.max(0, target.hp - dmg);
        if (target.hp <= 0) target.alive = false;

        broadcastRoom(room, {
          type: 'combat:damage',
          attackerId: me.id,
          targetId: target.id,
          damage: dmg,
          headshot,
          weaponName,
          targetHp: target.hp,
          targetAlive: target.alive,
        });

        if (!target.alive && countAlive(room, target.team) === 0) {
          const teamLabel = me.team === 'blue' ? 'Mavi Takım' : 'Kırmızı Takım';
          finishRound(
            room,
            me.team,
            headshot
              ? `${teamLabel} Kazandı! (${me.name} · Kafa Vuruşu)`
              : `${teamLabel} Rakip Takımı Eledi!`,
          );
        }
        return;
      }

      if (type === 'player:heal') {
        if (room.phase !== 'playing' || !me.alive) return;
        const amt = Math.max(1, Math.min(45, Math.round(Number(msg.amount) || 45)));
        me.hp = Math.min(100, me.hp + amt);
        broadcastRoom(room, {
          type: 'combat:heal',
          id: me.id,
          amount: amt,
          hp: me.hp,
        });
        return;
      }
    });

    ws.on('close', () => {
      removePlayerFromRoom(ws);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RIVALS Arena server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap();
