import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Crosshair,
  Flame,
  RotateCw,
  Shield,
  Wind,
  Zap,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';
import { getWeaponForSlot } from '../game/weapons';

interface TouchControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFireChange: (pressed: boolean) => void;
  onSecondaryAction: () => void;
  onJump: () => void;
  onSlide: () => void;
  onReload: () => void;
}

const JOYSTICK_MAX_RADIUS = 46;
const JOYSTICK_DEADZONE = 0.08;

export const TouchControls: React.FC<TouchControlsProps> = ({
  hud,
  onMove,
  onLookDelta,
  onFireChange,
  onSecondaryAction,
  onJump,
  onSlide,
  onReload,
}) => {
  const activeWeapon = getWeaponForSlot(hud.loadout, hud.activeSlot);
  const activeAmmo = hud.ammo[hud.activeSlot];
  const activeMax = hud.maxAmmo[hud.activeSlot];

  // Virtual joystick visual knob state (px offset from center)
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const [firing, setFiring] = useState(false);

  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });

  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const firePointerId = useRef<number | null>(null);
  const fireLast = useRef({ x: 0, y: 0 });

  // Always release movement/fire if component unmounts (e.g. round end, death, pause)
  useEffect(() => {
    return () => {
      onMove(0, 0);
      onFireChange(false);
    };
  }, [onMove, onFireChange]);

  const updateJoystickFromPoint = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, JOYSTICK_MAX_RADIUS);
    const angle = Math.atan2(dy, dx);
    const visualX = dist > 0.001 ? Math.cos(angle) * clampedDist : 0;
    const visualY = dist > 0.001 ? Math.sin(angle) * clampedDist : 0;

    setKnob({ x: visualX, y: visualY, active: true });

    const norm = clampedDist / JOYSTICK_MAX_RADIUS;
    if (norm < JOYSTICK_DEADZONE) {
      onMove(0, 0);
      return;
    }
    const scaled = (norm - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE);
    const moveX = Math.cos(angle) * scaled;
    // Screen Y down is backward (-1), up is forward (+1)
    const moveY = -Math.sin(angle) * scaled;
    onMove(moveX, moveY);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    joyCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    joyPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    updateJoystickFromPoint(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromPoint(e.clientX, e.clientY);
  };

  const releaseJoystick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    joyPointerId.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setKnob({ x: 0, y: 0, active: false });
    onMove(0, 0);
  };

  // Right-side open look surface (drag to aim camera)
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    e.preventDefault();
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    if (dx !== 0 || dy !== 0) {
      onLookDelta(dx, dy);
    }
  };

  const releaseLook = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    e.preventDefault();
    lookPointerId.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Fire button ALSO supports drag-to-aim while held (top mobile FPS ergonomics)
  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    firePointerId.current = e.pointerId;
    fireLast.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setFiring(true);
    onFireChange(true);
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const dx = e.clientX - fireLast.current.x;
    const dy = e.clientY - fireLast.current.y;
    fireLast.current = { x: e.clientX, y: e.clientY };
    if (dx !== 0 || dy !== 0) {
      onLookDelta(dx, dy);
    }
  };

  const releaseFire = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    firePointerId.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setFiring(false);
    onFireChange(false);
  };

  const showSecondary = activeWeapon.rightClickAction !== 'none';
  const secondaryLabel =
    activeWeapon.rightClickAction === 'scope'
      ? 'DÜRBÜN'
      : activeWeapon.rightClickAction === 'ads'
        ? 'NİŞAN'
        : activeWeapon.rightClickAction === 'parry'
          ? 'PARRY'
          : 'DASH';
  const secondaryActive =
    (activeWeapon.rightClickAction === 'ads' || activeWeapon.rightClickAction === 'scope')
      ? hud.isAds
      : activeWeapon.rightClickAction === 'parry'
        ? hud.isParrying
        : false;

  const canReload =
    activeWeapon.kind === 'hitscan' && !hud.isReloading && activeAmmo < activeMax;
  const fireLabel =
    activeWeapon.kind === 'melee'
      ? 'VUR'
      : activeWeapon.kind === 'grenade'
        ? 'AT'
        : activeWeapon.kind === 'medkit'
          ? 'İYİLEŞ'
          : 'ATEŞ';

  return (
    <div className="fixed inset-0 z-[9] pointer-events-none select-none touch-none overflow-hidden">
      {/* RIGHT-HALF INVISIBLE TOUCH-DRAG LOOK SURFACE (stays clear of top HUD & bottom weapon strip) */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={releaseLook}
        onPointerCancel={releaseLook}
        className="pointer-events-auto touch-none absolute top-16 bottom-16 left-[42%] right-0"
        aria-label="Nişan Alma Alanı"
      />

      {/* LEFT THUMB VIRTUAL JOYSTICK */}
      <div className="pointer-events-auto touch-none absolute bottom-5 left-5 sm:bottom-7 sm:left-7">
        <div
          ref={joyRef}
          onPointerDown={handleJoyDown}
          onPointerMove={handleJoyMove}
          onPointerUp={releaseJoystick}
          onPointerCancel={releaseJoystick}
          className={`relative w-32 h-32 sm:w-36 sm:h-36 rounded-full border-2 flex items-center justify-center transition-colors ${
            knob.active
              ? 'bg-slate-950/70 border-sky-400/80'
              : 'bg-slate-950/55 border-white/25'
          }`}
          aria-label="Hareket Kumandası"
        >
          {/* Subtle cross direction ticks */}
          <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white/35" />
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white/35" />
          <div className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-white/35" />
          <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-white/35" />

          {/* Inner Thumb Knob */}
          <div
            className={`pointer-events-none w-13 h-13 sm:w-14 sm:h-14 rounded-full border-2 flex items-center justify-center ${
              knob.active
                ? 'bg-sky-500/85 border-white shadow-[0_0_16px_rgba(56,189,248,0.45)]'
                : 'bg-slate-800/85 border-white/45'
            }`}
            style={{
              transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
            }}
          >
            <div className="w-3 h-3 rounded-full bg-white/80" />
          </div>
        </div>
      </div>

      {/* RIGHT THUMB ERGONOMIC ACTION CLUSTER */}
      <div className="pointer-events-none absolute bottom-5 right-4 sm:bottom-7 sm:right-7 flex items-end gap-2.5 sm:gap-3">
        {/* Left Sub-Column: Reload + Slide */}
        <div className="flex flex-col items-center gap-2.5">
          {activeWeapon.kind === 'hitscan' && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onReload();
              }}
              className={`pointer-events-auto touch-none w-13 h-13 sm:w-14 sm:h-14 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform ${
                canReload
                  ? 'bg-slate-950/78 border-amber-400/75 text-amber-300'
                  : 'bg-slate-950/55 border-white/15 text-slate-400'
              }`}
              aria-label="Şarjör Değiştir"
            >
              <RotateCw className={`w-4 h-4 ${hud.isReloading ? 'animate-spin' : ''}`} />
              <span className="text-[9px] font-bold tracking-wide leading-none">ŞARJÖR</span>
            </button>
          )}

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onSlide();
            }}
            className={`pointer-events-auto touch-none relative overflow-hidden w-14 h-14 sm:w-15 sm:h-15 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform ${
              hud.isSliding
                ? 'bg-amber-400 border-white text-slate-950'
                : hud.slideCharge >= 0.99
                  ? 'bg-slate-950/78 border-amber-400/70 text-amber-200'
                  : 'bg-slate-950/60 border-white/20 text-slate-400'
            }`}
            aria-label="Kayma"
          >
            <Wind className="w-4 h-4 relative z-10" />
            <span className="text-[10px] font-extrabold tracking-wide leading-none relative z-10">
              KAY
            </span>
            {!hud.isSliding && hud.slideCharge < 0.99 && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-amber-400/25 pointer-events-none"
                style={{ height: `${Math.round(hud.slideCharge * 100)}%` }}
              />
            )}
          </button>
        </div>

        {/* Center-Right Sub-Column: Jump + Primary FIRE (Drag-to-Aim while firing) */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex items-center gap-2.5">
            {showSecondary && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSecondaryAction();
                }}
                className={`pointer-events-auto touch-none w-14 h-14 sm:w-15 sm:h-15 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform ${
                  secondaryActive
                    ? 'bg-sky-400 border-white text-slate-950'
                    : 'bg-slate-950/78 border-sky-400/70 text-sky-200'
                }`}
                aria-label={secondaryLabel}
              >
                {activeWeapon.rightClickAction === 'parry' ? (
                  <Shield className="w-4 h-4" />
                ) : activeWeapon.rightClickAction === 'dash' ? (
                  <Zap className="w-4 h-4" />
                ) : (
                  <Crosshair className="w-4 h-4" />
                )}
                <span className="text-[9px] font-extrabold tracking-wide leading-none">
                  {secondaryLabel}
                </span>
              </button>
            )}

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onJump();
              }}
              className="pointer-events-auto touch-none w-14 h-14 sm:w-15 sm:h-15 rounded-full border-2 bg-slate-950/78 border-emerald-400/75 text-emerald-200 flex flex-col items-center justify-center gap-0.5 active:scale-95 active:bg-emerald-400 active:text-slate-950 transition-transform"
              aria-label="Zıpla"
            >
              <ArrowUp className="w-5 h-5" />
              <span className="text-[9px] font-extrabold tracking-wide leading-none">ZIPLA</span>
            </button>
          </div>

          {/* Primary FIRE Button — 80x80px, supports dragging finger to track enemies while shooting */}
          <button
            type="button"
            onPointerDown={handleFireDown}
            onPointerMove={handleFireMove}
            onPointerUp={releaseFire}
            onPointerCancel={releaseFire}
            className={`pointer-events-auto touch-none w-20 h-20 sm:w-22 sm:h-22 rounded-full border-3 flex flex-col items-center justify-center gap-1 transition-transform ${
              firing
                ? 'bg-rose-500 border-white text-white scale-95 shadow-[0_0_24px_rgba(244,63,94,0.65)]'
                : 'bg-rose-600/85 border-rose-300/90 text-white shadow-[0_0_16px_rgba(225,29,72,0.4)]'
            }`}
            aria-label={fireLabel}
          >
            <Flame className="w-6 h-6" />
            <span className="font-display font-extrabold text-sm tracking-wider leading-none">
              {fireLabel}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
