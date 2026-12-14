import {
  AnalogState,
  ButtonState,
  NEUTRAL_ANALOG,
  NEUTRAL_BUTTONS,
  PlayerSlot,
  PlayerSlotNumber,
  WebSocketStateSnapshot,
} from '../types/controller';
import { createControllerInputPayload } from './controllerProtocol';

export type WebSocketRole = 'controller' | 'game' | 'console';

export interface ConnectOptions {
  host: string;
  port: string;
  controllerId: string;
  role?: WebSocketRole;
  roomId?: string | null;
  roomToken?: string | null;
  sessionToken?: string | null;
  autoReconnect?: boolean;
}

export type StateListener = (snapshot: WebSocketStateSnapshot) => void;
export type MessageListener = (message: Record<string, unknown>) => void;

const HEARTBEAT_INTERVAL_MS = 2000;
const HEARTBEAT_TIMEOUT_MS = 7500;
const ANALOG_MIN_SEND_INTERVAL_MS = 16;

export function sanitizeHostInput(rawHost: string): string {
  return (
    rawHost
      .trim()
      .replace(/^wss?:\/\//i, '')
      .replace(/^https?:\/\//i, '')
      .split('/')[0] || ''
  );
}

export function sanitizePortInput(rawPort: string): string {
  const digits = rawPort.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (num < 1 || num > 65535) return '';
  return String(num);
}

export function buildWebSocketUrl(options: {
  host: string;
  port: string;
  controllerId: string;
  role?: WebSocketRole;
  roomId?: string | null;
  roomToken?: string | null;
  sessionToken?: string | null;
}): string {
  const cleanHost = sanitizeHostInput(options.host);
  const cleanPort = sanitizePortInput(options.port);
  const role = options.role ?? 'controller';

  const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';

  const isSameHostOverHttps = isHttpsPage && cleanHost === currentHostname;
  const protocol = isSameHostOverHttps || cleanPort === '443' ? 'wss' : 'ws';

  const omitPort =
    !cleanPort ||
    (protocol === 'wss' && cleanPort === '443') ||
    (protocol === 'ws' && cleanPort === '80') ||
    isSameHostOverHttps;

  const hostWithPort = omitPort ? cleanHost : `${cleanHost}:${cleanPort}`;
  const params = new URLSearchParams({
    role,
    id: options.controllerId.trim() || 'player1',
  });

  if (options.roomId) params.set('room', options.roomId.trim().toUpperCase());
  if (options.roomToken) params.set('token', options.roomToken.trim().toUpperCase());
  if (options.sessionToken) params.set('session', options.sessionToken);

  return `${protocol}://${hostWithPort}/ws?${params.toString()}`;
}

export class WebSocketManager {
  private socket: WebSocket | null = null;
  private stateListeners = new Set<StateListener>();
  private messageListeners = new Set<MessageListener>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connectTimeoutTimer: ReturnType<typeof setTimeout> | null = null;

  private lastPongAt = 0;
  private lastPingSentAt = 0;
  private lastAnalogSendAt = 0;
  private pendingAnalogTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSentButtonSignature = '';
  private lastSentAnalogSignature = '';

  private latestAnalog: AnalogState = { ...NEUTRAL_ANALOG };
  private latestButtons: ButtonState = { ...NEUTRAL_BUTTONS };

  private manualDisconnect = false;
  private autoReconnect = true;
  private reconnectAttempts = 0;
  private currentRole: WebSocketRole = 'controller';
  private roomId: string | null = null;
  private roomToken: string | null = null;
  private sessionToken: string | null = null;

  private snapshot: WebSocketStateSnapshot = {
    status: 'disconnected',
    host: '',
    port: '3000',
    controllerId: 'player1',
    connectionId: null,
    roomId: null,
    assignedSlot: null,
    assignedPlayer: null,
    latencyMs: null,
    lastError: null,
    disconnectedUnexpectedly: false,
    packetsSent: 0,
    lastServerTime: null,
  };

  public getSnapshot(): WebSocketStateSnapshot {
    return { ...this.snapshot };
  }

  public subscribe(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  public setAutoReconnect(enabled: boolean): void {
    this.autoReconnect = enabled;
  }

  private emitState(): void {
    const snap = this.getSnapshot();
    for (const listener of this.stateListeners) {
      listener(snap);
    }
  }

  private updateSnapshot(partial: Partial<WebSocketStateSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    this.emitState();
  }

  public connect(options: ConnectOptions): void {
    const cleanHost = sanitizeHostInput(options.host);
    const cleanPort = sanitizePortInput(options.port);
    const cleanId =
      options.controllerId
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 24) || 'player1';

    if (!cleanHost) {
      this.updateSnapshot({
        status: 'disconnected',
        lastError: 'IP Address / Host laptop tidak boleh kosong.',
      });
      return;
    }

    if (options.autoReconnect !== undefined) {
      this.autoReconnect = options.autoReconnect;
    }
    this.currentRole = options.role ?? 'controller';
    this.roomId = options.roomId ? options.roomId.trim().toUpperCase() : null;
    this.roomToken = options.roomToken ? options.roomToken.trim().toUpperCase() : null;
    if (options.sessionToken !== undefined) {
      this.sessionToken = options.sessionToken;
    }

    this.manualDisconnect = false;
    this.clearReconnectTimer();
    this.teardownSocketOnly();

    this.updateSnapshot({
      status: 'connecting',
      host: cleanHost,
      port: cleanPort || '3000',
      controllerId: cleanId,
      roomId: this.roomId,
      connectionId: null,
      latencyMs: null,
      lastError: null,
      disconnectedUnexpectedly: false,
    });

    let url = '';
    try {
      url = buildWebSocketUrl({
        host: cleanHost,
        port: cleanPort || '3000',
        controllerId: cleanId,
        role: this.currentRole,
        roomId: this.roomId,
        roomToken: this.roomToken,
        sessionToken: this.sessionToken,
      });
    } catch {
      this.updateSnapshot({
        status: 'disconnected',
        lastError: 'Alamat WebSocket tidak valid.',
      });
      return;
    }

    try {
      const ws = new WebSocket(url);
      this.socket = ws;

      this.connectTimeoutTimer = setTimeout(() => {
        if (this.socket === ws && ws.readyState !== WebSocket.OPEN) {
          ws.close();
          this.updateSnapshot({
            status: 'disconnected',
            lastError: `Timeout menghubungi ${cleanHost}:${cleanPort || '3000'}. Pastikan server aktif dan satu Wi-Fi.`,
            disconnectedUnexpectedly: true,
          });
        }
      }, 6000);

      ws.onopen = () => {
        if (this.connectTimeoutTimer) {
          clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        this.reconnectAttempts = 0;
        this.lastPongAt = Date.now();

        if (!this.roomId) {
          ws.send(
            JSON.stringify({
              type: 'register',
              role: this.currentRole,
              controllerId: this.snapshot.controllerId,
            })
          );
        }

        this.updateSnapshot({
          status: 'connected',
          lastError: null,
          disconnectedUnexpectedly: false,
        });

        this.startHeartbeat();
        this.sendPing();
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(event.data);
        } catch {
          return;
        }

        const msgType = parsed.type;

        if (msgType === 'room_error') {
          this.manualDisconnect = true;
          this.updateSnapshot({
            status: 'disconnected',
            lastError: typeof parsed.error === 'string' ? parsed.error : 'Gagal bergabung ke room.',
            disconnectedUnexpectedly: false,
          });
          ws.close();
        } else if (msgType === 'kicked') {
          this.manualDisconnect = true;
          this.updateSnapshot({
            status: 'disconnected',
            lastError: typeof parsed.reason === 'string' ? parsed.reason : 'Koneksi ditutup oleh host.',
            disconnectedUnexpectedly: false,
          });
        } else if (msgType === 'welcome' || msgType === 'registered') {
          if (typeof parsed.sessionToken === 'string') {
            this.sessionToken = parsed.sessionToken;
          }
          const assignedPlayer =
            parsed.player && typeof parsed.player === 'object'
              ? (parsed.player as PlayerSlot)
              : this.snapshot.assignedPlayer;

          this.updateSnapshot({
            connectionId:
              typeof parsed.connectionId === 'string'
                ? parsed.connectionId
                : this.snapshot.connectionId,
            controllerId:
              typeof parsed.controllerId === 'string'
                ? parsed.controllerId
                : this.snapshot.controllerId,
            roomId:
              typeof parsed.roomId === 'string' ? parsed.roomId : this.snapshot.roomId,
            assignedSlot:
              typeof parsed.slot === 'number'
                ? (parsed.slot as PlayerSlotNumber)
                : this.snapshot.assignedSlot,
            assignedPlayer,
            lastServerTime:
              typeof parsed.serverTime === 'number' ? parsed.serverTime : Date.now(),
          });
        } else if (msgType === 'room_state') {
          const roomObj = parsed.room as { players?: PlayerSlot[] } | undefined;
          if (roomObj && Array.isArray(roomObj.players)) {
            const mine = roomObj.players.find(
              (p) => p.controllerId === this.snapshot.controllerId
            );
            if (mine) {
              this.updateSnapshot({ assignedPlayer: mine, assignedSlot: mine.slot });
            }
          }
        } else if (msgType === 'pong') {
          const now = Date.now();
          this.lastPongAt = now;
          const sentTs =
            typeof parsed.timestamp === 'number' ? parsed.timestamp : this.lastPingSentAt;
          const rtt = Math.max(1, Math.round(now - sentTs));
          this.updateSnapshot({
            latencyMs: rtt,
            lastServerTime:
              typeof parsed.serverTime === 'number' ? parsed.serverTime : now,
          });
        }

        for (const listener of this.messageListeners) {
          listener(parsed);
        }
      };

      ws.onerror = () => {
        // Handled in onclose
      };

      ws.onclose = (ev) => {
        if (this.connectTimeoutTimer) {
          clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        this.stopHeartbeat();
        this.socket = null;
        this.resetLocalTracking();

        if (this.manualDisconnect) {
          this.updateSnapshot({
            status: 'disconnected',
            connectionId: null,
            latencyMs: null,
            disconnectedUnexpectedly: false,
          });
          return;
        }

        const reasonHint =
          ev.code === 1006
            ? `Koneksi ke ${this.snapshot.host}:${this.snapshot.port} terputus.`
            : `Koneksi ditutup (kode ${ev.code}).`;

        if (this.autoReconnect && this.reconnectAttempts < 6) {
          this.reconnectAttempts += 1;
          const delayMs = Math.min(3500, 700 * this.reconnectAttempts);
          this.updateSnapshot({
            status: 'reconnecting',
            connectionId: null,
            latencyMs: null,
            disconnectedUnexpectedly: true,
            lastError: `${reasonHint} Menyambung ulang (${this.reconnectAttempts}/6)...`,
          });
          this.reconnectTimer = setTimeout(() => {
            this.connect({
              host: this.snapshot.host,
              port: this.snapshot.port,
              controllerId: this.snapshot.controllerId,
              role: this.currentRole,
              roomId: this.roomId,
              roomToken: this.roomToken,
              sessionToken: this.sessionToken,
              autoReconnect: this.autoReconnect,
            });
          }, delayMs);
        } else {
          this.updateSnapshot({
            status: 'disconnected',
            connectionId: null,
            latencyMs: null,
            disconnectedUnexpectedly: true,
            lastError: reasonHint,
          });
        }
      };
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'SecurityError'
          ? 'Browser memblokir ws:// dari halaman HTTPS. Buka alamat http://<IP-Laptop>:3000 langsung di browser HP.'
          : 'Gagal membuka koneksi WebSocket.';
      this.updateSnapshot({
        status: 'disconnected',
        connectionId: null,
        latencyMs: null,
        disconnectedUnexpectedly: true,
        lastError: msg,
      });
    }
  }

  public reconnect(): void {
    if (!this.snapshot.host) return;
    this.reconnectAttempts = 0;
    this.connect({
      host: this.snapshot.host,
      port: this.snapshot.port,
      controllerId: this.snapshot.controllerId,
      role: this.currentRole,
      roomId: this.roomId,
      roomToken: this.roomToken,
      sessionToken: this.sessionToken,
      autoReconnect: this.autoReconnect,
    });
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.stopHeartbeat();

    if (
      this.socket &&
      this.socket.readyState === WebSocket.OPEN &&
      this.currentRole === 'controller'
    ) {
      this.flushPacket({ ...NEUTRAL_ANALOG }, { ...NEUTRAL_BUTTONS });
    }

    this.resetLocalTracking();
    this.teardownSocketOnly();

    this.updateSnapshot({
      status: 'disconnected',
      connectionId: null,
      latencyMs: null,
      disconnectedUnexpectedly: false,
      lastError: null,
    });
  }

  public sendRaw(payload: Record<string, unknown>): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    try {
      this.socket.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  public sendInput(analog: AnalogState, buttons: ButtonState, forceImmediate = false): void {
    const clampedX = Math.max(-1, Math.min(1, Math.round(analog.x * 1000) / 1000));
    const clampedY = Math.max(-1, Math.min(1, Math.round(analog.y * 1000) / 1000));

    this.latestAnalog = {
      x: clampedX,
      y: clampedY,
      steering: clampedX,
    };
    this.latestButtons = { ...buttons };

    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }

    const buttonSignature = JSON.stringify(this.latestButtons);
    const analogSignature = `${clampedX},${clampedY}`;

    if (
      !forceImmediate &&
      buttonSignature === this.lastSentButtonSignature &&
      analogSignature === this.lastSentAnalogSignature
    ) {
      return;
    }

    const buttonsChanged = buttonSignature !== this.lastSentButtonSignature;
    const isNeutralReturn = clampedX === 0 && clampedY === 0 && this.lastSentAnalogSignature !== '0,0';

    if (forceImmediate || buttonsChanged || isNeutralReturn) {
      if (this.pendingAnalogTimer) {
        clearTimeout(this.pendingAnalogTimer);
        this.pendingAnalogTimer = null;
      }
      this.flushPacket(this.latestAnalog, this.latestButtons);
      return;
    }

    const now = Date.now();
    const elapsed = now - this.lastAnalogSendAt;
    if (elapsed >= ANALOG_MIN_SEND_INTERVAL_MS) {
      this.flushPacket(this.latestAnalog, this.latestButtons);
    } else if (!this.pendingAnalogTimer) {
      this.pendingAnalogTimer = setTimeout(() => {
        this.pendingAnalogTimer = null;
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
          this.flushPacket(this.latestAnalog, this.latestButtons);
        }
      }, ANALOG_MIN_SEND_INTERVAL_MS - elapsed);
    }
  }

  public sendNeutral(): void {
    this.sendInput({ ...NEUTRAL_ANALOG }, { ...NEUTRAL_BUTTONS }, true);
  }

  private flushPacket(analog: AnalogState, buttons: ButtonState): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;

    const payload = createControllerInputPayload(this.snapshot.controllerId, analog, buttons);

    try {
      this.socket.send(JSON.stringify(payload));
      this.lastAnalogSendAt = Date.now();
      this.lastSentButtonSignature = JSON.stringify(payload.buttons);
      this.lastSentAnalogSignature = `${payload.analog.x},${payload.analog.y}`;
      this.snapshot = {
        ...this.snapshot,
        packetsSent: this.snapshot.packetsSent + 1,
      };
    } catch {
      // Ignore
    }
  }

  private sendPing(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const now = Date.now();
    this.lastPingSentAt = now;
    try {
      this.socket.send(
        JSON.stringify({
          type: 'ping',
          controllerId: this.snapshot.controllerId,
          timestamp: now,
        })
      );
    } catch {
      // Ignore
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      if (this.lastPongAt > 0 && now - this.lastPongAt > HEARTBEAT_TIMEOUT_MS) {
        this.socket.close();
        return;
      }
      this.sendPing();
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private resetLocalTracking(): void {
    this.latestAnalog = { ...NEUTRAL_ANALOG };
    this.latestButtons = { ...NEUTRAL_BUTTONS };
    this.lastSentButtonSignature = '';
    this.lastSentAnalogSignature = '';
    if (this.pendingAnalogTimer) {
      clearTimeout(this.pendingAnalogTimer);
      this.pendingAnalogTimer = null;
    }
  }

  private teardownSocketOnly(): void {
    if (this.connectTimeoutTimer) {
      clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onerror = null;
      this.socket.onclose = null;
      try {
        if (
          this.socket.readyState === WebSocket.OPEN ||
          this.socket.readyState === WebSocket.CONNECTING
        ) {
          this.socket.close();
        }
      } catch {
        // Ignore
      }
      this.socket = null;
    }
  }
}

export const controllerSocket = new WebSocketManager();
