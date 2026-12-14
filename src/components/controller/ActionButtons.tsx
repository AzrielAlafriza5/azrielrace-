import React from 'react';

export type FaceButtonId = 'A' | 'B' | 'X' | 'Y';

interface ActionButtonsProps {
  pressed: {
    A: boolean;
    B: boolean;
    X: boolean;
    Y: boolean;
  };
  sizeScale: number;
  opacity?: number;
  spreadScale: number;
  verticalOffset: number;
  onButtonChange: (button: FaceButtonId, isPressed: boolean) => void;
}

interface FaceButtonConfig {
  id: FaceButtonId;
  label: string;
  sublabel: string;
  positionStyle: (offset: number) => React.CSSProperties;
  idleClass: string;
  activeClass: string;
}

export const ActionButtons: React.FC<ActionButtonsProps> = ({
  pressed,
  sizeScale,
  opacity = 1,
  spreadScale,
  verticalOffset,
  onButtonChange,
}) => {
  const buttonDiameter = Math.round(64 * Math.max(0.8, Math.min(1.3, sizeScale)));
  const diamondOffset = Math.round(
    64 * Math.max(0.85, Math.min(1.25, spreadScale)) * Math.max(0.9, sizeScale * 0.95)
  );
  const containerSize = buttonDiameter + diamondOffset * 2 + 16;

  const buttons: FaceButtonConfig[] = [
    {
      id: 'X',
      label: 'X',
      sublabel: 'ITEM',
      positionStyle: (off) => ({
        left: '50%',
        top: '50%',
        transform: `translate(-50%, calc(-50% - ${off}px))`,
      }),
      idleClass:
        'bg-gradient-to-br from-[#0F2442] to-[#111827] border-[#38BDF8]/80 text-[#38BDF8] shadow-[0_0_16px_rgba(56,189,248,0.28)]',
      activeClass:
        'bg-gradient-to-br from-[#00E5FF] to-[#2563EB] border-white text-white shadow-[0_0_30px_rgba(0,229,255,0.85)]',
    },
    {
      id: 'Y',
      label: 'Y',
      sublabel: 'DRIFT',
      positionStyle: (off) => ({
        left: '50%',
        top: '50%',
        transform: `translate(calc(-50% - ${off}px), -50%)`,
      }),
      idleClass:
        'bg-gradient-to-br from-[#2B240F] to-[#111827] border-[#FACC15]/80 text-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.28)]',
      activeClass:
        'bg-gradient-to-br from-[#FACC15] to-[#EAB308] border-white text-[#080B14] shadow-[0_0_30px_rgba(250,204,21,0.85)]',
    },
    {
      id: 'A',
      label: 'A',
      sublabel: 'GAS',
      positionStyle: (off) => ({
        left: '50%',
        top: '50%',
        transform: `translate(calc(-50% + ${off}px), -50%)`,
      }),
      idleClass:
        'bg-gradient-to-br from-[#132C14] to-[#111827] border-[#A3FF12]/85 text-[#A3FF12] glow-lime',
      activeClass:
        'bg-gradient-to-br from-[#A3FF12] to-[#22C55E] border-white text-[#080B14] glow-lime-strong',
    },
    {
      id: 'B',
      label: 'B',
      sublabel: 'BRAKE',
      positionStyle: (off) => ({
        left: '50%',
        top: '50%',
        transform: `translate(-50%, calc(-50% + ${off}px))`,
      }),
      idleClass:
        'bg-gradient-to-br from-[#2E1118] to-[#111827] border-[#EF4444]/85 text-[#F87171] shadow-[0_0_16px_rgba(239,68,68,0.3)]',
      activeClass:
        'bg-gradient-to-br from-[#EF4444] to-[#DC2626] border-white text-white shadow-[0_0_30px_rgba(239,68,68,0.85)]',
    },
  ];

  const handleDown = (id: FaceButtonId, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    onButtonChange(id, true);
  };

  const handleUp = (id: FaceButtonId, e: React.PointerEvent<HTMLButtonElement>) => {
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

  return (
    <div
      className="relative flex items-center justify-center gamepad-surface"
      style={{
        width: `${containerSize}px`,
        height: `${containerSize}px`,
        transform: `translateY(${verticalOffset}px)`,
        opacity,
      }}
    >
      <div
        className="absolute rounded-full border border-slate-700/40 pointer-events-none"
        style={{
          width: `${diamondOffset * 2}px`,
          height: `${diamondOffset * 2}px`,
        }}
      />

      {buttons.map((btn) => {
        const isPressed = pressed[btn.id];
        const basePos = btn.positionStyle(diamondOffset);
        return (
          <button
            key={btn.id}
            type="button"
            onPointerDown={(e) => handleDown(btn.id, e)}
            onPointerUp={(e) => handleUp(btn.id, e)}
            onPointerCancel={(e) => handleUp(btn.id, e)}
            onContextMenu={(e) => e.preventDefault()}
            aria-pressed={isPressed}
            aria-label={`${btn.label} ${btn.sublabel}`}
            style={{
              ...basePos,
              width: `${buttonDiameter}px`,
              height: `${buttonDiameter}px`,
              transform: `${basePos.transform} scale(${isPressed ? 0.9 : 1})`,
            }}
            className={`absolute rounded-full border-2 flex flex-col items-center justify-center transition-all duration-75 cursor-pointer select-none ${
              isPressed ? btn.activeClass : btn.idleClass
            }`}
          >
            <span className="font-display text-lg font-bold leading-none">{btn.label}</span>
            <span className="text-[9px] font-bold tracking-wider leading-none mt-1 opacity-90">
              {btn.sublabel}
            </span>
          </button>
        );
      })}
    </div>
  );
};
