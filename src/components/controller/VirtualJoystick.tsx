import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnalogVector } from '../../types/controller';

interface VirtualJoystickProps {
  sensitivity: number;
  deadzone: number;
  calibrationOffset: AnalogVector;
  sizeScale: number;
  opacity?: number;
  verticalOffset: number;
  disabled?: boolean;
  accentColor?: string;
  onChange: (processed: AnalogVector, raw: AnalogVector) => void;
  onTouchStartHaptic?: () => void;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  sensitivity,
  deadzone,
  calibrationOffset,
  sizeScale,
  opacity = 1,
  verticalOffset,
  disabled = false,
  accentColor = '#00E5FF',
  onChange,
  onTouchStartHaptic,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [knobVisual, setKnobVisual] = useState<AnalogVector>({ x: 0, y: 0 });
  const [isActive, setIsActive] = useState(false);

  const processRawVector = useCallback(
    (rawX: number, rawY: number): AnalogVector => {
      const calX = rawX - calibrationOffset.x;
      const calY = rawY - calibrationOffset.y;

      const magnitude = Math.hypot(calX, calY);
      if (magnitude <= deadzone) {
        return { x: 0, y: 0 };
      }

      const effectiveMag = (magnitude - deadzone) / Math.max(0.01, 1 - deadzone);
      const scaledMag = Math.min(1, effectiveMag * sensitivity);
      const angle = Math.atan2(calY, calX);

      const finalX = Math.max(-1, Math.min(1, Math.cos(angle) * scaledMag));
      const finalY = Math.max(-1, Math.min(1, Math.sin(angle) * scaledMag));

      return {
        x: Math.round(finalX * 1000) / 1000,
        y: Math.round(finalY * 1000) / 1000,
      };
    },
    [calibrationOffset.x, calibrationOffset.y, deadzone, sensitivity]
  );

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const maxRadius = rect.width * 0.38;

      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);

      const clampedDist = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);

      const normScreenX = maxRadius > 0 ? (Math.cos(angle) * clampedDist) / maxRadius : 0;
      const normScreenY = maxRadius > 0 ? (Math.sin(angle) * clampedDist) / maxRadius : 0;

      setKnobVisual({ x: normScreenX, y: normScreenY });

      const rawProtocol: AnalogVector = {
        x: normScreenX,
        y: -normScreenY,
      };

      const processed = processRawVector(rawProtocol.x, rawProtocol.y);
      onChange(processed, rawProtocol);
    },
    [onChange, processRawVector]
  );

  const resetStick = useCallback(() => {
    activePointerIdRef.current = null;
    setIsActive(false);
    setKnobVisual({ x: 0, y: 0 });
    onChange({ x: 0, y: 0 }, { x: 0, y: 0 });
  }, [onChange]);

  useEffect(() => {
    if (disabled && isActive) {
      resetStick();
    }
  }, [disabled, isActive, resetStick]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    if (activePointerIdRef.current !== null) return;

    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }

    setIsActive(true);
    onTouchStartHaptic?.();
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    resetStick();
  };

  const baseSizePx = Math.round(180 * Math.max(0.85, Math.min(1.22, sizeScale)));
  const maxTravelPx = Math.round(baseSizePx * 0.34);

  const upActive = knobVisual.y < -0.22;
  const downActive = knobVisual.y > 0.22;
  const leftActive = knobVisual.x < -0.22;
  const rightActive = knobVisual.x > 0.22;

  return (
    <div
      className="flex flex-col items-center justify-center gamepad-surface"
      style={{
        transform: `translateY(${verticalOffset}px)`,
        opacity,
      }}
    >
      <div
        ref={baseRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onContextMenu={(e) => e.preventDefault()}
        role="slider"
        aria-label="Analog Steering Joystick"
        aria-valuetext={`Steering ${Math.round(knobVisual.x * 100)}%, Y ${Math.round(-knobVisual.y * 100)}%`}
        style={{
          width: `${baseSizePx}px`,
          height: `${baseSizePx}px`,
          borderColor: isActive ? accentColor : `${accentColor}99`,
          boxShadow: isActive
            ? `0 0 28px ${accentColor}99, inset 0 0 16px ${accentColor}40`
            : `0 0 16px ${accentColor}45, inset 0 0 10px ${accentColor}20`,
        }}
        className="relative rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing transition-shadow duration-150 bg-[#080B14]/75 border-2"
      >
        <div
          className="absolute inset-3.5 rounded-full border transition-colors pointer-events-none"
          style={{ borderColor: isActive ? `${accentColor}80` : `${accentColor}30` }}
        />

        <div className="absolute inset-x-7 h-px bg-[#00E5FF]/15 pointer-events-none" />
        <div className="absolute inset-y-7 w-px bg-[#00E5FF]/15 pointer-events-none" />

        <ChevronUp
          className={`absolute top-2.5 w-4 h-4 pointer-events-none transition-all duration-100 ${
            upActive ? 'text-[#A3FF12] scale-125' : 'text-[#94A3B8]/60'
          }`}
        />
        <ChevronDown
          className={`absolute bottom-2.5 w-4 h-4 pointer-events-none transition-all duration-100 ${
            downActive ? 'text-rose-400 scale-125' : 'text-[#94A3B8]/60'
          }`}
        />
        <ChevronLeft
          className={`absolute left-2.5 w-4 h-4 pointer-events-none transition-all duration-100 ${
            leftActive ? 'text-[#00E5FF] scale-125' : 'text-[#94A3B8]/60'
          }`}
        />
        <ChevronRight
          className={`absolute right-2.5 w-4 h-4 pointer-events-none transition-all duration-100 ${
            rightActive ? 'text-[#00E5FF] scale-125' : 'text-[#94A3B8]/60'
          }`}
        />

        <div
          style={{
            transform: `translate3d(${knobVisual.x * maxTravelPx}px, ${knobVisual.y * maxTravelPx}px, 0) scale(${
              isActive ? 1.08 : 1
            })`,
            transition: isActive ? 'none' : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
            background: isActive
              ? `linear-gradient(135deg, ${accentColor}, #8B5CF6)`
              : 'linear-gradient(135deg, #1E293B, #0F172A)',
            borderColor: isActive ? '#FFFFFF' : `${accentColor}AA`,
            boxShadow: isActive ? `0 0 24px ${accentColor}AA` : undefined,
          }}
          className="w-[42%] h-[42%] rounded-full pointer-events-none flex items-center justify-center border-2 shadow-lg"
        >
          <div className="w-[46%] h-[46%] rounded-full border border-white/35 bg-[#080B14]/65" />
        </div>
      </div>

      <div className="mt-2 flex items-center gap-3 text-[11px] font-mono-tabular text-[#94A3B8]">
        <span>
          STEER:{' '}
          <strong className={Math.abs(knobVisual.x) > 0.08 ? 'text-[#00E5FF]' : 'text-white'}>
            {knobVisual.x.toFixed(2)}
          </strong>
        </span>
        <span className="text-slate-700" aria-hidden="true">
          ·
        </span>
        <span>
          Y:{' '}
          <strong className={Math.abs(knobVisual.y) > 0.08 ? 'text-[#8B5CF6]' : 'text-white'}>
            {(-knobVisual.y).toFixed(2)}
          </strong>
        </span>
      </div>
    </div>
  );
};
