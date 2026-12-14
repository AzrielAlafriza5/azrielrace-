import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  WifiOff,
  Smartphone,
  CarFront,
  UserX,
  Trash2,
  Edit3,
  Check,
} from 'lucide-react';
import { PlayerSlot, PlayerSlotNumber } from '../../types/controller';
import { getVehicleSpec } from '../../game/vehicles/vehicleCatalog';

interface PlayerSlotCardProps {
  player: PlayerSlot;
  canRemove: boolean;
  onUpdatePlayer: (
    controllerId: string,
    patch: { name?: string; vehicleId?: string; vehicleColor?: string; ready?: boolean }
  ) => void;
  onKickPlayer: (slot: PlayerSlotNumber) => void;
  onRemoveSlot: (slot: PlayerSlotNumber) => void;
  onOpenGarage: () => void;
}

const STATUS_BADGE: Record<
  PlayerSlot['status'],
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  waiting: {
    label: 'Menunggu Scan QR',
    className: 'bg-slate-800/90 text-amber-300 border-amber-500/35',
    icon: Clock,
  },
  connected: {
    label: 'HP Terhubung',
    className: 'bg-[#00E5FF]/15 text-[#00E5FF] border-[#00E5FF]/45',
    icon: Smartphone,
  },
  ready: {
    label: 'Siap Balapan',
    className: 'bg-[#A3FF12]/15 text-[#A3FF12] border-[#A3FF12]/50',
    icon: CheckCircle2,
  },
  disconnected: {
    label: 'HP Terputus',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/45',
    icon: WifiOff,
  },
};

export const PlayerSlotCard: React.FC<PlayerSlotCardProps> = ({
  player,
  canRemove,
  onUpdatePlayer,
  onKickPlayer,
  onRemoveSlot,
  onOpenGarage,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(player.name);

  const badge = STATUS_BADGE[player.status];
  const StatusIcon = badge.icon;
  const spec = getVehicleSpec(player.vehicleId);

  const saveName = () => {
    const clean = draftName.trim();
    if (clean && clean !== player.name) {
      onUpdatePlayer(player.controllerId, { name: clean });
    }
    setEditingName(false);
  };

  return (
    <div
      className="rounded-2xl bg-[#111827] border p-4 transition-all flex flex-col gap-3"
      style={{
        borderColor:
          player.status === 'ready' || player.status === 'connected'
            ? `${player.colorHex}80`
            : 'rgba(51,65,85,0.75)',
      }}
    >
      {/* Top Row: Player Slot Identity + Status Badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center font-display font-bold text-sm shrink-0 border"
            style={{
              backgroundColor: `${player.colorHex}20`,
              borderColor: player.colorHex,
              color: player.colorHex,
            }}
          >
            P{player.slot}
          </div>
          <div className="min-w-0">
            {editingName ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveName()}
                  maxLength={18}
                  autoFocus
                  className="w-28 px-2 py-0.5 rounded bg-[#080B14] border border-[#00E5FF] text-xs text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={saveName}
                  className="p-1 rounded bg-[#A3FF12] text-[#080B14] cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="font-display text-sm font-bold text-white truncate">
                  {player.name}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(player.name);
                    setEditingName(true);
                  }}
                  className="text-slate-500 hover:text-white cursor-pointer"
                  title="Edit nama pemain"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
              </div>
            )}
            <span className="block text-[10px] font-mono-tabular text-[#94A3B8]">
              {player.colorName} · {player.controllerId}
              {player.latencyMs !== null ? ` · ${player.latencyMs}ms` : ''}
            </span>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 shrink-0 ${badge.className}`}
        >
          <StatusIcon className="w-3 h-3" />
          <span>{badge.label}</span>
        </span>
      </div>

      {/* Vehicle Info + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
        <button
          type="button"
          onClick={onOpenGarage}
          className="px-2.5 py-1.5 rounded-xl bg-[#080B14] hover:bg-slate-900 border border-slate-800 flex items-center gap-2 text-xs text-slate-200 cursor-pointer"
        >
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ backgroundColor: player.vehicleColor }}
          />
          <CarFront className="w-3.5 h-3.5 text-[#00E5FF]" />
          <span className="font-medium">{spec.name}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={player.status !== 'connected' && player.status !== 'ready'}
            onClick={() =>
              onUpdatePlayer(player.controllerId, { ready: player.status !== 'ready' })
            }
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-display font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
              player.status === 'ready'
                ? 'bg-[#A3FF12] border-[#A3FF12] text-[#080B14]'
                : 'bg-[#080B14] border-slate-700 text-slate-300 hover:border-[#A3FF12]'
            }`}
            title={
              player.status === 'connected' || player.status === 'ready'
                ? 'Toggle Ready status'
                : 'Scan QR Code terlebih dahulu untuk mengaktifkan pemain ini'
            }
          >
            {player.status === 'ready' ? 'READY ✓' : 'SET READY'}
          </button>

          {(player.status === 'connected' || player.status === 'ready') && player.connectionId && (
            <button
              type="button"
              onClick={() => onKickPlayer(player.slot)}
              className="p-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 text-amber-300 cursor-pointer"
              title="Reset / Lepas perangkat dari slot ini"
            >
              <UserX className="w-3.5 h-3.5" />
            </button>
          )}

          {canRemove && (
            <button
              type="button"
              onClick={() => onRemoveSlot(player.slot)}
              className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-300 cursor-pointer"
              title="Hapus slot pemain"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
