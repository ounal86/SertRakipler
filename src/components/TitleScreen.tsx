import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Bot,
  Check,
  Coins,
  Copy,
  Eye,
  Lock,
  LogOut,
  Music,
  Play,
  Plus,
  ShoppingBag,
  Shuffle,
  Smartphone,
  Swords,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  EXPRESSION_LIST,
  EYE_COLOR_LIST,
  EYE_COLORS,
  FACE_EXPRESSIONS,
  HAIR_COLOR_LIST,
  HAIR_COLORS,
  HEADGEAR_LIST,
  HEADGEAR_OPTIONS,
  OUTFIT_COLOR_LIST,
  OUTFIT_COLORS,
  randomizeCharacterAppearance,
  SKIN_TONE_LIST,
  SKIN_TONES,
  VISOR_GLOW_LIST,
  VISOR_GLOWS,
} from '../game/character';
import { VICTORY_DANCE_LIST, VICTORY_DANCES } from '../game/dances';
import {
  isWeaponUnlocked,
  SKIN_LIST,
  WEAPON_PRICES,
  WEAPON_SKINS,
} from '../game/economy';
import { MAP_FALLBACK_GRADIENTS, MAP_IMAGES } from '../game/mapImages';
import {
  CharacterAppearance,
  DifficultyId,
  EconomyState,
  Loadout,
  MapId,
  OnlineLobbyState,
  SkinId,
  TeamId,
  TeamSize,
  VictoryDanceId,
  WeaponId,
} from '../game/types';
import {
  DIFFICULTIES,
  MAP_LIST,
  MAPS,
  MELEE_OPTIONS,
  PRIMARY_OPTIONS,
  SECONDARY_OPTIONS,
  TEAM_SIZE_OPTIONS,
  UTILITY_OPTIONS,
  WEAPONS,
} from '../game/weapons';
import { FighterFacePortrait } from './FighterFacePortrait';

export type TitleTab = 'solo' | 'online' | 'character' | 'shop';

