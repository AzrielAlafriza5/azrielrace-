import crypto from 'crypto';
import express from 'express';
import http from 'http';
import os from 'os';
import { WebSocket, WebSocketServer } from 'ws';
import type { PlayerSlotNumber } from './players.ts';
import { type RaceResultEntry, roomManager, type RoomMatchStatus, type RoomState } from './rooms.ts';

export const PROTOCOL_VERSION = '1.0';

export interface RelayAnalogPayload {
  x: number;
  y: number;
  steering: number;
}

export interface RelayButtonsPayload {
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

export interface RelayControllerInputMessage {
  type: 'controller_input';
  protocolVersion: string;
  controllerId: string;
  roomId?: string;
  timestamp: number;
  analog: RelayAnalogPayload;
  buttons: RelayButtonsPayload;
}

interface ClientMeta {
  connectionId: string;
  role: 'controller' | 'game' | 'console';
  roomId: string | null;
  controllerId: string;
  slot: PlayerSlotNumber | null;
  connectedAt: number;
  lastHeartbeat: number;
  lastInputAt: number;
  hasActiveNonNeutralInput: boolean;
  remoteAddress: string;
}

const NEUTRAL_BUTTONS: RelayButtonsPayload = {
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

function createNeutralInputPacket(controllerId: string, roomId?: string | null): RelayControllerInputMessage {
  return {
    type: 'controller_input',
    protocolVersion: PROTOCOL_VERSION,
    controllerId,
    ...(roomId ? { roomId } : {}),
    timestamp: Date.now(),
    analog: { x: 0, y: 0, steering: 0 },
    buttons: { ...NEUTRAL_BUTTONS },
  };
}

function sanitizeControllerId(raw: unknown): string {
  if (typeof raw !== 'string') return 'player1';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return cleaned || 'player1';
}

function clampAnalog(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(-1, Math.min(1, Math.round(val * 1000) / 1000));
}

function isNonNeutral(msg: RelayControllerInputMessage): boolean {
  if (msg.analog.x !== 0 || msg.analog.y !== 0 || msg.analog.steering !== 0) return true;
  return Object.values(msg.buttons).some(Boolean);
}

function sanitizeInputMessage(
  raw: Record<string, unknown>,
  fallbackId: string,
  roomId?: string | null
): RelayControllerInputMessage {
  const analogRaw = (typeof raw.analog === 'object' && raw.analog !== null
    ? raw.analog
    : {}) as Record<string, unknown>;
  const buttonsRaw = (typeof raw.buttons === 'object' && raw.buttons !== null
    ? raw.buttons
    : {}) as Record<string, unknown>;

  const x = clampAnalog(analogRaw.x);
  const y = clampAnalog(analogRaw.y);
  const steering = clampAnalog(analogRaw.steering !== undefined ? analogRaw.steering : x);
  const leftTrigger = Boolean(buttonsRaw.leftTrigger);
  const rightTrigger = Boolean(buttonsRaw.rightTrigger);

  return {
    type: 'controller_input',
    protocolVersion: PROTOCOL_VERSION,
    controllerId: sanitizeControllerId(raw.controllerId ?? fallbackId),
    ...(roomId ? { roomId } : {}),
    timestamp:
      typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp)
        ? raw.timestamp
        : Date.now(),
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
}

export function getLocalIPv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const candidates: string[] = [];
  for (const name of Object.keys(nets)) {
    const entries = nets[name];
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.')) {
        candidates.push(net.address);
      }
    }
  }
  candidates.sort((a, b) => {
    const score = (ip: string) =>
      ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 2 : 3;
    return score(a) - score(b);
  });
  return candidates;
}

