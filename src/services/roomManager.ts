import { RoomState, ServerInfoResponse } from '../types/controller';

export async function fetchServerInfo(): Promise<ServerInfoResponse | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch('/api/server-info', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return null;
    }
    const data = (await res.json()) as Partial<ServerInfoResponse>;
    if (typeof data.port !== 'number') return null;
    return data as ServerInfoResponse;
  } catch {
    return null;
  }
}

export async function createRoomRequest(options?: {
  maxPlayers?: number;
  trackId?: string;
  totalLaps?: number;
}): Promise<RoomState | null> {
  try {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options || {}),
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await res.json()) as { room: RoomState };
    return data.room;
  } catch {
    return null;
  }
}

export function buildControllerJoinUrl(options: {
  roomId: string;
  roomToken: string;
  lanIp?: string;
  port?: string | number;
  preferLan?: boolean;
  transportMode?: 'ws' | 'p2p';
}): string {
  const { roomId, roomToken, lanIp, port, preferLan = true, transportMode = 'ws' } = options;

  const params = new URLSearchParams({
    room: roomId,
    token: roomToken,
  });

  if (transportMode === 'p2p') {
    params.set('transport', 'p2p');
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : `http://${lanIp || '127.0.0.1'}:${port || 3000}`;
    return `${origin}/controller?${params.toString()}`;
  }

  if (typeof window === 'undefined') {
    return `http://${lanIp || '127.0.0.1'}:${port || 3000}/controller?${params.toString()}`;
  }

  const isLocalHostBrowser =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  if (preferLan && lanIp) {
    const targetPort = port ? String(port) : window.location.port || '3000';
    return `http://${lanIp}:${targetPort}/controller?${params.toString()}`;
  }

  if (!isLocalHostBrowser) {
    return `${window.location.origin}/controller?${params.toString()}`;
  }

  const fallbackHost = lanIp || window.location.hostname;
  const fallbackPort = port ? String(port) : window.location.port || '3000';
  return `http://${fallbackHost}:${fallbackPort}/controller?${params.toString()}`;
}

export function parseControllerUrlParams(): {
  room: string;
  token: string;
  host: string;
  port: string;
  id: string;
  transport: 'auto' | 'ws' | 'p2p';
} {
  if (typeof window === 'undefined') {
    return { room: '', token: '', host: '', port: '3000', id: 'player1', transport: 'auto' };
  }
  const params = new URLSearchParams(window.location.search);
  const browserPort =
    window.location.port || (window.location.protocol === 'https:' ? '443' : '3000');
  const rawTransport = params.get('transport')?.trim().toLowerCase();
  const transport: 'auto' | 'ws' | 'p2p' =
    rawTransport === 'p2p' ? 'p2p' : rawTransport === 'ws' ? 'ws' : 'auto';

  return {
    room: params.get('room')?.trim().toUpperCase() || '',
    token: params.get('token')?.trim().toUpperCase() || '',
    host: params.get('host')?.trim() || window.location.hostname,
    port: params.get('port')?.trim() || browserPort,
    id: params.get('id')?.trim() || 'player1',
    transport,
  };
}
