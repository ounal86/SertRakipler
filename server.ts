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
  ws: WebSocket | null;
  name: string;
  team: TeamId;
  slotIndex: number;
  hp: number;
  alive: boolean;
  parrying: boolean;
  isBot: boolean;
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

const BOT_CALLSIGNS = [
  'Bot Atlas',
  'Bot Vex',
  'Bot Nova',
  'Bot Kora',
  'Bot Talon',
  'Bot Flux',
  'Bot Onyx',
  'Bot Pyro',
  'Bot Echo',
  'Bot Rift',
];
const SKIN_TONE_LIST = ['light', 'peach', 'tan', 'bronze', 'deep'];
const EYE_COLOR_LIST = ['blue', 'emerald', 'amber', 'crimson', 'obsidian'];
const HAIR_COLOR_LIST = ['dark', 'brown', 'blonde', 'silver', 'red'];
const EXPRESSION_LIST = ['smirk', 'focused', 'scar', 'fierce'];
const HEADGEAR_LIST = ['helmet', 'visor', 'beret', 'bandana', 'crown'];
const VISOR_GLOW_LIST = ['cyan', 'orange', 'emerald', 'magenta', 'gold'];

function nextPlayerId(): string {
  return `p_${playerSeq++}_${Math.random().toString(36).slice(2, 6)}`;
}

function nextBotId(): string {
  return `bot_${playerSeq++}_${Math.random().toString(36).slice(2, 6)}`;
}

function createBotAppearance(seed: number): CharacterAppearance {
  return {
    skinTone: SKIN_TONE_LIST[seed % SKIN_TONE_LIST.length],
    eyeColor: EYE_COLOR_LIST[(seed * 2 + 1) % EYE_COLOR_LIST.length],
    hairColor: HAIR_COLOR_LIST[(seed * 3) % HAIR_COLOR_LIST.length],
    expression: EXPRESSION_LIST[(seed + 1) % EXPRESSION_LIST.length],
    headgear: HEADGEAR_LIST[seed % HEADGEAR_LIST.length],
    outfitColor: 'team',
    visorGlow: VISOR_GLOW_LIST[(seed * 2) % VISOR_GLOW_LIST.length],
  };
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
    if (p.ws && p.id !== excludeId) {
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

function getHumanPlayers(room: Room): PlayerConn[] {
  const list: PlayerConn[] = [];
  for (const p of room.players.values()) {
    if (!p.isBot) list.push(p);
  }
  return list;
}

function getBotPlayers(room: Room, team?: TeamId): PlayerConn[] {
  const list: PlayerConn[] = [];
  for (const p of room.players.values()) {
    if (p.isBot && (!team || p.team === team)) list.push(p);
  }
  return list;
}

function addBotToRoom(room: Room, team: TeamId): PlayerConn | null {
  if (getTeamPlayers(room, team).length >= room.teamSize) return null;
  const usedNames = new Set(Array.from(room.players.values()).map((p) => p.name));
  const botName =
    BOT_CALLSIGNS.find((n) => !usedNames.has(n)) || `Bot ${room.players.size + 1}`;
  const botId = nextBotId();
  const bot: PlayerConn = {
    id: botId,
    ws: null,
    name: botName,
    team,
    slotIndex: 0,
    hp: 100,
    alive: true,
    parrying: false,
    isBot: true,
    appearance: createBotAppearance(playerSeq),
  };
  room.players.set(botId, bot);
  return bot;
}

function trimExcessBotsForTeamSize(room: Room, nextSize: TeamSize): void {
  for (const team of ['blue', 'red'] as TeamId[]) {
    while (getTeamPlayers(room, team).length > nextSize) {
      const teamBots = getBotPlayers(room, team);
      if (teamBots.length === 0) break;
      room.players.delete(teamBots[teamBots.length - 1].id);
    }
  }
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

function chooseTeamReplacingBotIfNeeded(room: Room): TeamId | null {
  const direct = chooseBalancedTeam(room);
  if (direct) return direct;
  // Room is full — replace one bot so a real human can join
  const blueBots = getBotPlayers(room, 'blue');
  const redBots = getBotPlayers(room, 'red');
  const pickRed = redBots.length >= blueBots.length && redBots.length > 0;
  const botToReplace = pickRed ? redBots[redBots.length - 1] : blueBots[blueBots.length - 1];
  if (!botToReplace) return null;
  const team = botToReplace.team;
  room.players.delete(botToReplace.id);
  return team;
}

function serializePlayers(room: Room) {
  return Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    team: p.team,
    slotIndex: p.slotIndex,
    isHost: p.id === room.hostId,
    isBot: p.isBot,
    appearance: p.appearance,
  }));
}

