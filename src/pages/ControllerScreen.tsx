import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Settings,
  AlertTriangle,
  RefreshCw,
  RotateCw,
  Crosshair,
  Activity,
} from 'lucide-react';
import {
  AnalogState,
  ButtonState,
  ControllerPreferences,
  WebSocketStateSnapshot,
} from '../types/controller';
import { useControllerInput } from '../hooks/useControllerInput';
import { ShoulderTrigger } from '../components/controller/ExtraButtons';
import { ConnectionStatus } from '../components/controller/ConnectionStatus';
import { ControllerSettings } from '../components/controller/ControllerSettings';
import { ControllerLayout } from '../components/controller/ControllerLayout';

interface ControllerScreenProps {
  connectionState: WebSocketStateSnapshot;
  preferences: ControllerPreferences;
  onUpdatePreferences: (next: ControllerPreferences) => void;
  onResetPreferences: () => void;
  onInputUpdate: (analog: AnalogState, buttons: ButtonState, immediate?: boolean) => void;
  onDisconnect: () => void;
  onReconnect: () => void;
  onBackToConnection: () => void;
  onOpenTestMode: () => void;
}

export const ControllerScreen: React.FC<ControllerScreenProps> = ({
  connectionState,
  preferences,
  onUpdatePreferences,
  onResetPreferences,
  onInputUpdate,
  onDisconnect,
  onReconnect,
  onBackToConnection,
  onOpenTestMode,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortraitWarningVisible, setIsPortraitWarningVisible] = useState(false);
  const [calibrationToast, setCalibrationToast] = useState(false);

  const isConnected = connectionState.status === 'connected';

  const {
    physicalUI,
    analogUI,
    rawAnalogRef,
    setAnalog,
    setPhysicalButton,
  } = useControllerInput({
    isConnected,
    hapticsEnabled: preferences.hapticsEnabled,
    keyboardEnabled: !settingsOpen,
    onEmit: onInputUpdate,
  });

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const checkOrientation = () => {
      const isNarrowPortrait = window.innerWidth < 640 && window.innerHeight > window.innerWidth;
      setIsPortraitWarningVisible(isNarrowPortrait);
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

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        try {
          const orientation = screen.orientation as ScreenOrientation & {
            lock?: (orientation: string) => Promise<void>;
          };
          await orientation?.lock?.('landscape');
        } catch {
          // Many mobile browsers restrict orientation.lock outside installed PWAs
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const handleCalibrateCenter = () => {
    const raw = rawAnalogRef.current;
    const isAlreadyZero = Math.abs(raw.x) < 0.005 && Math.abs(raw.y) < 0.005;
    onUpdatePreferences({
      ...preferences,
      calibrationOffset: isAlreadyZero ? { x: 0, y: 0 } : { x: raw.x, y: raw.y },
    });
    setCalibrationToast(true);
    setTimeout(() => setCalibrationToast(false), 1800);
  };

  const isLeftHanded = preferences.handedness === 'left';

  return (
    <div className="h-dvh w-screen overflow-hidden console-grid-bg text-white flex flex-col justify-between gamepad-surface relative">
      {/* Top Shoulder & Utility Bar */}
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
            onClick={onBackToConnection}
            className="min-h-[42px] min-w-[42px] px-2.5 rounded-xl bg-[#111827]/90 hover:bg-slate-800 border border-slate-700/70 text-white flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer shrink-0"
            title="Halaman Koneksi"
            aria-label="Kembali ke halaman koneksi"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden md:inline">Koneksi</span>
          </button>

          <ConnectionStatus
            state={connectionState}
            compact
            onDisconnect={onDisconnect}
            onReconnect={onReconnect}
          />

          <button
            type="button"
            onClick={onOpenTestMode}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#111827]/90 hover:bg-slate-800 border border-slate-700/70 text-[#8B5CF6] flex items-center justify-center cursor-pointer shrink-0"
            title="Mode Test Controller"
            aria-label="Buka Mode Test Controller"
          >
            <Activity className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleCalibrateCenter}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#111827]/90 hover:bg-slate-800 border border-slate-700/70 text-[#00E5FF] flex items-center justify-center cursor-pointer shrink-0"
            title="Kalibrasi Analog"
            aria-label="Kalibrasi analog ke tengah"
          >
            <Crosshair className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#111827]/90 hover:bg-slate-800 border border-slate-700/70 text-white flex items-center justify-center cursor-pointer shrink-0"
            title={isFullscreen ? 'Keluar Fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Keluar Fullscreen' : 'Masuk Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#111827]/90 hover:bg-slate-800 border border-slate-700/70 text-white flex items-center justify-center cursor-pointer shrink-0"
            title="Pengaturan Controller"
            aria-label="Buka pengaturan controller"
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

      {/* Disconnection Warning Banner */}
      {!isConnected && (
        <div className="mx-auto mt-1 px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-200 flex flex-wrap items-center justify-center gap-3 z-20 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              {connectionState.status === 'reconnecting'
                ? 'Koneksi terputus. Menyambungkan ulang ke server laptop...'
                : 'Koneksi terputus. Semua input otomatis direset ke netral.'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReconnect}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-[#00E5FF] text-[#080B14] font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>RECONNECT</span>
            </button>
            <button
              type="button"
              onClick={onBackToConnection}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
            >
              Ganti IP
            </button>
          </div>
        </div>
      )}

      {calibrationToast && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-xl bg-[#A3FF12]/20 border border-[#A3FF12] text-[#A3FF12] text-xs font-semibold backdrop-blur-md">
          Analog dikalibrasi ke titik netral
        </div>
      )}

      <ControllerLayout
        preferences={preferences}
        isConnected={isConnected}
        physicalUI={physicalUI}
        analogUI={analogUI}
        controllerId={connectionState.controllerId}
        onAnalogChange={setAnalog}
        onButtonChange={setPhysicalButton}
      />

      {isPortraitWarningVisible && (
        <div className="px-4 py-2 bg-[#8B5CF6]/20 border-t border-[#8B5CF6]/45 text-purple-200 flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <RotateCw className="w-4 h-4 text-[#00E5FF] shrink-0" />
            <span>Putar HP ke posisi landscape untuk kontrol maksimal.</span>
          </div>
          <button
            type="button"
            onClick={() => setIsPortraitWarningVisible(false)}
            className="px-2.5 py-1 rounded-lg bg-slate-900/70 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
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
