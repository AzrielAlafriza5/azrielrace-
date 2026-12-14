import Peer, { DataConnection } from 'peerjs';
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
import { getHostPeerId, P2P_ICE_SERVERS } from './p2pTransport';
import { fetchServerInfo } from './roomManager';

export type WebSocketRole = 'controller' | 'game' | 'console';
export type TransportPreference = 'auto' | 'ws' | 'p2p';

export interface ConnectOptions {
  host: string;
  port: string;
  controllerId: string;
  role?: WebSocketRole;
  roomId?: string | null;
  roomToken?: string | null;
  sessionToken?: string | null;
  autoReconnect?: boolean;
  transport?: TransportPreference;
}

export type StateListener = (snapshot: WebSocketStateSnapshot) => void;
export type MessageListener = (message: Record<string, unknown>) => void;

const HEARTBEAT_INTERVAL_MS = 2000;
const HEARTBEAT_TIMEOUT_MS = 8500;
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
  private p2pPeer: Peer | null = null;
  private p2pConn: DataConnection | null = null;
  private activeTransport: 'ws' | 'p2p' = 'ws';
  private preferredTransport: TransportPreference = 'auto';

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
  private connectSequence = 0;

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

  private isTransportOpen(): boolean {
    if (this.activeTransport === 'p2p') {
      return Boolean(this.p2pConn && this.p2pConn.open);
    }
    return Boolean(this.socket && this.socket.readyState === WebSocket.OPEN);
  }

  private sendTransportText(text: string): boolean {
    try {
      if (this.activeTransport === 'p2p') {
        if (!this.p2pConn || !this.p2pConn.open) return false;
        this.p2pConn.send(text);
        return true;
      }
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
      this.socket.send(text);
      return true;
    } catch {
      return false;
    }
  }

  private handleIncomingMessage(parsed: Record<string, unknown>): void {
    const msgType = parsed.type;

    if (msgType === 'room_error') {
      this.manualDisconnect = true;
      this.updateSnapshot({
        status: 'disconnected',
        lastError: typeof parsed.error === 'string' ? parsed.error : 'Gagal bergabung ke room.',
        disconnectedUnexpectedly: false,
      });
      this.teardownTransportOnly();
    } else if (msgType === 'kicked') {
      this.manualDisconnect = true;
      this.updateSnapshot({
        status: 'disconnected',
        lastError: typeof parsed.reason === 'string' ? parsed.reason : 'Koneksi ditutup oleh host.',
        disconnectedUnexpectedly: false,
      });
      this.teardownTransportOnly();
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
        roomId: typeof parsed.roomId === 'string' ? parsed.roomId : this.snapshot.roomId,
        assignedSlot:
          typeof parsed.slot === 'number'
            ? (parsed.slot as PlayerSlotNumber)
            : this.snapshot.assignedSlot,
        assignedPlayer,
        lastServerTime: typeof parsed.serverTime === 'number' ? parsed.serverTime : Date.now(),
      });
    } else if (msgType === 'room_state') {
      const roomObj = parsed.room as { players?: PlayerSlot[] } | undefined;
      if (roomObj && Array.isArray(roomObj.players)) {
        const mine = roomObj.players.find((p) => p.controllerId === this.snapshot.controllerId);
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
        lastServerTime: typeof parsed.serverTime === 'number' ? parsed.serverTime : now,
      });
    }

    for (const listener of this.messageListeners) {
      listener(parsed);
    }
  }

  public connect(options: ConnectOptions): void {
    const cleanHost = sanitizeHostInput(options.host);
    const cleanPort = sanitizePortInput(options.port);
    const cleanId =
      options.controllerId
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 24) || 'player1';

    if (!cleanHost && options.transport !== 'p2p') {
      this.updateSnapshot({
        status: 'disconnected',
        lastError: 'IP Address / Host laptop tidak boleh kosong.',
      });
      return;
    }

    if (options.autoReconnect !== undefined) {
      this.autoReconnect = options.autoReconnect;
    }
    this.preferredTransport = options.transport ?? 'auto';
    this.currentRole = options.role ?? 'controller';
    this.roomId = options.roomId ? options.roomId.trim().toUpperCase() : null;
    this.roomToken = options.roomToken ? options.roomToken.trim().toUpperCase() : null;
    if (options.sessionToken !== undefined) {
      this.sessionToken = options.sessionToken;
    }

    this.manualDisconnect = false;
    this.clearReconnectTimer();
    this.teardownTransportOnly();
    const seq = ++this.connectSequence;

    this.updateSnapshot({
      status: 'connecting',
      host: cleanHost || 'p2p-cloud',
      port: cleanPort || '3000',
      controllerId: cleanId,
      roomId: this.roomId,
      connectionId: null,
      latencyMs: null,
      lastError: null,
      disconnectedUnexpectedly: false,
    });

    if (this.preferredTransport === 'p2p' && this.roomId && this.roomToken) {
      this.connectP2P(this.roomId, this.roomToken, seq);
      return;
    }

    // In auto mode with room credentials on a static host (like Vercel), check /api/server-info first
    if (this.preferredTransport === 'auto' && this.roomId && this.roomToken) {
      fetchServerInfo().then((info) => {
        if (this.manualDisconnect || this.connectSequence !== seq) return;
        if (!info) {
          this.connectP2P(this.roomId!, this.roomToken!, seq);
        } else {
          this.connectWebSocket(cleanHost, cleanPort, cleanId, seq);
        }
      });
      return;
    }

    this.connectWebSocket(cleanHost, cleanPort, cleanId, seq);
  }

  private connectP2P(roomId: string, roomToken: string, seq: number): void {
    this.activeTransport = 'p2p';
    const targetPeerId = getHostPeerId(roomId, roomToken);

    try {
      const peer = new Peer({
        debug: 1,
        config: { iceServers: P2P_ICE_SERVERS },
      });
      this.p2pPeer = peer;

      this.connectTimeoutTimer = setTimeout(() => {
        if (this.p2pPeer === peer && (!this.p2pConn || !this.p2pConn.open)) {
          this.teardownTransportOnly();
          this.handleTransportClosed('Timeout menghubungi room P2P di laptop.', true, seq);
        }
      }, 12000);

      peer.on('open', () => {
        if (this.p2pPeer !== peer || this.manualDisconnect || this.connectSequence !== seq) return;
        const conn = peer.connect(targetPeerId, {
          reliable: true,
          metadata: {
            token: roomToken,
            sessionToken: this.sessionToken,
          },
        });
        this.p2pConn = conn;

        conn.on('open', () => {
          if (this.p2pConn !== conn || this.manualDisconnect || this.connectSequence !== seq) return;
          if (this.connectTimeoutTimer) {
            clearTimeout(this.connectTimeoutTimer);
            this.connectTimeoutTimer = null;
          }
          this.reconnectAttempts = 0;
          this.lastPongAt = Date.now();

          conn.send(
            JSON.stringify({
              type: 'p2p_join',
              roomId,
              roomToken,
              sessionToken: this.sessionToken,
            })
          );

          this.updateSnapshot({
            status: 'connected',
            lastError: null,
            disconnectedUnexpectedly: false,
          });

          this.startHeartbeat();
          this.sendPing();
        });

        conn.on('data', (raw) => {
          if (this.p2pConn !== conn) return;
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
          if (parsed) {
            this.handleIncomingMessage(parsed);
          }
        });

        conn.on('close', () => {
          if (this.p2pConn !== conn) return;
          this.teardownTransportOnly();
          this.handleTransportClosed('Koneksi P2P ke laptop terputus.', false, seq);
        });

        conn.on('error', () => {
          if (this.p2pConn !== conn) return;
          this.teardownTransportOnly();
          this.handleTransportClosed('Gagal membuka jalur data WebRTC ke laptop.', true, seq);
        });
      });

      peer.on('error', (err) => {
        if (this.p2pPeer !== peer || this.connectSequence !== seq) return;
        const msg =
          err && typeof err === 'object' && 'type' in err && (err as { type: unknown }).type === 'peer-unavailable'
            ? 'Room di laptop belum aktif atau sudah ditutup.'
            : 'Gagal menghubungi jaringan WebRTC P2P.';
        this.teardownTransportOnly();
        this.handleTransportClosed(msg, true, seq);
      });
    } catch {
      this.handleTransportClosed('Browser tidak mendukung koneksi P2P WebRTC.', false, seq);
    }
  }

  private connectWebSocket(
    cleanHost: string,
    cleanPort: string,
    cleanId: string,
    seq: number
  ): void {
    this.activeTransport = 'ws';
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
        if (this.socket !== ws || this.connectSequence !== seq) return;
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
        this.handleIncomingMessage(parsed);
      };

      ws.onerror = () => {
        // Handled in onclose
      };

      ws.onclose = (ev) => {
        if (this.socket !== ws) return;
        if (this.connectTimeoutTimer) {
          clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        this.stopHeartbeat();
        this.socket = null;
        this.resetLocalTracking();

        const reasonHint =
          ev.code === 1006
            ? `Koneksi ke ${this.snapshot.host}:${this.snapshot.port} terputus.`
            : `Koneksi ditutup (kode ${ev.code}).`;

        this.handleTransportClosed(reasonHint, true, seq);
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

  private handleTransportClosed(reasonHint: string, allowRetry: boolean, seq: number): void {
    if (this.connectSequence !== seq) return;
    this.stopHeartbeat();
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

    if (allowRetry && this.autoReconnect && this.reconnectAttempts < 6) {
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
          transport: this.preferredTransport,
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
  }

  public reconnect(): void {
    if (!this.snapshot.host && !this.roomId) return;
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
      transport: this.preferredTransport,
    });
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.connectSequence += 1;
    this.clearReconnectTimer();
    this.stopHeartbeat();

    if (this.isTransportOpen() && this.currentRole === 'controller') {
      this.flushPacket({ ...NEUTRAL_ANALOG }, { ...NEUTRAL_BUTTONS });
    }

    this.resetLocalTracking();
    this.teardownTransportOnly();

    this.updateSnapshot({
      status: 'disconnected',
      connectionId: null,
      latencyMs: null,
      disconnectedUnexpectedly: false,
      lastError: null,
    });
  }

  public sendRaw(payload: Record<string, unknown>): boolean {
    return this.sendTransportText(JSON.stringify(payload));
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

    if (!this.isTransportOpen()) {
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
        if (this.isTransportOpen()) {
          this.flushPacket(this.latestAnalog, this.latestButtons);
        }
      }, ANALOG_MIN_SEND_INTERVAL_MS - elapsed);
    }
  }

  public sendNeutral(): void {
    this.sendInput({ ...NEUTRAL_ANALOG }, { ...NEUTRAL_BUTTONS }, true);
  }

  private flushPacket(analog: AnalogState, buttons: ButtonState): void {
    if (!this.isTransportOpen()) return;

    const payload = createControllerInputPayload(this.snapshot.controllerId, analog, buttons);

    if (this.sendTransportText(JSON.stringify(payload))) {
      this.lastAnalogSendAt = Date.now();
      this.lastSentButtonSignature = JSON.stringify(payload.buttons);
      this.lastSentAnalogSignature = `${payload.analog.x},${payload.analog.y}`;
      this.snapshot = {
        ...this.snapshot,
        packetsSent: this.snapshot.packetsSent + 1,
      };
    }
  }

  private sendPing(): void {
    if (!this.isTransportOpen()) return;
    const now = Date.now();
    this.lastPingSentAt = now;
    this.sendTransportText(
      JSON.stringify({
        type: 'ping',
        controllerId: this.snapshot.controllerId,
        timestamp: now,
      })
    );
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (!this.isTransportOpen()) return;
      const now = Date.now();
      if (this.lastPongAt > 0 && now - this.lastPongAt > HEARTBEAT_TIMEOUT_MS) {
        this.teardownTransportOnly();
        this.handleTransportClosed('Koneksi timeout (tidak ada respons dari host).', true, this.connectSequence);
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

  private teardownTransportOnly(): void {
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
    if (this.p2pConn) {
      try {
        this.p2pConn.removeAllListeners();
        this.p2pConn.close();
      } catch {
        // Ignore
      }
      this.p2pConn = null;
    }
    if (this.p2pPeer) {
      try {
        this.p2pPeer.removeAllListeners();
        this.p2pPeer.destroy();
      } catch {
        // Ignore
      }
      this.p2pPeer = null;
    }
  }
}

export const controllerSocket = new WebSocketManager();
