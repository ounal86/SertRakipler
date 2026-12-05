export type WeaponSlot = 0 | 1 | 2 | 3;

export type PrimaryWeaponId = 'ar' | 'burst' | 'sniper' | 'shotgun' | 'minigun' | 'railgun';
export type SecondaryWeaponId = 'revolver' | 'deagle' | 'uzi' | 'dual_pistols';
export type MeleeWeaponId = 'katana' | 'scythe' | 'axe';
export type UtilityWeaponId = 'grenade' | 'flashbang' | 'medkit';

export type WeaponId =
  | PrimaryWeaponId
  | SecondaryWeaponId
  | MeleeWeaponId
  | UtilityWeaponId;

export type MapId = 'arena' | 'rooftop' | 'docks' | 'desert' | 'snow' | 'factory';
export type DifficultyId = 'rookie' | 'pro' | 'champion';
export type GameMode = 'solo' | 'online';
export type TeamId = 'blue' | 'red';
export type TeamSize = 1 | 2 | 3 | 4 | 5;

export type SkinId = 'default' | 'gold' | 'crimson' | 'emerald' | 'arctic';
export type VictoryDanceId =
  | 'salute'
  | 'floss'
  | 'robot'
  | 'shuffle'
  | 'breakspin'
  | 'champion';

export type SkinToneId = 'light' | 'peach' | 'tan' | 'bronze' | 'deep';
export type EyeColorId = 'blue' | 'emerald' | 'amber' | 'crimson' | 'obsidian';
export type HairColorId = 'dark' | 'brown' | 'blonde' | 'silver' | 'red';
export type FaceExpressionId = 'smirk' | 'focused' | 'scar' | 'fierce';
export type HeadgearId = 'helmet' | 'visor' | 'beret' | 'bandana' | 'crown';
export type OutfitColorId =
  | 'team'
  | 'cobalt'
  | 'crimson'
  | 'emerald'
  | 'gold'
  | 'violet'
  | 'shadow';
export type VisorGlowId = 'cyan' | 'orange' | 'emerald' | 'magenta' | 'gold';

export interface CharacterAppearance {
  skinTone: SkinToneId;
  expression: FaceExpressionId;
  eyeColor: EyeColorId;
  hairColor: HairColorId;
  headgear: HeadgearId;
  outfitColor: OutfitColorId;
  visorGlow: VisorGlowId;
}

export interface WeaponSkinDef {
  id: SkinId;
  name: string;
  price: number;
  swatchHex: string;
  accentHex: number;
  metalness: number;
  roughness: number;
}

export interface VictoryDanceDef {
  id: VictoryDanceId;
  name: string;
  description: string;
  price: number;
  accentHex: string;
  accentNum: number;
  tempoBpm: number;
}

export interface EconomyState {
  credits: number;
  unlockedWeapons: WeaponId[];
  unlockedSkins: SkinId[];
  equippedSkin: SkinId;
  unlockedDances: VictoryDanceId[];
  equippedDance: VictoryDanceId;
}

export interface CoinToast {
  id: number;
  amount: number;
  reason: string;
}

export type GamePhase =
  | 'title'
  | 'mapVote'
  | 'countdown'
  | 'playing'
  | 'roundEnd'
  | 'paused'
  | 'matchEnd';

export interface MapVoteState {
  active: boolean;
  options: MapId[];
  votes: Partial<Record<MapId, number>>;
  myVote: MapId | null;
  timeLeft: number;
  winnerMapId: MapId | null;
  totalVoters: number;
}

export interface Loadout {
  primary: PrimaryWeaponId;
  secondary: SecondaryWeaponId;
  melee: MeleeWeaponId;
  utility: UtilityWeaponId;
}

