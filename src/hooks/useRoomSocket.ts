import { useCallback, useEffect, useRef, useState } from 'react';
import { WebSocketManager } from '../services/websocket';
import { P2PHostStatus, P2PRoomHost } from '../services/p2pTransport';
import { fetchServerInfo } from '../services/roomManager';
import {
  ControllerInputPayload,
  NEUTRAL_ANALOG,
  NEUTRAL_BUTTONS,
  PlayerSlotNumber,
  RaceResultEntry,
  RoomMatchStatus,
  RoomState,
  WebSocketStateSnapshot,
} from '../types/controller';

function createNeutralInputFor(controllerId: string): ControllerInputPayload {
  return {
    type: 'controller_input',
    protocolVersion: '1.0',
    controllerId,
    timestamp: Date.now(),
    analog: { ...NEUTRAL_ANALOG },
    buttons: { ...NEUTRAL_BUTTONS },
  };
}

export type RoomTransportMode = 'detecting' | 'ws' | 'p2p';

export function useRoomSocket(enabled = true) {
  const socketRef = useRef<WebSocketManager | null>(null);
  const p2pHostRef = useRef<P2PRoomHost | null>(null);
  const wantRoomRef = useRef<{ requested: boolean; roomId?: string }>({ requested: false });

  const [transportMode, setTransportMode] = useState<RoomTransportMode>('detecting');
  const [p2pStatus, setP2PStatus] = useState<P2PHostStatus>('idle');
  const [p2pError, setP2PError] = useState<string | null>(null);
  const [wsState, setWsState] = useState<WebSocketStateSnapshot | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);

  // Live per-player inputs stored in ref so 60fps Three.js loop reads with zero re-renders!
  const inputsByPlayerRef = useRef<Record<string, ControllerInputPayload>>({
    player1: createNeutralInputFor('player1'),
    player2: createNeutralInputFor('player2'),
    player3: createNeutralInputFor('player3'),
    player4: createNeutralInputFor('player4'),
  });

  const startP2PHost = useCallback(() => {
    if (p2pHostRef.current) return;
    const host = new P2PRoomHost({
      onRoomUpdate: (nextRoom) => {
        setRoom(nextRoom);
      },
      onStatusUpdate: (status, err) => {
        setP2PStatus(status);
        setP2PError(err);
      },
      onInputPacket: (payload) => {
        if (payload.controllerId) {
          inputsByPlayerRef.current[payload.controllerId] = payload;
        }
      },
    });
    p2pHostRef.current = host;
    const initial = host.start();
    setRoom(initial);
  }, []);

  const switchToP2PMode = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setTransportMode('p2p');
    wantRoomRef.current.requested = true;
    startP2PHost();
  }, [startP2PHost]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let unsubState: (() => void) | null = null;
    let unsubMsg: (() => void) | null = null;

    setTransportMode('detecting');

    fetchServerInfo().then((info) => {
      if (cancelled) return;

      if (!info) {
        // Running on Vercel / static hosting without Node WebSocket server -> use WebRTC P2P Host
        setTransportMode('p2p');
        if (wantRoomRef.current.requested) {
          startP2PHost();
        }
        return;
      }

      setTransportMode('ws');
      const mgr = new WebSocketManager();
      socketRef.current = mgr;

      unsubState = mgr.subscribe((snap) => {
        setWsState(snap);
      });

      unsubMsg = mgr.onMessage((msg) => {
        if (msg.type === 'room_state' && msg.room && typeof msg.room === 'object') {
          setRoom(msg.room as RoomState);
        } else if (msg.type === 'room_closed') {
          setRoom(null);
        } else if (msg.type === 'controller_input') {
          const input = msg as unknown as ControllerInputPayload;
          if (input.controllerId) {
            inputsByPlayerRef.current[input.controllerId] = input;
          }
        } else if (
          msg.type === 'controller_disconnected' &&
          typeof msg.controllerId === 'string'
        ) {
          inputsByPlayerRef.current[msg.controllerId] = createNeutralInputFor(msg.controllerId);
        }
      });

      const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
      const port =
        typeof window !== 'undefined'
          ? window.location.port || (window.location.protocol === 'https:' ? '443' : '3000')
          : '3000';

      mgr.connect({
        host,
        port,
        controllerId: 'laptop-console',
        role: 'console',
        autoReconnect: true,
        transport: 'ws',
      });
    });

    return () => {
      cancelled = true;
      unsubState?.();
      unsubMsg?.();
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      if (p2pHostRef.current) {
        p2pHostRef.current.destroy(false);
        p2pHostRef.current = null;
      }
    };
  }, [enabled, startP2PHost]);

  // Flush pending room attach as soon as transport becomes ready (fixes CONNECTING race condition)
  useEffect(() => {
    if (!enabled || !wantRoomRef.current.requested || room) return;

    if (transportMode === 'ws' && wsState?.status === 'connected') {
      socketRef.current?.sendRaw({
        type: 'host_attach_room',
        ...(wantRoomRef.current.roomId ? { roomId: wantRoomRef.current.roomId } : {}),
      });
    } else if (transportMode === 'p2p') {
      startP2PHost();
    }
  }, [enabled, transportMode, wsState?.status, room, startP2PHost]);

  // If WS fails/disconnects unexpectedly while trying to create a room, auto-fallback to P2P
  useEffect(() => {
    if (
      enabled &&
      transportMode === 'ws' &&
      wantRoomRef.current.requested &&
      !room &&
      wsState &&
      (wsState.status === 'disconnected' || wsState.status === 'reconnecting') &&
      wsState.disconnectedUnexpectedly
    ) {
      const timer = setTimeout(() => {
        if (!room) {
          switchToP2PMode();
        }
      }, 2200);
      return () => clearTimeout(timer);
    }
  }, [enabled, transportMode, room, wsState, switchToP2PMode]);

  const attachOrCreateRoom = useCallback(
    (roomId?: string) => {
      wantRoomRef.current = { requested: true, roomId };
      if (transportMode === 'p2p') {
        startP2PHost();
        return;
      }
      if (transportMode === 'ws' && socketRef.current) {
        socketRef.current.sendRaw({
          type: 'host_attach_room',
          ...(roomId ? { roomId } : {}),
        });
      }
    },
    [transportMode, startP2PHost]
  );

  const retryConnection = useCallback(() => {
    wantRoomRef.current.requested = true;
    if (transportMode === 'p2p') {
      if (p2pHostRef.current) {
        p2pHostRef.current.retryPeer();
      } else {
        startP2PHost();
      }
    } else {
      socketRef.current?.reconnect();
    }
  }, [transportMode, startP2PHost]);

  const addPlayerSlot = useCallback(() => {
    if (transportMode === 'p2p' && p2pHostRef.current) {
      p2pHostRef.current.addPlayerSlot();
      return;
    }
    socketRef.current?.sendRaw({ type: 'room_add_player' });
  }, [transportMode]);

  const removePlayerSlot = useCallback(
    (slot?: PlayerSlotNumber) => {
      if (transportMode === 'p2p' && p2pHostRef.current) {
        p2pHostRef.current.removePlayerSlot(slot);
        return;
      }
      socketRef.current?.sendRaw({ type: 'room_remove_player', ...(slot ? { slot } : {}) });
    },
    [transportMode]
  );

  const setPlayerCount = useCallback(
    (count: number) => {
      if (transportMode === 'p2p' && p2pHostRef.current) {
        const current = room?.players.length || 1;
        for (let i = current; i < count; i++) p2pHostRef.current.addPlayerSlot();
        for (let i = current; i > count; i--) p2pHostRef.current.removePlayerSlot();
        return;
      }
      socketRef.current?.sendRaw({ type: 'room_set_players', count });
    },
    [transportMode, room?.players.length]
  );

  const kickPlayer = useCallback(
    (slot: PlayerSlotNumber) => {
      if (transportMode === 'p2p' && p2pHostRef.current) {
        p2pHostRef.current.kickPlayer(slot);
        return;
      }
      socketRef.current?.sendRaw({ type: 'room_kick_player', slot });
    },
    [transportMode]
  );

  const updateRoomSettings = useCallback(
    (patch: {
      trackId?: string;
      totalLaps?: number;
      status?: RoomMatchStatus;
      results?: RaceResultEntry[];
    }) => {
      if (transportMode === 'p2p' && p2pHostRef.current) {
        p2pHostRef.current.updateRoomSettings(patch);
        return;
      }
      socketRef.current?.sendRaw({
        type: 'room_update_settings',
        ...patch,
      });
    },
    [transportMode]
  );

  const updatePlayerFromConsole = useCallback(
    (
      controllerId: string,
      patch: { name?: string; vehicleId?: string; vehicleColor?: string; ready?: boolean }
    ) => {
      if (transportMode === 'p2p' && p2pHostRef.current) {
        p2pHostRef.current.updatePlayer(controllerId, patch);
        return;
      }
      socketRef.current?.sendRaw({
        type: 'room_update_player',
        controllerId,
        ...patch,
      });
    },
    [transportMode]
  );

  const closeRoom = useCallback(() => {
    wantRoomRef.current = { requested: false };
    if (p2pHostRef.current) {
      p2pHostRef.current.destroy(true);
      p2pHostRef.current = null;
    }
    if (transportMode === 'ws') {
      socketRef.current?.sendRaw({ type: 'room_close' });
    }
    setRoom(null);
  }, [transportMode]);

  // Internal input simulation helper for testing without physical smartphones
  const injectSimulatedInput = useCallback((payload: ControllerInputPayload) => {
    inputsByPlayerRef.current[payload.controllerId] = payload;
  }, []);

  return {
    transportMode,
    p2pStatus,
    p2pError,
    wsState,
    room,
    inputsByPlayerRef,
    attachOrCreateRoom,
    retryConnection,
    switchToP2PMode,
    addPlayerSlot,
    removePlayerSlot,
    setPlayerCount,
    kickPlayer,
    updateRoomSettings,
    updatePlayerFromConsole,
    closeRoom,
    injectSimulatedInput,
  };
}