interface TitleScreenProps {
  activeTab: TitleTab;
  onTabChange: (tab: TitleTab) => void;
  loadout: Loadout;
  mapId: MapId;
  difficulty: DifficultyId;
  teamSize: TeamSize;
  muted: boolean;
  economy: EconomyState;
  playerName: string;
  appearance: CharacterAppearance;
  initialRoomCode: string;
  lobby: OnlineLobbyState;
  onPlayerNameChange: (name: string) => void;
  onAppearanceChange: (next: CharacterAppearance) => void;
  onChangeLoadout: (next: Loadout) => void;
  onChangeMap: (id: MapId) => void;
  onChangeDifficulty: (id: DifficultyId) => void;
  onChangeTeamSize: (size: TeamSize) => void;
  onBuyWeapon: (id: WeaponId) => void;
  onSelectOrBuySkin: (id: SkinId) => void;
  onSelectOrBuyDance: (id: VictoryDanceId) => void;
  previewDance: VictoryDanceId | null;
  onPreviewDance: (id: VictoryDanceId | null) => void;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onStartSolo: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onQuickMatch: () => void;
  onSwitchTeam: () => void;
  onAddBot: (team: TeamId) => void;
  onRemoveBot: (botId: string) => void;
  onFillBots: () => void;
  onClearBots: () => void;
  onLeaveRoom: () => void;
  onStartOnlineMatch: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  activeTab,
  onTabChange,
  loadout,
  mapId,
  difficulty,
  teamSize,
  muted,
  economy,
  playerName,
  appearance,
  initialRoomCode,
  lobby,
  onPlayerNameChange,
  onAppearanceChange,
  onChangeLoadout,
  onChangeMap,
  onChangeDifficulty,
  onChangeTeamSize,
  onBuyWeapon,
  onSelectOrBuySkin,
  onSelectOrBuyDance,
  previewDance,
  onPreviewDance,
  touchEnabled,
  onToggleTouch,
  onToggleMute,
  onStartSolo,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
  onSwitchTeam,
  onAddBot,
  onRemoveBot,
  onFillBots,
  onClearBots,
  onLeaveRoom,
  onStartOnlineMatch,
}) => {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [copied, setCopied] = useState(false);
  const [shopSection, setShopSection] = useState<'gear' | 'dances'>('gear');

  const switchMainTab = (next: TitleTab) => {
    onTabChange(next);
    if (next === 'shop' && shopSection === 'dances') {
      onPreviewDance(previewDance ?? economy.equippedDance);
    } else {
      onPreviewDance(null);
    }
  };

  const openDanceShop = () => {
    setShopSection('dances');
    onTabChange('shop');
    onPreviewDance(economy.equippedDance);
  };

  const diffList: DifficultyId[] = ['rookie', 'pro', 'champion'];
  const allShopWeapons: WeaponId[] = [
    'flashbang',
    'uzi',
    'dual_pistols',
    'medkit',
    'shotgun',
    'axe',
    'scythe',
    'minigun',
    'sniper',
    'railgun',
  ];

  const handleCopyInvite = () => {
    if (!lobby.roomCode) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${lobby.roomCode}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const renderWeaponButton = (
    id: WeaponId,
    selected: boolean,
    accentBorder: string,
    onSelect: () => void,
  ) => {
    const unlocked = isWeaponUnlocked(economy, id);
    const price = WEAPON_PRICES[id];
    const canAfford = economy.credits >= price;

    return (
      <button
        key={id}
        type="button"
        onClick={() => {
          if (unlocked) {
            onSelect();
          } else if (canAfford) {
            onBuyWeapon(id);
          } else {
            onTabChange('shop');
          }
        }}
        className={`px-2.5 py-1.5 text-xs font-semibold text-left border transition-colors cursor-pointer whitespace-nowrap flex items-center justify-between gap-1.5 ${
          selected
            ? `bg-slate-800 ${accentBorder} text-white`
            : unlocked
              ? 'bg-slate-900/80 border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/25'
              : 'bg-slate-950/90 border-white/10 text-slate-500 hover:border-amber-400/50 hover:text-amber-300'
        }`}
      >
        <span className="truncate">{WEAPONS[id].name}</span>
        {!unlocked && (
          <span className="font-mono-tabular text-[10px] text-amber-400 flex items-center gap-0.5 shrink-0">
            <Lock className="w-2.5 h-2.5" />
            {price}
          </span>
        )}
      </button>
    );
  };

  const bluePlayers = lobby.players.filter((p) => p.team === 'blue');
  const redPlayers = lobby.players.filter((p) => p.team === 'red');
  const botCount = lobby.players.filter((p) => p.isBot).length;
  const hasEmptySlots = lobby.players.length < lobby.teamSize * 2;
  const canStartOnline = lobby.isHost && bluePlayers.length >= 1 && redPlayers.length >= 1;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Left gradient scrim keeping right 55% of 3D sunlit arena & faced hero operative clearly visible */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(96deg, rgba(8,13,26,0.94) 0%, rgba(8,13,26,0.78) 44%, rgba(8,13,26,0.12) 72%, rgba(8,13,26,0.0) 100%)',
        }}
      />

      {/* Top row: Bespoke SVG Lockup + Credits & Audio Controls */}
      <div className="relative z-10 flex items-start justify-between px-6 pt-5 md:px-10 md:pt-7">
        <div className="pointer-events-auto max-w-lg">
          <svg
            viewBox="0 0 540 94"
            className="w-[290px] sm:w-[400px] h-auto overflow-visible"
            role="img"
            aria-label="Sert Rakipler"
          >
            <defs>
              <linearGradient id="rivalsMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="65%" stopColor="#e2e8f0" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>
              <linearGradient id="rivalsAccent" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="55%" stopColor="#2563eb" />
                <stop offset="100%" stopColor="#ef4444" />
              </linearGradient>
            </defs>
            <polygon points="10,14 34,14 22,46 38,78 14,78 0,46" fill="#38bdf8" />
            <polygon points="30,14 48,14 36,46 52,78 34,78 20,46" fill="#ef4444" />
            <text
              x="64"
              y="62"
              fill="url(#rivalsMetal)"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontSize="60"
              letterSpacing="2.5"
            >
              SERT RAKİPLER
            </text>
            <polygon points="64,74 410,74 400,82 64,82" fill="url(#rivalsAccent)" />
            <text
              x="418"
              y="81"
              fill="#cbd5e1"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="700"
              fontSize="19"
              letterSpacing="3"
            >
              1V1 – 5V5
            </text>
          </svg>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => switchMainTab('character')}
            className={`flex items-center gap-2 pr-3 pl-1.5 py-1 bg-slate-950/90 hover:bg-slate-900 border text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'character'
                ? 'border-violet-400 text-violet-200'
                : 'border-white/15 text-slate-100'
            }`}
          >
            <FighterFacePortrait
              faceIndex={0}
              team="blue"
              alive
              appearance={appearance}
              className="w-6 h-6 border border-white/20 shrink-0"
            />
            <span className="max-w-[100px] truncate">{playerName.trim() || 'Oyuncu'}</span>
          </button>

          <button
            type="button"
            onClick={() => switchMainTab('shop')}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-950/90 hover:bg-slate-900 border border-amber-400/40 text-amber-300 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="font-mono-tabular text-sm">{economy.credits} CR</span>
          </button>

          <button
            type="button"
            onClick={onToggleTouch}
            aria-label={touchEnabled ? 'Dokunmatik Kontrolleri Kapat' : 'Dokunmatik Kontrolleri Aç'}
            className={`flex items-center gap-1.5 px-3 py-2 border text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              touchEnabled
                ? 'bg-sky-500/20 border-sky-400/75 text-sky-200 hover:bg-sky-500/30'
                : 'bg-slate-950/88 hover:bg-slate-900 border-white/15 text-slate-300'
            }`}
          >
            <Smartphone className={`w-4 h-4 ${touchEnabled ? 'text-sky-400' : 'text-slate-400'}`} />
            <span>{touchEnabled ? 'Dokunmatik: Açık' : 'Dokunmatik'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-950/88 hover:bg-slate-900 border border-white/15 text-slate-200 text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-sky-400" />
            )}
            <span className="hidden sm:inline">{muted ? 'Sessiz' : 'Ses Açık'}</span>
          </button>
        </div>
      </div>

      {/* Main Left Dock (Single-elevation surface with 4 clean tabs) */}
      <div className="relative z-10 px-4 sm:px-6 md:px-10 my-auto pointer-events-auto max-w-[590px] w-full">
        <div className="bg-slate-950/92 border border-white/15 max-h-[calc(100dvh-132px)] overflow-y-auto">
          {/* Mode Navigation Tabs */}
          <div className="grid grid-cols-4 border-b border-white/10">
            <button
              type="button"
              onClick={() => switchMainTab('solo')}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'solo'
                  ? 'bg-slate-900 text-sky-400 border-b-2 border-sky-400'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Swords className="w-3.5 h-3.5 shrink-0" />
              <span>Tek Kişilik</span>
            </button>
            <button
              type="button"
              onClick={() => switchMainTab('online')}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'online'
                  ? 'bg-slate-900 text-emerald-400 border-b-2 border-emerald-400'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Online</span>
            </button>
            <button
              type="button"
              onClick={() => switchMainTab('character')}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'character'
                  ? 'bg-slate-900 text-violet-400 border-b-2 border-violet-400'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Karakter</span>
            </button>
            <button
              type="button"
              onClick={() => switchMainTab('shop')}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'shop'
                  ? 'bg-slate-900 text-amber-400 border-b-2 border-amber-400'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span>Mağaza</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-3.5">
            {/* TAB 1: SOLO MATCH (1v1 TO 5v5 WITH AI SQUADS) */}
            {activeTab === 'solo' && (
              <>
                {/* 6 Maps Visual Preview Grid with Images & Overlaid Names */}
                <div className="pb-2.5 border-b border-white/10">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-300">Harita Önizleme (Maçta Oylanır)</span>
                    <span className="text-sky-300 font-semibold">{MAPS[mapId].name}</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {MAP_LIST.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeMap(id)}
                        style={{ background: MAP_FALLBACK_GRADIENTS[id] }}
                        className={`relative aspect-[16/10] overflow-hidden border transition-all cursor-pointer group ${
                          mapId === id
                            ? 'border-sky-400 ring-1 ring-sky-400/70'
                            : 'border-white/15 hover:border-white/50 opacity-85 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={MAP_IMAGES[id]}
                          alt={MAPS[id].name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/30 to-transparent" />
                        <span
                          className={`absolute inset-x-0.5 bottom-0.5 text-[10px] font-extrabold leading-tight truncate text-center drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                            mapId === id ? 'text-sky-300' : 'text-white'
                          }`}
                        >
                          {MAPS[id].shortName}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Team Size (1v1..5v5) & Bot Difficulty */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-white/10">
                  <div>
                    <div className="text-xs font-semibold text-slate-400 mb-1.5">Takım Formatı</div>
                    <div className="grid grid-cols-5 gap-1 bg-slate-900 p-1">
                      {TEAM_SIZE_OPTIONS.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => onChangeTeamSize(sz)}
                          className={`py-1.5 text-xs font-bold font-mono-tabular transition-colors cursor-pointer whitespace-nowrap ${
                            teamSize === sz
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white hover:bg-slate-800'
                          }`}
                        >
                          {sz}v{sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-400 mb-1.5">Bot Seviyesi</div>
                    <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1">
                      {diffList.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onChangeDifficulty(id)}
                          className={`px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            difficulty === id
                              ? 'bg-rose-500 text-white'
                              : 'text-slate-300 hover:text-white hover:bg-slate-800'
                          }`}
                        >
                          {DIFFICULTIES[id].name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 4-Slot Loadout Picker (16 Weapons Total) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-semibold text-slate-200">Silah Ekipmanı (16 Silah)</span>
                    <span>Kaplama: {WEAPON_SKINS[economy.equippedSkin].name}</span>
                  </div>

                  <div className="flex items-start gap-2">
                    <span className="font-mono-tabular text-xs text-sky-400 w-3 shrink-0 pt-1.5">1</span>
                    <div className="grid grid-cols-3 gap-1 flex-1">
                      {PRIMARY_OPTIONS.map((id) =>
                        renderWeaponButton(id, loadout.primary === id, 'border-sky-400', () =>
                          onChangeLoadout({ ...loadout, primary: id }),
                        ),
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs text-amber-400 w-3 shrink-0">2</span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 flex-1">
                      {SECONDARY_OPTIONS.map((id) =>
                        renderWeaponButton(id, loadout.secondary === id, 'border-amber-400', () =>
                          onChangeLoadout({ ...loadout, secondary: id }),
                        ),
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs text-rose-400 w-3 shrink-0">3</span>
                    <div className="grid grid-cols-3 gap-1 flex-1">
                      {MELEE_OPTIONS.map((id) =>
                        renderWeaponButton(id, loadout.melee === id, 'border-rose-400', () =>
                          onChangeLoadout({ ...loadout, melee: id }),
                        ),
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs text-emerald-400 w-3 shrink-0">4</span>
                    <div className="grid grid-cols-3 gap-1 flex-1">
                      {UTILITY_OPTIONS.map((id) =>
                        renderWeaponButton(id, loadout.utility === id, 'border-emerald-400', () =>
                          onChangeLoadout({ ...loadout, utility: id }),
                        ),
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onStartSolo}
                  className="w-full flex items-center justify-center gap-2.5 py-3 px-6 bg-sky-500 hover:bg-sky-400 active:translate-y-[1px] text-slate-950 font-display text-2xl font-extrabold tracking-wider uppercase transition-all cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-slate-950" />
                  <span>{teamSize}v{teamSize} Maça Başla</span>
                </button>
              </>
            )}

            {/* TAB 2: ONLINE 1V1 TO 5V5 MULTIPLAYER WITH FRIENDS */}
            {activeTab === 'online' && (
              <div className="space-y-3.5">
                {lobby.status === 'lobby' ? (
                  <>
                    <div className="flex items-center justify-between pb-3 border-b border-white/10">
                      <div className="flex items-baseline gap-3">
                        <div>
                          <div className="text-[11px] text-slate-400">Oda Kodu</div>
                          <div className="font-mono-tabular font-display text-3xl font-extrabold tracking-widest text-emerald-400 leading-none">
                            {lobby.roomCode}
                          </div>
                        </div>
                        <div className="text-xs font-mono-tabular font-bold text-slate-300 border border-white/15 bg-slate-900 px-2 py-1">
                          {lobby.teamSize}v{lobby.teamSize} · {lobby.players.length}/{lobby.teamSize * 2}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyInvite}
                        className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Kopyalandı</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Davet Linki</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Two Team Rosters (Blue vs Red) + Switch Team & Bot Controls */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-slate-300">Takım Kadroları</span>
                        <div className="flex items-center gap-1.5">
                          {lobby.isHost && hasEmptySlots && (
                            <button
                              type="button"
                              onClick={onFillBots}
                              className="flex items-center gap-1 px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-[11px] font-bold text-amber-200 cursor-pointer whitespace-nowrap"
                            >
                              <Bot className="w-3 h-3 text-amber-400" />
                              <span>Kalanları Botla Doldur</span>
                            </button>
                          )}
                          {lobby.isHost && botCount > 0 && (
                            <button
                              type="button"
                              onClick={onClearBots}
                              className="flex items-center gap-1 px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-semibold text-slate-300 cursor-pointer whitespace-nowrap"
                            >
                              <X className="w-3 h-3 text-rose-400" />
                              <span>Botları Sil</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={onSwitchTeam}
                            className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                          >
                            <ArrowLeftRight className="w-3 h-3 text-sky-400" />
                            <span>Takım Değiştir</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {/* Blue Team */}
                        <div className="bg-slate-900/90 border border-sky-400/35 p-2.5 flex flex-col justify-between gap-1.5">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-bold text-sky-400 pb-1 border-b border-white/10">
                              <span className="truncate">
                                MAVİ{' '}
                                <span className="text-[10px] font-normal text-slate-400">
                                  ({lobby.playerTeam === 'blue' ? 'Senin' : 'Karşı'})
                                </span>
                              </span>
                              <span className="font-mono-tabular shrink-0">
                                {bluePlayers.length}/{lobby.teamSize}
                              </span>
                            </div>
                            {Array.from({ length: lobby.teamSize }).map((_, idx) => {
                              const p = bluePlayers[idx];
                              const isMe = p?.id === lobby.playerId;
                              return (
                                <div
                                  key={idx}
                                  className={`flex items-center justify-between gap-1 text-xs py-0.5 ${
                                    p ? 'text-white font-semibold' : 'text-slate-600'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {p ? (
                                      <>
                                        <FighterFacePortrait
                                          faceIndex={idx}
                                          team="blue"
                                          alive
                                          appearance={p.appearance}
                                          className="w-5 h-5 border border-sky-400/50 shrink-0"
                                        />
                                        <span className="truncate">
                                          {p.name}
                                          {isMe && (
                                            <span className="text-sky-400 font-normal"> · Sen</span>
                                          )}
                                          {p.isHost && (
                                            <span className="text-amber-400 font-normal"> ★</span>
                                          )}
                                          {p.isBot && (
                                            <span className="ml-1 text-[10px] font-bold text-amber-300">
                                              BOT
                                            </span>
                                          )}
                                        </span>
                                      </>
                                    ) : (
                                      'Boş slot...'
                                    )}
                                  </div>
                                  {p?.isBot && lobby.isHost && (
                                    <button
                                      type="button"
                                      onClick={() => onRemoveBot(p.id)}
                                      title="Botu kaldır"
                                      aria-label={`${p.name} botunu kaldır`}
                                      className="p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {lobby.isHost && bluePlayers.length < lobby.teamSize && (
                            <button
                              type="button"
                              onClick={() => onAddBot('blue')}
                              className="w-full flex items-center justify-center gap-1 py-1.5 px-2 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-[11px] font-bold text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" />
                              <Bot className="w-3.5 h-3.5 text-sky-400" />
                              <span>Bot Ekle</span>
                            </button>
                          )}
                        </div>

                        {/* Red Team */}
                        <div className="bg-slate-900/90 border border-rose-400/35 p-2.5 flex flex-col justify-between gap-1.5">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-bold text-rose-400 pb-1 border-b border-white/10">
                              <span className="truncate">
                                KIRMIZI{' '}
                                <span className="text-[10px] font-normal text-slate-400">
                                  ({lobby.playerTeam === 'red' ? 'Senin' : 'Karşı'})
                                </span>
                              </span>
                              <span className="font-mono-tabular shrink-0">
                                {redPlayers.length}/{lobby.teamSize}
                              </span>
                            </div>
                            {Array.from({ length: lobby.teamSize }).map((_, idx) => {
                              const p = redPlayers[idx];
                              const isMe = p?.id === lobby.playerId;
                              return (
                                <div
                                  key={idx}
                                  className={`flex items-center justify-between gap-1 text-xs py-0.5 ${
                                    p ? 'text-white font-semibold' : 'text-slate-600'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {p ? (
                                      <>
                                        <FighterFacePortrait
                                          faceIndex={idx + 1}
                                          team="red"
                                          alive
                                          appearance={p.appearance}
                                          className="w-5 h-5 border border-rose-400/50 shrink-0"
                                        />
                                        <span className="truncate">
                                          {p.name}
                                          {isMe && (
                                            <span className="text-rose-400 font-normal"> · Sen</span>
                                          )}
                                          {p.isHost && (
                                            <span className="text-amber-400 font-normal"> ★</span>
                                          )}
                                          {p.isBot && (
                                            <span className="ml-1 text-[10px] font-bold text-amber-300">
                                              BOT
                                            </span>
                                          )}
                                        </span>
                                      </>
                                    ) : (
                                      'Boş slot...'
                                    )}
                                  </div>
                                  {p?.isBot && lobby.isHost && (
                                    <button
                                      type="button"
                                      onClick={() => onRemoveBot(p.id)}
                                      title="Botu kaldır"
                                      aria-label={`${p.name} botunu kaldır`}
                                      className="p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {lobby.isHost && redPlayers.length < lobby.teamSize && (
                            <button
                              type="button"
                              onClick={() => onAddBot('red')}
                              className="w-full flex items-center justify-center gap-1 py-1.5 px-2 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/45 text-[11px] font-bold text-rose-200 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" />
                              <Bot className="w-3.5 h-3.5 text-rose-400" />
                              <span>Bot Ekle</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Host Format & Map Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 mb-1">
                          Takım Formatı {!lobby.isHost && '(Kurucu)'}
                        </div>
                        <div className="grid grid-cols-5 gap-1 bg-slate-900 p-1">
                          {TEAM_SIZE_OPTIONS.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              disabled={!lobby.isHost}
                              onClick={() => onChangeTeamSize(sz)}
                              className={`py-1 text-xs font-bold font-mono-tabular transition-colors whitespace-nowrap ${
                                lobby.teamSize === sz
                                  ? 'bg-emerald-500 text-slate-950'
                                  : lobby.isHost
                                    ? 'text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer'
                                    : 'text-slate-600 cursor-not-allowed'
                              }`}
                            >
                              {sz}v{sz}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 mb-1">
                          Harita Önizleme (Raundda Oylanır)
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {MAP_LIST.map((id) => (
                            <button
                              key={id}
                              type="button"
                              disabled={!lobby.isHost}
                              onClick={() => onChangeMap(id)}
                              style={{ background: MAP_FALLBACK_GRADIENTS[id] }}
                              className={`relative aspect-[16/9] overflow-hidden border transition-all ${
                                lobby.mapId === id
                                  ? 'border-emerald-400'
                                  : lobby.isHost
                                    ? 'border-white/15 hover:border-white/50 cursor-pointer'
                                    : 'border-white/10 opacity-60 cursor-not-allowed'
                              }`}
                            >
                              <img
                                src={MAP_IMAGES[id]}
                                alt={MAPS[id].name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
                              <span className="absolute inset-x-0.5 bottom-0.5 text-[9px] font-bold text-white truncate text-center">
                                {MAPS[id].shortName}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {lobby.error && (
                      <div className="text-xs text-rose-400 font-medium">{lobby.error}</div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onStartOnlineMatch}
                        disabled={!canStartOnline}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 font-display text-2xl font-extrabold tracking-wider uppercase transition-all ${
                          canStartOnline
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <Play className="w-5 h-5 fill-current" />
                        <span>
                          {!lobby.isHost
                            ? 'Kurucu Bekleniyor'
                            : canStartOnline
                              ? 'Maçı Başlat'
                              : 'Her İki Takıma Oyuncu Gerekli'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="flex items-center gap-1.5 py-3 px-3.5 bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-300 cursor-pointer whitespace-nowrap"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Ayrıl</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                          Oyuncu Adın
                        </label>
                        <input
                          type="text"
                          value={playerName}
                          maxLength={16}
                          onChange={(e) => onPlayerNameChange(e.target.value)}
                          placeholder="Örn: Osman"
                          className="w-full px-3 py-2 bg-slate-900 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div>
                        <div className="text-xs font-semibold text-slate-400 mb-1.5">
                          Oda Formatı (1v1 – 5v5)
                        </div>
                        <div className="grid grid-cols-5 gap-1 bg-slate-900 p-1 h-[38px]">
                          {TEAM_SIZE_OPTIONS.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => onChangeTeamSize(sz)}
                              className={`text-xs font-bold font-mono-tabular transition-colors cursor-pointer whitespace-nowrap ${
                                teamSize === sz
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
                              }`}
                            >
                              {sz}v{sz}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Create Private Room or Quick Match */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={onCreateRoom}
                        className="py-3 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xl font-extrabold tracking-wide uppercase cursor-pointer"
                      >
                        {teamSize}v{teamSize} Oda Kur
                      </button>
                      <button
                        type="button"
                        onClick={onQuickMatch}
                        className="py-3 px-4 bg-slate-900 hover:bg-slate-800 border border-emerald-400/50 text-emerald-300 font-display text-xl font-extrabold tracking-wide uppercase cursor-pointer"
                      >
                        Hızlı Eşleşme
                      </button>
                    </div>

                    {/* Join with 5-letter room code */}
                    <div className="pt-3 border-t border-white/10">
                      <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                        Arkadaşının Oda Koduyla Katıl
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={joinCode}
                          maxLength={6}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                          placeholder="Örn: K7M4P"
                          className="flex-1 px-3 py-2 bg-slate-900 border border-white/15 font-mono-tabular text-sm tracking-widest uppercase text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                        />
                        <button
                          type="button"
                          onClick={() => joinCode.trim() && onJoinRoom(joinCode)}
                          className="px-5 py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold uppercase tracking-wide cursor-pointer whitespace-nowrap"
                        >
                          Katıl
                        </button>
                      </div>
                    </div>

                    {lobby.error && (
                      <div className="text-xs text-rose-400 font-medium">{lobby.error}</div>
                    )}

                    <div className="text-xs text-slate-400 leading-relaxed">
                      1v1&apos;den 5v5&apos;e kadar oda kurup davet linkini arkadaşlarınla paylaş.
                      Mavi ve Kırmızı takımlara bölünüp 6 farklı arenada gerçek zamanlı savaşın.
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 3: CHARACTER NAME & APPEARANCE CUSTOMIZATION */}
            {activeTab === 'character' && (
              <div className="space-y-3">
                {/* Identity Row: Live 2D Portrait + Character Name Input + Randomize */}
                <div className="flex items-center gap-3 pb-3 border-b border-white/10">
                  <div className="w-16 h-16 border-2 border-violet-400/80 bg-slate-900 shrink-0">
                    <FighterFacePortrait
                      faceIndex={0}
                      team="blue"
                      alive
                      appearance={appearance}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="character-name-input"
                      className="block text-xs font-semibold text-slate-400 mb-1"
                    >
                      Karakter Adı
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="character-name-input"
                        type="text"
                        value={playerName}
                        maxLength={16}
                        onChange={(e) => onPlayerNameChange(e.target.value)}
                        placeholder="Karakterine isim ver..."
                        className="flex-1 min-w-0 px-3 py-2 bg-slate-900 border border-white/15 text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
                      />
                      <button
                        type="button"
                        onClick={() => onAppearanceChange(randomizeCharacterAppearance())}
                        className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-violet-400/45 text-xs font-bold text-violet-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Shuffle className="w-3.5 h-3.5 text-violet-400" />
                        <span>Rastgele</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Headgear Selector */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-300">Başlık</span>
                    <span className="text-violet-300 font-semibold">
                      {HEADGEAR_OPTIONS[appearance.headgear].label}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {HEADGEAR_LIST.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onAppearanceChange({ ...appearance, headgear: id })}
                        className={`py-1.5 px-1.5 text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap truncate ${
                          appearance.headgear === id
                            ? 'bg-violet-500 border-violet-400 text-slate-950 font-bold'
                            : 'bg-slate-900/80 border-white/10 text-slate-300 hover:text-white hover:border-white/30'
                        }`}
                      >
                        {HEADGEAR_OPTIONS[id].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Face Expression Selector */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-300">Yüz İfadesi</span>
                    <span className="text-violet-300 font-semibold">
                      {FACE_EXPRESSIONS[appearance.expression].label}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {EXPRESSION_LIST.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onAppearanceChange({ ...appearance, expression: id })}
                        className={`py-1.5 px-2 text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          appearance.expression === id
                            ? 'bg-violet-500 border-violet-400 text-slate-950 font-bold'
                            : 'bg-slate-900/80 border-white/10 text-slate-300 hover:text-white hover:border-white/30'
                        }`}
                      >
                        {FACE_EXPRESSIONS[id].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Color Swatch Grid: Skin, Hair, Eyes, Visor Glow */}
                <div className="grid grid-cols-2 gap-3 pt-0.5">
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-slate-400">Ten Rengi</span>
                      <span className="text-slate-300">
                        {SKIN_TONES[appearance.skinTone].label}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {SKIN_TONE_LIST.map((id) => (
                        <button
                          key={id}
                          type="button"
                          title={SKIN_TONES[id].label}
                          aria-label={`Ten rengi: ${SKIN_TONES[id].label}`}
                          onClick={() => onAppearanceChange({ ...appearance, skinTone: id })}
                          className={`h-7 border-2 transition-transform cursor-pointer ${
                            appearance.skinTone === id
                              ? 'border-white scale-105'
                              : 'border-white/15 hover:border-white/50'
                          }`}
                          style={{ backgroundColor: SKIN_TONES[id].hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-slate-400">Saç & Kaş</span>
                      <span className="text-slate-300">
                        {HAIR_COLORS[appearance.hairColor].label}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {HAIR_COLOR_LIST.map((id) => (
                        <button
                          key={id}
                          type="button"
                          title={HAIR_COLORS[id].label}
                          aria-label={`Saç rengi: ${HAIR_COLORS[id].label}`}
                          onClick={() => onAppearanceChange({ ...appearance, hairColor: id })}
                          className={`h-7 border-2 transition-transform cursor-pointer ${
                            appearance.hairColor === id
                              ? 'border-white scale-105'
                              : 'border-white/15 hover:border-white/50'
                          }`}
                          style={{ backgroundColor: HAIR_COLORS[id].hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-slate-400">Göz Rengi</span>
                      <span className="text-slate-300">
                        {EYE_COLORS[appearance.eyeColor].label}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {EYE_COLOR_LIST.map((id) => (
                        <button
                          key={id}
                          type="button"
                          title={EYE_COLORS[id].label}
                          aria-label={`Göz rengi: ${EYE_COLORS[id].label}`}
                          onClick={() => onAppearanceChange({ ...appearance, eyeColor: id })}
                          className={`h-7 border-2 transition-transform cursor-pointer ${
                            appearance.eyeColor === id
                              ? 'border-white scale-105'
                              : 'border-white/15 hover:border-white/50'
                          }`}
                          style={{ backgroundColor: EYE_COLORS[id].hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-slate-400">Vizör Işığı</span>
                      <span className="text-slate-300">
                        {VISOR_GLOWS[appearance.visorGlow].label}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {VISOR_GLOW_LIST.map((id) => (
                        <button
                          key={id}
                          type="button"
                          title={VISOR_GLOWS[id].label}
                          aria-label={`Vizör ışığı: ${VISOR_GLOWS[id].label}`}
                          onClick={() => onAppearanceChange({ ...appearance, visorGlow: id })}
                          className={`h-7 border-2 transition-transform cursor-pointer ${
                            appearance.visorGlow === id
                              ? 'border-white scale-105'
                              : 'border-white/15 hover:border-white/50'
                          }`}
                          style={{ backgroundColor: VISOR_GLOWS[id].hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Armor / Outfit Color */}
                <div className="pt-0.5">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-semibold text-slate-400">Zırh & Kıyafet Rengi</span>
                    <span className="text-violet-300 font-semibold">
                      {OUTFIT_COLORS[appearance.outfitColor].label}
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {OUTFIT_COLOR_LIST.map((id) => {
                      const opt = OUTFIT_COLORS[id];
                      const selected = appearance.outfitColor === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onAppearanceChange({ ...appearance, outfitColor: id })}
                          className={`p-1 border text-center transition-colors cursor-pointer ${
                            selected
                              ? 'bg-slate-800 border-violet-400 text-white'
                              : 'bg-slate-900/80 border-white/10 text-slate-400 hover:border-white/40 hover:text-slate-200'
                          }`}
                        >
                          <div
                            className="w-full h-3.5 mb-1"
                            style={{
                              background:
                                opt.num !== null
                                  ? opt.hex
                                  : 'linear-gradient(135deg, #2563eb 0%, #2563eb 50%, #dc2626 50%, #dc2626 100%)',
                            }}
                          />
                          <div className="text-[10px] font-semibold truncate">{opt.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {/* Equipped Victory Dance Quick Strip */}
                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-400 truncate">
                    Zafer Dansı:{' '}
                    <span className="font-bold text-amber-300">
                      {VICTORY_DANCES[economy.equippedDance].name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={openDanceShop}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-amber-400/40 text-[11px] font-bold text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>Dans Mağazası</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: ARMORY, SKINS & VICTORY DANCES SHOP */}
            {activeTab === 'shop' && (
              <div className="space-y-3.5">
                {/* Shop Category Switcher */}
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="grid grid-cols-2 gap-1 bg-slate-900 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShopSection('gear');
                        onPreviewDance(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        shopSection === 'gear'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Silah & Kaplama
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShopSection('dances');
                        onPreviewDance(previewDance ?? economy.equippedDance);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        shopSection === 'dances'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Music className="w-3.5 h-3.5" />
                      <span>Zafer Dansları</span>
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-400 hidden sm:inline">
                    Raund +120 · Zafer +300 CR
                  </span>
                </div>

                {shopSection === 'gear' ? (
                  <>
                    {/* Unlockable Weapons */}
                    <div className="space-y-1.5 max-h-[185px] overflow-y-auto pr-1">
                      {allShopWeapons.map((id) => {
                        const def = WEAPONS[id];
                        const unlocked = isWeaponUnlocked(economy, id);
                        const price = WEAPON_PRICES[id];
                        const canAfford = economy.credits >= price;
                        return (
                          <div
                            key={id}
                            className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-900/90 border border-white/10"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white flex items-center gap-2">
                                <span>{def.name}</span>
                                <span className="text-[11px] font-normal text-slate-400">
                                  · {def.categoryLabel}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {def.description}
                              </div>
                            </div>
                            {unlocked ? (
                              <span className="text-[11px] font-bold text-emerald-400 whitespace-nowrap shrink-0">
                                Açık
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onBuyWeapon(id)}
                                disabled={!canAfford}
                                className={`px-3 py-1.5 text-xs font-bold font-mono-tabular whitespace-nowrap shrink-0 ${
                                  canAfford
                                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                {price} CR
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Weapon Skins */}
                    <div className="pt-2 border-t border-white/10">
                      <div className="text-xs font-semibold text-slate-300 mb-2">
                        Silah Kaplamaları
                      </div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {SKIN_LIST.map((skinId) => {
                          const skin = WEAPON_SKINS[skinId];
                          const owned = economy.unlockedSkins.includes(skinId);
                          const equipped = economy.equippedSkin === skinId;
                          const canAfford = economy.credits >= skin.price;

                          return (
                            <button
                              key={skinId}
                              type="button"
                              onClick={() => onSelectOrBuySkin(skinId)}
                              disabled={!owned && !canAfford}
                              className={`p-2 border text-center transition-colors ${
                                equipped
                                  ? 'bg-slate-800 border-amber-400 text-white cursor-pointer'
                                  : owned
                                    ? 'bg-slate-900 border-white/15 text-slate-300 hover:border-white/40 cursor-pointer'
                                    : canAfford
                                      ? 'bg-slate-950 border-white/10 text-amber-300 hover:border-amber-400/60 cursor-pointer'
                                      : 'bg-slate-950 border-white/5 text-slate-600 cursor-not-allowed'
                              }`}
                            >
                              <div
                                className="w-full h-3 mb-1.5"
                                style={{ backgroundColor: skin.swatchHex }}
                              />
                              <div className="text-[10px] font-semibold truncate">
                                {skin.name.split(' ')[0]}
                              </div>
                              <div className="text-[10px] font-mono-tabular mt-0.5">
                                {equipped ? 'Seçili' : owned ? 'Kuşan' : `${skin.price}`}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  /* VICTORY DANCES CATALOG WITH LIVE 3D PREVIEW */
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Raund veya maç kazandığında karakterin bu dansı yapar.</span>
                      {previewDance && (
                        <span className="text-amber-300 font-semibold whitespace-nowrap">
                          Önizleme: {VICTORY_DANCES[previewDance].name}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 max-h-[275px] overflow-y-auto pr-1">
                      {VICTORY_DANCE_LIST.map((danceId) => {
                        const dance = VICTORY_DANCES[danceId];
                        const owned = economy.unlockedDances.includes(danceId);
                        const equipped = economy.equippedDance === danceId;
                        const isPreviewing = previewDance === danceId;
                        const canAfford = economy.credits >= dance.price;

                        return (
                          <div
                            key={danceId}
                            className={`flex items-center justify-between gap-2.5 px-3 py-2 border transition-colors ${
                              isPreviewing
                                ? 'bg-slate-900 border-amber-400/70'
                                : 'bg-slate-900/80 border-white/10'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-2.5 h-8 shrink-0"
                                style={{ backgroundColor: dance.accentHex }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white flex items-center gap-2">
                                  <span className="truncate">{dance.name}</span>
                                  {equipped && (
                                    <span className="text-[10px] font-semibold text-emerald-400 whitespace-nowrap">
                                      · Aktif
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {dance.description}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onPreviewDance(danceId)}
                                title="3D Önizle"
                                className={`flex items-center gap-1 px-2.5 py-1.5 border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                  isPreviewing
                                    ? 'bg-slate-800 border-amber-400 text-amber-300'
                                    : 'bg-slate-950 border-white/15 text-slate-300 hover:text-white hover:border-white/35'
                                }`}
                              >
                                <Eye className="w-3 h-3" />
                                <span>İzle</span>
                              </button>

                              {equipped ? (
                                <span className="px-3 py-1.5 bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                                  Seçili
                                </span>
                              ) : owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectOrBuyDance(danceId);
                                    onPreviewDance(danceId);
                                  }}
                                  className="px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  Kuşan
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canAfford}
                                  onClick={() => {
                                    onSelectOrBuyDance(danceId);
                                    onPreviewDance(danceId);
                                  }}
                                  className={`px-3 py-1.5 text-[11px] font-bold font-mono-tabular whitespace-nowrap ${
                                    canAfford
                                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  {dance.price} CR
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom single flat control-hint line */}
      <div className="relative z-10 px-4 sm:px-6 pb-3 sm:pb-4 md:px-10 text-xs text-slate-300/90 tracking-wide truncate">
        {touchEnabled ? (
          <>
            <span>Sol Joystick Hareket</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>Sağ Ekran Sürükle Nişan</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>Ateş Tuşu Sürükleyerek Hedef Takibi</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>Klavye / Fare de Aktif</span>
          </>
        ) : (
          <>
            <span>WASD Hareket</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>Shift / C Kayma</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>Space Zıpla</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>Sol Tık Ateş</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>Sağ Tık Nişan / Parry</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>1–4 Silah</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>R Şarjör</span>
            <span className="mx-2 text-slate-500">·</span>
            <span>Esc Duraklat</span>
          </>
        )}
      </div>
    </div>
  );
};
