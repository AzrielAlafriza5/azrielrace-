import React, { useState } from 'react';
import { X, Check, Gauge, Zap, Navigation, Flame, Sparkles } from 'lucide-react';
import { VEHICLE_CATALOG, getVehicleSpec } from '../../game/vehicles/vehicleCatalog';
import { GarageShowcaseCanvas } from '../../game/vehicles/GarageShowcaseCanvas';
import { CAR_PAINT_PALETTE } from '../../services/playerManager';
import { PlayerSlot } from '../../types/controller';

interface GarageModalProps {
  open: boolean;
  players?: PlayerSlot[];
  initialVehicleId?: string;
  initialColor?: string;
  onSelectForPlayer?: (controllerId: string, vehicleId: string, vehicleColor: string) => void;
  onSelectLocal?: (vehicleId: string, vehicleColor: string) => void;
  onClose: () => void;
}

const STAT_META = [
  { key: 'maxSpeed', label: 'Max Speed', icon: Gauge, color: '#00E5FF' },
  { key: 'acceleration', label: 'Acceleration', icon: Zap, color: '#A3FF12' },
  { key: 'handling', label: 'Handling', icon: Navigation, color: '#38BDF8' },
  { key: 'drift', label: 'Drift Control', icon: Sparkles, color: '#FACC15' },
  { key: 'nitro', label: 'Nitro Power', icon: Flame, color: '#EC4899' },
] as const;

export const GarageModal: React.FC<GarageModalProps> = ({
  open,
  players,
  initialVehicleId = 'speedster',
  initialColor = '#00E5FF',
  onSelectForPlayer,
  onSelectLocal,
  onClose,
}) => {
  const [activePlayerIdx, setActivePlayerIdx] = useState(0);
  const [localVehicleId, setLocalVehicleId] = useState(initialVehicleId);
  const [localColor, setLocalColor] = useState(initialColor);

  if (!open) return null;

  const activePlayer = players && players.length > 0 ? players[activePlayerIdx] || players[0] : null;
  const selectedVehicleId = activePlayer ? activePlayer.vehicleId : localVehicleId;
  const selectedColor = activePlayer ? activePlayer.vehicleColor : localColor;
  const spec = getVehicleSpec(selectedVehicleId);

  const applySelection = (vehicleId: string, colorHex: string) => {
    if (activePlayer && onSelectForPlayer) {
      onSelectForPlayer(activePlayer.controllerId, vehicleId, colorHex);
    } else {
      setLocalVehicleId(vehicleId);
      setLocalColor(colorHex);
      onSelectLocal?.(vehicleId, colorHex);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="3D Garage Customizer"
    >
      <div className="w-full max-w-6xl max-h-[92dvh] rounded-3xl bg-[#111827] border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#080B14] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              3D GARAGE SHOWCASE
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Putar model 3D, pilih mobil, dan atur warna cat balap
            </p>
          </div>

          {players && players.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {players.map((p, idx) => {
                const active = idx === activePlayerIdx;
                return (
                  <button
                    key={p.controllerId}
                    type="button"
                    onClick={() => setActivePlayerIdx(idx)}
                    style={{
                      borderColor: active ? p.colorHex : undefined,
                      backgroundColor: active ? `${p.colorHex}22` : undefined,
                      color: active ? p.colorHex : undefined,
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-display font-bold transition-colors cursor-pointer ${
                      active ? '' : 'bg-[#111827] border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    P{p.slot} · {p.name}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#00E5FF] text-[#080B14] font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>SELESAI</span>
            <X className="w-3.5 h-3.5 ml-1 opacity-70" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: 3D Preview + Stats */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="h-[260px] sm:h-[310px] rounded-2xl overflow-hidden border border-slate-700/70 bg-[#080B14] relative">
              <GarageShowcaseCanvas
                vehicleId={selectedVehicleId}
                paintColor={selectedColor}
                autoRotate
                interactive
              />
              <div className="absolute bottom-3 left-3 px-3 py-1 rounded-lg bg-[#080B14]/90 border border-slate-700/80 pointer-events-none">
                <span className="font-display text-sm font-bold text-white">{spec.name}</span>
                <span className="block text-[10px] text-[#94A3B8]">
                  Seret untuk memutar 360°
                </span>
              </div>
            </div>

            {/* 5 Stat Bars */}
            <div className="rounded-2xl bg-[#080B14] border border-slate-800 p-4 space-y-3">
              <p className="text-xs text-[#94A3B8]">{spec.tagline}</p>
              <div className="space-y-2.5">
                {STAT_META.map((stat) => {
                  const Icon = stat.icon;
                  const val = spec.stats[stat.key];
                  return (
                    <div key={stat.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-300 font-medium">
                          <Icon className="w-3.5 h-3.5" style={{ color: stat.color }} />
                          <span>{stat.label}</span>
                        </span>
                        <span className="font-mono-tabular font-bold text-white">{val}</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#111827] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${val}%`,
                            backgroundColor: stat.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Vehicle Catalog + Paint Swatches */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-200 mb-3 uppercase tracking-wider">
                Pilih Mobil ({VEHICLE_CATALOG.length} Tersedia)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {VEHICLE_CATALOG.map((car) => {
                  const isSelected = car.id === selectedVehicleId;
                  return (
                    <button
                      key={car.id}
                      type="button"
                      onClick={() => applySelection(car.id, car.defaultColor)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[104px] ${
                        isSelected
                          ? 'bg-[#00E5FF]/12 border-[#00E5FF] glow-cyan'
                          : 'bg-[#080B14] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: car.defaultColor }}
                        />
                        {isSelected && (
                          <span className="text-[10px] font-display font-bold text-[#00E5FF]">
                            AKTIF
                          </span>
                        )}
                      </div>
                      <div className="mt-2">
                        <span className="font-display text-sm font-bold text-white block leading-tight">
                          {car.name}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-[#94A3B8] mt-1 block">
                          SPD {car.stats.maxSpeed} · DRF {car.stats.drift}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-bold text-slate-200 mb-3 uppercase tracking-wider">
                Pilih Warna Cat
              </h3>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                {CAR_PAINT_PALETTE.map((paint) => {
                  const active = paint.hex.toLowerCase() === selectedColor.toLowerCase();
                  return (
                    <button
                      key={paint.hex}
                      type="button"
                      onClick={() => applySelection(selectedVehicleId, paint.hex)}
                      title={paint.name}
                      className={`min-h-[48px] rounded-xl border-2 flex items-center justify-center transition-transform cursor-pointer ${
                        active
                          ? 'border-white scale-105 shadow-lg'
                          : 'border-slate-700 hover:scale-105'
                      }`}
                      style={{ backgroundColor: paint.hex }}
                    >
                      {active && <Check className="w-4 h-4 text-[#080B14] stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
