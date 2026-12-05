import {
  CharacterAppearance,
  MapId,
  OnlineLobbyState,
  OnlinePlayerSummary,
  TeamId,
  TeamSize,
} from './types';

export interface PeerStatePacket {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  sliding: boolean;
  parrying: boolean;
  weaponId: string;
}

export interface PeerShootPacket {
  id: string;
  weaponId: string;
  from: [number, number, number];
  to: [number, number, number];
  colorHex: number;
}

export interface PeerGrenadePacket {
  id: string;
  team: TeamId;
  pos: [number, number, number];
  vel: [number, number, number];
  kind?: 'frag' | 'flash';
}

export interface CombatDamagePacket {
  attackerId: string;
  targetId: string;
  damage: number;
  headshot: boolean;
  weaponName: string;
  targetHp: number;
  targetAlive: boolean;
}

export interface CombatParryPacket {
  parrierId: string;
  attackerId: string;
  reflectDmg: number;
  attackerHp: number;
  attackerAlive: boolean;
}

export interface CombatHealPacket {
  id: string;
  amount: number;
  hp: number;
}

export interface RoundStartPacket {
  roundNumber: number;
  scores: { blue: number; red: number };
  mapId: MapId;
  teamSize: TeamSize;
  countdownSec: number;
  hostId?: string;
  players: OnlinePlayerSummary[];
}

export interface RoundEndPacket {
  winnerTeam: TeamId | null;
  reason: string;
  scores: { blue: number; red: number };
  matchOver: boolean;
  roundNumber: number;
}

export interface PlayerLeftPacket {
  id: string;
  name: string;
  newHostId?: string;
  returnedToLobby: boolean;
  message: string;
}

export interface MapVoteStartPacket {
  options: MapId[];
  votes: Partial<Record<MapId, number>>;
  durationSec: number;
  roundNumber: number;
  scores: { blue: number; red: number };
  totalVoters: number;
}

export interface MapVoteUpdatePacket {
  votes: Partial<Record<MapId, number>>;
  timeLeft: number;
  totalVoters: number;
}

export interface MapVoteResultPacket {
  winnerMapId: MapId;
  votes: Partial<Record<MapId, number>>;
  roundNumber: number;
}

export interface NetClientCallbacks {
  onLobbyChange: (state: OnlineLobbyState) => void;
  onMapVoteStart: (pkt: MapVoteStartPacket) => void;
  onMapVoteUpdate: (pkt: MapVoteUpdatePacket) => void;
  onMapVoteResult: (pkt: MapVoteResultPacket) => void;
  onRoundStart: (pkt: RoundStartPacket) => void;
  onMatchGo: (roundTimer: number) => void;
  onMatchTimer: (roundTimer: number) => void;
  onRoundEnd: (pkt: RoundEndPacket) => void;
  onPeerState: (pkt: PeerStatePacket) => void;
  onPeerShoot: (pkt: PeerShootPacket) => void;
  onPeerGrenade: (pkt: PeerGrenadePacket) => void;
  onCombatDamage: (pkt: CombatDamagePacket) => void;
  onCombatParry: (pkt: CombatParryPacket) => void;
  onCombatHeal: (pkt: CombatHealPacket) => void;
  onPlayerLeft: (pkt: PlayerLeftPacket) => void;
}

export class RivalsNetClient {
  private ws: WebSocket | null = null;
  private callbacks: NetClientCallbacks;
  private pingTimer: number | null = null;
  private pendingActions: Record<string, unknown>[] = [];
  private state: OnlineLobbyState = {
    status: 'disconnected',
    roomCode: '',
    playerId: '',
    playerTeam: 'blue',
    isHost: false,
    playerName: 'Oyuncu',
    mapId: 'arena',
    teamSize: 1,
    players: [],
    error: '',
    pingMs: 0,
  };

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getState(): OnlineLobbyState {
    return this.state;
  }

  private emitState(patch: Partial<OnlineLobbyState>): void {
    this.state = { ...this.state, ...patch };
    this.callbacks.onLobbyChange(this.state);
  }

