import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Activity,
  Radio,
  Gamepad2,
  Server,
  Wifi,
  RefreshCw,
} from 'lucide-react';
import {
  ActiveControllerSummary,
  ButtonKey,
  ControllerInputPayload,
  ControllerPreferences,
  NEUTRAL_ANALOG,
  NEUTRAL_BUTTONS,
  ServerInfoResponse,
  WebSocketStateSnapshot,
} from '../types/controller';
import { WebSocketManager } from '../services/websocket';
import { useControllerInput } from '../hooks/useControllerInput';
import { VirtualJoystick } from '../components/controller/VirtualJoystick';
import { ActionButtons } from '../components/controller/ActionButtons';
import { ExtraButtons, ShoulderTrigger } from '../components/controller/ExtraButtons';
import { ConnectionStatus } from '../components/controller/ConnectionStatus';

interface TestScreenProps {
  connectionState: WebSocketStateSnapshot;
  preferences: ControllerPreferences;
  onInputUpdate: (
    analog: ControllerInputPayload['analog'],
    buttons: ControllerInputPayload['buttons'],
    immediate?: boolean
  ) => void;
  onReconnect: () => void;
  onDisconnect: () => void;
  onBackToConnection: () => void;
  onOpenController: () => void;
}

const BUTTON_LABELS: Array<{ key: ButtonKey; label: string; color: string }> = [
  { key: 'accelerate', label: 'A · Accelerate', color: 'border-[#A3FF12] bg-[#A3FF12]/20 text-[#A3FF12]' },
  { key: 'brake', label: 'B · Brake', color: 'border-[#EF4444] bg-[#EF4444]/20 text-rose-300' },
  { key: 'item', label: 'X · Item', color: 'border-[#38BDF8] bg-[#38BDF8]/20 text-sky-300' },
  { key: 'drift', label: 'Y/L · Drift', color: 'border-[#FACC15] bg-[#FACC15]/20 text-amber-300' },
  { key: 'boost', label: 'R · Boost', color: 'border-[#8B5CF6] bg-[#8B5CF6]/25 text-purple-200' },
  { key: 'horn', label: 'Horn', color: 'border-amber-400 bg-amber-400/20 text-amber-200' },
  { key: 'start', label: 'Start', color: 'border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]' },
  { key: 'select', label: 'Select', color: 'border-purple-400 bg-purple-400/20 text-purple-200' },
  { key: 'leftTrigger', label: 'L Trigger', color: 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]' },
  { key: 'rightTrigger', label: 'R Trigger', color: 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-purple-200' },
];

export const TestScreen: React.FC<TestScreenProps> = ({
  connectionState,
  preferences,
  onInputUpdate,
  onReconnect,
  onDisconnect,
  onBackToConnection,
  onOpenController,
}) => {
  const [mode, setMode] = useState<'receiver' | 'selftest'>('receiver');
  const [serverHealth, setServerHealth] = useState<{
    ok: boolean;
    uptime: number;
    controllers: number;
    games: number;
  } | null>(null);
  const [serverInfo, setServerInfo] = useState<ServerInfoResponse | null>(null);

  // Laptop Receiver WebSocket (role=game)
  const receiverSocketRef = useRef<WebSocketManager | null>(null);
  const [receiverState, setReceiverState] = useState<WebSocketStateSnapshot | null>(null);
  const [receiverHost, setReceiverHost] = useState(
    connectionState.host ||
      (typeof window !== 'undefined' ? window.location.hostname : 'localhost')
  );
  const [receiverPort, setReceiverPort] = useState(
    connectionState.port ||
      (typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
        ? window.location.port || (window.location.protocol === 'https:' ? '443' : '80')
        : '3001')
  );
  const [packetCount, setPacketCount] = useState(0);
  const [activeControllers, setActiveControllers] = useState<ActiveControllerSummary[]>([]);
  const [receivedInput, setReceivedInput] = useState<ControllerInputPayload>({
    type: 'controller_input',
    protocolVersion: '1.0',
    controllerId: 'player1',
    timestamp: 0,
    analog: NEUTRAL_ANALOG,
    buttons: NEUTRAL_BUTTONS,
  });

  // Self-test interactive controller hook
  const { physicalUI, analogUI, buttonsUI, setAnalog, setPhysicalButton } = useControllerInput({
    isConnected: true, // Always allow visual self-test locally; also forwards if WS connected
    hapticsEnabled: preferences.hapticsEnabled,
    keyboardEnabled: mode === 'selftest',
    onEmit: (analog, buttons, immediate) => {
      if (connectionState.status === 'connected') {
        onInputUpdate(analog, buttons, immediate);
      }
    },
  });

  const refreshServerHealth = () => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setServerHealth(d);
      })
      .catch(() => setServerHealth(null));

    fetch('/api/server-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ServerInfoResponse | null) => {
        if (d) setServerInfo(d);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshServerHealth();
    const timer = setInterval(refreshServerHealth, 4000);
    return () => clearInterval(timer);
  }, []);

  const connectLaptopReceiver = () => {
    if (receiverSocketRef.current) {
      receiverSocketRef.current.disconnect();
    }
    const mgr = new WebSocketManager();
    receiverSocketRef.current = mgr;

    mgr.subscribe((snap) => setReceiverState(snap));
    mgr.onMessage((msg) => {
      if (
        (msg.type === 'welcome' ||
          msg.type === 'registered' ||
          msg.type === 'controller_connected' ||
          msg.type === 'controller_disconnected') &&
        Array.isArray(msg.activeControllers)
      ) {
        setActiveControllers(msg.activeControllers as ActiveControllerSummary[]);
      }
      if (msg.type === 'controller_input') {
        setReceivedInput(msg as unknown as ControllerInputPayload);
        setPacketCount((c) => c + 1);
      }
    });

    mgr.connect({
      host: receiverHost,
      port: receiverPort,
      controllerId: 'laptop-monitor',
      role: 'game',
      autoReconnect: true,
    });
  };

  const disconnectLaptopReceiver = () => {
    if (receiverSocketRef.current) {
      receiverSocketRef.current.disconnect();
      receiverSocketRef.current = null;
    }
  };

  // Auto-connect laptop receiver when entering receiver mode
  useEffect(() => {
    connectLaptopReceiver();
    return () => {
      disconnectLaptopReceiver();
    };
  }, []);

  const displayedAnalog = mode === 'receiver' ? receivedInput.analog : analogUI;
  const displayedButtons = mode === 'receiver' ? receivedInput.buttons : buttonsUI;
  const displayedPing =
    mode === 'receiver' ? receiverState?.latencyMs ?? null : connectionState.latencyMs;

  return (
    <div className="min-h-dvh w-full console-grid-bg text-white flex flex-col">
      {/* Header */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToConnection}
            className="min-h-[42px] px-3 rounded-xl bg-[#111827] hover:bg-slate-800 border border-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-wide text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#00E5FF]" />
              <span>MODE TEST CONTROLLER</span>
            </h1>
            <p className="text-xs text-[#94A3B8]">
              Pantau input real-time dari HP di laptop atau uji respons tombol & analog langsung
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 rounded-xl bg-[#111827] border border-slate-700">
            <button
              type="button"
              onClick={() => setMode('receiver')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'receiver'
                  ? 'bg-[#8B5CF6] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Laptop Receiver</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('selftest')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'selftest'
                  ? 'bg-[#00E5FF] text-[#080B14]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Uji Sentuh Langsung</span>
            </button>
          </div>

          {connectionState.status === 'connected' && (
            <button
              type="button"
              onClick={onOpenController}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#A3FF12] text-[#080B14] font-display font-bold text-xs cursor-pointer"
            >
              BUKA GAMEPAD
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Top Status Strip: Server Status, WebSocket Ping, Connection Status */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-[#111827] border border-slate-700/70 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/40 flex items-center justify-center text-[#00E5FF]">
                <Server className="w-5 h-5" />
              </div>
              <div>
                <span className="block text-xs text-[#94A3B8]">Status Server Laptop</span>
                <span className="font-display text-sm font-bold text-white">
                  {serverHealth?.ok ? 'ONLINE' : 'OFFLINE'}
                  {serverInfo ? ` · Port ${serverInfo.port}` : ''}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={refreshServerHealth}
              className="min-h-[36px] min-w-[36px] rounded-lg bg-[#080B14] border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              title="Refresh status server"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-2xl bg-[#111827] border border-slate-700/70 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#A3FF12]/15 border border-[#A3FF12]/40 flex items-center justify-center text-[#A3FF12]">
                <Wifi className="w-5 h-5" />
              </div>
              <div>
                <span className="block text-xs text-[#94A3B8]">Ping WebSocket</span>
                <span className="font-mono-tabular text-base font-bold text-[#A3FF12]">
                  {displayedPing !== null ? `${displayedPing} ms` : '— ms'}
                </span>
              </div>
            </div>
            <div className="text-right text-[11px] font-mono-tabular text-[#94A3B8]">
              <div>Paket: {mode === 'receiver' ? packetCount : connectionState.packetsSent}</div>
              <div>Ctrl Aktif: {activeControllers.length}</div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#111827] border border-slate-700/70 p-4 flex items-center justify-between gap-3">
            {mode === 'receiver' ? (
              <div className="w-full space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#94A3B8]">Receiver Host</span>
                  <span
                    className={`font-display font-bold ${
                      receiverState?.status === 'connected' ? 'text-[#A3FF12]' : 'text-rose-400'
                    }`}
                  >
                    {receiverState?.status?.toUpperCase() || 'DISCONNECTED'}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={receiverHost}
                    onChange={(e) => setReceiverHost(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#080B14] border border-slate-700 text-xs font-mono-tabular text-white"
                    aria-label="Receiver Host"
                  />
                  <input
                    type="text"
                    value={receiverPort}
                    onChange={(e) => setReceiverPort(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-16 px-2 py-1.5 rounded-lg bg-[#080B14] border border-slate-700 text-xs font-mono-tabular text-white"
                    aria-label="Receiver Port"
                  />
                  <button
                    type="button"
                    onClick={connectLaptopReceiver}
                    className="px-3 py-1.5 rounded-lg bg-[#8B5CF6] text-white text-xs font-bold cursor-pointer"
                  >
                    Bind
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full">
                <ConnectionStatus
                  state={connectionState}
                  compact
                  onReconnect={onReconnect}
                  onDisconnect={onDisconnect}
                />
              </div>
            )}
          </div>
        </div>

        {/* Interactive Self-Test Pad when in selftest mode */}
        {mode === 'selftest' && (
          <section className="rounded-2xl bg-[#111827] border border-slate-700/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-sm font-bold text-[#00E5FF]">
                Interactive Multitouch Test Pad
              </span>
              <div className="flex items-center gap-2">
                <ShoulderTrigger
                  id="L"
                  label="L"
                  sublabel="DRIFT"
                  isPressed={physicalUI.L}
                  accent="cyan"
                  onButtonChange={setPhysicalButton}
                />
                <ShoulderTrigger
                  id="R"
                  label="R"
                  sublabel="BOOST"
                  isPressed={physicalUI.R}
                  accent="purple"
                  onButtonChange={setPhysicalButton}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-around gap-4 py-2">
              <VirtualJoystick
                sensitivity={preferences.analogSensitivity}
                deadzone={preferences.analogDeadzone}
                calibrationOffset={preferences.calibrationOffset}
                sizeScale={0.9}
                verticalOffset={0}
                onChange={setAnalog}
              />
              <ExtraButtons
                pressed={{
                  HORN: physicalUI.HORN,
                  START: physicalUI.START,
                  SELECT: physicalUI.SELECT,
                }}
                onButtonChange={setPhysicalButton}
              />
              <ActionButtons
                pressed={{
                  A: physicalUI.A,
                  B: physicalUI.B,
                  X: physicalUI.X,
                  Y: physicalUI.Y,
                }}
                sizeScale={0.9}
                spreadScale={1}
                verticalOffset={0}
                onButtonChange={setPhysicalButton}
              />
            </div>
          </section>
        )}

        {/* Live Visualization Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Analog X, Y & Steering Gauge */}
          <section className="lg:col-span-5 rounded-2xl bg-[#111827] border border-slate-700/70 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-white">
              Visualisasi Analog & Steering
            </h2>

            <div className="flex flex-col items-center justify-center py-2">
              <div className="relative w-44 h-44 rounded-full bg-[#080B14] border-2 border-[#00E5FF]/50 flex items-center justify-center">
                <div className="absolute inset-x-4 h-px bg-slate-700/60" />
                <div className="absolute inset-y-4 w-px bg-slate-700/60" />
                <div
                  style={{
                    transform: `translate3d(${displayedAnalog.x * 64}px, ${
                      -displayedAnalog.y * 64
                    }px, 0)`,
                  }}
                  className="w-7 h-7 rounded-full bg-[#00E5FF] border-2 border-white glow-cyan-strong transition-transform duration-75"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs font-mono-tabular mb-1">
                  <span className="text-[#94A3B8]">analog.steering</span>
                  <span className="text-[#00E5FF] font-bold">
                    {displayedAnalog.steering.toFixed(3)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#080B14] overflow-hidden relative border border-slate-800">
                  <div
                    className="absolute top-0 bottom-0 bg-[#00E5FF] transition-all duration-75"
                    style={{
                      left: displayedAnalog.steering >= 0 ? '50%' : `${50 + displayedAnalog.steering * 50}%`,
                      width: `${Math.abs(displayedAnalog.steering) * 50}%`,
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono-tabular">
                <div className="p-2.5 rounded-xl bg-[#080B14] border border-slate-800">
                  <span className="block text-[10px] text-[#94A3B8]">analog.x</span>
                  <span className="text-sm font-bold text-[#00E5FF]">
                    {displayedAnalog.x.toFixed(3)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#080B14] border border-slate-800">
                  <span className="block text-[10px] text-[#94A3B8]">analog.y</span>
                  <span className="text-sm font-bold text-[#8B5CF6]">
                    {displayedAnalog.y.toFixed(3)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#080B14] border border-slate-800">
                  <span className="block text-[10px] text-[#94A3B8]">steering</span>
                  <span className="text-sm font-bold text-[#A3FF12]">
                    {displayedAnalog.steering.toFixed(3)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* All Button States & Live JSON */}
          <section className="lg:col-span-7 rounded-2xl bg-[#111827] border border-slate-700/70 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                Status Semua Tombol (Real-Time)
              </h2>
              <span className="font-mono-tabular text-xs text-[#00E5FF]">
                ID: {mode === 'receiver' ? receivedInput.controllerId : connectionState.controllerId}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {BUTTON_LABELS.map((item) => {
                const active = displayedButtons[item.key];
                return (
                  <div
                    key={item.key}
                    className={`rounded-xl border p-2.5 transition-all duration-75 ${
                      active
                        ? item.color
                        : 'border-slate-800 bg-[#080B14] text-[#94A3B8]'
                    }`}
                  >
                    <span className="block text-[11px] font-semibold truncate">{item.label}</span>
                    <span className="block font-mono-tabular text-xs font-bold mt-1">
                      {active ? 'TRUE' : 'false'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div>
              <span className="block text-xs text-[#94A3B8] mb-1.5">
                Payload Protokol WebSocket (v1.0)
              </span>
              <pre className="p-3 rounded-xl bg-[#080B14] border border-slate-800 text-[11px] font-mono-tabular text-cyan-200 overflow-x-auto max-h-[210px]">
                {JSON.stringify(
                  mode === 'receiver'
                    ? receivedInput
                    : {
                        type: 'controller_input',
                        protocolVersion: '1.0',
                        controllerId: connectionState.controllerId,
                        timestamp: Date.now(),
                        analog: displayedAnalog,
                        buttons: displayedButtons,
                      },
                  null,
                  2
                )}
              </pre>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
