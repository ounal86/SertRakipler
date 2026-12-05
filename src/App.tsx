/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MapVoteOverlay } from './components/MapVoteOverlay';
import { OverlayModals } from './components/OverlayModals';
import { TitleScreen, TitleTab } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  loadCharacterAppearance,
  saveCharacterAppearance,
} from './game/character';
import {
  addCredits,
  loadEconomy,
  purchaseOrEquipDance,
  purchaseOrEquipSkin,
  purchaseWeapon,
} from './game/economy';
import { RivalsGameEngine } from './game/engine';
import { RivalsNetClient } from './game/netClient';
import {
  CharacterAppearance,
  DifficultyId,
  EconomyState,
  HudSnapshot,
  Loadout,
  MapId,
  OnlineLobbyState,
  SkinId,
  TeamId,
  TeamSize,
  VictoryDanceId,
  WeaponId,
  WeaponSlot,
} from './game/types';
import { DEFAULT_LOADOUT, WEAPONS } from './game/weapons';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'solo',
  teamSize: 1,
  playerTeam: 'blue',
  playerName: 'SEN',
  playerFaceIndex: 0,
  playerAppearance: { ...DEFAULT_CHARACTER_APPEARANCE },
  playerAlive: true,
  spectatingName: '',
  playerHp: 100,
  playerMaxHp: 100,
  blueAlive: 1,
  blueTotal: 1,
  redAlive: 1,
  redTotal: 1,
  myTeamRoster: [],
  enemyTeamRoster: [],
  markers: [],
  myTeamScore: 0,
  enemyTeamScore: 0,
  roundsToWin: 5,
  roundNumber: 1,
  roundTimer: 90,
  countdownTimer: 3,
  roundBanner: { winner: null, reason: '' },
  activeSlot: 0,
  loadout: { ...DEFAULT_LOADOUT },
  ammo: [28, 6, 1, 2],
  maxAmmo: [28, 6, 1, 2],
  isReloading: false,
  reloadProgress: 0,
  isAds: false,
  isScoped: false,
  isSliding: false,
  isParrying: false,
  slideCharge: 1,
  dashCooldown: 1,
  crosshairSpread: 12,
  hitmarker: { active: false, headshot: false, kill: false, age: 1 },
  damageFlash: 0,
  damageAngle: 0,
  healFlash: 0,
  parryFlash: 0,
  blindFlash: 0,
  popups: [],
  pointerLocked: false,
  killFeed: [],
  stats: {
    shotsFired: 0,
    shotsHit: 0,
    headshots: 0,
    kills: 0,
    totalDamage: 0,
    bestStreak: 0,
    currentStreak: 0,
    parries: 0,
    creditsEarned: 0,
  },
  mapId: 'arena',
  mapVote: {
    active: false,
    options: [],
    votes: {},
    myVote: null,
    timeLeft: 0,
    winnerMapId: null,
    totalVoters: 0,
  },
  difficulty: 'pro',
  muted: false,
  credits: 450,
  equippedDance: 'salute',
  coinToasts: [],
};

const INITIAL_LOBBY: OnlineLobbyState = {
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

const TOUCH_PREF_KEY = 'rivals_touch_controls';

function detectInitialTouchEnabled(): boolean {
  try {
    const saved = window.localStorage.getItem(TOUCH_PREF_KEY);
    if (saved === 'on') return true;
    if (saved === 'off') return false;
  } catch {
    // ignore
  }
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  );
}

function readInitialRoomCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').trim().toUpperCase().slice(0, 6);
  } catch {
    return '';
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RivalsGameEngine | null>(null);
  const netRef = useRef<RivalsNetClient | null>(null);
  const lobbyRef = useRef<OnlineLobbyState>(INITIAL_LOBBY);

  const initialRoom = readInitialRoomCode();
  const [titleTab, setTitleTab] = useState<TitleTab>(initialRoom ? 'online' : 'solo');
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return window.localStorage.getItem('rivals_player_name') || 'Oyuncu';
    } catch {
      return 'Oyuncu';
    }
  });
  const [appearance, setAppearance] = useState<CharacterAppearance>(() =>
    loadCharacterAppearance(),
  );
  const playerNameRef = useRef(playerName);
  const appearanceRef = useRef(appearance);
  playerNameRef.current = playerName;
  appearanceRef.current = appearance;

  const [teamSize, setTeamSize] = useState<TeamSize>(1);
  const [economy, setEconomy] = useState<EconomyState>(() => loadEconomy());
  const [previewDance, setPreviewDance] = useState<VictoryDanceId | null>(null);
  const [lobby, setLobby] = useState<OnlineLobbyState>(INITIAL_LOBBY);
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const eco = loadEconomy();
    return {
      ...INITIAL_HUD,
      playerName: (() => {
        try {
          return window.localStorage.getItem('rivals_player_name') || 'Oyuncu';
        } catch {
          return 'Oyuncu';
        }
      })(),
      playerAppearance: loadCharacterAppearance(),
      credits: eco.credits,
      equippedDance: eco.equippedDance,
    };
  });
  const [webglError, setWebglError] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => detectInitialTouchEnabled());
  const touchEnabledRef = useRef(touchEnabled);
  touchEnabledRef.current = touchEnabled;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const net = new RivalsNetClient({
      onLobbyChange: (nextLobby) => {
        lobbyRef.current = nextLobby;
        setLobby(nextLobby);
        engineRef.current?.setOnlineHost(nextLobby.isHost);
        if (nextLobby.status === 'lobby') {
          engineRef.current?.loadArena(nextLobby.mapId);
          setTeamSize(nextLobby.teamSize);
        }
      },
      onMapVoteStart: (pkt) => {
        const cur = lobbyRef.current;
        engineRef.current?.onOnlineMapVoteStart(
          pkt,
          cur.playerId,
          cur.playerTeam,
          cur.playerName || 'SEN',
          cur.teamSize,
        );
      },
      onMapVoteUpdate: (pkt) => {
        engineRef.current?.onOnlineMapVoteUpdate(pkt);
      },
      onMapVoteResult: (pkt) => {
        engineRef.current?.onOnlineMapVoteResult(pkt);
      },
      onRoundStart: (pkt) => {
        const cur = lobbyRef.current;
        engineRef.current?.onOnlineRoundStart(
          pkt,
          cur.playerId,
          cur.playerTeam,
          cur.playerName || 'SEN',
          cur.isHost,
        );
      },
      onMatchGo: (roundTimer) => {
        engineRef.current?.onOnlineMatchGo(roundTimer);
      },
      onMatchTimer: (roundTimer) => {
        engineRef.current?.onOnlineMatchTimer(roundTimer);
      },
      onRoundEnd: (pkt) => {
        engineRef.current?.onOnlineRoundEnd(pkt);
      },
      onPeerState: (pkt) => {
        engineRef.current?.onOnlinePeerState(pkt);
      },
      onPeerShoot: (pkt) => {
        engineRef.current?.onOnlinePeerShoot(pkt);
      },
      onPeerGrenade: (pkt) => {
        engineRef.current?.onOnlinePeerGrenade(pkt);
      },
      onCombatDamage: (pkt) => {
        engineRef.current?.onOnlineCombatDamage(pkt);
      },
      onCombatParry: (pkt) => {
        engineRef.current?.onOnlineCombatParry(pkt);
      },
      onCombatHeal: (pkt) => {
        engineRef.current?.onOnlineCombatHeal(pkt);
      },
      onPlayerLeft: (pkt) => {
        engineRef.current?.onOnlinePlayerLeft(pkt);
        if (pkt.returnedToLobby) {
          setTitleTab('online');
        }
      },
    });
    netRef.current = net;

    try {
      const initialEco = loadEconomy();
      const engine = new RivalsGameEngine(container, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onRewardCredits: (amount) => {
          setEconomy((prev) => addCredits(prev, amount));
        },
        onSendNet: (payload) => {
          netRef.current?.send(payload);
        },
        onContextLost: () => setWebglError(true),
      });
      engine.setCredits(initialEco.credits);
      engine.applySkin(initialEco.equippedSkin);
      engine.setEquippedDance(initialEco.equippedDance);
      engine.setPlayerName(playerNameRef.current);
      engine.setPlayerAppearance(appearanceRef.current);
      engine.setTouchMode(touchEnabledRef.current);
      engineRef.current = engine;

      return () => {
        engine.dispose();
        engineRef.current = null;
        net.dispose();
        netRef.current = null;
      };
    } catch {
      setWebglError(true);
      net.dispose();
      netRef.current = null;
      return undefined;
    }
  }, []);

  useEffect(() => {
    engineRef.current?.setCharacterShowcaseFocus(titleTab === 'character');
  }, [titleTab]);

  useEffect(() => {
    engineRef.current?.setTouchMode(touchEnabled);
  }, [touchEnabled]);

  useEffect(() => {
    const onFirstTouch = () => {
      try {
        if (window.localStorage.getItem(TOUCH_PREF_KEY) === 'off') return;
      } catch {
        // ignore
      }
      setTouchEnabled(true);
    };
    window.addEventListener('touchstart', onFirstTouch, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  const handlePlayerNameChange = useCallback((name: string) => {
    setPlayerName(name);
    playerNameRef.current = name;
    try {
      window.localStorage.setItem('rivals_player_name', name);
    } catch {
      // ignore
    }
    const clean = name.trim() || 'Oyuncu';
    engineRef.current?.setPlayerName(clean);
    netRef.current?.updateProfile(clean, appearanceRef.current);
  }, []);

  const handleAppearanceChange = useCallback((next: CharacterAppearance) => {
    setAppearance(next);
    appearanceRef.current = next;
    saveCharacterAppearance(next);
    engineRef.current?.setPlayerAppearance(next);
    netRef.current?.updateProfile(playerNameRef.current.trim() || 'Oyuncu', next);
  }, []);

  const handleLoadoutChange = useCallback((next: Loadout) => {
    engineRef.current?.setLoadout(next);
  }, []);

  const handleMapChange = useCallback((id: MapId) => {
    engineRef.current?.loadArena(id);
    if (lobbyRef.current.status === 'lobby' && lobbyRef.current.isHost) {
      netRef.current?.setMap(id);
    }
  }, []);

  const handleDifficultyChange = useCallback((id: DifficultyId) => {
    engineRef.current?.setDifficulty(id);
  }, []);

  const handleTeamSizeChange = useCallback((size: TeamSize) => {
    setTeamSize(size);
    engineRef.current?.setTeamSize(size);
    if (lobbyRef.current.status === 'lobby' && lobbyRef.current.isHost) {
      netRef.current?.setTeamSize(size);
    }
  }, []);

  const handleBuyWeapon = useCallback((id: WeaponId) => {
    setEconomy((prev) => {
      const next = purchaseWeapon(prev, id);
      if (!next) return prev;
      engineRef.current?.setCredits(next.credits);
      engineRef.current?.playPurchaseSound();

      const slot = WEAPONS[id].slot;
      setHud((curHud) => {
        const nextLoadout = { ...curHud.loadout };
        if (slot === 0) nextLoadout.primary = id as Loadout['primary'];
        else if (slot === 1) nextLoadout.secondary = id as Loadout['secondary'];
        else if (slot === 2) nextLoadout.melee = id as Loadout['melee'];
        else nextLoadout.utility = id as Loadout['utility'];
        engineRef.current?.setLoadout(nextLoadout);
        return curHud;
      });
      return next;
    });
  }, []);

  const handleSelectOrBuySkin = useCallback((skinId: SkinId) => {
    setEconomy((prev) => {
      const next = purchaseOrEquipSkin(prev, skinId);
      if (!next) return prev;
      engineRef.current?.setCredits(next.credits);
      engineRef.current?.applySkin(next.equippedSkin);
      engineRef.current?.playPurchaseSound();
      return next;
    });
  }, []);

  const handleSelectOrBuyDance = useCallback((danceId: VictoryDanceId) => {
    setEconomy((prev) => {
      const next = purchaseOrEquipDance(prev, danceId);
      if (!next) return prev;
      engineRef.current?.setCredits(next.credits);
      engineRef.current?.setEquippedDance(next.equippedDance);
      engineRef.current?.playPurchaseSound();
      return next;
    });
  }, []);

  const handlePreviewDance = useCallback((danceId: VictoryDanceId | null) => {
    setPreviewDance(danceId);
    engineRef.current?.setDancePreview(danceId);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleStartSolo = useCallback(() => {
    setPreviewDance(null);
    engineRef.current?.setDancePreview(null);
    engineRef.current?.startSoloMatch(playerName.trim() || 'SEN', teamSize);
  }, [playerName, teamSize]);

  const handleCreateRoom = useCallback(() => {
    netRef.current?.createRoom(
      playerName.trim() || 'Oyuncu',
      hud.mapId,
      teamSize,
      false,
      appearance,
    );
  }, [playerName, hud.mapId, teamSize, appearance]);

  const handleJoinRoom = useCallback(
    (code: string) => {
      netRef.current?.joinRoom(code, playerName.trim() || 'Oyuncu', appearance);
    },
    [playerName, appearance],
  );

  const handleQuickMatch = useCallback(() => {
    netRef.current?.quickMatch(playerName.trim() || 'Oyuncu', hud.mapId, teamSize, appearance);
  }, [playerName, hud.mapId, teamSize, appearance]);

  const handleSwitchTeam = useCallback(() => {
    netRef.current?.switchTeam();
  }, []);

  const handleAddBot = useCallback((team: TeamId) => {
    netRef.current?.addBot(team);
  }, []);

  const handleRemoveBot = useCallback((botId: string) => {
    netRef.current?.removeBot(botId);
  }, []);

  const handleFillBots = useCallback(() => {
    netRef.current?.fillBots();
  }, []);

  const handleClearBots = useCallback(() => {
    netRef.current?.clearBots();
  }, []);

  const handleLeaveRoom = useCallback(() => {
    netRef.current?.leaveRoom();
  }, []);

  const handleStartOnlineMatch = useCallback(() => {
    netRef.current?.startMatch();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleRestart = useCallback(() => {
    if (hud.mode === 'online') {
      netRef.current?.startMatch();
    } else {
      engineRef.current?.startSoloMatch(playerName.trim() || 'SEN', teamSize);
    }
  }, [hud.mode, playerName, teamSize]);

  const handleReturnTitle = useCallback(() => {
    if (hud.mode === 'online') {
      netRef.current?.leaveRoom();
    }
    setPreviewDance(null);
    engineRef.current?.setDancePreview(null);
    engineRef.current?.returnToTitle();
  }, [hud.mode]);

  const handleRequestLock = useCallback(() => {
    engineRef.current?.requestPointerLockSafe();
  }, []);

  const handleToggleTouch = useCallback(() => {
    setTouchEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(TOUCH_PREF_KEY, next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleSelectSlot = useCallback((slot: WeaponSlot) => {
    engineRef.current?.selectSlot(slot);
  }, []);

  const handleTouchMove = useCallback((x: number, y: number) => {
    engineRef.current?.setTouchMove(x, y);
  }, []);

  const handleTouchLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.addTouchLookDelta(dx, dy);
  }, []);

  const handleTouchFireChange = useCallback((pressed: boolean) => {
    engineRef.current?.setTouchFire(pressed);
  }, []);

  const handleTouchSecondary = useCallback(() => {
    engineRef.current?.triggerTouchSecondary();
  }, []);

  const handleTouchJump = useCallback(() => {
    engineRef.current?.triggerTouchJump();
  }, []);

  const handleTouchSlide = useCallback(() => {
    engineRef.current?.triggerTouchSlide();
  }, []);

  const handleTouchReload = useCallback(() => {
    engineRef.current?.triggerTouchReload();
  }, []);

  const handleVoteMap = useCallback((id: MapId) => {
    engineRef.current?.castPlayerMapVote(id);
  }, []);

  const handleSkipSoloVote = useCallback(() => {
    engineRef.current?.skipSoloMapVote();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-center">
          <div className="max-w-md border border-white/15 bg-slate-900 p-6">
            <h1 className="font-display text-3xl font-bold text-white">3D Görüntü Başlatılamadı</h1>
            <p className="mt-2 text-sm text-slate-300">
              Tarayıcı WebGL bağlamı kesintiye uğradı. Sayfayı yenileyerek tekrar deneyebilirsin.
            </p>
          </div>
        </div>
      )}

      {!webglError && hud.phase === 'title' && (
        <TitleScreen
          activeTab={titleTab}
          onTabChange={setTitleTab}
          loadout={hud.loadout}
          mapId={hud.mapId}
          difficulty={hud.difficulty}
          teamSize={teamSize}
          muted={hud.muted}
          economy={economy}
          playerName={playerName}
          appearance={appearance}
          initialRoomCode={initialRoom}
          lobby={lobby}
          onPlayerNameChange={handlePlayerNameChange}
          onAppearanceChange={handleAppearanceChange}
          onChangeLoadout={handleLoadoutChange}
          onChangeMap={handleMapChange}
          onChangeDifficulty={handleDifficultyChange}
          onChangeTeamSize={handleTeamSizeChange}
          onBuyWeapon={handleBuyWeapon}
          onSelectOrBuySkin={handleSelectOrBuySkin}
          onSelectOrBuyDance={handleSelectOrBuyDance}
          previewDance={previewDance}
          onPreviewDance={handlePreviewDance}
          touchEnabled={touchEnabled}
          onToggleTouch={handleToggleTouch}
          onToggleMute={handleToggleMute}
          onStartSolo={handleStartSolo}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onQuickMatch={handleQuickMatch}
          onSwitchTeam={handleSwitchTeam}
          onAddBot={handleAddBot}
          onRemoveBot={handleRemoveBot}
          onFillBots={handleFillBots}
          onClearBots={handleClearBots}
          onLeaveRoom={handleLeaveRoom}
          onStartOnlineMatch={handleStartOnlineMatch}
        />
      )}

      {!webglError && hud.phase === 'mapVote' && (
        <MapVoteOverlay
          hud={hud}
          onVoteMap={handleVoteMap}
          onSkipSoloVote={handleSkipSoloVote}
        />
      )}

      {!webglError && hud.phase !== 'title' && hud.phase !== 'mapVote' && (
        <GameHud
          hud={hud}
          pingMs={lobby.pingMs}
          touchEnabled={touchEnabled}
          onToggleTouch={handleToggleTouch}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRequestLock={handleRequestLock}
          onSelectSlot={handleSelectSlot}
        />
      )}

      {!webglError &&
        touchEnabled &&
        (hud.phase === 'playing' || hud.phase === 'countdown') &&
        hud.playerAlive && (
          <TouchControls
            hud={hud}
            onMove={handleTouchMove}
            onLookDelta={handleTouchLookDelta}
            onFireChange={handleTouchFireChange}
            onSecondaryAction={handleTouchSecondary}
            onJump={handleTouchJump}
            onSlide={handleTouchSlide}
            onReload={handleTouchReload}
          />
        )}

      {!webglError && (
        <OverlayModals
          hud={hud}
          economy={economy}
          isOnlineHost={lobby.isHost}
          onResume={handleResume}
          onRestart={handleRestart}
          onReturnTitle={handleReturnTitle}
          onChangeLoadout={handleLoadoutChange}
        />
      )}
    </main>
  );
}