  private connectIfNeeded(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.emitState({ status: 'connecting', error: '' });
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      while (this.pendingActions.length > 0) {
        const next = this.pendingActions.shift();
        if (next) ws.send(JSON.stringify(next));
      }
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        }
      }, 3000);
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'pong') {
        const ts = Number(msg.ts) || Date.now();
        this.emitState({ pingMs: Math.max(1, Date.now() - ts) });
        return;
      }

      if (type === 'room:error') {
        this.emitState({ error: String(msg.message || 'Bağlantı hatası') });
        return;
      }

      if (type === 'room:state') {
        const players = (msg.players as OnlinePlayerSummary[]) || [];
        const playerId = String(msg.playerId || '');
        const me = players.find((p) => p.id === playerId);
        const phase = String(msg.phase || 'lobby');

        this.emitState({
          status: phase === 'lobby' ? 'lobby' : 'inMatch',
          roomCode: String(msg.roomCode || ''),
          playerId,
          playerTeam: (msg.playerTeam as TeamId) || me?.team || 'blue',
          isHost: Boolean(msg.isHost),
          playerName: me?.name || this.state.playerName,
          mapId: (msg.mapId as MapId) || 'arena',
          teamSize: ((Number(msg.teamSize) || 1) as TeamSize),
          players,
          error: '',
        });
        return;
      }

      if (type === 'room:playerLeft') {
        const pkt = msg as unknown as PlayerLeftPacket;
        const patch: Partial<OnlineLobbyState> = {};
        if (pkt.newHostId) {
          patch.isHost = pkt.newHostId === this.state.playerId;
        }
        if (pkt.returnedToLobby) {
          patch.status = 'lobby';
          patch.error = pkt.message;
        }
        if (Object.keys(patch).length > 0) {
          this.emitState(patch);
        }
        this.callbacks.onPlayerLeft(pkt);
        return;
      }

      if (type === 'match:mapVoteStart') {
        this.emitState({ status: 'inMatch', error: '' });
        this.callbacks.onMapVoteStart(msg as unknown as MapVoteStartPacket);
        return;
      }

      if (type === 'match:mapVoteUpdate') {
        this.callbacks.onMapVoteUpdate(msg as unknown as MapVoteUpdatePacket);
        return;
      }

      if (type === 'match:mapVoteResult') {
        this.callbacks.onMapVoteResult(msg as unknown as MapVoteResultPacket);
        return;
      }

      if (type === 'match:roundStart') {
        this.emitState({ status: 'inMatch', error: '' });
        this.callbacks.onRoundStart(msg as unknown as RoundStartPacket);
        return;
      }

      if (type === 'match:go') {
        this.callbacks.onMatchGo(Number(msg.roundTimer) || 90);
        return;
      }

      if (type === 'match:timer') {
        this.callbacks.onMatchTimer(Number(msg.roundTimer) || 0);
        return;
      }

      if (type === 'match:roundEnd') {
        this.callbacks.onRoundEnd(msg as unknown as RoundEndPacket);
        return;
      }

      if (type === 'peer:state') {
        this.callbacks.onPeerState(msg as unknown as PeerStatePacket);
        return;
      }

      if (type === 'peer:shoot') {
        this.callbacks.onPeerShoot(msg as unknown as PeerShootPacket);
        return;
      }

      if (type === 'peer:grenade') {
        this.callbacks.onPeerGrenade(msg as unknown as PeerGrenadePacket);
        return;
      }

      if (type === 'combat:damage') {
        this.callbacks.onCombatDamage(msg as unknown as CombatDamagePacket);
        return;
      }

      if (type === 'combat:parry') {
        this.callbacks.onCombatParry(msg as unknown as CombatParryPacket);
        return;
      }

      if (type === 'combat:heal') {
        this.callbacks.onCombatHeal(msg as unknown as CombatHealPacket);
        return;
      }
    };

    ws.onclose = () => {
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.state.status !== 'disconnected') {
        this.emitState({
          status: 'disconnected',
          roomCode: '',
          playerId: '',
          isHost: false,
          players: [],
          error: 'Sunucu bağlantısı kapandı.',
        });
      }
    };

    ws.onerror = () => {
      this.emitState({ error: 'Online sunucuya bağlanılamadı.' });
    };
  }

  public send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.pendingActions.push(payload);
      this.connectIfNeeded();
    }
  }

  public createRoom(
    name: string,
    mapId: MapId,
    teamSize: TeamSize,
    isPublic = false,
    appearance?: CharacterAppearance,
  ): void {
    this.emitState({ playerName: name, teamSize, error: '' });
    this.send({ type: 'room:create', name, mapId, teamSize, isPublic, appearance });
  }

  public joinRoom(code: string, name: string, appearance?: CharacterAppearance): void {
    this.emitState({ playerName: name, error: '' });
    this.send({ type: 'room:join', code: code.trim().toUpperCase(), name, appearance });
  }

  public quickMatch(
    name: string,
    mapId: MapId,
    teamSize: TeamSize,
    appearance?: CharacterAppearance,
  ): void {
    this.emitState({ playerName: name, teamSize, error: '' });
    this.send({ type: 'room:quickMatch', name, mapId, teamSize, appearance });
  }

  public updateProfile(name: string, appearance: CharacterAppearance): void {
    this.emitState({ playerName: name });
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.state.roomCode) {
      this.ws.send(JSON.stringify({ type: 'room:updateProfile', name, appearance }));
    }
  }

  public setMap(mapId: MapId): void {
    this.send({ type: 'room:setMap', mapId });
  }

  public setTeamSize(teamSize: TeamSize): void {
    this.send({ type: 'room:setTeamSize', teamSize });
  }

  public switchTeam(): void {
    this.send({ type: 'room:switchTeam' });
  }

  public addBot(team: TeamId): void {
    this.send({ type: 'room:addBot', team });
  }

  public removeBot(botId?: string, team?: TeamId): void {
    this.send({ type: 'room:removeBot', botId, team });
  }

  public fillBots(): void {
    this.send({ type: 'room:fillBots' });
  }

  public clearBots(): void {
    this.send({ type: 'room:clearBots' });
  }

  public startMatch(): void {
    this.send({ type: 'room:startMatch' });
  }

  public voteMap(mapId: MapId): void {
    this.send({ type: 'match:voteMap', mapId });
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    }
    this.emitState({
      status: 'disconnected',
      roomCode: '',
      playerId: '',
      isHost: false,
      players: [],
      error: '',
    });
  }

  public dispose(): void {
    if (this.pingTimer) window.clearInterval(this.pingTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