function broadcastLobbyState(room: Room): void {
  reassignSlotIndices(room);
  const players = serializePlayers(room);

  for (const p of room.players.values()) {
    if (!p.ws) continue;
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
  const totalVoters = Math.max(1, getHumanPlayers(room).length);
  broadcastRoom(room, {
    type: 'match:mapVoteStart',
    options: room.voteOptions,
    votes: counts,
    durationSec: room.voteTimeLeft,
    roundNumber: room.roundNumber,
    scores: room.scores,
    totalVoters,
  });

  room.tickInterval = setInterval(() => {
    if (room.phase !== 'mapVote' || room.voteResolved) return;
    room.voteTimeLeft--;
    broadcastRoom(room, {
      type: 'match:mapVoteUpdate',
      votes: tallyRoomVotes(room),
      timeLeft: Math.max(0, room.voteTimeLeft),
      totalVoters: Math.max(1, getHumanPlayers(room).length),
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
    hostId: room.hostId,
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

  const remainingHumans = getHumanPlayers(room);
  if (remainingHumans.length === 0) {
    clearRoomTimers(room);
    rooms.delete(room.code);
    return;
  }

  // Reassign host to a real human player if needed
  if (room.hostId === playerId) {
    room.hostId = remainingHumans[0].id;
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
      newHostId: room.hostId,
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
      newHostId: room.hostId,
      returnedToLobby: false,
      message: `${removed.name} maçtan ayrıldı.`,
    });

    if (room.phase === 'mapVote' && room.mapVotes.size >= remainingHumans.length) {
      if (room.roundTimeout) clearTimeout(room.roundTimeout);
      room.roundTimeout = setTimeout(() => resolveMapVote(room), 650);
    }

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
          isBot: false,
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
            getHumanPlayers(r).length < r.teamSize * 2
          ) {
            openRoom = r;
            break;
          }
        }
        if (!openRoom) {
          for (const r of rooms.values()) {
            if (
              r.isPublic &&
              r.phase === 'lobby' &&
              getHumanPlayers(r).length < r.teamSize * 2
            ) {
              openRoom = r;
              break;
            }
          }
        }

        if (openRoom) {
          const team = chooseTeamReplacingBotIfNeeded(openRoom);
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
              isBot: false,
              appearance,
            });
            socketToPlayer.set(ws, { room: openRoom, playerId });
            broadcastLobbyState(openRoom);
            if (getHumanPlayers(openRoom).length >= openRoom.teamSize * 2) {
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
                isBot: false,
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
        const team = chooseTeamReplacingBotIfNeeded(room);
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
          isBot: false,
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
        const blueHumans = getTeamPlayers(room, 'blue').filter((p) => !p.isBot).length;
        const redHumans = getTeamPlayers(room, 'red').filter((p) => !p.isBot).length;
        if (nextSize < Math.max(blueHumans, redHumans)) {
          sendJson(ws, {
            type: 'room:error',
            message: `Mevcut takımlarda ${Math.max(blueHumans, redHumans)} oyuncu var, format daha fazla küçültülemez.`,
          });
          return;
        }
        trimExcessBotsForTeamSize(room, nextSize);
        room.teamSize = nextSize;
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:addBot') {
        if (room.phase !== 'lobby' || room.hostId !== me.id) return;
        const targetTeam: TeamId = msg.team === 'red' ? 'red' : 'blue';
        const added = addBotToRoom(room, targetTeam);
        if (!added) {
          sendJson(ws, {
            type: 'room:error',
            message: `${targetTeam === 'blue' ? 'Mavi' : 'Kırmızı'} takım zaten dolu (${room.teamSize}/${room.teamSize}).`,
          });
          return;
        }
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:removeBot') {
        if (room.phase !== 'lobby' || room.hostId !== me.id) return;
        const botId = typeof msg.botId === 'string' ? msg.botId : '';
        if (botId) {
          const target = room.players.get(botId);
          if (target && target.isBot) {
            room.players.delete(botId);
            broadcastLobbyState(room);
          }
          return;
        }
        const targetTeam: TeamId = msg.team === 'red' ? 'red' : 'blue';
        const teamBots = getBotPlayers(room, targetTeam);
        if (teamBots.length > 0) {
          room.players.delete(teamBots[teamBots.length - 1].id);
          broadcastLobbyState(room);
        }
        return;
      }

      if (type === 'room:fillBots') {
        if (room.phase !== 'lobby' || room.hostId !== me.id) return;
        for (const team of ['blue', 'red'] as TeamId[]) {
          while (getTeamPlayers(room, team).length < room.teamSize) {
            if (!addBotToRoom(room, team)) break;
          }
        }
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:clearBots') {
        if (room.phase !== 'lobby' || room.hostId !== me.id) return;
        for (const b of getBotPlayers(room)) {
          room.players.delete(b.id);
        }
        broadcastLobbyState(room);
        return;
      }

      if (type === 'room:switchTeam') {
        if (room.phase !== 'lobby') return;
        const targetTeam: TeamId = me.team === 'blue' ? 'red' : 'blue';
        if (getTeamPlayers(room, targetTeam).length >= room.teamSize) {
          // If target team has a bot, swap places with that bot so humans aren't blocked by bots
          const targetBots = getBotPlayers(room, targetTeam);
          if (targetBots.length > 0) {
            targetBots[targetBots.length - 1].team = me.team;
            me.team = targetTeam;
            broadcastLobbyState(room);
            return;
          }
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
            message: 'Maç için her iki takımda da en az 1 oyuncu veya bot olmalı.',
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
        const humanVoters = Math.max(1, getHumanPlayers(room).length);
        broadcastRoom(room, {
          type: 'match:mapVoteUpdate',
          votes: tallyRoomVotes(room),
          timeLeft: Math.max(0, room.voteTimeLeft),
          totalVoters: humanVoters,
        });
        if (room.mapVotes.size >= humanVoters) {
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

      // --- HOST-SIMULATED ONLINE BOT SYNC (validated server-side) ---

      if (type === 'bot:state') {
        if (room.hostId !== me.id) return;
        const botId = String(msg.botId || '');
        const bot = room.players.get(botId);
        if (!bot || !bot.isBot || !bot.alive) return;
        bot.parrying = Boolean(msg.parrying);
        broadcastRoom(
          room,
          {
            type: 'peer:state',
            id: bot.id,
            x: Number(msg.x) || 0,
            y: Number(msg.y) || 0,
            z: Number(msg.z) || 0,
            yaw: Number(msg.yaw) || 0,
            sliding: Boolean(msg.sliding),
            parrying: bot.parrying,
            weaponId: String(msg.weaponId || 'ar'),
          },
          me.id,
        );
        return;
      }

      if (type === 'bot:shoot') {
        if (room.hostId !== me.id || room.phase !== 'playing') return;
        const botId = String(msg.botId || '');
        const bot = room.players.get(botId);
        if (!bot || !bot.isBot || !bot.alive) return;
        broadcastRoom(
          room,
          {
            type: 'peer:shoot',
            id: bot.id,
            weaponId: String(msg.weaponId || 'ar'),
            from: msg.from,
            to: msg.to,
            colorHex: Number(msg.colorHex) || 0xf97316,
          },
          me.id,
        );
        return;
      }

      if (type === 'bot:grenade') {
        if (room.hostId !== me.id || room.phase !== 'playing') return;
        const botId = String(msg.botId || '');
        const bot = room.players.get(botId);
        if (!bot || !bot.isBot || !bot.alive) return;
        broadcastRoom(
          room,
          {
            type: 'peer:grenade',
            id: bot.id,
            team: bot.team,
            pos: msg.pos,
            vel: msg.vel,
            kind: msg.kind === 'flash' ? 'flash' : 'frag',
          },
          me.id,
        );
        return;
      }

      if (type === 'bot:hit') {
        if (room.hostId !== me.id || room.phase !== 'playing') return;
        const botId = String(msg.botId || '');
        const bot = room.players.get(botId);
        const targetId = String(msg.targetId || '');
        const target = room.players.get(targetId);
        if (!bot || !bot.isBot || !bot.alive || !target || !target.alive || target.team === bot.team) {
          return;
        }

        const rawDmg = Number(msg.damage) || 0;
        const dmg = Math.max(1, Math.min(100, Math.round(rawDmg)));
        const headshot = Boolean(msg.headshot);
        const weaponName = String(msg.weaponName || 'Taarruz Tüfeği').slice(0, 32);
        const isGrenade = weaponName === 'El Bombası' || weaponName === 'Flaş Bombası';

        if (target.parrying && !isGrenade) {
          target.parrying = false;
          const reflectDmg = 32;
          bot.hp = Math.max(0, bot.hp - reflectDmg);
          if (bot.hp <= 0) bot.alive = false;

          broadcastRoom(room, {
            type: 'combat:parry',
            parrierId: target.id,
            attackerId: bot.id,
            reflectDmg,
            attackerHp: bot.hp,
            attackerAlive: bot.alive,
          });

          if (!bot.alive && countAlive(room, bot.team) === 0) {
            finishRound(room, target.team, `${target.name} · Katana Parry ile Raundu Aldı!`);
          }
          return;
        }

        target.hp = Math.max(0, target.hp - dmg);
        if (target.hp <= 0) target.alive = false;

        broadcastRoom(room, {
          type: 'combat:damage',
          attackerId: bot.id,
          targetId: target.id,
          damage: dmg,
          headshot,
          weaponName,
          targetHp: target.hp,
          targetAlive: target.alive,
        });

        if (!target.alive && countAlive(room, target.team) === 0) {
          const teamLabel = bot.team === 'blue' ? 'Mavi Takım' : 'Kırmızı Takım';
          finishRound(room, bot.team, `${teamLabel} Rakip Takımı Eledi! (${bot.name})`);
        }
        return;
      }

      if (type === 'bot:heal') {
        if (room.hostId !== me.id || room.phase !== 'playing') return;
        const botId = String(msg.botId || '');
        const bot = room.players.get(botId);
        if (!bot || !bot.isBot || !bot.alive) return;
        const amt = Math.max(1, Math.min(45, Math.round(Number(msg.amount) || 38)));
        bot.hp = Math.min(100, bot.hp + amt);
        broadcastRoom(room, {
          type: 'combat:heal',
          id: bot.id,
          amount: amt,
          hp: bot.hp,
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
