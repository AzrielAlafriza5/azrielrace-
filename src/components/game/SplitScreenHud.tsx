import React from 'react';
import {
  Flame,
  Shield,
  Zap,
  Droplets,
  Rocket,
  Pause,
  Play,
  RotateCcw,
  LogOut,
  Users,
  Music,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PlayerHudSnapshot } from '../../game/camera/SplitScreenRenderer';
import { PowerUpType } from '../../types/controller';
import { formatRaceTime } from '../../services/playerManager';

interface SplitScreenHudProps {
  huds: PlayerHudSnapshot[];
  totalLaps: number;
  elapsedMs: number;
  countdownText: string | null;
  paused: boolean;
  showMinimap: boolean;
  musicEnabled: boolean;
  soundEnabled: boolean;
  trackName: string;
  onToggleMusic: () => void;
  onToggleSound: () => void;
  onTogglePause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToLobby: () => void;
  onExitHome: () => void;
}

const ITEM_META: Record<
  PowerUpType,
  { label: string; color: string; icon: React.ComponentType<{ className?: string }> }
> = {
  speed_boost: { label: 'TURBO', color: '#00E5FF', icon: Zap },
  shield: { label: 'SHIELD', color: '#38BDF8', icon: Shield },
  oil_trap: { label: 'OIL TRAP', color: '#FACC15', icon: Droplets },
  rocket: { label: 'ROCKET', color: '#EF4444', icon: Rocket },
  slow_down: { label: 'EMP SLOW', color: '#A855F7', icon: Flame },
};

