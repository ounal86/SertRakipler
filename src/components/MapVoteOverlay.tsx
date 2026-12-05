import React from 'react';
import { Check, Clock, FastForward, MapPin, Trophy } from 'lucide-react';
import { MAP_FALLBACK_GRADIENTS, MAP_IMAGES } from '../game/mapImages';
import { HudSnapshot, MapId } from '../game/types';
import { MAPS } from '../game/weapons';

interface MapVoteOverlayProps {
  hud: HudSnapshot;
  onVoteMap: (mapId: MapId) => void;
  onSkipSoloVote: () => void;
}

export const MapVoteOverlay: React.FC<MapVoteOverlayProps> = ({
  hud,
  onVoteMap,
  onSkipSoloVote,
}) => {
  if (hud.phase !== 'mapVote' || !hud.mapVote.active) return null;

  const { options, votes, myVote, timeLeft, winnerMapId, totalVoters } = hud.mapVote;
  const totalCast = options.reduce((sum, id) => sum + (votes[id] ?? 0), 0);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/84 p-4 sm:p-6 select-none">
      <div className="w-full max-w-5xl bg-slate-950 border border-white/15 p-5 sm:p-7 space-y-5">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-widest uppercase text-sky-400">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                Raund {hud.roundNumber} · {hud.teamSize}v{hud.teamSize}
                {hud.roundNumber > 1 && ` · Skor ${hud.myTeamScore} - ${hud.enemyTeamScore}`}
              </span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white uppercase mt-0.5">
              {winnerMapId ? `Kazanan Harita: ${MAPS[winnerMapId].name}` : 'Harita Seçim Oylaması'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {winnerMapId
                ? 'En çok oyu alan arenaya geçiliyor...'
                : 'Bir sonraki raund için haritanı seç. En çok oy alan harita kazanır.'}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-center">
            <div className="px-3 py-2 bg-slate-900 border border-white/15 text-right">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Kullanılan Oy
              </div>
              <div className="font-mono-tabular text-base font-extrabold text-white leading-tight">
                {totalCast} / {Math.max(1, totalVoters)}
              </div>
            </div>

            {winnerMapId ? (
              <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-400 text-slate-950 font-display text-xl font-extrabold uppercase tracking-wide">
                <Trophy className="w-5 h-5" />
                <span>Seçildi</span>
              </div>
            ) : (
              <div
                className={`flex items-center gap-2 px-4 py-2 bg-slate-900 border font-mono-tabular ${
                  timeLeft <= 3 ? 'border-rose-500 text-rose-400' : 'border-sky-400/50 text-sky-300'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span className="font-display text-3xl font-extrabold leading-none">
                  {Math.max(1, Math.ceil(timeLeft))}
                </span>
                <span className="text-xs font-semibold uppercase">sn</span>
              </div>
            )}
          </div>
        </div>

        {/* 3 Candidate Map Image Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {options.map((id) => {
            const cfg = MAPS[id];
            const count = votes[id] ?? 0;
            const sharePct =
              totalCast > 0 ? Math.round((count / totalCast) * 100) : 0;
            const isSelected = myVote === id;
            const isWinner = winnerMapId === id;
            const isLoser = winnerMapId !== null && !isWinner;

            return (
              <button
                key={id}
                type="button"
                disabled={winnerMapId !== null}
                onClick={() => onVoteMap(id)}
                className={`group relative text-left overflow-hidden border-2 transition-all ${
                  isWinner
                    ? 'border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.35)] scale-[1.01]'
                    : isSelected
                      ? 'border-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.28)]'
                      : isLoser
                        ? 'border-white/10 opacity-45'
                        : 'border-white/15 hover:border-sky-300/80 cursor-pointer'
                }`}
              >
                {/* 16:9 Map Image Surface with Fallback Gradient */}
                <div
                  className="relative aspect-[16/10] w-full overflow-hidden"
                  style={{ background: MAP_FALLBACK_GRADIENTS[id] }}
                >
                  <img
                    src={MAP_IMAGES[id]}
                    alt={cfg.name}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover transition-transform duration-300 ${
                      !winnerMapId ? 'group-hover:scale-105' : ''
                    }`}
                  />

                  {/* Top & Bottom Contrast Scrim for Overlaid Name & Badges */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-slate-950/25" />

                  {/* Top-Left Status Tag */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    {isWinner ? (
                      <span className="flex items-center gap-1 px-2.5 py-1 bg-amber-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider">
                        <Trophy className="w-3.5 h-3.5" />
                        KAZANAN HARİTA
                      </span>
                    ) : isSelected ? (
                      <span className="flex items-center gap-1 px-2.5 py-1 bg-sky-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider">
                        <Check className="w-3.5 h-3.5" />
                        SENİN OYUN
                      </span>
                    ) : null}
                  </div>

                  {/* Top-Right Live Vote Counter */}
                  <div
                    className={`absolute top-2.5 right-2.5 px-2.5 py-1 border font-mono-tabular text-xs font-extrabold ${
                      isWinner
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : count > 0
                          ? 'bg-slate-950/90 text-white border-sky-400/60'
                          : 'bg-slate-950/80 text-slate-300 border-white/15'
                    }`}
                  >
                    {count} OY
                  </div>

                  {/* Overlaid Map Name & Tagline Directly on Image */}
                  <div className="absolute inset-x-0 bottom-0 p-3.5">
                    <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white uppercase leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                      {cfg.name}
                    </div>
                    <div className="text-[11px] text-slate-200/90 mt-1 line-clamp-2 leading-snug drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      {cfg.tagline}
                    </div>
                  </div>
                </div>

                {/* Bottom Live Vote Share Bar */}
                <div className="bg-slate-900 px-3.5 py-2 flex items-center gap-3 border-t border-white/10">
                  <div className="flex-1 h-2 bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-[width] duration-200 ${
                        isWinner
                          ? 'bg-amber-400'
                          : isSelected
                            ? 'bg-sky-400'
                            : 'bg-slate-400'
                      }`}
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-slate-300 w-9 text-right">
                    %{sharePct}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Action Bar */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="text-xs text-slate-400">
            {winnerMapId
              ? `${MAPS[winnerMapId].name} arenası yükleniyor...`
              : myVote
                ? `Oyun: ${MAPS[myVote].name} (süre bitmeden oyunu değiştirebilirsin)`
                : 'Oy vermek için bir harita kartına tıkla'}
          </div>

          {hud.mode === 'solo' && myVote && !winnerMapId && (
            <button
              type="button"
              onClick={onSkipSoloVote}
              className="flex items-center gap-1.5 px-4 py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold uppercase tracking-wider cursor-pointer whitespace-nowrap"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>Oylamayı Bitir ve Git</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
