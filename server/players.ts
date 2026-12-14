export type PlayerSlotNumber = 1 | 2 | 3 | 4;

export type PlayerConnectionStatus = 'waiting' | 'connected' | 'ready' | 'disconnected';

export interface PlayerSlot {
  slot: PlayerSlotNumber;
  controllerId: string; // 'player1' | 'player2' | 'player3' | 'player4'
  name: string;
  avatar: string;
  colorName: string;
  colorHex: string;
  status: PlayerConnectionStatus;
  vehicleId: string;
  vehicleColor: string;
  connectionId: string | null;
  sessionToken: string | null;
  latencyMs: number | null;
  connectedAt: number | null;
  lastHeartbeat: number;
}

export const PLAYER_IDENTITY_CONFIG: Record<
  PlayerSlotNumber,
  { controllerId: string; defaultName: string; avatar: string; colorName: string; colorHex: string }
> = {
  1: {
    controllerId: 'player1',
    defaultName: 'PLAYER 1',
    avatar: 'P1',
    colorName: 'Cyan',
    colorHex: '#00E5FF',
  },
  2: {
    controllerId: 'player2',
    defaultName: 'PLAYER 2',
    avatar: 'P2',
    colorName: 'Magenta',
    colorHex: '#EC4899',
  },
  3: {
    controllerId: 'player3',
    defaultName: 'PLAYER 3',
    avatar: 'P3',
    colorName: 'Lime',
    colorHex: '#A3FF12',
  },
  4: {
    controllerId: 'player4',
    defaultName: 'PLAYER 4',
    avatar: 'P4',
    colorName: 'Orange',
    colorHex: '#F97316',
  },
};

export const DEFAULT_VEHICLES_BY_SLOT: Record<PlayerSlotNumber, string> = {
  1: 'speedster',
  2: 'thunder-gt',
  3: 'neon-drift',
  4: 'nitro-beast',
};

export function createPlayerSlot(slot: PlayerSlotNumber): PlayerSlot {
  const cfg = PLAYER_IDENTITY_CONFIG[slot];
  return {
    slot,
    controllerId: cfg.controllerId,
    name: cfg.defaultName,
    avatar: cfg.avatar,
    colorName: cfg.colorName,
    colorHex: cfg.colorHex,
    status: 'waiting',
    vehicleId: DEFAULT_VEHICLES_BY_SLOT[slot],
    vehicleColor: cfg.colorHex,
    connectionId: null,
    sessionToken: null,
    latencyMs: null,
    connectedAt: null,
    lastHeartbeat: 0,
  };
}

export function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/[^\w\s-]/g, '').slice(0, 16);
  return cleaned || fallback;
}

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

export function sanitizeVehicleId(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/[^a-z0-9-]/gi, '').slice(0, 24);
  return cleaned || fallback;
}
