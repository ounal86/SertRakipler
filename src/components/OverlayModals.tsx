import React from 'react';
import { Coins, Home, Lock, Play, RotateCcw, Trophy } from 'lucide-react';
import { VICTORY_DANCES } from '../game/dances';
import { isWeaponUnlocked } from '../game/economy';
import { EconomyState, HudSnapshot, Loadout, WeaponId } from '../game/types';
import {
  MELEE_OPTIONS,
  PRIMARY_OPTIONS,
  SECONDARY_OPTIONS,
  UTILITY_OPTIONS,
  WEAPONS,
} from '../game/weapons';

interface OverlayModalsProps {
  hud: HudSnapshot;
  economy: EconomyState;
  isOnlineHost: boolean;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onChangeLoadout: (loadout: Loadout) => void;
}

export const OverlayModals: React.FC<OverlayModalsProps> = ({
  hud,
  economy,
  isOnlineHost,
  onResume,
  onRestart,
  onReturnTitle,
  onChangeLoadout,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'matchEnd') return null;

  const accuracy =
    hud.stats.shotsFired > 0
      ? Math.round((hud.stats.shotsHit / hud.stats.shotsFired) * 100)
      : 0;

  const isBlue = hud.playerTeam === 'blue';
  const myTeamLabel =
    hud.teamSize > 1 ? (isBlue ? 'Mavi Takım' : 'Kırmızı Takım') : hud.playerName;
  const oppTeamLabel =
    hud.teamSize > 1 ? (isBlue ? 'Kırmızı Takım' : 'Mavi Takım') : 'Rakip';

  const renderQuickWeaponBtn = (
    id: WeaponId,
    selected: boolean,
    borderColor: string,
    onSelect: () => void,
  ) => {
    const unlocked = isWeaponUnlocked(economy, id);
    return (
      <button
        key={id}
        type="button"
        disabled={!unlocked}
        onClick={onSelect}
        className={`px-2.5 py-2 text-xs font-semibold border truncate flex items-center justify-between gap-1 ${
          selected
            ? `bg-slate-800 ${borderColor} text-white cursor-pointer`
            : unlocked
              ? 'bg-slate-900 border-white/10 text-slate-400 hover:text-white cursor-pointer'
              : 'bg-slate-950 border-white/5 text-slate-600 cursor-not-allowed'
        }`}
      >
        <span className="truncate">{WEAPONS[id].name}</span>
        {!unlocked && <Lock className="w-3 h-3 shrink-0" />}
      </button>
    );
  };

  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4">
        <div className="w-full max-w-lg bg-slate-950 border border-white/15 p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">
                {hud.mode === 'online' ? 'Online Maç Menüsü' : 'Oyun Duraklatıldı'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {hud.teamSize}v{hud.teamSize} · Raund {hud.roundNumber} · {myTeamLabel}{' '}
                {hud.myTeamScore} - {hud.enemyTeamScore} {oppTeamLabel}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-amber-300 font-mono-tabular text-xs font-bold">
              <Coins className="w-4 h-4 text-amber-400" />
              <span>{economy.credits} CR</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">
              Açık Silahları Hemen Değiştir
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {PRIMARY_OPTIONS.map((id) =>
                renderQuickWeaponBtn(id, hud.loadout.primary === id, 'border-sky-400', () =>
                  onChangeLoadout({ ...hud.loadout, primary: id }),
                ),
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {SECONDARY_OPTIONS.map((id) =>
                renderQuickWeaponBtn(id, hud.loadout.secondary === id, 'border-amber-400', () =>
                  onChangeLoadout({ ...hud.loadout, secondary: id }),
                ),
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {MELEE_OPTIONS.map((id) =>
                renderQuickWeaponBtn(id, hud.loadout.melee === id, 'border-rose-400', () =>
                  onChangeLoadout({ ...hud.loadout, melee: id }),
                ),
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {UTILITY_OPTIONS.map((id) =>
                renderQuickWeaponBtn(id, hud.loadout.utility === id, 'border-emerald-400', () =>
                  onChangeLoadout({ ...hud.loadout, utility: id }),
                ),
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={onResume}
              className="w-full flex items-center justify-center gap-2 py-3 px-5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-xl font-extrabold tracking-wide uppercase cursor-pointer"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>Maça Devam Et</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              {hud.mode === 'solo' && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Maçı Sıfırla</span>
                </button>
              )}
              <button
                type="button"
                onClick={onReturnTitle}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer ${
                  hud.mode === 'online' ? 'col-span-2' : ''
                }`}
              >
                <Home className="w-4 h-4" />
                <span>{hud.mode === 'online' ? 'Odadan Ayrıl' : 'Ana Menü & Mağaza'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const playerWon = hud.myTeamScore >= hud.roundsToWin;
  const canRematch = hud.mode === 'solo' || isOnlineHost;

  return (
    <div
      className={`fixed inset-0 z-30 flex items-center p-4 ${
        playerWon
          ? 'justify-center md:justify-start md:pl-12 bg-slate-950/35'
          : 'justify-center bg-slate-950/82'
      }`}
    >
      <div className="w-full max-w-lg bg-slate-950/94 border border-white/20 p-7 text-center space-y-6">
        <div>
          <div className="inline-flex items-center justify-center w-12 h-12 bg-slate-900 border border-white/15 mb-3">
            <Trophy className={`w-6 h-6 ${playerWon ? 'text-amber-400' : 'text-rose-400'}`} />
          </div>
          <h2
            className={`font-display text-5xl font-extrabold tracking-wider uppercase ${
              playerWon ? 'text-sky-400' : 'text-rose-400'
            }`}
          >
            {playerWon ? 'Zafer!' : 'Mağlubiyet'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {myTeamLabel}{' '}
            <span className="font-mono-tabular font-bold text-white">
              {hud.myTeamScore} - {hud.enemyTeamScore}
            </span>{' '}
            {oppTeamLabel}
          </p>
          {playerWon && (
            <p className="text-xs font-semibold text-amber-300 mt-1.5">
              Zafer Dansı · {VICTORY_DANCES[hud.equippedDance].name}
            </p>
          )}
        </div>

        {/* 4-column match stats + credits earned */}
        <div className="grid grid-cols-4 border-y border-white/10 py-4 gap-2">
          <div>
            <div className="text-[11px] text-slate-400">Kazanılan</div>
            <div className="font-mono-tabular font-display text-2xl font-bold text-amber-300 mt-0.5">
              +{hud.stats.creditsEarned}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Eleme</div>
            <div className="font-mono-tabular font-display text-2xl font-bold text-white mt-0.5">
              {hud.stats.kills}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Kafa Vuruşu</div>
            <div className="font-mono-tabular font-display text-2xl font-bold text-sky-400 mt-0.5">
              {hud.stats.headshots}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">İsabet</div>
            <div className="font-mono-tabular font-display text-2xl font-bold text-emerald-400 mt-0.5">
              %{accuracy}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            disabled={!canRematch}
            className={`flex-1 flex items-center justify-center gap-2 py-3.5 px-5 font-display text-2xl font-extrabold tracking-wide uppercase ${
              canRematch
                ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-5 h-5" />
            <span>
              {hud.mode === 'online'
                ? isOnlineHost
                  ? 'Rövanş Başlat'
                  : 'Kurucu Bekleniyor'
                : 'Tekrar Oyna'}
            </span>
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="flex items-center justify-center gap-2 py-3.5 px-5 bg-slate-900 hover:bg-slate-800 border border-white/15 text-sm font-semibold text-slate-200 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Ana Menü & Mağaza</span>
          </button>
        </div>
      </div>
    </div>
  );
};
