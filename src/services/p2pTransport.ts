import Peer, { DataConnection } from 'peerjs';
import {
  ControllerInputPayload,
  NEUTRAL_ANALOG,
  NEUTRAL_BUTTONS,
  PlayerSlot,
  PlayerSlotNumber,
  PROTOCOL_VERSION,
  RaceResultEntry,
  RoomMatchStatus,
  RoomState,
} from '../types/controller';

export const P2P_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export type P2PHostStatus = 'idle' | 'connecting' | 'ready' | 'error';

export function getHostPeerId(roomId: string, roomToken: string): string {
  const cleanRoom = roomId.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanToken = roomToken.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return `azril-${cleanRoom}-${cleanToken}`;
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

const P2P_PLAYER_CONFIG: Record<
  PlayerSlotNumber,
  { controllerId: string; defaultName: string; avatar: string; colorName: string; colorHex: string; defaultVehicle: string }
> = {
  1: {
    controllerId: 'player1',
    defaultName: 'PLAYER 1',
    avatar: 'P1',
    colorName: 'Cyan',
    colorHex: '#00E5FF',
    defaultVehicle: 'speedster',
  },
  2: {
    controllerId: 'player2',
    defaultName: 'PLAYER 2',
    avatar: 'P2',
    colorName: 'Magenta',
    colorHex: '#EC4899',
    defaultVehicle: 'thunder-gt',
  },
  3: {
    controllerId: 'player3',
    defaultName: 'PLAYER 3',
    avatar: 'P3',
    colorName: 'Lime',
    colorHex: '#A3FF12',
    defaultVehicle: 'neon-drift',
  },
  4: {
    controllerId: 'player4',
    defaultName: 'PLAYER 4',
    avatar: 'P4',
    colorName: 'Orange',
    colorHex: '#F97316',
    defaultVehicle: 'nitro-beast',
  },
};

function createBrowserPlayerSlot(slot: PlayerSlotNumber): PlayerSlot {
  const cfg = P2P_PLAYER_CONFIG[slot];
  return {
    slot,
    controllerId: cfg.controllerId,
    name: cfg.defaultName,
    avatar: cfg.avatar,
    colorName: cfg.colorName,
    colorHex: cfg.colorHex,
    status: 'waiting',
    vehicleId: cfg.defaultVehicle,
    vehicleColor: cfg.colorHex,
    connectionId: null,
    sessionToken: null,
    latencyMs: null,
    connectedAt: null,
    lastHeartbeat: 0,
  };
}

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/[^\w\s-]/g, '').slice(0, 16);
  return cleaned || fallback;
}

function sanitizeColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeVehicle(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/[^a-z0-9-]/gi, '').slice(0, 24);
  return cleaned || fallback;
}

function clampAnalog(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(-1, Math.min(1, Math.round(val * 1000) / 1000));
}

function createNeutralPacket(controllerId: string, roomId: string): ControllerInputPayload {
  return {
    type: 'controller_input',
    protocolVersion: PROTOCOL_VERSION,
    controllerId,
    roomId,
    timestamp: Date.now(),
    analog: { ...NEUTRAL_ANALOG },
    buttons: { ...NEUTRAL_BUTTONS },
  };
}

interface PeerClientRecord {
  conn: DataConnection;
  connectionId: string;
  controllerId: string;
  slot: PlayerSlotNumber;
  lastHeartbeat: number;
}

export class P2PRoomHost {
  private peer: Peer | null = null;
  private room: RoomState;
  private clients = new Map<string, PeerClientRecord>();
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;

  private onRoomUpdate: (room: RoomState | null) => void;
  private onStatusUpdate: (status: P2PHostStatus, error: string | null) => void;
  private onInputPacket: (payload: ControllerInputPayload) => void;

  constructor(callbacks: {
    onRoomUpdate: (room: RoomState | null) => void;
    onStatusUpdate: (status: P2PHostStatus, error: string | null) => void;
    onInputPacket: (payload: ControllerInputPayload) => void;
  }) {
    this.onRoomUpdate = callbacks.onRoomUpdate;
    this.onStatusUpdate = callbacks.onStatusUpdate;
    this.onInputPacket = callbacks.onInputPacket;

    this.room = {
      roomId: `ROOM${randomHex(2)}`,
      roomToken: randomHex(4),
      maxPlayers: 1,
      trackId: 'green-valley',
      totalLaps: 3,
      status: 'lobby',
      createdAt: Date.now(),
      players: [createBrowserPlayerSlot(1)],
      results: [],
    };
  }

  public start(): RoomState {
    this.emitRoom();
    this.initPeer();
    this.startWatchdog();
    return this.cloneRoom();
  }