function generateConnectionId(role: ClientMeta['role']): string {
  const prefix = role === 'console' ? 'HOST' : role === 'game' ? 'GAME' : 'CTRL';
  const token = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${token}`;
}

export function attachUnifiedAzrilServer(
  app: express.Express,
  server: http.Server,
  listeningPort: number
) {
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Map<WebSocket, ClientMeta>();

  function broadcastToRoom(roomId: string, payload: unknown, filterRole?: 'console' | 'game' | 'controller') {
    const serialized = JSON.stringify(payload);
    for (const [ws, meta] of clients.entries()) {
      if (meta.roomId === roomId && ws.readyState === WebSocket.OPEN) {
        if (!filterRole || meta.role === filterRole) {
          ws.send(serialized);
        }
      }
    }
  }

  function broadcastRoomState(room: RoomState) {
    // Send full room state (including roomToken) only to console hosts
    const consolePayload = JSON.stringify({
      type: 'room_state',
      room,
    });
    // Send controller-safe room summary to controllers
    const controllerPayload = JSON.stringify({
      type: 'room_state',
      room: {
        ...roomManager.getRoomSummaryForController(room),
        players: room.players.map((p) => ({
          slot: p.slot,
          controllerId: p.controllerId,
          name: p.name,
          colorHex: p.colorHex,
          status: p.status,
          vehicleId: p.vehicleId,
          vehicleColor: p.vehicleColor,
        })),
      },
    });

    for (const [ws, meta] of clients.entries()) {
      if (meta.roomId === room.roomId && ws.readyState === WebSocket.OPEN) {
        ws.send(meta.role === 'console' || meta.role === 'game' ? consolePayload : controllerPayload);
      }
    }
  }

  function broadcastToGameReceivers(roomId: string | null, payload: unknown) {
    const serialized = JSON.stringify(payload);
    for (const [ws, meta] of clients.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (meta.role === 'console' || meta.role === 'game') {
        if (!roomId || meta.roomId === roomId || meta.roomId === null) {
          ws.send(serialized);
        }
      }
    }
  }

  function disconnectByConnectionId(connectionId: string, reason: string) {
    for (const [ws, meta] of clients.entries()) {
      if (meta.connectionId === connectionId && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'kicked', reason }));
        ws.close(4001, reason);
      }
    }
  }

  function getStats() {
    const activeControllers: Array<{
      connectionId: string;
      controllerId: string;
      roomId: string | null;
      connectedAt: number;
      lastHeartbeat: number;
    }> = [];
    let activeGameReceivers = 0;

    for (const meta of clients.values()) {
      if (meta.role === 'controller') {
        activeControllers.push({
          connectionId: meta.connectionId,
          controllerId: meta.controllerId,
          roomId: meta.roomId,
          connectedAt: meta.connectedAt,
          lastHeartbeat: meta.lastHeartbeat,
        });
      } else {
        activeGameReceivers += 1;
      }
    }
    return { activeControllers, activeGameReceivers };
  }

  // --- REST API Endpoints for Room & Network Info ---

  app.get('/api/health', (_req, res) => {
    const stats = getStats();
    res.json({
      ok: true,
      uptime: Math.round(process.uptime()),
      controllers: stats.activeControllers.length,
      games: stats.activeGameReceivers,
      port: listeningPort,
      protocolVersion: PROTOCOL_VERSION,
    });
  });

  app.get('/api/server-info', (_req, res) => {
    const localIps = getLocalIPv4Addresses();
    const stats = getStats();
    res.json({
      port: listeningPort,
      wsDefaultPort: listeningPort,
      localIps,
      primaryIp: localIps[0] ?? '127.0.0.1',
      hostname: os.hostname(),
      wsPaths: ['/ws', '/'],
      activeControllers: stats.activeControllers,
      activeGameReceivers: stats.activeGameReceivers,
      protocolVersion: PROTOCOL_VERSION,
    });
  });

  app.post('/api/rooms', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const room = roomManager.createRoom({
      maxPlayers: typeof body.maxPlayers === 'number' ? body.maxPlayers : 1,
      trackId: typeof body.trackId === 'string' ? body.trackId : 'green-valley',
      totalLaps: typeof body.totalLaps === 'number' ? body.totalLaps : 3,
    });
    res.status(201).json({ room });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const room = roomManager.getRoom(req.params.roomId);
    if (!room) {
      res.status(404).json({ error: 'Room tidak ditemukan.' });
      return;
    }
    // Never leak roomToken publicly unless host token matches query
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (token && token.toUpperCase() === room.roomToken) {
      res.json({ room });
    } else {
      res.json({ room: roomManager.getRoomSummaryForController(room) });
    }
  });

  // --- WebSocket Upgrade Handling ---

  server.on('upgrade', (request, socket, head) => {
    const protocolHeader = request.headers['sec-websocket-protocol'];
    if (typeof protocolHeader === 'string' && protocolHeader.includes('vite-hmr')) {
      return;
    }

    let pathname = '/';
    try {
      const parsed = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      pathname = parsed.pathname;
    } catch {
      pathname = '/';
    }

    if (pathname === '/ws' || pathname === '/') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws, request) => {
    let role: ClientMeta['role'] = 'controller';
    let controllerId = 'player1';
    let roomId: string | null = null;
    let roomToken = '';
    let sessionToken: string | null = null;

    try {
      const parsed = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      const roleParam = parsed.searchParams.get('role');
      if (roleParam === 'game') role = 'game';
      else if (roleParam === 'console') role = 'console';
      controllerId = sanitizeControllerId(parsed.searchParams.get('id'));
      roomId = parsed.searchParams.get('room')?.trim().toUpperCase() || null;
      roomToken = parsed.searchParams.get('token')?.trim().toUpperCase() || '';
      sessionToken = parsed.searchParams.get('session') || null;
    } catch {
      // Fallback
    }

    const connectionId = generateConnectionId(role);
    const now = Date.now();
    const meta: ClientMeta = {
      connectionId,
      role,
      roomId: null,
      controllerId,
      slot: null,
      connectedAt: now,
      lastHeartbeat: now,
      lastInputAt: now,
      hasActiveNonNeutralInput: false,
      remoteAddress: request.socket.remoteAddress || 'unknown',
    };

    clients.set(ws, meta);

    // If joining a specific room via query params
    if (roomId) {
      if (role === 'controller') {
        const check = roomManager.validateRoomAccess(roomId, roomToken);
        if (!check.valid || !check.room) {
          ws.send(
            JSON.stringify({
              type: 'room_error',
              error: check.error || 'Akses room ditolak.',
            })
          );
          ws.close(4003, check.error || 'Invalid room');
          clients.delete(ws);
          return;
        }

        const assigned = roomManager.assignControllerSlot(roomId, connectionId, sessionToken);
        if (!assigned) {
          ws.send(
            JSON.stringify({
              type: 'room_error',
              error: 'Room sudah penuh (maksimal 4 pemain).',
            })
          );
          ws.close(4004, 'Room full');
          clients.delete(ws);
          return;
        }

        meta.roomId = roomId;
        meta.controllerId = assigned.player.controllerId;
        meta.slot = assigned.player.slot;

        ws.send(
          JSON.stringify({
            type: 'welcome',
            protocolVersion: PROTOCOL_VERSION,
            connectionId,
            role,
            roomId,
            controllerId: assigned.player.controllerId,
            slot: assigned.player.slot,
            player: assigned.player,
            sessionToken: assigned.sessionToken,
            room: roomManager.getRoomSummaryForController(check.room),
            serverTime: now,
            port: listeningPort,
          })
        );

        broadcastRoomState(check.room);
      } else {
        const room = roomManager.getRoom(roomId);
        if (room) {
          meta.roomId = roomId;
          ws.send(
            JSON.stringify({
              type: 'welcome',
              protocolVersion: PROTOCOL_VERSION,
              connectionId,
              role,
              roomId,
              room,
              serverTime: now,
              port: listeningPort,
              localIps: getLocalIPv4Addresses(),
            })
          );
        }
      }
    } else {
      // Standalone mode (Stage 1 AZRIL CONTROLLER / TestScreen compatibility)
      ws.send(
        JSON.stringify({
          type: 'welcome',
          protocolVersion: PROTOCOL_VERSION,
          connectionId,
          role,
          controllerId,
          serverTime: now,
          port: listeningPort,
          localIps: getLocalIPv4Addresses(),
          activeControllers: getStats().activeControllers,
        })
      );

      if (role === 'controller') {
        broadcastToGameReceivers(null, {
          type: 'controller_connected',
          protocolVersion: PROTOCOL_VERSION,
          connectionId,
          controllerId,
          timestamp: now,
          activeControllers: getStats().activeControllers,
        });
      }
    }

    ws.on('message', (data) => {
      if (typeof data !== 'string' && !Buffer.isBuffer(data)) return;
      const rawText = data.toString();
      if (rawText.length > 16384) return;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return;
      }

      if (!parsed || typeof parsed !== 'object') return;
      const nowTs = Date.now();
      meta.lastHeartbeat = nowTs;
      const msgType = parsed.type;

      // Heartbeat
      if (msgType === 'ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'pong',
              protocolVersion: PROTOCOL_VERSION,
              timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : nowTs,
              serverTime: nowTs,
              connectionId: meta.connectionId,
            })
          );
        }
        return;
      }

      // Standalone registration
      if (msgType === 'register') {
        const requestedRole =
          parsed.role === 'game' ? 'game' : parsed.role === 'console' ? 'console' : 'controller';
        meta.role = requestedRole;
        if (!meta.roomId && parsed.controllerId !== undefined) {
          meta.controllerId = sanitizeControllerId(parsed.controllerId);
        }
        ws.send(
          JSON.stringify({
            type: 'registered',
            protocolVersion: PROTOCOL_VERSION,
            connectionId: meta.connectionId,
            role: meta.role,
            controllerId: meta.controllerId,
            roomId: meta.roomId,
            activeControllers: getStats().activeControllers,
            serverTime: nowTs,
          })
        );
        return;
      }

      // Console host: attach to or create room
      if (msgType === 'host_attach_room') {
        const reqRoomId = typeof parsed.roomId === 'string' ? parsed.roomId.trim().toUpperCase() : '';
        const existing = reqRoomId ? roomManager.getRoom(reqRoomId) : undefined;
        const room = existing || roomManager.createRoom();
        meta.role = 'console';
        meta.roomId = room.roomId;
        ws.send(
          JSON.stringify({
            type: 'room_state',
            room,
          })
        );
        return;
      }

      // Console host: room actions
      if (meta.role === 'console' && meta.roomId) {
        if (msgType === 'room_add_player') {
          const updated = roomManager.addPlayerSlot(meta.roomId);
          if (updated) broadcastRoomState(updated);
          return;
        }
        if (msgType === 'room_remove_player') {
          const slotNum =
            typeof parsed.slot === 'number' ? (parsed.slot as PlayerSlotNumber) : undefined;
          const res = roomManager.removePlayerSlot(meta.roomId, slotNum);
          if (res) {
            if (res.removedConnectionId) {
              disconnectByConnectionId(res.removedConnectionId, 'Slot pemain dihapus oleh host.');
            }
            broadcastRoomState(res.room);
          }
          return;
        }
        if (msgType === 'room_set_players') {
          const count = typeof parsed.count === 'number' ? parsed.count : 2;
          const res = roomManager.setMaxPlayers(meta.roomId, count);
          if (res) {
            for (const cid of res.droppedConnectionIds) {
              disconnectByConnectionId(cid, 'Jumlah slot pemain dikurangi oleh host.');
            }
            broadcastRoomState(res.room);
          }
          return;
        }
        if (msgType === 'room_kick_player') {
          const slotNum = Number(parsed.slot) as PlayerSlotNumber;
          const oldCid = roomManager.kickOrResetSlot(meta.roomId, slotNum);
          if (oldCid) {
            disconnectByConnectionId(oldCid, 'Pemain dikeluarkan dari slot oleh host.');
          }
          const updated = roomManager.getRoom(meta.roomId);
          if (updated) broadcastRoomState(updated);
          return;
        }
        if (msgType === 'room_update_settings') {
          const updated = roomManager.updateRoomSettings(meta.roomId, {
            trackId: typeof parsed.trackId === 'string' ? parsed.trackId : undefined,
            totalLaps: typeof parsed.totalLaps === 'number' ? parsed.totalLaps : undefined,
            status: parsed.status as RoomMatchStatus | undefined,
            results: Array.isArray(parsed.results)
              ? (parsed.results as RaceResultEntry[])
              : undefined,
          });
          if (updated) broadcastRoomState(updated);
          return;
        }
        if (msgType === 'room_update_player') {
          const targetId = sanitizeControllerId(parsed.controllerId);
          const player = roomManager.updatePlayerProfile(meta.roomId, targetId, {
            name: parsed.name,
            vehicleId: parsed.vehicleId,
            vehicleColor: parsed.vehicleColor,
            ready: parsed.ready,
          });
          const room = roomManager.getRoom(meta.roomId);
          if (player && room) broadcastRoomState(room);
          return;
        }
        if (msgType === 'room_close') {
          const closingId = meta.roomId;
          broadcastToRoom(closingId, { type: 'room_closed', roomId: closingId });
          roomManager.closeRoom(closingId);
          meta.roomId = null;
          return;
        }
      }

      // Controller: update own player profile / vehicle / ready state in lobby
      if ((msgType === 'player_update' || msgType === 'room_update_player') && meta.roomId) {
        const player = roomManager.updatePlayerProfile(meta.roomId, meta.controllerId, {
          name: parsed.name,
          vehicleId: parsed.vehicleId,
          vehicleColor: parsed.vehicleColor,
          ready: parsed.ready,
        });
        const room = roomManager.getRoom(meta.roomId);
        if (player && room) {
          broadcastRoomState(room);
        }
        return;
      }

      // Real-time controller input packet (routed strictly by meta.controllerId when in a room)
      if (msgType === 'controller_input') {
        // Server enforces slot identity if connected to a room so P1 cannot spoof P2!
        const enforcedId = meta.roomId ? meta.controllerId : sanitizeControllerId(parsed.controllerId ?? meta.controllerId);
        const sanitized = sanitizeInputMessage(parsed, enforcedId, meta.roomId);
        sanitized.controllerId = enforcedId;
        meta.lastInputAt = nowTs;
        meta.hasActiveNonNeutralInput = isNonNeutral(sanitized);

        // Also update latency stored on player slot if available
        if (meta.roomId) {
          const room = roomManager.getRoom(meta.roomId);
          const p = room?.players.find((pl) => pl.connectionId === meta.connectionId);
          if (p) p.lastHeartbeat = nowTs;
        }

        broadcastToGameReceivers(meta.roomId, sanitized);
      }
    });

    ws.on('close', () => {
      const exiting = clients.get(ws);
      clients.delete(ws);
      if (exiting && exiting.role === 'controller') {
        const ts = Date.now();
        broadcastToGameReceivers(
          exiting.roomId,
          createNeutralInputPacket(exiting.controllerId, exiting.roomId)
        );
        broadcastToGameReceivers(exiting.roomId, {
          type: 'controller_disconnected',
          protocolVersion: PROTOCOL_VERSION,
          connectionId: exiting.connectionId,
          controllerId: exiting.controllerId,
          roomId: exiting.roomId,
          timestamp: ts,
          activeControllers: getStats().activeControllers,
        });
        if (exiting.roomId) {
          roomManager.releaseControllerSlot(exiting.roomId, exiting.connectionId, true);
          const room = roomManager.getRoom(exiting.roomId);
          if (room) broadcastRoomState(room);
        }
      }
    });

    ws.on('error', () => {
      const exiting = clients.get(ws);
      clients.delete(ws);
      if (exiting && exiting.role === 'controller') {
        broadcastToGameReceivers(
          exiting.roomId,
          createNeutralInputPacket(exiting.controllerId, exiting.roomId)
        );
        if (exiting.roomId) {
          roomManager.releaseControllerSlot(exiting.roomId, exiting.connectionId, true);
          const room = roomManager.getRoom(exiting.roomId);
          if (room) broadcastRoomState(room);
        }
      }
    });
  });

  // Watchdog: reset stuck inputs after 3.5s silence, clean up dead connections after 12s
  const watchdogTimer = setInterval(() => {
    const now = Date.now();
    for (const [ws, meta] of clients.entries()) {
      if (
        meta.role === 'controller' &&
        meta.hasActiveNonNeutralInput &&
        now - Math.max(meta.lastInputAt, meta.lastHeartbeat) > 3500
      ) {
        meta.hasActiveNonNeutralInput = false;
        broadcastToGameReceivers(
          meta.roomId,
          createNeutralInputPacket(meta.controllerId, meta.roomId)
        );
      }

      if (now - meta.lastHeartbeat > 12000) {
        if (meta.role === 'controller') {
          broadcastToGameReceivers(
            meta.roomId,
            createNeutralInputPacket(meta.controllerId, meta.roomId)
          );
          if (meta.roomId) {
            roomManager.releaseControllerSlot(meta.roomId, meta.connectionId, true);
            const room = roomManager.getRoom(meta.roomId);
            if (room) broadcastRoomState(room);
          }
        }
        ws.terminate();
        clients.delete(ws);
      }
    }
  }, 500);
  watchdogTimer.unref();

  return {
    getStats,
    close: () => {
      clearInterval(watchdogTimer);
      wss.close();
    },
  };
}
