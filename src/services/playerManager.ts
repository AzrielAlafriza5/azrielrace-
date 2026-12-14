import { PlayerSlotNumber } from '../types/controller';

export const PLAYER_COLORS: Record<
  PlayerSlotNumber,
  { name: string; hex: string; badgeClass: string; borderClass: string }
> = {
  1: {
    name: 'Cyan',
    hex: '#00E5FF',
    badgeClass: 'bg-[#00E5FF]/15 text-[#00E5FF] border-[#00E5FF]/45',
    borderClass: 'border-[#00E5FF]',
  },
  2: {
    name: 'Magenta',
    hex: '#EC4899',
    badgeClass: 'bg-[#EC4899]/15 text-[#F472B6] border-[#EC4899]/45',
    borderClass: 'border-[#EC4899]',
  },
  3: {
    name: 'Lime',
    hex: '#A3FF12',
    badgeClass: 'bg-[#A3FF12]/15 text-[#A3FF12] border-[#A3FF12]/45',
    borderClass: 'border-[#A3FF12]',
  },
  4: {
    name: 'Orange',
    hex: '#F97316',
    badgeClass: 'bg-[#F97316]/15 text-[#FB923C] border-[#F97316]/45',
    borderClass: 'border-[#F97316]',
  },
};

export const CAR_PAINT_PALETTE = [
  { name: 'Cyber Cyan', hex: '#00E5FF' },
  { name: 'Neon Magenta', hex: '#EC4899' },
  { name: 'Hyper Lime', hex: '#A3FF12' },
  { name: 'Solar Orange', hex: '#F97316' },
  { name: 'Volt Purple', hex: '#8B5CF6' },
  { name: 'Crimson Red', hex: '#EF4444' },
  { name: 'Sunburst Gold', hex: '#FACC15' },
  { name: 'Glacier White', hex: '#F8FAFC' },
];

export function formatRaceTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00.00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(
    centis
  ).padStart(2, '0')}`;
}
