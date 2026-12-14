import React from 'react';
import { X, Crosshair, RotateCcw, Vibrate, Hand } from 'lucide-react';
import { AnalogVector, ControllerPreferences } from '../../types/controller';
import { isHapticsSupported } from '../../utils/haptics';

interface ControllerSettingsProps {
  open: boolean;
  preferences: ControllerPreferences;
  currentRawAnalog: AnalogVector;
  onClose: () => void;
  onUpdate: (next: ControllerPreferences) => void;
  onCalibrateCenter: () => void;
  onResetDefaults: () => void;
}

export const ControllerSettings: React.FC<ControllerSettingsProps> = ({
  open,
  preferences,
  currentRawAnalog,
  onClose,
  onUpdate,
  onCalibrateCenter,
  onResetDefaults,
}) => {
  if (!open) return null;

  const hapticsSupported = isHapticsSupported();

  const updateField = <K extends keyof ControllerPreferences>(
    key: K,
    value: ControllerPreferences[K]
  ) => {
    onUpdate({
      ...preferences,
      [key]: value,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Controller"
    >
      <div className="w-full max-w-xl max-h-[90dvh] rounded-2xl bg-[#111827] border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-700/70 flex items-center justify-between bg-[#080B14]">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Pengaturan Controller
            </h2>
            <p className="text-[11px] text-[#94A3B8]">
              Disimpan otomatis ke LocalStorage perangkat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Tutup pengaturan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-sm">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Hand className="w-4 h-4 text-[#00E5FF]" />
              <span>Mode Controller (Kiri / Kanan)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updateField('handedness', 'right')}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  preferences.handedness === 'right'
                    ? 'bg-[#00E5FF]/15 border-[#00E5FF] text-[#00E5FF]'
                    : 'bg-[#080B14] border-slate-700 text-[#94A3B8] hover:text-white'
                }`}
              >
                Mode Kanan (Analog Kiri · ABXY Kanan)
              </button>
              <button
                type="button"
                onClick={() => updateField('handedness', 'left')}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  preferences.handedness === 'left'
                    ? 'bg-[#8B5CF6]/20 border-[#8B5CF6] text-purple-200'
                    : 'bg-[#080B14] border-slate-700 text-[#94A3B8] hover:text-white'
                }`}
              >
                Mode Kiri (ABXY Kiri · Analog Kanan)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-200 font-medium">Sensitivitas Analog</span>
                <span className="font-mono-tabular text-[#00E5FF]">
                  {preferences.analogSensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={preferences.analogSensitivity}
                onChange={(e) => updateField('analogSensitivity', Number(e.target.value))}
                className="w-full accent-[#00E5FF] cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-200 font-medium">Dead Zone Analog</span>
                <span className="font-mono-tabular text-[#8B5CF6]">
                  {Math.round(preferences.analogDeadzone * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.25}
                step={0.01}
                value={preferences.analogDeadzone}
                onChange={(e) => updateField('analogDeadzone', Number(e.target.value))}
                className="w-full accent-[#8B5CF6] cursor-pointer"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-200 font-medium">Ukuran Tombol</span>
                <span className="font-mono-tabular text-[#00E5FF]">
                  {Math.round(preferences.buttonSize * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.3}
                step={0.05}
                value={preferences.buttonSize}
                onChange={(e) => updateField('buttonSize', Number(e.target.value))}
                className="w-full accent-[#00E5FF] cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-200 font-medium">Opacity Tombol</span>
                <span className="font-mono-tabular text-[#A3FF12]">
                  {Math.round(preferences.buttonOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.45}
                max={1.0}
                step={0.05}
                value={preferences.buttonOpacity}
                onChange={(e) => updateField('buttonOpacity', Number(e.target.value))}
                className="w-full accent-[#A3FF12] cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-200 font-medium">Jarak Tombol</span>
                <span className="font-mono-tabular text-[#00E5FF]">
                  {Math.round(preferences.buttonSpread * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.25}
                step={0.05}
                value={preferences.buttonSpread}
                onChange={(e) => updateField('buttonSpread', Number(e.target.value))}
                className="w-full accent-[#00E5FF] cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-200 font-medium">Posisi Vertikal Tombol</span>
                <span className="font-mono-tabular text-[#8B5CF6]">
                  {preferences.buttonOffsetY > 0
                    ? `+${preferences.buttonOffsetY}`
                    : preferences.buttonOffsetY}{' '}
                  px
                </span>
              </div>
              <input
                type="range"
                min={-24}
                max={24}
                step={2}
                value={preferences.buttonOffsetY}
                onChange={(e) => updateField('buttonOffsetY', Number(e.target.value))}
                className="w-full accent-[#8B5CF6] cursor-pointer"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => updateField('hapticsEnabled', !preferences.hapticsEnabled)}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-left transition-colors cursor-pointer ${
                preferences.hapticsEnabled
                  ? 'bg-[#00E5FF]/10 border-[#00E5FF]/50 text-white'
                  : 'bg-[#080B14] border-slate-700 text-[#94A3B8]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Vibrate className="w-4 h-4 text-[#00E5FF]" />
                <div>
                  <span className="block text-xs font-semibold">Haptic Feedback</span>
                  <span className="block text-[10px] text-[#94A3B8]">
                    {hapticsSupported ? 'Didukung perangkat' : 'Tidak didukung browser ini'}
                  </span>
                </div>
              </div>
              <span className="font-mono-tabular text-xs font-bold">
                {preferences.hapticsEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => updateField('autoReconnect', !preferences.autoReconnect)}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-left transition-colors cursor-pointer ${
                preferences.autoReconnect
                  ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/55 text-white'
                  : 'bg-[#080B14] border-slate-700 text-[#94A3B8]'
              }`}
            >
              <div>
                <span className="block text-xs font-semibold">Auto-Reconnect</span>
                <span className="block text-[10px] text-[#94A3B8]">
                  Sambung ulang otomatis jika putus
                </span>
              </div>
              <span className="font-mono-tabular text-xs font-bold">
                {preferences.autoReconnect ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-[#080B14] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold text-white">Kalibrasi Analog</span>
              <span className="block text-[11px] font-mono-tabular text-[#94A3B8] mt-0.5">
                Offset: X {preferences.calibrationOffset.x.toFixed(3)} · Y{' '}
                {preferences.calibrationOffset.y.toFixed(3)} (Raw: {currentRawAnalog.x.toFixed(2)},{' '}
                {currentRawAnalog.y.toFixed(2)})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCalibrateCenter}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF]/45 text-[#00E5FF] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Kalibrasi Tengah</span>
              </button>
              <button
                type="button"
                onClick={onResetDefaults}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