export interface WeaponDef {
  id: WeaponId;
  slot: WeaponSlot;
  name: string;
  shortName: string;
  categoryLabel: string;
  description: string;
  kind: 'hitscan' | 'melee' | 'grenade' | 'medkit';
  damage: number;
  headshotMultiplier: number;
  fireRate: number;
  automatic: boolean;
  magSize: number;
  reloadTime: number;
  pellets: number;
  spreadHip: number;
  spreadAds: number;
  recoilPitch: number;
  recoilKick: number;
  adsFov: number;
  moveSpeedMult: number;
  range: number;
  accentColor: string;
  accentHex: number;
  rightClickAction: 'ads' | 'scope' | 'parry' | 'dash' | 'none';
}

export interface DamagePopup {
  id: number;
  amount: number;
  headshot: boolean;
  screenX: number;
  screenY: number;
  age: number;
  heal?: boolean;
}

export interface FighterHudMarker {
  id: string;
  name: string;
  team: TeamId;
  isEnemy: boolean;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  distance: number;
  telegraph: 'none' | 'sniper' | 'healing';
}

export interface TeamRosterMember {
  id: string;
  name: string;
  team: TeamId;
  faceIndex: number;
  appearance?: CharacterAppearance;
  hp: number;
  maxHp: number;
  alive: boolean;
  isLocal: boolean;
  hitFlash: boolean;
}

export interface MatchStats {
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  kills: number;
  totalDamage: number;
  bestStreak: number;
  currentStreak: number;
  parries: number;
  creditsEarned: number;
}

export interface OnlinePlayerSummary {
  id: string;
  name: string;
  team: TeamId;
  slotIndex: number;
  isHost: boolean;
  isBot?: boolean;
  appearance?: CharacterAppearance;
}

export interface OnlineLobbyState {
  status: 'disconnected' | 'connecting' | 'lobby' | 'inMatch';
  roomCode: string;
  playerId: string;
  playerTeam: TeamId;
  isHost: boolean;
  playerName: string;
  mapId: MapId;
  teamSize: TeamSize;
  players: OnlinePlayerSummary[];
  error: string;
  pingMs: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  teamSize: TeamSize;
  playerTeam: TeamId;
  playerName: string;
  playerFaceIndex: number;
  playerAppearance: CharacterAppearance;
  playerAlive: boolean;
  spectatingName: string;
  playerHp: number;
  playerMaxHp: number;
  blueAlive: number;
  blueTotal: number;
  redAlive: number;
  redTotal: number;
  myTeamRoster: TeamRosterMember[];
  enemyTeamRoster: TeamRosterMember[];
  markers: FighterHudMarker[];
  myTeamScore: number;
  enemyTeamScore: number;
  roundsToWin: number;
  roundNumber: number;
  roundTimer: number;
  countdownTimer: number;
  roundBanner: {
    winner: 'player' | 'enemy' | 'draw' | null;
    reason: string;
  };
  activeSlot: WeaponSlot;
  loadout: Loadout;
  ammo: [number, number, number, number];
  maxAmmo: [number, number, number, number];
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  isScoped: boolean;
  isSliding: boolean;
  isParrying: boolean;
  slideCharge: number;
  dashCooldown: number;
  crosshairSpread: number;
  hitmarker: { active: boolean; headshot: boolean; kill: boolean; age: number };
  damageFlash: number;
  damageAngle: number;
  healFlash: number;
  parryFlash: number;
  blindFlash: number;
  popups: DamagePopup[];
  pointerLocked: boolean;
  killFeed: string[];
  stats: MatchStats;
  mapId: MapId;
  mapVote: MapVoteState;
  difficulty: DifficultyId;
  muted: boolean;
  credits: number;
  equippedDance: VictoryDanceId;
  coinToasts: CoinToast[];
}

export interface MapConfig {
  id: MapId;
  name: string;
  shortName: string;
  tagline: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  accentHex: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  accuracy: number;
  reactionTime: number;
  moveSpeed: number;
  fireRateMult: number;
  strafeAgility: number;
  smartCover: number;
}