function formatOrdinal(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

function getViewportRectClass(count: number, idx: number): string {
  if (count === 1) return 'inset-0';
  if (count === 2) {
    return idx === 0
      ? 'top-0 bottom-0 left-0 w-1/2 border-r-2 border-[#080B14]'
      : 'top-0 bottom-0 right-0 w-1/2';
  }
  if (count === 3) {
    if (idx === 0) return 'top-0 left-0 w-1/2 h-1/2 border-r-2 border-b-2 border-[#080B14]';
    if (idx === 1) return 'top-0 right-0 w-1/2 h-1/2 border-b-2 border-[#080B14]';
    return 'bottom-0 left-0 right-0 h-1/2';
  }
  // 4 players
  if (idx === 0) return 'top-0 left-0 w-1/2 h-1/2 border-r-2 border-b-2 border-[#080B14]';
  if (idx === 1) return 'top-0 right-0 w-1/2 h-1/2 border-b-2 border-[#080B14]';
  if (idx === 2) return 'bottom-0 left-0 w-1/2 h-1/2 border-r-2 border-[#080B14]';
  return 'bottom-0 right-0 w-1/2 h-1/2';
}

export const SplitScreenHud: React.FC<SplitScreenHudProps> = ({
  huds,
  totalLaps,
  elapsedMs,
  countdownText,
  paused,
  showMinimap,
  musicEnabled,
  soundEnabled,
  trackName,
  onToggleMusic,
  onToggleSound,
  onTogglePause,
  onResume,
  onRestart,
  onBackToLobby,
  onExitHome,
}) => {
  const count = huds.length;

  return (
    <div className="fixed inset-0 pointer-events-none select-none z-20">
      {/* Per-Player Split Viewport HUD */}
      {huds.map((hud, idx) => {
        const itemInfo = hud.itemHeld ? ITEM_META[hud.itemHeld] : null;
        const ItemIcon = itemInfo?.icon;

        return (
          <div
            key={hud.controllerId}
            className={`absolute p-3 sm:p-4 flex flex-col justify-between ${getViewportRectClass(
              count,
              idx
            )}`}
          >
            {/* Top Row: Player Identity & Position + Lap & Item */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className="px-2.5 py-1 rounded-xl bg-[#080B14]/88 border text-xs font-display font-bold flex items-center gap-1.5"
                  style={{ borderColor: hud.colorHex, color: hud.colorHex }}
                >
                  <span>P{hud.slot}</span>
                  <span className="text-white font-sans font-semibold max-w-[90px] truncate">
                    {hud.name}
                  </span>
                </div>

                <div
                  className="px-2.5 py-1 rounded-xl bg-[#080B14]/88 border border-slate-700 font-display font-bold text-sm"
                  style={{
                    color:
                      hud.rank === 1
                        ? '#FACC15'
                        : hud.rank === 2
                          ? '#E2E8F0'
                          : hud.rank === 3
                            ? '#FB923C'
                            : '#94A3B8',
                  }}
                >
                  {formatOrdinal(hud.rank)}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {itemInfo && ItemIcon && (
                  <div
                    className="px-2.5 py-1 rounded-xl bg-[#080B14]/92 border flex items-center gap-1.5 text-xs font-display font-bold"
                    style={{ borderColor: itemInfo.color, color: itemInfo.color }}
                  >
                    <ItemIcon className="w-3.5 h-3.5" />
                    <span>{itemInfo.label}</span>
                  </div>
                )}

                {hud.hasShield && (
                  <div className="px-2 py-1 rounded-xl bg-[#00E5FF]/20 border border-[#00E5FF] text-[#00E5FF] text-[10px] font-display font-bold">
                    SHIELD
                  </div>
                )}

                <div className="px-2.5 py-1 rounded-xl bg-[#080B14]/88 border border-slate-700 font-mono-tabular text-xs font-bold text-white">
                  LAP {Math.min(hud.lap, totalLaps)}/{totalLaps}
                </div>
              </div>
            </div>

            {/* Bottom Row: Status Badges & Speedometer + Nitro Bar */}
            <div className="flex items-end justify-between gap-2">
              <div className="flex items-center gap-2">
                {hud.finished && (
                  <span className="px-3 py-1 rounded-xl bg-[#A3FF12] text-[#080B14] font-display font-bold text-xs">
                    FINISHED!
                  </span>
                )}
                {!hud.finished && hud.isBoosting && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#00E5FF]/25 border border-[#00E5FF] text-[#00E5FF] font-display font-bold text-[10px]">
                    NITRO
                  </span>
                )}
                {!hud.finished && hud.isDrifting && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#FACC15]/25 border border-[#FACC15] text-[#FACC15] font-display font-bold text-[10px]">
                    DRIFT
                  </span>
                )}
              </div>

              <div className="px-3 py-2 rounded-2xl bg-[#080B14]/88 border border-slate-700/80 min-w-[120px] sm:min-w-[144px]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono-tabular text-xl sm:text-2xl font-bold text-white leading-none">
                    {hud.speedKmh}
                  </span>
                  <span className="text-[10px] font-display font-semibold text-[#94A3B8]">
                    KM/H
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-75"
                    style={{
                      width: `${hud.nitroFuel}%`,
                      backgroundColor: hud.isBoosting ? '#A3FF12' : '#00E5FF',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Center Top Race Timer + Pause Trigger */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-auto">
        {showMinimap && (
          <div className="hidden sm:block px-3 py-1.5 rounded-xl bg-[#080B14]/90 border border-slate-700 text-[11px] font-display font-bold text-[#00E5FF]">
            {trackName}
          </div>
        )}
        <div className="px-3.5 py-1.5 rounded-xl bg-[#080B14]/92 border border-slate-700 font-mono-tabular text-sm font-bold text-white">
          {formatRaceTime(elapsedMs)}
        </div>
        <button
          type="button"
          onClick={onToggleMusic}
          className={`px-2 py-1.5 rounded-xl bg-[#080B14]/92 hover:bg-slate-800 border flex items-center gap-1 text-xs font-display font-bold cursor-pointer ${
            musicEnabled
              ? 'border-[#8B5CF6]/70 text-purple-200'
              : 'border-slate-700 text-slate-500'
          }`}
          title={musicEnabled ? 'Matikan Musik Balap' : 'Nyalakan Musik Balap'}
        >
          <Music className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{musicEnabled ? 'BGM' : 'OFF'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          className={`px-2 py-1.5 rounded-xl bg-[#080B14]/92 hover:bg-slate-800 border flex items-center gap-1 text-xs font-display font-bold cursor-pointer ${
            soundEnabled
              ? 'border-[#A3FF12]/70 text-[#A3FF12]'
              : 'border-slate-700 text-slate-500'
          }`}
          title={soundEnabled ? 'Matikan Efek Suara' : 'Nyalakan Efek Suara'}
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{soundEnabled ? 'SFX' : 'OFF'}</span>
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          className="px-2.5 py-1.5 rounded-xl bg-[#080B14]/92 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1 text-xs font-display font-bold cursor-pointer"
          title="Pause / Resume (Esc)"
        >
          <Pause className="w-3.5 h-3.5 text-[#00E5FF]" />
          <span className="hidden sm:inline">PAUSE</span>
        </button>
      </div>

      {/* Countdown Overlay: 3 — 2 — 1 — GO! */}
      {countdownText && !paused && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-30">
          <div
            className={`font-display text-7xl sm:text-9xl font-bold tracking-wider px-10 py-4 rounded-3xl bg-[#080B14]/88 border-2 ${
              countdownText === 'GO!'
                ? 'border-[#A3FF12] text-[#A3FF12] glow-lime-strong'
                : 'border-[#00E5FF] text-white glow-cyan-strong'
            }`}
          >
            {countdownText}
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {paused && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 pointer-events-auto z-40">
          <div className="w-full max-w-sm rounded-3xl bg-[#111827] border border-slate-700 p-6 space-y-4 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-[#00E5FF]/15 border border-[#00E5FF] text-[#00E5FF] flex items-center justify-center mx-auto">
              <Pause className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-white">GAME PAUSED</h2>
              <p className="text-xs text-[#94A3B8] mt-1">
                Tekan START di smartphone atau tombol di bawah untuk melanjutkan
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={onResume}
                className="w-full min-h-[48px] rounded-xl bg-[#A3FF12] hover:bg-[#B8FF47] text-[#080B14] font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>RESUME RACE</span>
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full min-h-[46px] rounded-xl bg-[#080B14] hover:bg-slate-900 border border-slate-700 text-white font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-[#00E5FF]" />
                <span>RESTART RACE</span>
              </button>
              <button
                type="button"
                onClick={onBackToLobby}
                className="w-full min-h-[46px] rounded-xl bg-[#080B14] hover:bg-slate-900 border border-slate-700 text-white font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#8B5CF6]" />
                <span>BACK TO LOBBY</span>
              </button>
              <button
                type="button"
                onClick={onExitHome}
                className="w-full min-h-[44px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>EXIT TO MENU</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
