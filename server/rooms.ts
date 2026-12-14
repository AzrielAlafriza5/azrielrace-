import crypto from 'crypto';
import {
  createPlayerSlot,
  type PlayerSlot,
  type PlayerSlotNumber,
  sanitizeHexColor,
  sanitizePlayerName,
  sanitizeVehicleId,
} from './players.ts';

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
  maxPlayers: number; // 1 to 4
  trackId: string;
  totalLaps: number;
  status: RoomMatchStatus;
  createdAt: number;
  players: PlayerSlot[];
  results: RaceResultEntry[];
}

export class RoomManager {
  private rooms = new Map<string, RoomState>();

  public createRoom(options?: {
    maxPlayers?: number;
    trackId?: string;
    totalLaps?: number;
  }): RoomState {
    const roomId = `ROOM${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const roomToken = crypto.randomBytes(4).toString('hex').toUpperCase();
    const maxPlayers = Math.max(1, Math.min(4, Number(options?.maxPlayers) || 1));
    const totalLaps = Math.max(1, Math.min(5, Number(options?.totalLaps) || 3));
    const trackId = typeof options?.trackId === 'string' && options.trackId ? options.trackId : 'green-valley';

    const players: PlayerSlot[] = [];
    for (let i = 1; i <= maxPlayers; i++) {
      players.push(createPlayerSlot(i as PlayerSlotNumber));
    }

    const room: RoomState = {
      roomId,
      roomToken,
      maxPlayers,
      trackId,
      totalLaps,
      status: 'lobby',
      createdAt: Date.now(),
      players,
      results: [],
    };

    this.rooms.set(roomId, room);
    return room;
  }

  public getRoom(roomId: string): RoomState | undefined {
    return this.rooms.get(roomId.trim().toUpperCase());
  }

  public validateRoomAccess(roomId: string, token: string): { valid: boolean; room?: RoomState; error?: string } {
    const room = this.getRoom(roomId);
    if (!room) {
      return { valid: false, error: 'Room tidak ditemukan atau sudah ditutup.' };
    }
    if (!token || token.trim().toUpperCase() !== room.roomToken) {
      return { valid: false, error: 'Token room tidak valid. Scan ulang QR Code dari layar laptop.' };
    }
    return { valid: true, room };
  }

  public closeRoom(roomId: string): boolean {
    return this.rooms.delete(roomId.trim().toUpperCase());
  }

  public addPlayerSlot(roomId: string): RoomState | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    if (room.players.length >= 4) return room;

    const nextSlotNum = (room.players.length + 1) as PlayerSlotNumber;
    room.players.push(createPlayerSlot(nextSlotNum));
    room.maxPlayers = room.players.length;
    return room;
  }

  public removePlayerSlot(roomId: string, slot?: PlayerSlotNumber): { room: RoomState; removedConnectionId?: string | null } | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    if (room.players.length <= 1) return { room };

    const targetIndex = slot
      ? room.players.findIndex((p) => p.slot === slot)
      : room.players.length - 1;

    if (targetIndex < 0) return { room };

    const [removed] = room.players.splice(targetIndex, 1);
    // Re-number only if removing from end; keep fixed slot numbers when removing specific waiting slot
    room.players.forEach((p, idx) => {
      const s = (idx + 1) as PlayerSlotNumber;
      p.slot = s;
      p.controllerId = `player${s}`;
    });
    room.maxPlayers = room.players.length;

    return { room, removedConnectionId: removed?.connectionId };
  }

  public setMaxPlayers(roomId: string, count: number): { room: RoomState; droppedConnectionIds: string[] } | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const clamped = Math.max(1, Math.min(4, Math.round(count)));
    const droppedConnectionIds: string[] = [];

    while (room.players.length < clamped) {
      const nextSlot = (room.players.length + 1) as PlayerSlotNumber;
      room.players.push(createPlayerSlot(nextSlot));
    }
    while (room.players.length > clamped) {
      const removed = room.players.pop();
      if (removed?.connectionId) droppedConnectionIds.push(removed.connectionId);
    }

    room.maxPlayers = room.players.length;
    return { room, droppedConnectionIds };
  }

  public assignControllerSlot(
    roomId: string,
    connectionId: string,
    preferredSessionToken?: string | null
  ): { player: PlayerSlot; sessionToken: string } | null {
    const room = this.getRoom(roomId);
    if (!room) return null;

    // 1. Reclaim slot if reconnecting with matching sessionToken
    if (preferredSessionToken) {
      const existing = room.players.find((p) => p.sessionToken === preferredSessionToken);
      if (existing && (existing.status === 'disconnected' || existing.status === 'waiting')) {
        existing.connectionId = connectionId;
        existing.status = 'connected';
        existing.connectedAt = existing.connectedAt || Date.now();
        existing.lastHeartbeat = Date.now();
        return { player: existing, sessionToken: existing.sessionToken! };
      }
    }

    // 2. Find first waiting or disconnected slot so no two devices share a player number
    let target = room.players.find((p) => p.status === 'waiting' || p.status === 'disconnected');

    // 3. Auto-expand up to 4 players when additional smartphones scan the QR code
    if (!target && room.players.length < 4) {
      const nextSlotNum = (room.players.length + 1) as PlayerSlotNumber;
      target = createPlayerSlot(nextSlotNum);
      room.players.push(target);
      room.maxPlayers = room.players.length;
    }

    if (!target) {
      return null;
    }

    const sessionToken = crypto.randomBytes(6).toString('hex');
    target.connectionId = connectionId;
    target.sessionToken = sessionToken;
    target.status = 'connected';
    target.connectedAt = Date.now();
    target.lastHeartbeat = Date.now();
    return { player: target, sessionToken };
  }

  public releaseControllerSlot(roomId: string, connectionId: string, preserveForReconnect = true): PlayerSlot | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const player = room.players.find((p) => p.connectionId === connectionId);
    if (!player) return null;

    player.connectionId = null;
    player.latencyMs = null;
    player.status = preserveForReconnect ? 'disconnected' : 'waiting';
    if (!preserveForReconnect) {
      player.sessionToken = null;
    }
    return player;
  }

  public kickOrResetSlot(roomId: string, slot: PlayerSlotNumber): string | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const idx = room.players.findIndex((p) => p.slot === slot);
    if (idx === -1) return null;

    const oldConnId = room.players[idx].connectionId;
    room.players[idx] = createPlayerSlot(slot);
    return oldConnId;
  }

  public updatePlayerProfile(
    roomId: string,
    controllerId: string,
    patch: {
      name?: unknown;
      vehicleId?: unknown;
      vehicleColor?: unknown;
      ready?: unknown;
    }
  ): PlayerSlot | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const player = room.players.find((p) => p.controllerId === controllerId);
    if (!player) return null;

    if (patch.name !== undefined) {
      player.name = sanitizePlayerName(patch.name, `PLAYER ${player.slot}`);
    }
    if (patch.vehicleId !== undefined) {
      player.vehicleId = sanitizeVehicleId(patch.vehicleId, player.vehicleId);
    }
    if (patch.vehicleColor !== undefined) {
      player.vehicleColor = sanitizeHexColor(patch.vehicleColor, player.vehicleColor);
    }
    if (typeof patch.ready === 'boolean') {
      if (player.status === 'connected' || player.status === 'ready') {
        player.status = patch.ready ? 'ready' : 'connected';
      }
    }

    return player;
  }

  public updateRoomSettings(
    roomId: string,
    patch: { trackId?: string; totalLaps?: number; status?: RoomMatchStatus; results?: RaceResultEntry[] }
  ): RoomState | null {
    const room = this.getRoom(roomId);
    if (!room) return null;

    if (typeof patch.trackId === 'string' && patch.trackId.trim()) {
      room.trackId = patch.trackId.trim().slice(0, 32);
    }
    if (typeof patch.totalLaps === 'number' && Number.isFinite(patch.totalLaps)) {
      room.totalLaps = Math.max(1, Math.min(5, Math.round(patch.totalLaps)));
    }
    if (patch.status) {
      room.status = patch.status;
    }
    if (Array.isArray(patch.results)) {
      room.results = patch.results;
    }
    return room;
  }

  public getRoomSummaryForController(room: RoomState) {
    return {
      roomId: room.roomId,
      trackId: room.trackId,
      totalLaps: room.totalLaps,
      status: room.status,
      maxPlayers: room.maxPlayers,
    };
  }
}

export const roomManager = new RoomManager();
