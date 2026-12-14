import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  CarFront,
  RefreshCw,
  Unplug,
  Settings,
  Maximize2,
  Minimize2,
  Crosshair,
  AlertTriangle,
  RotateCw,
  ArrowLeft,
} from 'lucide-react';
import {
  AnalogState,
  ButtonState,
  ControllerPreferences,
  RoomMatchStatus,
} from '../types/controller';
import { controllerSocket } from '../services/websocket';
import { parseControllerUrlParams } from '../services/roomManager';
import { CAR_PAINT_PALETTE } from '../services/playerManager';
import { VEHICLE_CATALOG } from '../game/vehicles/vehicleCatalog';
import { useWebSocket } from '../hooks/useWebSocket';
import { useControllerInput } from '../hooks/useControllerInput';
import { ControllerLayout } from '../components/controller/ControllerLayout';
import { ShoulderTrigger } from '../components/controller/ExtraButtons';
import { ControllerSettings } from '../components/controller/ControllerSettings';
import { ConnectionScreen } from './ConnectionScreen';
import { ControllerScreen } from './ControllerScreen';
import { triggerHaptic } from '../utils/haptics';

interface ControllerPageProps {
  preferences: ControllerPreferences;
  onUpdatePreferences: (next: ControllerPreferences) => void;
  onResetPreferences: () => void;
  onOpenTestMode: () => void;
  onBackHome: () => void;
}

