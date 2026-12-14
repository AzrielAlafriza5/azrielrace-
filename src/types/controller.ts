export const PROTOCOL_VERSION = '1.0';

export interface AnalogVector {
  x: number;
  y: number;
}

export interface AnalogState {
  x: number;
  y: number;
  steering: number;
}

export interface ButtonState {
  accelerate: boolean;
  brake: boolean;
  drift: boolean;
  item: boolean;
  boost: boolean;
  horn: boolean;
  start: boolean;
  select: boolean;
  leftTrigger: boolean;
  rightTrigger: boolean;
}

export type ButtonKey = keyof ButtonState;

export type PhysicalButtonId =
  | 'A'
  | 'B'
  | 'X'
  | 'Y'
  | 'L'
  | 'R'
  | 'HORN'
  | 'START'
  | 'SELECT';

export type PhysicalPressMap = Record<PhysicalButtonId, boolean>;

export interface ControllerInputPayload {
  type: 'controller_input';
  protocolVersion: string;
  controllerId: string;
  roomId?: string;
  timestamp: number;
  analog: AnalogState;
  buttons: ButtonState;
}

export type ConnectionStatusType =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface ActiveControllerSummary {
  connectionId: string;
  controllerId: string;
  roomId?: string | null;
  connectedAt: number;
  lastHeartbeat: number;
}

export interface ServerInfoResponse {
  port: number;
  wsDefaultPort?: number;
  localIps: string[];
  primaryIp: string;
  hostname: string;
  wsPaths: string[];
  activeControllers: ActiveControllerSummary[];
  activeGameReceivers: number;
  protocolVersion: string;
}

export type PlayerSlotNumber = 1 | 2 | 3 | 4;

export type PlayerConnectionStatus = 'waiting' | 'connected' | 'ready' | 'disconnected';

export interface PlayerSlot {
  slot: PlayerSlotNumber;
  controllerId: string;
  name: string;
  avatar: string;
  colorName: string;
  colorHex: string;
  status: PlayerConnectionStatus;
  vehicleId: string;
  vehicleColor: string;
  connectionId: string | null;
  sessionToken?: string | null;
  latencyMs: number | null;
  connectedAt: number | null;
  lastHeartbeat?: number;
}

export type RoomMatchStatus = 'lobby' | 'countdown' | 'racing' | 'finished';

export interface RaceResultEntry {
  slot: PlayerSlotNumber;
  controllerId: string;
  name: string;
  colorHex: string;
  vehicleId: string;
  position: number;
  totalTimeMs: number;
  lapsCompleted: number;
  bestLapMs: number;
  finished: boolean;
}

export interface RoomState {
  roomId: string;
  roomToken: string;
  maxPlayers: number;
  trackId: string;
  totalLaps: number;
  status: RoomMatchStatus;
  createdAt: number;
  players: PlayerSlot[];
  results: RaceResultEntry[];
}

export interface WebSocketStateSnapshot {
  status: ConnectionStatusType;
  host: string;
  port: string;
  controllerId: string;
  connectionId: string | null;
  roomId: string | null;
  assignedSlot: PlayerSlotNumber | null;
  assignedPlayer: PlayerSlot | null;
  latencyMs: number | null;
  lastError: string | null;
  disconnectedUnexpectedly: boolean;
  packetsSent: number;
  lastServerTime: number | null;
}

export interface ControllerPreferences {
  analogSensitivity: number;
  analogDeadzone: number;
  buttonSize: number;
  buttonOpacity: number;
  buttonOffsetY: number;
  buttonSpread: number;
  handedness: 'right' | 'left';
  hapticsEnabled: boolean;
  autoReconnect: boolean;
  calibrationOffset: AnalogVector;
  lastIp: string;
  lastPort: string;
  lastControllerId: string;
}

export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ConsoleSettings {
  graphicsQuality: GraphicsQuality;
  soundEnabled: boolean;
  musicEnabled: boolean;
  showMinimap: boolean;
}

export type PowerUpType = 'speed_boost' | 'shield' | 'oil_trap' | 'rocket' | 'slow_down';

export const NEUTRAL_ANALOG: AnalogState = { x: 0, y: 0, steering: 0 };

export const NEUTRAL_BUTTONS: ButtonState = {
  accelerate: false,
  brake: false,
  drift: false,
  item: false,
  boost: false,
  horn: false,
  start: false,
  select: false,
  leftTrigger: false,
  rightTrigger: false,
};

export const INITIAL_PHYSICAL_PRESSES: PhysicalPressMap = {
  A: false,
  B: false,
  X: false,
  Y: false,
  L: false,
  R: false,
  HORN: false,
  START: false,
  SELECT: false,
};

export const DEFAULT_PREFERENCES: ControllerPreferences = {
  analogSensitivity: 1.0,
  analogDeadzone: 0.06,
  buttonSize: 1.0,
  buttonOpacity: 1.0,
  buttonOffsetY: 0,
  buttonSpread: 1.0,
  handedness: 'right',
  hapticsEnabled: true,
  autoReconnect: true,
  calibrationOffset: { x: 0, y: 0 },
  lastIp: '',
  lastPort: '3000',
  lastControllerId: 'player1',
};

export const DEFAULT_CONSOLE_SETTINGS: ConsoleSettings = {
  graphicsQuality: 'MEDIUM',
  soundEnabled: true,
  musicEnabled: true,
  showMinimap: true,
};
