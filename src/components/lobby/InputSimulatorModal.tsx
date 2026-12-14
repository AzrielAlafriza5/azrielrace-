import React, { useState } from 'react';
import { X, Gamepad2 } from 'lucide-react';
import {
  ControllerInputPayload,
  NEUTRAL_ANALOG,
  NEUTRAL_BUTTONS,
  PlayerSlot,
} from '../../types/controller';

interface InputSimulatorModalProps {
  open: boolean;
  players: PlayerSlot[];
  onInjectInput: (payload: ControllerInputPayload) => void;
  onClose: () => void;
}

export const InputSimulatorModal: React.FC<InputSimulatorModalProps> = ({
  open,
  players,
  onInjectInput,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState(players[0]?.controllerId || 'player1');
  const [steer, setSteer] = useState(0);
  const [buttons, setButtons] = useState({ ...NEUTRAL_BUTTONS });

  if (!open) return null;

  const emit = (nextSteer: number, nextButtons: typeof NEUTRAL_BUTTONS) => {
    onInjectInput({
      type: 'controller_input',
      protocolVersion: '1.0',
      controllerId: selectedId,
      timestamp: Date.now(),
      analog: {
        ...NEUTRAL_ANALOG,
        x: nextSteer,
        steering: nextSteer,
      },
      buttons: nextButtons,
    });
  };

  const toggleBtn = (key: keyof typeof NEUTRAL_BUTTONS, pressed: boolean) => {
    const next = { ...buttons, [key]: pressed };
    setButtons(next);
    emit(steer, next);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Internal Multi-Player Input Simulator"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-[#080B14] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-[#8B5CF6]" />
            <h3 className="font-display text-sm font-bold text-white">
              Internal Input Simulator (Desktop Testing)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <p className="text-xs text-[#94A3B8]">
            Gunakan panel internal ini untuk menguji kontrol per slot pemain tanpa ponsel fisik.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {players.map((p) => (
              <button
                key={p.controllerId}
                type="button"
                onClick={() => setSelectedId(p.controllerId)}
                style={{
                  borderColor: selectedId === p.controllerId ? p.colorHex : undefined,
                  color: selectedId === p.controllerId ? p.colorHex : undefined,
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-display font-bold cursor-pointer ${
                  selectedId === p.controllerId
                    ? 'bg-slate-900'
                    : 'bg-[#080B14] border-slate-700 text-slate-400'
                }`}
              >
                P{p.slot} ({p.name})
              </button>
            ))}
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Simulated Steering</span>
              <span className="font-mono-tabular text-[#00E5FF]">{steer.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={steer}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSteer(v);
                emit(v, buttons);
              }}
              className="w-full accent-[#00E5FF]"
            />
          </label>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['accelerate', 'A · GAS'],
                ['brake', 'B · BRAKE'],
                ['drift', 'Y · DRIFT'],
                ['item', 'X · ITEM'],
                ['boost', 'R · BOOST'],
                ['horn', 'HORN'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onPointerDown={() => toggleBtn(key, true)}
                onPointerUp={() => toggleBtn(key, false)}
                onPointerCancel={() => toggleBtn(key, false)}
                className={`min-h-[44px] rounded-xl border text-xs font-display font-bold cursor-pointer ${
                  buttons[key]
                    ? 'bg-[#A3FF12] border-white text-[#080B14]'
                    : 'bg-[#080B14] border-slate-700 text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setSteer(0);
              setButtons({ ...NEUTRAL_BUTTONS });
              emit(0, { ...NEUTRAL_BUTTONS });
            }}
            className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
          >
            Reset Semua Input ke Netral
          </button>
        </div>
      </div>
    </div>
  );
};
