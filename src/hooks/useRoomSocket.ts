import { useCallback, useEffect, useRef, useState } from 'react';
import { WebSocketManager } from '../services/websocket';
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

export function useRoomSocket(enabled = true) {
  const socketRef = useRef<WebSocketManager | null>(null);
  const [wsState, setWsState] = useState<WebSocketStateSnapshot | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);

  // Live per-player inputs stored in ref so 60fps Three.js loop reads with zero re-renders!
  const inputsByPlayerRef = useRef<Record<string, ControllerInputPayload>>({
    player1: createNeutralInputFor('player1'),
    player2: createNeutralInputFor('player2'),
    player3: createNeutralInputFor('player3'),
    player4: createNeutralInputFor('player4'),
  });

  useEffect(() => {
    if (!enabled) return;

    const mgr = new WebSocketManager();
    socketRef.current = mgr;

    const unsubState = mgr.subscribe((snap) => {
      setWsState(snap);
    });

    const unsubMsg = mgr.onMessage((msg) => {
      if (msg.type === 'room_state' && msg.room && typeof msg.room === 'object') {
        setRoom(msg.room as RoomState);
      } else if (msg.type === 'room_closed') {
        setRoom(null);
      } else if (msg.type === 'controller_input') {
        const input = msg as unknown as ControllerInputPayload;
        if (input.controllerId) {
          inputsByPlayerRef.current[input.controllerId] = input;
        }
      } else if (msg.type === 'controller_disconnected' && typeof msg.controllerId === 'string') {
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
    });

    return () => {
      unsubState();
      unsubMsg();
      mgr.disconnect();
      socketRef.current = null;
    };
  }, [enabled]);

  const attachOrCreateRoom = useCallback((roomId?: string) => {
    socketRef.current?.sendRaw({
      type: 'host_attach_room',
      ...(roomId ? { roomId } : {}),
    });
  }, []);

  const addPlayerSlot = useCallback(() => {
    socketRef.current?.sendRaw({ type: 'room_add_player' });
  }, []);

  const removePlayerSlot = useCallback((slot?: PlayerSlotNumber) => {
    socketRef.current?.sendRaw({ type: 'room_remove_player', ...(slot ? { slot } : {}) });
  }, []);

  const setPlayerCount = useCallback((count: number) => {
    socketRef.current?.sendRaw({ type: 'room_set_players', count });
  }, []);

  const kickPlayer = useCallback((slot: PlayerSlotNumber) => {
    socketRef.current?.sendRaw({ type: 'room_kick_player', slot });
  }, []);

  const updateRoomSettings = useCallback(
    (patch: {
      trackId?: string;
      totalLaps?: number;
      status?: RoomMatchStatus;
      results?: RaceResultEntry[];
    }) => {
      socketRef.current?.sendRaw({
        type: 'room_update_settings',
        ...patch,
      });
    },
    []
  );

  const updatePlayerFromConsole = useCallback(
    (
      controllerId: string,
      patch: { name?: string; vehicleId?: string; vehicleColor?: string; ready?: boolean }
    ) => {
      socketRef.current?.sendRaw({
        type: 'room_update_player',
        controllerId,
        ...patch,
      });
    },
    []
  );

  const closeRoom = useCallback(() => {
    socketRef.current?.sendRaw({ type: 'room_close' });
    setRoom(null);
  }, []);

  // Internal input simulation helper for testing without physical smartphones (§18)
  const injectSimulatedInput = useCallback((payload: ControllerInputPayload) => {
    inputsByPlayerRef.current[payload.controllerId] = payload;
  }, []);

  return {
    wsState,
    room,
    inputsByPlayerRef,
    attachOrCreateRoom,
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