  public retryPeer(): void {
    if (this.destroyed) return;
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    this.initPeer();
  }

  private initPeer(): void {
    this.onStatusUpdate('connecting', null);
    const peerId = getHostPeerId(this.room.roomId, this.room.roomToken);

    try {
      const peer = new Peer(peerId, {
        debug: 1,
        config: { iceServers: P2P_ICE_SERVERS },
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.onStatusUpdate('ready', null);
      });

      peer.on('connection', (conn) => {
        if (this.destroyed) {
          conn.close();
          return;
        }
        this.handleIncomingConnection(conn);
      });

      peer.on('disconnected', () => {
        if (!this.destroyed && peer && !peer.destroyed) {
          try {
            peer.reconnect();
          } catch {
            // Ignore
          }
        }
      });

      peer.on('error', (err) => {
        if (this.destroyed || this.peer !== peer) return;
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Gagal menghubungkan ke server sinyal P2P.';
        this.onStatusUpdate('error', msg);
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebRTC PeerJS tidak tersedia di browser.';
      this.onStatusUpdate('error', msg);
    }
  }

  private handleIncomingConnection(conn: DataConnection): void {
    let assignedRecord: PeerClientRecord | null = null;

    const handleJoin = (joinRoomToken?: string, preferredSessionToken?: string | null) => {
      if (assignedRecord) return;

      const normalizedToken = (joinRoomToken || '').trim().toUpperCase();
      if (normalizedToken !== this.room.roomToken) {
        this.sendToConn(conn, {
          type: 'room_error',
          error: 'Token room tidak valid. Scan ulang QR Code dari layar laptop.',
        });
        setTimeout(() => conn.close(), 150);
        return;
      }

      const connectionId = `P2P-${randomHex(2)}`;
      let target: PlayerSlot | undefined;

      if (preferredSessionToken) {
        target = this.room.players.find(
          (p) =>
            p.sessionToken === preferredSessionToken &&
            (p.status === 'disconnected' || p.status === 'waiting')
        );
      }

      if (!target) {
        target = this.room.players.find(
          (p) => p.status === 'waiting' || p.status === 'disconnected'
        );
      }

      if (!target && this.room.players.length < 4) {
        const nextSlot = (this.room.players.length + 1) as PlayerSlotNumber;
        target = createBrowserPlayerSlot(nextSlot);
        this.room.players.push(target);
        this.room.maxPlayers = this.room.players.length;
      }

      if (!target) {
        this.sendToConn(conn, {
          type: 'room_error',
          error: 'Room sudah penuh (maksimal 4 pemain).',
        });
        setTimeout(() => conn.close(), 150);
        return;
      }

      const sessionToken = target.sessionToken || randomHex(6);
      const now = Date.now();
      target.connectionId = connectionId;
      target.sessionToken = sessionToken;
      target.status = 'connected';
      target.connectedAt = target.connectedAt || now;
      target.lastHeartbeat = now;

      assignedRecord = {
        conn,
        connectionId,
        controllerId: target.controllerId,
        slot: target.slot,
        lastHeartbeat: now,
      };
      this.clients.set(connectionId, assignedRecord);

      this.sendToConn(conn, {
        type: 'welcome',
        protocolVersion: PROTOCOL_VERSION,
        connectionId,
        role: 'controller',
        roomId: this.room.roomId,
        controllerId: target.controllerId,
        slot: target.slot,
        player: { ...target },
        sessionToken,
        room: this.getControllerRoomSummary(),
        serverTime: now,
      });

      this.broadcastRoomState();
    };

    conn.on('open', () => {
      const meta = (conn.metadata || {}) as { token?: string; sessionToken?: string };
      if (meta.token) {
        handleJoin(meta.token, meta.sessionToken || null);
      }
    });

    conn.on('data', (raw) => {
      let parsed: Record<string, unknown> | null = null;
      if (typeof raw === 'string') {
        try {
          parsed = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          return;
        }
      } else if (raw && typeof raw === 'object') {
        parsed = raw as Record<string, unknown>;
      }
      if (!parsed) return;

      const msgType = parsed.type;
      const nowTs = Date.now();

      if (msgType === 'p2p_join') {
        handleJoin(
          typeof parsed.roomToken === 'string' ? parsed.roomToken : undefined,
          typeof parsed.sessionToken === 'string' ? parsed.sessionToken : null
        );
        return;
      }

      if (!assignedRecord) return;
      assignedRecord.lastHeartbeat = nowTs;

      if (msgType === 'ping') {
        this.sendToConn(conn, {
          type: 'pong',
          protocolVersion: PROTOCOL_VERSION,
          timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : nowTs,
          serverTime: nowTs,
          connectionId: assignedRecord.connectionId,
        });
        return;
      }

      if (msgType === 'room_update_player' || msgType === 'player_update') {
        this.updatePlayer(assignedRecord.controllerId, {
          name: typeof parsed.name === 'string' ? parsed.name : undefined,
          vehicleId: typeof parsed.vehicleId === 'string' ? parsed.vehicleId : undefined,
          vehicleColor: typeof parsed.vehicleColor === 'string' ? parsed.vehicleColor : undefined,
          ready: typeof parsed.ready === 'boolean' ? parsed.ready : undefined,
        });
        return;
      }

      if (msgType === 'controller_input') {
        const analogRaw = (parsed.analog && typeof parsed.analog === 'object'
          ? parsed.analog
          : {}) as Record<string, unknown>;
        const buttonsRaw = (parsed.buttons && typeof parsed.buttons === 'object'
          ? parsed.buttons
          : {}) as Record<string, unknown>;

        const x = clampAnalog(analogRaw.x);
        const y = clampAnalog(analogRaw.y);
        const steering = clampAnalog(analogRaw.steering !== undefined ? analogRaw.steering : x);
        const leftTrigger = Boolean(buttonsRaw.leftTrigger);
        const rightTrigger = Boolean(buttonsRaw.rightTrigger);

        const packet: ControllerInputPayload = {
          type: 'controller_input',
          protocolVersion: PROTOCOL_VERSION,
          controllerId: assignedRecord.controllerId,
          roomId: this.room.roomId,
          timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : nowTs,
          analog: { x, y, steering },
          buttons: {
            accelerate: Boolean(buttonsRaw.accelerate),
            brake: Boolean(buttonsRaw.brake),
            drift: Boolean(buttonsRaw.drift) || leftTrigger,
            item: Boolean(buttonsRaw.item),
            boost: Boolean(buttonsRaw.boost) || rightTrigger,
            horn: Boolean(buttonsRaw.horn),
            start: Boolean(buttonsRaw.start),
            select: Boolean(buttonsRaw.select),
            leftTrigger,
            rightTrigger,
          },
        };

        const slotPlayer = this.room.players.find(
          (p) => p.connectionId === assignedRecord?.connectionId
        );
        if (slotPlayer) slotPlayer.lastHeartbeat = nowTs;

        this.onInputPacket(packet);
      }
    });

    const handleDisconnect = () => {
      if (!assignedRecord) return;
      const rec = assignedRecord;
      assignedRecord = null;
      this.clients.delete(rec.connectionId);
      this.onInputPacket(createNeutralPacket(rec.controllerId, this.room.roomId));

      const player = this.room.players.find((p) => p.connectionId === rec.connectionId);
      if (player) {
        player.connectionId = null;
        player.latencyMs = null;
        player.status = 'disconnected';
        this.broadcastRoomState();
      }
    };

    conn.on('close', handleDisconnect);
    conn.on('error', handleDisconnect);
  }

  private startWatchdog(): void {
    this.watchdogTimer = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [cid, rec] of this.clients.entries()) {
        if (now - rec.lastHeartbeat > 12000) {
          this.clients.delete(cid);
          this.onInputPacket(createNeutralPacket(rec.controllerId, this.room.roomId));
          const player = this.room.players.find((p) => p.connectionId === cid);
          if (player) {
            player.connectionId = null;
            player.latencyMs = null;
            player.status = 'disconnected';
            changed = true;
          }
          try {
            rec.conn.close();
          } catch {
            // Ignore
          }
        }
      }
      if (changed) {
        this.broadcastRoomState();
      }
    }, 1000);
  }

  public addPlayerSlot(): void {
    if (this.room.players.length >= 4) return;
    const nextSlot = (this.room.players.length + 1) as PlayerSlotNumber;
    this.room.players.push(createBrowserPlayerSlot(nextSlot));
    this.room.maxPlayers = this.room.players.length;
    this.broadcastRoomState();
  }

  public removePlayerSlot(slot?: PlayerSlotNumber): void {
    if (this.room.players.length <= 1) return;
    const idx = slot
      ? this.room.players.findIndex((p) => p.slot === slot)
      : this.room.players.length - 1;
    if (idx < 0) return;

    const [removed] = this.room.players.splice(idx, 1);
    if (removed?.connectionId) {
      this.kickConnection(removed.connectionId, 'Slot pemain dihapus oleh host.');
    }

    this.room.players.forEach((p, i) => {
      const s = (i + 1) as PlayerSlotNumber;
      p.slot = s;
      p.controllerId = `player${s}`;
      const rec = p.connectionId ? this.clients.get(p.connectionId) : undefined;
      if (rec) {
        rec.slot = s;
        rec.controllerId = p.controllerId;
      }
    });
    this.room.maxPlayers = this.room.players.length;
    this.broadcastRoomState();
  }

  public kickPlayer(slot: PlayerSlotNumber): void {
    const idx = this.room.players.findIndex((p) => p.slot === slot);
    if (idx === -1) return;
    const oldConnId = this.room.players[idx].connectionId;
    if (oldConnId) {
      this.kickConnection(oldConnId, 'Pemain dikeluarkan dari slot oleh host.');
    }
    this.room.players[idx] = createBrowserPlayerSlot(slot);
    this.broadcastRoomState();
  }

  public updateRoomSettings(patch: {
    trackId?: string;
    totalLaps?: number;
    status?: RoomMatchStatus;
    results?: RaceResultEntry[];
  }): void {
    if (typeof patch.trackId === 'string' && patch.trackId.trim()) {
      this.room.trackId = patch.trackId.trim().slice(0, 32);
    }
    if (typeof patch.totalLaps === 'number' && Number.isFinite(patch.totalLaps)) {
      this.room.totalLaps = Math.max(1, Math.min(5, Math.round(patch.totalLaps)));
    }
    if (patch.status) {
      this.room.status = patch.status;
    }
    if (Array.isArray(patch.results)) {
      this.room.results = patch.results;
    }
    this.broadcastRoomState();
  }

  public updatePlayer(
    controllerId: string,
    patch: { name?: string; vehicleId?: string; vehicleColor?: string; ready?: boolean }
  ): void {
    const player = this.room.players.find((p) => p.controllerId === controllerId);
    if (!player) return;
    if (patch.name !== undefined) {
      player.name = sanitizeName(patch.name, `PLAYER ${player.slot}`);
    }
    if (patch.vehicleId !== undefined) {
      player.vehicleId = sanitizeVehicle(patch.vehicleId, player.vehicleId);
    }
    if (patch.vehicleColor !== undefined) {
      player.vehicleColor = sanitizeColor(patch.vehicleColor, player.vehicleColor);
    }
    if (typeof patch.ready === 'boolean') {
      if (player.status === 'connected' || player.status === 'ready') {
        player.status = patch.ready ? 'ready' : 'connected';
      }
    }
    this.broadcastRoomState();
  }

  public destroy(notifyControllers = true): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    for (const rec of this.clients.values()) {
      if (notifyControllers) {
        this.sendToConn(rec.conn, { type: 'room_closed', roomId: this.room.roomId });
      }
      try {
        rec.conn.close();
      } catch {
        // Ignore
      }
    }
    this.clients.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    if (notifyControllers) {
      this.onRoomUpdate(null);
    }
  }

  private kickConnection(connectionId: string, reason: string): void {
    const rec = this.clients.get(connectionId);
    if (!rec) return;
    this.clients.delete(connectionId);
    this.onInputPacket(createNeutralPacket(rec.controllerId, this.room.roomId));
    this.sendToConn(rec.conn, { type: 'kicked', reason });
    setTimeout(() => {
      try {
        rec.conn.close();
      } catch {
        // Ignore
      }
    }, 100);
  }

  private sendToConn(conn: DataConnection, payload: unknown): void {
    try {
      if (conn.open) {
        conn.send(JSON.stringify(payload));
      }
    } catch {
      // Ignore
    }
  }

  private getControllerRoomSummary() {
    return {
      roomId: this.room.roomId,
      trackId: this.room.trackId,
      totalLaps: this.room.totalLaps,
      status: this.room.status,
      maxPlayers: this.room.maxPlayers,
      players: this.room.players.map((p) => ({
        slot: p.slot,
        controllerId: p.controllerId,
        name: p.name,
        colorHex: p.colorHex,
        status: p.status,
        vehicleId: p.vehicleId,
        vehicleColor: p.vehicleColor,
      })),
    };
  }

  private cloneRoom(): RoomState {
    return {
      ...this.room,
      players: this.room.players.map((p) => ({ ...p })),
      results: [...this.room.results],
    };
  }

  private emitRoom(): void {
    this.onRoomUpdate(this.cloneRoom());
  }

  private broadcastRoomState(): void {
    this.emitRoom();
    const msg = {
      type: 'room_state',
      room: this.getControllerRoomSummary(),
    };
    for (const rec of this.clients.values()) {
      this.sendToConn(rec.conn, msg);
    }
  }
}
