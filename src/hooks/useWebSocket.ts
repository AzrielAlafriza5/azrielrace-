import { useCallback, useEffect, useState } from 'react';
import { controllerSocket } from '../services/websocket';
import { AnalogState, ButtonState, WebSocketStateSnapshot } from '../types/controller';

export function useWebSocket(autoReconnect = true) {
  const [state, setState] = useState<WebSocketStateSnapshot>(() =>
    controllerSocket.getSnapshot()
  );

  useEffect(() => {
    controllerSocket.setAutoReconnect(autoReconnect);
  }, [autoReconnect]);

  useEffect(() => {
    const unsubscribe = controllerSocket.subscribe(setState);
    return () => {
      unsubscribe();
    };
  }, []);

  const connect = useCallback(
    (host: string, port: string, controllerId: string) => {
      controllerSocket.connect({
        host,
        port,
        controllerId,
        role: 'controller',
        autoReconnect,
      });
    },
    [autoReconnect]
  );

  const disconnect = useCallback(() => {
    controllerSocket.disconnect();
  }, []);

  const reconnect = useCallback(() => {
    controllerSocket.reconnect();
  }, []);

  const sendInput = useCallback(
    (analog: AnalogState, buttons: ButtonState, immediate = false) => {
      controllerSocket.sendInput(analog, buttons, immediate);
    },
    []
  );

  const sendNeutral = useCallback(() => {
    controllerSocket.sendNeutral();
  }, []);

  return {
    state,
    connect,
    disconnect,
    reconnect,
    sendInput,
    sendNeutral,
  };
}
