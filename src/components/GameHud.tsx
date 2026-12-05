import React from 'react';
import { Coins, Eye, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { VICTORY_DANCES } from '../game/dances';
import { HudSnapshot, TeamRosterMember, WeaponSlot } from '../game/types';
import { getWeaponForSlot, MAPS } from '../game/weapons';
import { FighterFacePortrait } from './FighterFacePortrait';

interface GameHudProps {
  hud: HudSnapshot;
  pingMs: number;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRequestLock: () => void;
  onSelectSlot: (slot: WeaponSlot) => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

interface TeamPortraitCardProps {
  member: TeamRosterMember;
  compact: boolean;
  isLarge: boolean;
}

const TeamPortraitCard: React.FC<TeamPortraitCardProps> = ({ member, compact, isLarge }) => {
  const hpPct = member.alive
    ? Math.max(0, Math.min(100, (member.hp / Math.max(1, member.maxHp)) * 100))
    : 0;
  const isBlue = member.team === 'blue';
  const lowHp = member.alive && member.hp <= 30;
  const midHp = member.alive && member.hp > 30 && member.hp <= 60;

  const hpBarColor = !member.alive
    ? 'bg-slate-700'
    : lowHp
      ? 'bg-rose-500'
      : midHp
        ? 'bg-amber-400'
        : isBlue
          ? 'bg-emerald-400'
          : 'bg-rose-500';

  const frameBorder = !member.alive
    ? 'border-slate-700/80'
    : member.isLocal
      ? 'border-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.3)]'
      : isBlue
        ? 'border-sky-400/75'
        : 'border-rose-500/80';

  const sizeClass = isLarge ? 'w-14 h-14' : compact ? 'w-10 h-10' : 'w-12 h-12';
  const cardWidth = isLarge ? 'w-16' : compact ? 'w-12' : 'w-14';

  return (
    <div className={`flex flex-col items-center ${cardWidth}`}>
      {/* Framed Character Face */}
      <div className={`relative border-2 bg-slate-950 ${frameBorder} ${sizeClass}`}>
        <FighterFacePortrait
          faceIndex={member.faceIndex}
          team={member.team}
          alive={member.alive}
          hitFlash={member.hitFlash}
          appearance={member.appearance}
          className="w-full h-full"
        />
        {member.isLocal && (
          <span className="absolute -top-1.5 -left-1.5 px-1 py-[1px] bg-amber-400 text-slate-950 text-[8px] font-extrabold leading-none tracking-tight">
            SEN
          </span>
        )}
      </div>

      {/* Live Health Bar Directly Under Face */}
      <div className="w-full mt-1 bg-slate-950/95 border border-white/20 p-[1.5px]">
        <div className="w-full h-2 bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-[width] duration-100 ${hpBarColor}`}
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </div>

      {/* Remaining HP Number + Short Name */}
      <div className="w-full flex items-center justify-between gap-0.5 mt-0.5 px-0.5 leading-none">
        <span
          className={`text-[9px] font-bold truncate max-w-[38px] ${
            !member.alive
              ? 'text-slate-500 line-through'
              : member.isLocal
                ? 'text-amber-300'
                : 'text-slate-200'
          }`}
        >
          {member.name}
        </span>
        <span
          className={`font-mono-tabular text-[10px] font-extrabold ${
            !member.alive
              ? 'text-slate-500'
              : lowHp
                ? 'text-rose-400'
                : 'text-white'
          }`}
        >
          {member.alive ? member.hp : 0}
        </span>
      </div>
    </div>
  );
};

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  pingMs,
  touchEnabled,
  onToggleTouch,
  onToggleMute,
  onPause,
  onRequestLock,
  onSelectSlot,
}) => {
  const activeWeapon = getWeaponForSlot(hud.loadout, hud.activeSlot);
  const activeAmmo = hud.ammo[hud.activeSlot];
  const activeMax = hud.maxAmmo[hud.activeSlot];
  const hpPct = Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100));

  const isBlue = hud.playerTeam === 'blue';
  const myTeamLabel =
    hud.teamSize > 1 ? (isBlue ? 'MAVİ TAKIM' : 'KIRMIZI TAKIM') : hud.playerName;
  const oppTeamLabel =
    hud.teamSize > 1 ? (isBlue ? 'KIRMIZI TAKIM' : 'MAVİ TAKIM') : 'RAKİP';

  const myAlive = isBlue ? hud.blueAlive : hud.redAlive;
  const myTotal = isBlue ? hud.blueTotal : hud.redTotal;
  const oppAlive = isBlue ? hud.redAlive : hud.blueAlive;
  const oppTotal = isBlue ? hud.redTotal : hud.blueTotal;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Screen-edge combat feedback vignettes */}
      {hud.damageFlash > 0.01 && (
        <div
          className="absolute inset-0"
          style={{
            opacity: hud.damageFlash * 0.7,
            boxShadow: 'inset 0 0 110px 28px rgba(239, 68, 68, 0.85)',
          }}
        />
      )}
      {hud.healFlash > 0.01 && (
        <div
          className="absolute inset-0"
          style={{
            opacity: hud.healFlash * 0.55,
            boxShadow: 'inset 0 0 90px 20px rgba(16, 185, 129, 0.8)',
          }}
        />
      )}
      {hud.parryFlash > 0.01 && (
        <div
          className="absolute inset-0"
          style={{
            opacity: hud.parryFlash * 0.65,
            boxShadow: 'inset 0 0 100px 22px rgba(250, 204, 21, 0.85)',
          }}
        />
      )}
      {hud.blindFlash > 0.01 && (
        <div
          className="absolute inset-0 bg-white"
          style={{
            opacity: Math.min(0.94, hud.blindFlash),
          }}
        />
      )}

      {/* Full Sniper Scope Overlay */}
      {hud.isScoped && hud.phase === 'playing' && hud.playerAlive && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 0%, transparent 32%, rgba(5,10,20,0.96) 35%, rgba(5,10,20,0.99) 100%)',
            }}
          />
          <div className="relative w-[64vh] h-[64vh] rounded-full border-2 border-slate-300/60">
            <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-slate-100/80" />
            <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-slate-100/80" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-rose-500" />
          </div>
        </div>
      )}

      {/* TOP-LEFT CREDITS & REWARD TOASTS */}
      <div className="absolute top-4 left-5 flex flex-col items-start gap-1.5">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-950/88 border border-amber-400/35 text-amber-300">
          <Coins className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-mono-tabular text-xs font-bold">{hud.credits} CR</span>
        </div>
        {hud.coinToasts.map((t) => (
          <div
            key={t.id}
            className="px-2.5 py-1 bg-slate-950/90 border border-amber-400/50 text-xs font-semibold text-amber-300 font-mono-tabular"
          >
            +{t.amount} CR · {t.reason}
          </div>
        ))}
      </div>

      {/* TOP-CENTER ROBLOX-RIVALS-STYLE TEAM FACE PORTRAITS + SCOREBOARD */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-start gap-2.5 max-w-[calc(100vw-240px)]">
        {/* OUR TEAM CHARACTER FACES + LIVE HP UNDER EACH FACE */}
        <div className="flex items-start gap-1.5 bg-slate-950/88 border border-white/15 px-2 py-1.5">
          {hud.myTeamRoster.map((member) => (
            <TeamPortraitCard
              key={member.id}
              member={member}
              compact={hud.teamSize >= 4}
              isLarge={hud.teamSize === 1}
            />
          ))}
        </div>

        {/* CENTER SCORE & ROUND CLOCK */}
        <div className="flex items-center gap-0 bg-slate-950/90 border border-white/15 shrink-0">
          <div className="flex items-center gap-2.5 px-3 py-2 border-r border-white/10">
            <div className="flex flex-col items-end">
              <span
                className={`text-[10px] font-bold tracking-wide max-w-[82px] truncate ${
                  isBlue ? 'text-sky-400' : 'text-rose-400'
                }`}
              >
                {myTeamLabel}
              </span>
              <div className="flex items-center gap-1 mt-0.5">
                {Array.from({ length: hud.roundsToWin }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-1.5 ${
                      idx < hud.myTeamScore
                        ? isBlue
                          ? 'bg-sky-400'
                          : 'bg-rose-500'
                        : 'bg-slate-700'
                    }`}
                  />
                ))}
              </div>
              {hud.teamSize > 1 && (
                <span className="text-[9px] font-mono-tabular text-slate-400 mt-0.5">
                  {myAlive}/{myTotal} Canlı
                </span>
              )}
            </div>
            <span className="font-display font-extrabold text-3xl leading-none text-white font-mono-tabular">
              {hud.myTeamScore}
            </span>
          </div>

          <div className="px-3 py-1.5 text-center min-w-[92px]">
            <div className="text-[9px] font-semibold text-slate-400 uppercase tracking-wide">
              {hud.teamSize}v{hud.teamSize} · R{hud.roundNumber}
            </div>
            <div
              className={`font-mono-tabular text-lg font-bold leading-tight ${
                hud.roundTimer <= 15 ? 'text-rose-400' : 'text-white'
              }`}
            >
              {formatClock(hud.roundTimer)}
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-3 py-2 border-l border-white/10">
            <span className="font-display font-extrabold text-3xl leading-none text-white font-mono-tabular">
              {hud.enemyTeamScore}
            </span>
            <div className="flex flex-col items-start">
              <span
                className={`text-[10px] font-bold tracking-wide max-w-[82px] truncate ${
                  isBlue ? 'text-rose-400' : 'text-sky-400'
                }`}
              >
                {oppTeamLabel}
              </span>
              <div className="flex items-center gap-1 mt-0.5">
                {Array.from({ length: hud.roundsToWin }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-1.5 ${
                      idx < hud.enemyTeamScore
                        ? isBlue
                          ? 'bg-rose-500'
                          : 'bg-sky-400'
                        : 'bg-slate-700'
                    }`}
                  />
                ))}
              </div>
              {hud.teamSize > 1 && (
                <span className="text-[9px] font-mono-tabular text-slate-400 mt-0.5">
                  {oppAlive}/{oppTotal} Canlı
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ENEMY TEAM CHARACTER FACES + LIVE HP UNDER EACH FACE */}
        <div className="flex items-start gap-1.5 bg-slate-950/88 border border-white/15 px-2 py-1.5">
          {hud.enemyTeamRoster.map((member) => (
            <TeamPortraitCard
              key={member.id}
              member={member}
              compact={hud.teamSize >= 4}
              isLarge={hud.teamSize === 1}
            />
          ))}
        </div>
      </div>

      {/* TOP-RIGHT QUIET CONTROLS */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20 flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
        {hud.mode === 'online' && pingMs > 0 && (
          <div className="px-2.5 py-2 bg-slate-950/80 border border-white/15 text-[11px] font-mono-tabular text-emerald-300">
            {pingMs} ms
          </div>
        )}
        <button
          type="button"
          onClick={onToggleTouch}
          aria-label={touchEnabled ? 'Dokunmatik Kontrolleri Kapat' : 'Dokunmatik Kontrolleri Aç'}
          title={touchEnabled ? 'Dokunmatik: Açık' : 'Dokunmatik: Kapalı'}
          className={`flex items-center gap-1.5 px-2.5 py-2 border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            touchEnabled
              ? 'bg-sky-500/20 border-sky-400/75 text-sky-200 hover:bg-sky-500/30'
              : 'bg-slate-950/80 hover:bg-slate-900 border-white/15 text-slate-300'
          }`}
        >
          <Smartphone className={`w-4 h-4 ${touchEnabled ? 'text-sky-400' : 'text-slate-400'}`} />
          <span className="hidden sm:inline">{touchEnabled ? 'Dokunmatik' : 'Dokunmatik'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={hud.muted ? 'Sesi Aç' : 'Sesi Kapat'}
          className="p-2 bg-slate-950/80 hover:bg-slate-900 border border-white/15 text-slate-200 transition-colors cursor-pointer"
        >
          {hud.muted ? (
            <VolumeX className="w-4 h-4 text-rose-400" />
          ) : (
            <Volume2 className="w-4 h-4 text-sky-400" />
          )}
        </button>
        <button
          type="button"
          onClick={onPause}
          className="px-3 py-2 bg-slate-950/80 hover:bg-slate-900 border border-white/15 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
        >
          {touchEnabled ? 'Duraklat' : 'Esc · Duraklat'}
        </button>
      </div>

      {/* CLICK TO LOCK POINTER HINT (Desktop only) */}
      {!touchEnabled && hud.phase === 'playing' && hud.playerAlive && !hud.pointerLocked && (
        <button
          type="button"
          onClick={onRequestLock}
          className="pointer-events-auto z-20 absolute top-28 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-slate-950/90 border border-sky-400/60 text-xs font-semibold text-sky-200 hover:bg-slate-900 cursor-pointer whitespace-nowrap"
        >
          Fare kilidi için arenaya tıkla (veya sürükleyerek nişan al)
        </button>
      )}

      {/* MULTI-LINE KILL FEED */}
      {hud.killFeed.length > 0 && (
        <div className="absolute top-20 right-5 flex flex-col items-end gap-1">
          {hud.killFeed.map((line, i) => (
            <div
              key={`${line}-${i}`}
              className="px-3 py-1 bg-slate-950/88 border border-white/15 text-xs font-semibold text-amber-300"
            >
              {line}
            </div>
          ))}
        </div>
      )}

      {/* 3D-PROJECTED MULTI-FIGHTER MARKERS (ALLIES + VISIBLE ENEMIES) */}
      {hud.phase === 'playing' &&
        hud.markers.map((m) => {
          const pct = Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100));
          return (
            <div
              key={m.id}
              className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center"
              style={{ left: `${m.x}%`, top: `${m.y}%` }}
            >
              {m.isEnemy && m.telegraph === 'sniper' && (
                <div className="mb-1 px-2 py-0.5 bg-rose-600 text-white text-[10px] font-bold tracking-wider">
                  NİŞAN ALIYOR!
                </div>
              )}
              {m.isEnemy && m.telegraph === 'healing' && (
                <div className="mb-1 px-2 py-0.5 bg-emerald-600 text-white text-[10px] font-bold tracking-wider">
                  İYİLEŞİYOR
                </div>
              )}
              <div
                className={`flex items-center gap-1.5 mb-0.5 text-[11px] font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                  m.isEnemy ? 'text-white' : 'text-sky-300'
                }`}
              >
                <span>{m.name}</span>
                <span className="font-mono-tabular text-slate-300 text-[10px]">
                  {m.distance}m
                </span>
              </div>
              <div className="w-16 h-1.5 bg-slate-950/90 border border-white/25 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    m.isEnemy ? 'bg-rose-500' : 'bg-sky-400'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}

      {/* FLOATING DAMAGE & HEAL POPUPS */}
      {hud.popups.map((p) => (
        <div
          key={p.id}
          className={`absolute -translate-x-1/2 -translate-y-1/2 font-display font-extrabold tracking-wide drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)] ${
            p.heal
              ? 'text-2xl text-emerald-400'
              : p.headshot
                ? 'text-3xl text-amber-300'
                : 'text-2xl text-white'
          }`}
          style={{
            left: `${p.screenX}%`,
            top: `${p.screenY}%`,
            opacity: Math.max(0, 1 - p.age),
            transform: `translate(-50%, -50%) scale(${p.headshot ? 1.15 : 1})`,
          }}
        >
          {p.heal ? `+${p.amount}` : `-${p.amount}`}
          {p.headshot && <span className="ml-1 text-xs align-top text-rose-400">KRİTİK</span>}
        </div>
      ))}

      {/* DYNAMIC CROSSHAIR */}
      {hud.phase === 'playing' && hud.playerAlive && !hud.isScoped && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          {hud.damageFlash > 0.05 && (
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28"
              style={{
                transform: `translate(-50%, -50%) rotate(${hud.damageAngle}rad)`,
                opacity: hud.damageFlash,
              }}
            >
              <div className="w-10 h-1.5 mx-auto bg-rose-500" />
            </div>
          )}

          {hud.isParrying && (
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full border-2 border-amber-300" />
          )}

          <div className="w-1 h-1 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]" />
          <div
            className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]"
            style={{ bottom: `${hud.crosshairSpread}px` }}
          />
          <div
            className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]"
            style={{ top: `${hud.crosshairSpread}px` }}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]"
            style={{ right: `${hud.crosshairSpread}px` }}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]"
            style={{ left: `${hud.crosshairSpread}px` }}
          />

          {hud.hitmarker.active && (
            <svg
              viewBox="0 0 36 36"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9"
              style={{ opacity: Math.max(0, 1 - hud.hitmarker.age) }}
            >
              <g
                stroke={
                  hud.hitmarker.kill
                    ? '#ef4444'
                    : hud.hitmarker.headshot
                      ? '#fbbf24'
                      : '#ffffff'
                }
                strokeWidth={hud.hitmarker.headshot ? '3' : '2.2'}
                strokeLinecap="square"
              >
                <line x1="6" y1="6" x2="13" y2="13" />
                <line x1="30" y1="6" x2="23" y2="13" />
                <line x1="6" y1="30" x2="13" y2="23" />
                <line x1="30" y1="30" x2="23" y2="23" />
              </g>
            </svg>
          )}
        </div>
      )}

      {/* RELOAD PROGRESS */}
      {hud.isReloading && hud.phase === 'playing' && hud.playerAlive && (
        <div className="absolute left-1/2 top-[57%] -translate-x-1/2 flex flex-col items-center">
          <span className="text-[11px] font-semibold text-amber-300 tracking-wide mb-1">
            Şarjör Değiştiriliyor
          </span>
          <div className="w-32 h-1.5 bg-slate-950/90 border border-white/20 overflow-hidden">
            <div
              className="h-full bg-amber-400"
              style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* SPECTATOR BANNER WHEN ELIMINATED EARLY IN TEAM ROUNDS */}
      {hud.phase === 'playing' && !hud.playerAlive && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-3 px-6 py-3 bg-slate-950/92 border border-sky-400/50">
          <Eye className="w-4 h-4 text-sky-400" />
          <div className="text-xs font-semibold text-white">
            ELENDİN ·{' '}
            <span className="text-sky-300">
              {hud.spectatingName ? `İzleniyor: ${hud.spectatingName}` : 'Raund Sonu Bekleniyor'}
            </span>
          </div>
        </div>
      )}

      {/* PLAYER HP CARD — Bottom-left on desktop, compact top-left below credits in touch mode so joystick stays completely unobstructed */}
      {hud.playerAlive &&
        (touchEnabled ? (
          <div className="absolute top-14 left-4 flex items-center gap-2 w-44 bg-slate-950/88 border border-white/15 px-2.5 py-1.5">
            <div
              className={`w-9 h-9 shrink-0 border ${
                isBlue ? 'border-sky-400' : 'border-rose-500'
              }`}
            >
              <FighterFacePortrait
                faceIndex={hud.playerFaceIndex}
                team={hud.playerTeam}
                alive={hud.playerAlive}
                hitFlash={hud.damageFlash > 0.25}
                appearance={hud.playerAppearance}
                className="w-full h-full"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between mb-1">
                <span className="text-[10px] font-bold text-slate-300 truncate max-w-[66px]">
                  {hud.playerName}
                </span>
                <span
                  className={`font-display font-extrabold text-lg leading-none font-mono-tabular ${
                    hud.playerHp <= 30 ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {hud.playerHp}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    hud.playerHp <= 30 ? 'bg-rose-500' : isBlue ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="absolute bottom-5 left-5 flex items-center gap-3 w-76 bg-slate-950/90 border border-white/15 p-3">
            <div
              className={`w-14 h-14 shrink-0 border-2 ${
                isBlue ? 'border-sky-400' : 'border-rose-500'
              }`}
            >
              <FighterFacePortrait
                faceIndex={hud.playerFaceIndex}
                team={hud.playerTeam}
                alive={hud.playerAlive}
                hitFlash={hud.damageFlash > 0.25}
                appearance={hud.playerAppearance}
                className="w-full h-full"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between mb-1">
                <span className="text-xs font-bold text-slate-300 truncate">{hud.playerName}</span>
                <span
                  className={`font-display font-extrabold text-3xl leading-none font-mono-tabular ${
                    hud.playerHp <= 30 ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {hud.playerHp}
                  <span className="text-xs font-normal text-slate-400 ml-0.5">
                    /{hud.playerMaxHp}
                  </span>
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    hud.playerHp <= 30 ? 'bg-rose-500' : isBlue ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>{hud.isSliding ? 'Kayıyor' : 'Kayma (Shift)'}</span>
                <div className="w-24 h-1.5 bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.round(hud.slideCharge * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        ))}

      {/* ACTIVE WEAPON, AMMO & TAPPABLE 4-SLOT STRIP — Bottom-center in touch mode (clear of thumbs), bottom-right on desktop */}
      {hud.playerAlive &&
        (touchEnabled ? (
          <div className="pointer-events-auto z-20 absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
            <div className="bg-slate-950/88 border border-white/15 px-3 py-1 flex items-center gap-3">
              <span className="font-display text-sm font-bold tracking-wide text-white whitespace-nowrap">
                {activeWeapon.name}
              </span>
              {activeWeapon.kind === 'melee' ? (
                <span className="font-display text-sm font-bold text-amber-300">
                  {activeWeapon.rightClickAction === 'parry' ? 'PARRY' : 'DASH'}
                </span>
              ) : (
                <span className="font-mono-tabular text-sm font-extrabold">
                  <span className={activeAmmo === 0 ? 'text-rose-400' : 'text-white'}>
                    {activeAmmo}
                  </span>
                  <span className="text-xs text-slate-400 font-normal">/{activeMax}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {([0, 1, 2, 3] as WeaponSlot[]).map((slot) => {
                const w = getWeaponForSlot(hud.loadout, slot);
                const active = hud.activeSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectSlot(slot);
                    }}
                    className={`touch-none min-h-[44px] px-2.5 sm:px-3 py-1.5 border text-xs flex items-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'bg-slate-900 border-sky-400 text-white font-bold'
                        : 'bg-slate-950/82 border-white/15 text-slate-300 active:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono-tabular text-[11px] text-sky-400">{slot + 1}</span>
                    <span className="whitespace-nowrap text-[11px] sm:text-xs">{w.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="absolute bottom-5 right-5 flex flex-col items-end gap-2">
            <div className="bg-slate-950/88 border border-white/15 px-4 py-3 min-w-[230px]">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-semibold text-slate-400">
                    {activeWeapon.categoryLabel}
                  </div>
                  <div className="font-display text-2xl font-bold tracking-wide text-white leading-tight">
                    {activeWeapon.name}
                  </div>
                </div>
                <div className="text-right">
                  {activeWeapon.kind === 'melee' ? (
                    <div className="font-display text-xl font-bold text-amber-300">
                      {activeWeapon.rightClickAction === 'parry' ? 'PARRY' : 'DASH'}
                    </div>
                  ) : (
                    <div className="font-mono-tabular flex items-baseline gap-1">
                      <span
                        className={`font-display text-4xl font-extrabold leading-none ${
                          activeAmmo === 0 ? 'text-rose-400' : 'text-white'
                        }`}
                      >
                        {activeAmmo}
                      </span>
                      <span className="text-sm text-slate-400">/ {activeMax}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1">
              {([0, 1, 2, 3] as WeaponSlot[]).map((slot) => {
                const w = getWeaponForSlot(hud.loadout, slot);
                const active = hud.activeSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onSelectSlot(slot)}
                    className={`px-2.5 py-1.5 border text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-slate-900 border-sky-400 text-white font-bold'
                        : 'bg-slate-950/80 border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <span className="font-mono-tabular text-[11px] text-sky-400">{slot + 1}</span>
                    <span className="whitespace-nowrap">{w.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

      {/* ROUND COUNTDOWN */}
      {hud.phase === 'countdown' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="bg-slate-950/88 border border-white/20 px-10 py-6 text-center">
            <div className="text-xs font-semibold tracking-widest text-sky-400 uppercase">
              {MAPS[hud.mapId].name} · {hud.teamSize}v{hud.teamSize} · Raund {hud.roundNumber}
            </div>
            <div className="font-display font-extrabold text-7xl text-white font-mono-tabular leading-none mt-1">
              {Math.max(1, hud.countdownTimer)}
            </div>
            <div className="mt-2 text-xs text-slate-300">
              {myTeamLabel} vs {oppTeamLabel}
            </div>
          </div>
        </div>
      )}

      {/* ROUND RESULT BANNER (positioned cleanly at bottom when dancing so 3D celebration stays center-stage) */}
      {hud.phase === 'roundEnd' && (
        <div
          className={`absolute inset-x-0 flex flex-col items-center ${
            hud.roundBanner.winner === 'player'
              ? 'bottom-8'
              : 'inset-0 justify-center'
          }`}
        >
          <div className="bg-slate-950/90 border border-white/20 px-10 py-5 text-center">
            <div
              className={`font-display font-extrabold text-5xl tracking-wider uppercase ${
                hud.roundBanner.winner === 'player'
                  ? 'text-sky-400'
                  : hud.roundBanner.winner === 'enemy'
                    ? 'text-rose-400'
                    : 'text-amber-300'
              }`}
            >
              {hud.roundBanner.winner === 'player'
                ? 'Raund Kazanıldı'
                : hud.roundBanner.winner === 'enemy'
                  ? 'Raund Kaybedildi'
                  : 'Berabere'}
            </div>
            <div className="mt-1.5 text-sm text-slate-200">{hud.roundBanner.reason}</div>
            {hud.roundBanner.winner === 'player' && (
              <div className="mt-1.5 text-xs font-semibold text-amber-300">
                Zafer Dansı · {VICTORY_DANCES[hud.equippedDance].name}
              </div>
            )}
            <div className="mt-3 font-mono-tabular text-lg font-bold text-slate-300">
              {myTeamLabel} {hud.myTeamScore} — {hud.enemyTeamScore} {oppTeamLabel}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
