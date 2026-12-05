import React from 'react';
import {
  EYE_COLORS,
  getPresetAppearanceByIndex,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKIN_TONES,
  VISOR_GLOWS,
} from '../game/character';
import { CharacterAppearance, TeamId } from '../game/types';

interface FighterFacePortraitProps {
  faceIndex: number;
  team: TeamId;
  alive: boolean;
  hitFlash?: boolean;
  appearance?: CharacterAppearance;
  className?: string;
}

export const FighterFacePortrait: React.FC<FighterFacePortraitProps> = ({
  faceIndex,
  team,
  alive,
  hitFlash = false,
  appearance,
  className = 'w-12 h-12',
}) => {
  const resolved = appearance ?? getPresetAppearanceByIndex(faceIndex);
  const skin = SKIN_TONES[resolved.skinTone] ?? SKIN_TONES.light;
  const eye = EYE_COLORS[resolved.eyeColor] ?? EYE_COLORS.blue;
  const hair = HAIR_COLORS[resolved.hairColor] ?? HAIR_COLORS.dark;
  const outfit = OUTFIT_COLORS[resolved.outfitColor] ?? OUTFIT_COLORS.team;
  const visor = VISOR_GLOWS[resolved.visorGlow] ?? VISOR_GLOWS.cyan;

  const isBlue = team === 'blue';
  const teamPrimary = isBlue ? '#2563eb' : '#dc2626';
  const teamGlow = isBlue ? '#38bdf8' : '#fb923c';
  const armorHex = outfit.num !== null ? outfit.hex : teamPrimary;
  const visorHex = visor.hex;
  const bgTop = isBlue ? '#172554' : '#450a0a';
  const bgBottom = isBlue ? '#0f172a' : '#1f0909';

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{
        background: `linear-gradient(180deg, ${bgTop} 0%, ${bgBottom} 100%)`,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        className={`w-full h-full block transition-all duration-150 ${
          !alive ? 'grayscale brightness-50 contrast-110' : ''
        }`}
        aria-hidden="true"
      >
        {/* Subtle team radial glow behind head */}
        <circle cx="50" cy="48" r="42" fill={teamGlow} opacity="0.16" />

        {/* Tactical vest shoulders & collar */}
        <path d="M12 100 L19 77 L81 77 L88 100 Z" fill="#1e293b" />
        <path d="M22 100 L28 79 L72 79 L78 100 Z" fill={armorHex} />
        <rect x="41" y="70" width="18" height="14" rx="4" fill={skin.shadeHex} />

        {/* Headset / Comm earpieces (always team-coded IFF) */}
        <rect x="17" y="42" width="8" height="17" rx="3" fill="#0f172a" />
        <rect x="75" y="42" width="8" height="17" rx="3" fill="#0f172a" />
        <rect x="18" y="46" width="3" height="9" rx="1" fill={teamGlow} />
        <rect x="79" y="46" width="3" height="9" rx="1" fill={teamGlow} />

        {/* Ears */}
        <rect x="21" y="45" width="6" height="12" rx="2.5" fill={skin.shadeHex} />
        <rect x="73" y="45" width="6" height="12" rx="2.5" fill={skin.shadeHex} />

        {/* Clean stylized head block */}
        <rect x="24" y="22" width="52" height="54" rx="11" fill={skin.hex} />
        {/* Jawline soft shading */}
        <path
          d="M24 58 Q50 76 76 58 L76 66 Q76 76 65 76 L35 76 Q24 76 24 66 Z"
          fill={skin.shadeHex}
          opacity="0.34"
        />

        {/* Hairline / stylized hair top (visible under visor, bandana, crown) */}
        {(resolved.headgear === 'visor' ||
          resolved.headgear === 'bandana' ||
          resolved.headgear === 'crown') && (
          <path
            d="M22 36 Q24 14 50 14 Q76 14 78 36 L72 34 L63 29 L50 33 L37 29 L28 34 Z"
            fill={hair.hex}
          />
        )}

        {/* HEADGEAR VARIANTS */}
        {resolved.headgear === 'helmet' && (
          <>
            <path d="M20 34 Q22 12 50 12 Q78 12 80 34 L77 38 L23 38 Z" fill="#1e293b" />
            <path d="M43 12 L57 12 L56 36 L44 36 Z" fill={armorHex} />
            <rect x="27" y="25" width="46" height="11" rx="3" fill="#0f172a" />
            <rect x="30" y="27" width="17" height="7" rx="2" fill={visorHex} />
            <rect x="53" y="27" width="17" height="7" rx="2" fill={visorHex} />
            <line
              x1="33"
              y1="29"
              x2="39"
              y2="29"
              stroke="#ffffff"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.85"
            />
            <line
              x1="56"
              y1="29"
              x2="62"
              y2="29"
              stroke="#ffffff"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.85"
            />
          </>
        )}

        {resolved.headgear === 'visor' && (
          <>
            {/* Cyber headband & glowing wrap-around visor */}
            <rect x="22" y="34" width="56" height="6" rx="2" fill="#0f172a" />
            <rect x="25" y="42" width="50" height="12" rx="4" fill="#0f172a" opacity="0.92" />
            <rect x="27" y="44" width="46" height="8" rx="3" fill={visorHex} opacity="0.72" />
            <line
              x1="31"
              y1="46.5"
              x2="47"
              y2="46.5"
              stroke="#ffffff"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.85"
            />
          </>
        )}

        {resolved.headgear === 'beret' && (
          <>
            {/* Angled tactical beret */}
            <path
              d="M18 33 Q22 10 56 12 Q82 14 82 28 Q80 37 64 36 L24 36 Z"
              fill={armorHex}
            />
            <rect x="22" y="32" width="56" height="5" rx="2" fill="#0f172a" />
            {/* Gold/visor crest badge */}
            <polygon points="36,22 40,26 36,30 32,26" fill={visorHex} />
          </>
        )}

        {resolved.headgear === 'bandana' && (
          <>
            {/* Tactical forehead bandana + side knot */}
            <rect x="22" y="27" width="56" height="10" rx="2.5" fill={armorHex} />
            <rect x="40" y="29" width="20" height="6" rx="1.5" fill="#0f172a" />
            <rect x="43" y="31" width="14" height="2" rx="1" fill={visorHex} />
            <path d="M77 31 L88 26 L85 37 Z" fill={armorHex} />
          </>
        )}

        {resolved.headgear === 'crown' && (
          <>
            {/* Champion's golden tactical crown */}
            <path
              d="M25 27 L27 11 L39 20 L50 8 L61 20 L73 11 L75 27 Z"
              fill="#f59e0b"
              stroke="#b45309"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <rect x="25" y="25" width="50" height="5" rx="1.5" fill="#d97706" />
            <circle cx="50" cy="21" r="3" fill={visorHex} />
            <circle cx="35" cy="23" r="1.8" fill={visorHex} />
            <circle cx="65" cy="23" r="1.8" fill={visorHex} />
          </>
        )}

        {/* Cheek warmth */}
        <ellipse cx="33" cy="57" rx="5.5" ry="3" fill="#d97766" opacity="0.22" />
        <ellipse cx="67" cy="57" rx="5.5" ry="3" fill="#d97766" opacity="0.22" />

        {/* Eye-black tactical paint on focused / fierce variants */}
        {(resolved.expression === 'focused' || resolved.expression === 'fierce') &&
          resolved.headgear !== 'visor' && (
            <>
              <rect x="30" y="54" width="13" height="3.2" rx="1" fill="#0f172a" opacity="0.55" />
              <rect x="57" y="54" width="13" height="3.2" rx="1" fill="#0f172a" opacity="0.55" />
            </>
          )}

        {/* Eyes (hidden behind opaque cyber visor unless eliminated) */}
        {alive ? (
          resolved.headgear !== 'visor' && (
            <>
              {/* Left eye */}
              <ellipse cx="38" cy="49" rx="6.2" ry="4.2" fill="#f8fafc" />
              <circle cx="38.5" cy="49.2" r="3.1" fill={eye.hex} />
              <circle cx="38.5" cy="49.2" r="1.6" fill="#090d16" />
              <circle cx="37.2" cy="47.8" r="1" fill="#ffffff" />
              <path
                d="M31.5 47.5 Q38 43.2 44.5 47.5"
                fill="none"
                stroke="#1e1b18"
                strokeWidth="1.8"
                strokeLinecap="round"
              />

              {/* Right eye */}
              <ellipse cx="62" cy="49" rx="6.2" ry="4.2" fill="#f8fafc" />
              <circle cx="61.5" cy="49.2" r="3.1" fill={eye.hex} />
              <circle cx="61.5" cy="49.2" r="1.6" fill="#090d16" />
              <circle cx="60.2" cy="47.8" r="1" fill="#ffffff" />
              <path
                d="M55.5 47.5 Q62 43.2 68.5 47.5"
                fill="none"
                stroke="#1e1b18"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </>
          )
        ) : (
          /* KO X eyes when eliminated */
          <g stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round">
            <line x1="34" y1="46" x2="42" y2="52" />
            <line x1="42" y1="46" x2="34" y2="52" />
            <line x1="58" y1="46" x2="66" y2="52" />
            <line x1="66" y1="46" x2="58" y2="52" />
          </g>
        )}

        {/* Expressive eyebrows */}
        {resolved.headgear !== 'visor' && (
          <>
            <path
              d={
                resolved.expression === 'fierce'
                  ? 'M30 41 L45 44.5'
                  : resolved.expression === 'smirk'
                    ? 'M31 42.5 Q38 40 44.5 42.8'
                    : 'M30.5 41.8 L44.5 43.8'
              }
              fill="none"
              stroke={hair.hex}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d={
                resolved.expression === 'fierce'
                  ? 'M70 41 L55 44.5'
                  : resolved.expression === 'smirk'
                    ? 'M69 41.5 Q62 39.5 55.5 42.5'
                    : 'M69.5 41.8 L55.5 43.8'
              }
              fill="none"
              stroke={hair.hex}
              strokeWidth="3"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Subtle nose */}
        <path
          d="M50 51 L48.5 57.5 L52.5 58"
          fill="none"
          stroke="#7c4727"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.55"
        />

        {/* Optional battle scar */}
        {resolved.expression === 'scar' && (
          <line
            x1="59"
            y1="54"
            x2="67"
            y2="63"
            stroke="#994343"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.78"
          />
        )}

        {/* Mouth */}
        {!alive ? (
          <path
            d="M43 66 Q50 62 57 66"
            fill="none"
            stroke="#3b1d12"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ) : resolved.expression === 'smirk' ? (
          <path
            d="M41 64.5 Q51 67.5 60 62"
            fill="none"
            stroke="#4a2518"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        ) : resolved.expression === 'fierce' ? (
          <path
            d="M41 66 Q50 63 59 66"
            fill="none"
            stroke="#4a2518"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M42 65 Q50 66.8 58 64.5"
            fill="none"
            stroke="#4a2518"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        )}
      </svg>

      {/* Brief red flash overlay when taking damage */}
      {hitFlash && alive && (
        <div className="absolute inset-0 bg-rose-500/40 pointer-events-none" />
      )}

      {/* Eliminated dark X overlay */}
      {!alive && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/45 pointer-events-none">
          <svg
            viewBox="0 0 32 32"
            className="w-7 h-7 text-rose-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
          >
            <line
              x1="7"
              y1="7"
              x2="25"
              y2="25"
              stroke="currentColor"
              strokeWidth="3.8"
              strokeLinecap="square"
            />
            <line
              x1="25"
              y1="7"
              x2="7"
              y2="25"
              stroke="currentColor"
              strokeWidth="3.8"
              strokeLinecap="square"
            />
          </svg>
        </div>
      )}
    </div>
  );
};
