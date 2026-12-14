import React from 'react';
import { Megaphone, Pause, List, Flame, CornerDownLeft } from 'lucide-react';

export type ExtraButtonId = 'L' | 'R' | 'HORN' | 'START' | 'SELECT';

export const ShoulderTrigger: React.FC<{
  id: 'L' | 'R';
  label: string;
  sublabel: string;
  isPressed: boolean;
  accent: 'cyan' | 'purple';
  opacity?: number;
  onButtonChange: (button: 'L' | 'R', isPressed: boolean) => void;
}> = ({ id, label, sublabel, isPressed, accent, opacity = 1, onButtonChange }) => {
  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    onButtonChange(id, true);
  };

  const handleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    onButtonChange(id, false);
  };

  const activeStyle =
    accent === 'purple'
      ? 'bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] border-white text-white glow-purple-strong scale-95'
      : 'bg-gradient-to-r from-[#00E5FF] to-[#0EA5E9] border-white text-[#080B14] glow-cyan-strong scale-95';

  const idleStyle =
    accent === 'purple'
      ? 'bg-[#111827] border-[#8B5CF6]/70 text-purple-200 hover:border-[#8B5CF6]'
      : 'bg-[#111827] border-[#00E5FF]/70 text-[#00E5FF] hover:border-[#00E5FF]';

  return (
    <button
      type="button"
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onContextMenu={(e) => e.preventDefault()}
      aria-pressed={isPressed}
      style={{ opacity }}
      className={`gamepad-surface min-h-[46px] min-w-[100px] sm:min-w-[132px] px-3.5 py-2 rounded-2xl border-2 flex items-center justify-center gap-2 transition-all duration-75 cursor-pointer select-none ${
        isPressed ? activeStyle : idleStyle
      }`}
    >
      {id === 'L' ? (
        <CornerDownLeft className="w-4 h-4 shrink-0" />
      ) : (
        <Flame className="w-4 h-4 shrink-0" />
      )}
      <div className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="font-display text-sm font-bold">{label}</span>
        <span className="text-[10px] font-semibold opacity-85">{sublabel}</span>
      </div>
    </button>
  );
};

interface CenterExtraButtonsProps {
  pressed: {
    HORN: boolean;
    START: boolean;
    SELECT: boolean;
  };
  opacity?: number;
  onButtonChange: (button: ExtraButtonId, isPressed: boolean) => void;
}

export const ExtraButtons: React.FC<CenterExtraButtonsProps> = ({
  pressed,
  opacity = 1,
  onButtonChange,
}) => {
  const bindPointer = (id: ExtraButtonId) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      onButtonChange(id, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      onButtonChange(id, false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onButtonChange(id, false);
    },
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => e.preventDefault(),
  });

  return (
    <div
      className="flex flex-col items-center justify-center gap-3 gamepad-surface"
      style={{ opacity }}
    >
      <button
        type="button"
        {...bindPointer('HORN')}
        aria-pressed={pressed.HORN}
        aria-label="Horn Klakson"
        className={`min-h-[52px] min-w-[104px] px-4 py-2 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all duration-75 cursor-pointer select-none ${
          pressed.HORN
            ? 'bg-[#FACC15] border-white text-[#080B14] shadow-[0_0_26px_rgba(250,204,21,0.8)] scale-95'
            : 'bg-[#111827] border-[#FACC15]/55 text-[#FACC15] hover:border-[#FACC15]'
        }`}
      >
        <Megaphone className="w-5 h-5" />
        <span className="font-display text-[11px] font-bold tracking-wider leading-none">
          HORN
        </span>
      </button>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          {...bindPointer('SELECT')}
          aria-pressed={pressed.SELECT}
          className={`min-h-[44px] min-w-[68px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all duration-75 cursor-pointer select-none ${
            pressed.SELECT
              ? 'bg-[#8B5CF6] border-white text-white glow-purple scale-95'
              : 'bg-[#111827] border-slate-600/80 text-slate-300 hover:border-slate-400'
          }`}
        >
          <List className="w-3.5 h-3.5" />
          <span className="font-display text-[10px] font-bold tracking-wider">SELECT</span>
        </button>

        <button
          type="button"
          {...bindPointer('START')}
          aria-pressed={pressed.START}
          className={`min-h-[44px] min-w-[68px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all duration-75 cursor-pointer select-none ${
            pressed.START
              ? 'bg-[#00E5FF] border-white text-[#080B14] glow-cyan scale-95'
              : 'bg-[#111827] border-slate-600/80 text-slate-300 hover:border-slate-400'
          }`}
        >
          <Pause className="w-3.5 h-3.5" />
          <span className="font-display text-[10px] font-bold tracking-wider">START</span>
        </button>
      </div>
    </div>
  );
};
