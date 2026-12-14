import { RoomState, ServerInfoResponse } from '../types/controller';

export async function fetchServerInfo(): Promise<ServerInfoResponse | null> {
  try {
    const res = await fetch('/api/server-info');
    if (!res.ok) return null;
    return (await res.json()) as ServerInfoResponse;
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
}): string {
  const { roomId, roomToken, lanIp, port, preferLan = true } = options;

  if (typeof window === 'undefined') {
    return `http://${lanIp || '127.0.0.1'}:${port || 3000}/controller?room=${roomId}&token=${roomToken}`;
  }

  const isLocalHostBrowser =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  const params = new URLSearchParams({
    room: roomId,
    token: roomToken,
  });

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
} {
  if (typeof window === 'undefined') {
    return { room: '', token: '', host: '', port: '3000', id: 'player1' };
  }
  const params = new URLSearchParams(window.location.search);
  const browserPort =
    window.location.port || (window.location.protocol === 'https:' ? '443' : '3000');

  return {
    room: params.get('room')?.trim().toUpperCase() || '',
    token: params.get('token')?.trim().toUpperCase() || '',
    host: params.get('host')?.trim() || window.location.hostname,
    port: params.get('port')?.trim() || browserPort,
    id: params.get('id')?.trim() || 'player1',
  };
}