export const ControllerPage: React.FC<ControllerPageProps> = ({
  preferences,
  onUpdatePreferences,
  onResetPreferences,
  onOpenTestMode,
  onBackHome,
}) => {
  const urlParams = useMemo(() => parseControllerUrlParams(), []);
  const isRoomJoinMode = Boolean(urlParams.room && urlParams.token);

  const { state: connectionState, connect, disconnect, reconnect, sendInput } = useWebSocket(
    preferences.autoReconnect
  );

  // Room mode vs standalone mode UI
  const [roomModeView, setRoomModeView] = useState<'lobby' | 'gamepad'>('lobby');
  const [roomStatus, setRoomStatus] = useState<RoomMatchStatus>('lobby');
  const [playerNameDraft, setPlayerNameDraft] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [portraitHint, setPortraitHint] = useState(false);
  const [calibrationToast, setCalibrationToast] = useState(false);

  // Standalone Stage 1 sub-page state
  const [standaloneView, setStandaloneView] = useState<'connection' | 'controller'>('connection');
  const [showConnectedSplash, setShowConnectedSplash] = useState(false);

  const isConnected = connectionState.status === 'connected';

  // Persistent sessionToken per room so refresh/reconnect reclaims the exact P1..P4 slot
  const roomSessionToken = useMemo(() => {
    if (!isRoomJoinMode || typeof window === 'undefined') return '';
    const storageKey = `azril_room_session_${urlParams.room}`;
    let existing = window.sessionStorage.getItem(storageKey);
    if (!existing) {
      existing = `sess_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(storageKey, existing);
    }
    return existing;
  }, [isRoomJoinMode, urlParams.room]);

  // Auto-connect when opened via QR Code (?room=...&token=...)
  useEffect(() => {
    if (!isRoomJoinMode) return;
    controllerSocket.connect({
      host: urlParams.host,
      port: urlParams.port,
      controllerId: urlParams.id || 'player1',
      role: 'controller',
      roomId: urlParams.room,
      roomToken: urlParams.token,
      sessionToken: roomSessionToken,
      autoReconnect: preferences.autoReconnect,
      transport: urlParams.transport,
    });

    const unsubMsg = controllerSocket.onMessage((msg) => {
      if (msg.type === 'room_state' && msg.room && typeof msg.room === 'object') {
        const roomObj = msg.room as { status?: RoomMatchStatus };
        if (roomObj.status) {
          setRoomStatus(roomObj.status);
          if (roomObj.status === 'countdown' || roomObj.status === 'racing') {
            setRoomModeView('gamepad');
          }
        }
      } else if (msg.type === 'room_closed') {
        setRoomStatus('lobby');
      }
    });

    return () => {
      unsubMsg();
    };
  }, [isRoomJoinMode, urlParams.host, urlParams.port, urlParams.id, urlParams.room, urlParams.token, roomSessionToken]);

  // Sync draft name when assignedPlayer arrives
  useEffect(() => {
    if (connectionState.assignedPlayer?.name && !playerNameDraft) {
      setPlayerNameDraft(connectionState.assignedPlayer.name);
    }
  }, [connectionState.assignedPlayer?.name]);

  // Fullscreen & orientation monitor
  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const checkOrientation = () => {
      setPortraitHint(window.innerWidth < 640 && window.innerHeight > window.innerWidth);
    };
    syncFullscreen();
    checkOrientation();
    document.addEventListener('fullscreenchange', syncFullscreen);
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const { physicalUI, analogUI, rawAnalogRef, setAnalog, setPhysicalButton } = useControllerInput({
    isConnected,
    hapticsEnabled: preferences.hapticsEnabled,
    keyboardEnabled: (isRoomJoinMode ? roomModeView === 'gamepad' : standaloneView === 'controller') && !settingsOpen,
    onEmit: (analog: AnalogState, buttons: ButtonState, immediate?: boolean) => {
      sendInput(analog, buttons, immediate);
    },
  });

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        try {
          const orientation = screen.orientation as ScreenOrientation & {
            lock?: (o: string) => Promise<void>;
          };
          await orientation?.lock?.('landscape');
        } catch {
          // Ignore mobile orientation lock restrictions
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  };

  const handleCalibrateCenter = () => {
    const raw = rawAnalogRef.current;
    const isZero = Math.abs(raw.x) < 0.005 && Math.abs(raw.y) < 0.005;
    onUpdatePreferences({
      ...preferences,
      calibrationOffset: isZero ? { x: 0, y: 0 } : { x: raw.x, y: raw.y },
    });
    setCalibrationToast(true);
    setTimeout(() => setCalibrationToast(false), 1800);
  };

  // Standalone Stage 1 mode when NOT joined via QR room URL
  if (!isRoomJoinMode) {
    if (standaloneView === 'controller') {
      return (
        <ControllerScreen
          connectionState={connectionState}
          preferences={preferences}
          onUpdatePreferences={onUpdatePreferences}
          onResetPreferences={onResetPreferences}
          onInputUpdate={(a, b, imm) => sendInput(a, b, imm)}
          onDisconnect={() => {
            disconnect();
            setStandaloneView('connection');
          }}
          onReconnect={reconnect}
          onBackToConnection={() => setStandaloneView('connection')}
          onOpenTestMode={onOpenTestMode}
        />
      );
    }

    return (
      <div className="relative">
        <div className="bg-[#080B14] border-b border-slate-800 px-4 py-2 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="text-xs font-display font-bold text-[#00E5FF] flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>KEMBALI KE AZRIL RACING MENU</span>
          </button>
          <span className="text-[11px] text-[#94A3B8]">Standalone Controller Mode</span>
        </div>
        <ConnectionScreen
          connectionState={connectionState}
          initialHost={urlParams.host || preferences.lastIp}
          initialPort={urlParams.port || preferences.lastPort || '3000'}
          initialControllerId={urlParams.id || preferences.lastControllerId || 'player1'}
          showConnectedSplash={showConnectedSplash}
          onConnect={(host, port, id) => {
            onUpdatePreferences({
              ...preferences,
              lastIp: host.trim(),
              lastPort: port.trim() || '3000',
              lastControllerId: id.trim() || 'player1',
            });
            connect(host, port, id);
            setShowConnectedSplash(true);
            setTimeout(() => {
              setShowConnectedSplash(false);
              setStandaloneView('controller');
            }, 650);
          }}
          onDisconnect={disconnect}
          onReconnect={reconnect}
          onEnterController={() => setStandaloneView('controller')}
          onOpenTestMode={onOpenTestMode}
        />
      </div>
    );
  }

  // Room Multiplayer Controller Mode (?room=...&token=...)
  const assigned = connectionState.assignedPlayer;
  const accentColor = assigned?.colorHex || '#00E5FF';
  const playerSlotNum = connectionState.assignedSlot || 1;
  const isLeftHanded = preferences.handedness === 'left';

  const sendPlayerPatch = (patch: {
    name?: string;
    vehicleId?: string;
    vehicleColor?: string;
    ready?: boolean;
  }) => {
    controllerSocket.sendRaw({
      type: 'room_update_player',
      ...patch,
    });
  };

  if (roomModeView === 'lobby') {
    return (
      <div className="min-h-dvh w-full console-grid-bg text-white flex flex-col p-4 sm:p-6">
        {/* Top Header */}
        <header className="w-full max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center font-display font-bold text-lg border-2"
              style={{
                borderColor: accentColor,
                color: accentColor,
                backgroundColor: `${accentColor}20`,
              }}
            >
              P{playerSlotNum}
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white leading-none">
                AZRIL CONTROLLER
              </h1>
              <p className="text-xs font-mono-tabular mt-1" style={{ color: accentColor }}>
                ROOM {urlParams.room} · {isConnected ? 'CONNECTED' : connectionState.status.toUpperCase()}
                {connectionState.latencyMs !== null ? ` · ${connectionState.latencyMs}ms` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isConnected ? (
              <button
                type="button"
                onClick={disconnect}
                className="min-h-[40px] px-3 rounded-xl bg-rose-500/15 border border-rose-500/45 text-rose-300 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>DISCONNECT</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={reconnect}
                className="min-h-[40px] px-3 rounded-xl bg-[#00E5FF] text-[#080B14] text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>RECONNECT</span>
              </button>
            )}
          </div>
        </header>

        <main className="w-full max-w-2xl mx-auto flex-1 py-5 space-y-5">
          {!isConnected && connectionState.lastError && (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/45 text-rose-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{connectionState.lastError}</span>
            </div>
          )}

          {/* Player Profile Name */}
          <div className="rounded-2xl bg-[#111827] border border-slate-700/80 p-4 space-y-3">
            <label className="block text-xs font-semibold text-[#94A3B8]">
              Nama Pemain (Ditampilkan di Layar Laptop)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={playerNameDraft}
                maxLength={18}
                onChange={(e) => setPlayerNameDraft(e.target.value)}
                placeholder={`Player ${playerSlotNum}`}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#080B14] border border-slate-700 focus:border-[#00E5FF] focus:outline-none text-white text-sm"
              />
              <button
                type="button"
                onClick={() => sendPlayerPatch({ name: playerNameDraft })}
                className="min-h-[44px] px-4 rounded-xl bg-[#00E5FF]/20 border border-[#00E5FF] text-[#00E5FF] font-display font-bold text-xs cursor-pointer"
              >
                SIMPAN
              </button>
            </div>
          </div>

          {/* Quick Vehicle & Paint Picker */}
          <div className="rounded-2xl bg-[#111827] border border-slate-700/80 p-4 space-y-4">
            <div className="flex items-center gap-2">
              <CarFront className="w-4 h-4 text-[#00E5FF]" />
              <h2 className="font-display text-sm font-bold text-white">PILIH MOBIL & WARNA</h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {VEHICLE_CATALOG.map((car) => {
                const selected = (assigned?.vehicleId || 'speedster') === car.id;
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() =>
                      sendPlayerPatch({
                        vehicleId: car.id,
                        vehicleColor: car.defaultColor,
                      })
                    }
                    className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#00E5FF]/15 border-[#00E5FF] text-white'
                        : 'bg-[#080B14] border-slate-800 text-slate-300'
                    }`}
                  >
                    <span className="font-display font-bold block">{car.name}</span>
                    <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                      SPD {car.stats.maxSpeed}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              {CAR_PAINT_PALETTE.map((paint) => {
                const active =
                  (assigned?.vehicleColor || '').toLowerCase() === paint.hex.toLowerCase();
                return (
                  <button
                    key={paint.hex}
                    type="button"
                    onClick={() => sendPlayerPatch({ vehicleColor: paint.hex })}
                    className={`w-9 h-9 rounded-xl border-2 cursor-pointer ${
                      active ? 'border-white scale-110' : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: paint.hex }}
                    title={paint.name}
                  />
                );
              })}
            </div>
          </div>

          {/* Ready & Open Gamepad Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!isConnected}
              onClick={() => {
                const nextReady = assigned?.status !== 'ready';
                triggerHaptic('connect', preferences.hapticsEnabled);
                sendPlayerPatch({ ready: nextReady });
              }}
              className={`min-h-[54px] px-5 rounded-2xl border-2 font-display font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 ${
                assigned?.status === 'ready'
                  ? 'bg-[#A3FF12] border-white text-[#080B14] glow-lime-strong'
                  : 'bg-[#080B14] border-[#A3FF12] text-[#A3FF12]'
              }`}
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>{assigned?.status === 'ready' ? 'READY TO RACE ✓' : 'TAP WHEN READY'}</span>
            </button>

            <button
              type="button"
              onClick={() => setRoomModeView('gamepad')}
              className="min-h-[54px] px-5 rounded-2xl bg-gradient-to-r from-[#00E5FF] to-[#8B5CF6] text-white font-display font-bold text-sm flex items-center justify-center gap-2 glow-cyan cursor-pointer"
            >
              <Gamepad2 className="w-5 h-5" />
              <span>BUKA GAMEPAD ({roomStatus.toUpperCase()})</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Landscape Virtual Gamepad View (Room Mode)
  return (
    <div className="h-dvh w-screen overflow-hidden console-grid-bg text-white flex flex-col justify-between gamepad-surface relative">
      <header className="w-full px-3 sm:px-6 pt-2.5 pb-1 flex items-center justify-between gap-2 z-20 shrink-0">
        <div className="shrink-0">
          {isLeftHanded ? (
            <ShoulderTrigger
              id="R"
              label="R"
              sublabel="BOOST"
              isPressed={physicalUI.R}
              accent="purple"
              opacity={preferences.buttonOpacity}
              onButtonChange={setPhysicalButton}
            />
          ) : (
            <ShoulderTrigger
              id="L"
              label="L"
              sublabel="DRIFT"
              isPressed={physicalUI.L}
              accent="cyan"
              opacity={preferences.buttonOpacity}
              onButtonChange={setPhysicalButton}
            />
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setRoomModeView('lobby')}
            className="min-h-[40px] px-2.5 rounded-xl bg-[#111827] border border-slate-700 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ color: accentColor, borderColor: `${accentColor}70` }}
          >
            <span>P{playerSlotNum}</span>
            <span className="hidden sm:inline text-white">· LOBBY</span>
          </button>

          <div className="px-2.5 py-1.5 rounded-xl bg-[#0F1629] border border-slate-700/70 text-[11px] font-mono-tabular flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected ? 'bg-emerald-400' : 'bg-rose-500'
              }`}
            />
            <span className={isConnected ? 'text-emerald-400' : 'text-rose-400'}>
              {isConnected ? 'CONNECTED' : 'DISCONNECTED'}
            </span>
            {connectionState.latencyMs !== null && (
              <span className="hidden sm:inline text-slate-400">
                {connectionState.latencyMs}ms
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleCalibrateCenter}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#111827] border border-slate-700 text-[#00E5FF] flex items-center justify-center cursor-pointer"
            title="Kalibrasi Analog"
          >
            <Crosshair className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#111827] border border-slate-700 text-white flex items-center justify-center cursor-pointer"
            title="Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#111827] border border-slate-700 text-white flex items-center justify-center cursor-pointer"
            title="Pengaturan Controller"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        <div className="shrink-0">
          {isLeftHanded ? (
            <ShoulderTrigger
              id="L"
              label="L"
              sublabel="DRIFT"
              isPressed={physicalUI.L}
              accent="cyan"
              opacity={preferences.buttonOpacity}
              onButtonChange={setPhysicalButton}
            />
          ) : (
            <ShoulderTrigger
              id="R"
              label="R"
              sublabel="BOOST"
              isPressed={physicalUI.R}
              accent="purple"
              opacity={preferences.buttonOpacity}
              onButtonChange={setPhysicalButton}
            />
          )}
        </div>
      </header>

      {!isConnected && (
        <div className="mx-auto mt-1 px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-200 flex items-center gap-3 z-20 text-xs">
          <span>Koneksi terputus — input direset ke netral.</span>
          <button
            type="button"
            onClick={reconnect}
            className="px-3 py-1 rounded-lg bg-[#00E5FF] text-[#080B14] font-display font-bold cursor-pointer"
          >
            RECONNECT
          </button>
        </div>
      )}

      {calibrationToast && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-xl bg-[#A3FF12]/20 border border-[#A3FF12] text-[#A3FF12] text-xs font-semibold">
          Analog dikalibrasi ke titik netral
        </div>
      )}

      <ControllerLayout
        preferences={preferences}
        isConnected={isConnected}
        physicalUI={physicalUI}
        analogUI={analogUI}
        controllerId={connectionState.controllerId}
        playerLabel={`PLAYER ${playerSlotNum}`}
        accentColor={accentColor}
        onAnalogChange={setAnalog}
        onButtonChange={setPhysicalButton}
      />

      {portraitHint && (
        <div className="px-4 py-2 bg-[#8B5CF6]/20 border-t border-[#8B5CF6]/45 text-purple-200 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2">
            <RotateCw className="w-4 h-4 text-[#00E5FF]" />
            <span>Putar HP ke posisi landscape untuk kenyamanan balap.</span>
          </div>
          <button
            type="button"
            onClick={() => setPortraitHint(false)}
            className="px-2 py-1 rounded bg-slate-900 text-white text-[11px] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      <ControllerSettings
        open={settingsOpen}
        preferences={preferences}
        currentRawAnalog={rawAnalogRef.current}
        onClose={() => setSettingsOpen(false)}
        onUpdate={onUpdatePreferences}
        onCalibrateCenter={handleCalibrateCenter}
        onResetDefaults={onResetPreferences}
      />
    </div>
  );
};
