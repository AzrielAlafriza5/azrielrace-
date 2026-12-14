import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Gamepad2,
  PlugZap,
  Unplug,
  QrCode,
  ScanLine,
  Copy,
  Check,
  Radio,
  ArrowRight,
  RefreshCw,
  Wifi,
  X,
  CheckCircle2,
  Activity,
} from 'lucide-react';
import { ServerInfoResponse, WebSocketStateSnapshot } from '../types/controller';
import { ConnectionStatus } from '../components/controller/ConnectionStatus';

interface ConnectionScreenProps {
  connectionState: WebSocketStateSnapshot;
  initialHost: string;
  initialPort: string;
  initialControllerId: string;
  showConnectedSplash: boolean;
  onConnect: (host: string, port: string, controllerId: string) => void;
  onDisconnect: () => void;
  onReconnect: () => void;
  onEnterController: () => void;
  onOpenTestMode: () => void;
}

const ControllerIllustration: React.FC = () => (
  <svg
    viewBox="0 0 320 128"
    className="w-full max-w-[260px] h-auto drop-shadow-[0_0_24px_rgba(0,229,255,0.22)]"
    role="img"
    aria-label="Ilustrasi Wireless Racing Gamepad"
  >
    <defs>
      <linearGradient id="bodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1E293B" />
        <stop offset="100%" stopColor="#0F172A" />
      </linearGradient>
      <linearGradient id="leftGrip" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#00E5FF" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
      <linearGradient id="rightGrip" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#8B5CF6" />
        <stop offset="100%" stopColor="#6D28D9" />
      </linearGradient>
    </defs>

    {/* Left Joy-Con Grip */}
    <path
      d="M36 22 C18 22 10 38 10 64 C10 90 18 106 36 106 L74 106 L74 22 Z"
      fill="url(#leftGrip)"
      opacity="0.92"
    />
    {/* Right Joy-Con Grip */}
    <path
      d="M284 22 C302 22 310 38 310 64 C310 90 302 106 284 106 L246 106 L246 22 Z"
      fill="url(#rightGrip)"
      opacity="0.92"
    />
    {/* Center Display Screen */}
    <rect
      x="72"
      y="18"
      width="176"
      height="92"
      rx="10"
      fill="url(#bodyGrad)"
      stroke="#334155"
      strokeWidth="2"
    />
    <rect x="82" y="27" width="156" height="74" rx="6" fill="#080B14" stroke="#00E5FF" strokeOpacity="0.35" />

    {/* Telemetry Wave Inside Screen */}
    <path
      d="M96 72 L120 72 L132 50 L146 82 L162 44 L176 72 L224 72"
      fill="none"
      stroke="#00E5FF"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="162" cy="44" r="3.5" fill="#A3FF12" />

    {/* Left Analog Stick */}
    <circle cx="42" cy="54" r="15" fill="#080B14" stroke="#E2E8F0" strokeWidth="2" />
    <circle cx="42" cy="54" r="7" fill="#00E5FF" opacity="0.85" />
    <rect x="33" y="80" width="18" height="10" rx="3" fill="#080B14" opacity="0.7" />

    {/* Right ABXY Cluster */}
    <circle cx="278" cy="42" r="6" fill="#38BDF8" />
    <circle cx="292" cy="56" r="6" fill="#A3FF12" />
    <circle cx="278" cy="70" r="6" fill="#EF4444" />
    <circle cx="264" cy="56" r="6" fill="#FACC15" />
    <circle cx="278" cy="90" r="8" fill="#080B14" stroke="#CBD5E1" strokeWidth="1.5" />
  </svg>
);

export const ConnectionScreen: React.FC<ConnectionScreenProps> = ({
  connectionState,
  initialHost,
  initialPort,
  initialControllerId,
  showConnectedSplash,
  onConnect,
  onDisconnect,
  onReconnect,
  onEnterController,
  onOpenTestMode,
}) => {
  const [host, setHost] = useState(initialHost);
  const [port, setPort] = useState(initialPort || '3001');
  const [controllerId, setControllerId] = useState(initialControllerId || 'player1');
  const [serverInfo, setServerInfo] = useState<ServerInfoResponse | null>(null);
  const [qrMode, setQrMode] = useState<'lan' | 'browser'>('lan');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Scan QR Modal State
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [manualQrUrl, setManualQrUrl] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/server-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ServerInfoResponse | null) => {
        if (!active || !data) return;
        setServerInfo(data);

        if (!host) {
          const isBrowserRemote =
            typeof window !== 'undefined' &&
            window.location.hostname !== 'localhost' &&
            window.location.hostname !== '127.0.0.1';

          const fallbackHost = isBrowserRemote
            ? window.location.hostname
            : data.localIps[0] || window.location.hostname;
          setHost(fallbackHost);

          if (isBrowserRemote && typeof window !== 'undefined') {
            setPort(
              window.location.port || (window.location.protocol === 'https:' ? '443' : '80')
            );
          } else {
            setPort(String(data.wsDefaultPort || 3001));
          }
        }
      })
      .catch(() => {
        if (active && !host && typeof window !== 'undefined') {
          setHost(window.location.hostname);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!scanModalOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    let rafId = 0;

    const startScanner = async () => {
      setScanError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setScanError(
          'Kamera tidak tersedia di browser ini. Tempel URL dari QR Code laptop di bawah.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
            };
          }
        ).BarcodeDetector;

        if (!BarcodeDetectorCtor) {
          setScanError(
            'Kamera aktif, tetapi deteksi QR otomatis belum didukung browser ini. Gunakan kamera bawaan HP atau tempel URL QR di bawah.'
          );
          return;
        }

        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });

        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const results = await detector.detect(videoRef.current);
            if (results.length > 0 && results[0].rawValue) {
              applyScannedUrl(results[0].rawValue);
              return;
            }
          } catch {
            // Keep scanning
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setScanError(
            'Izin kamera ditolak atau tidak ditemukan. Anda tetap bisa menempel URL koneksi di bawah.'
          );
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [scanModalOpen]);

  const applyScannedUrl = (rawValue: string) => {
    try {
      const parsed = new URL(rawValue.trim());
      const scannedHost = parsed.searchParams.get('host') || parsed.hostname;
      const scannedPort =
        parsed.searchParams.get('port') ||
        parsed.port ||
        (parsed.protocol === 'https:' ? '443' : '3001');
      const scannedId = parsed.searchParams.get('id') || controllerId || 'player1';

      setHost(scannedHost);
      setPort(scannedPort);
      setControllerId(scannedId);
      setScanModalOpen(false);
      onConnect(scannedHost, scannedPort, scannedId);
    } catch {
      setScanError('Format QR / URL tidak valid. Pastikan QR berasal dari AZRIL CONTROLLER.');
    }
  };

  const isConnected = connectionState.status === 'connected';
  const isConnecting =
    connectionState.status === 'connecting' || connectionState.status === 'reconnecting';

  const currentBrowserHost =
    typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  const currentBrowserOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const qrUrl = useMemo(() => {
    const cleanHost = host.trim() || serverInfo?.primaryIp || currentBrowserHost;
    const cleanPort = port.trim() || '3001';
    const cleanId = controllerId.trim() || 'player1';

    if (qrMode === 'browser') {
      const url = new URL(currentBrowserOrigin);
      url.searchParams.set('host', currentBrowserHost);
      url.searchParams.set(
        'port',
        window.location.port || (window.location.protocol === 'https:' ? '443' : '80')
      );
      url.searchParams.set('id', cleanId);
      return url.toString();
    }

    const appPort = serverInfo?.port ? String(serverInfo.port) : '3000';
    const params = new URLSearchParams({
      host: cleanHost,
      port: cleanPort,
      id: cleanId,
    });
    return `http://${cleanHost}:${appPort}/?${params.toString()}`;
  }, [host, port, controllerId, qrMode, serverInfo, currentBrowserHost, currentBrowserOrigin]);

  const quickIpOptions = useMemo(() => {
    const items: Array<{ label: string; host: string; port: string }> = [];
    if (serverInfo?.localIps) {
      for (const ip of serverInfo.localIps) {
        items.push({
          label: `Laptop Wi-Fi (${ip}:3001)`,
          host: ip,
          port: String(serverInfo.wsDefaultPort || 3001),
        });
      }
    }
    if (
      typeof window !== 'undefined' &&
      window.location.hostname &&
      !items.some((i) => i.host === window.location.hostname)
    ) {
      const browserPort =
        window.location.port || (window.location.protocol === 'https:' ? '443' : '80');
      items.push({
        label: `Preview Server (${window.location.hostname})`,
        host: window.location.hostname,
        port: browserPort,
      });
    }
    return items;
  }, [serverInfo]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConnect(host, port, controllerId);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-dvh w-full console-grid-bg text-white flex flex-col relative">
      {/* CONNECTED Animation Overlay */}
      {showConnectedSplash && (
        <div className="fixed inset-0 z-50 bg-[#080B14]/92 backdrop-blur-md flex flex-col items-center justify-center p-6 animate-fade-in">
          <div className="w-20 h-20 rounded-full bg-[#A3FF12]/15 border-2 border-[#A3FF12] glow-lime-strong flex items-center justify-center mb-4">
            <CheckCircle2 className="w-10 h-10 text-[#A3FF12]" />
          </div>
          <h2 className="font-display text-3xl font-bold tracking-wider text-white">
            CONNECTED
          </h2>
          <p className="text-sm text-[#94A3B8] mt-1 font-mono-tabular">
            {connectionState.connectionId || 'CTRL-READY'} · {connectionState.host}:
            {connectionState.port}
          </p>
          <p className="text-xs text-[#00E5FF] mt-3">Membuka AZRIL CONTROLLER...</p>
        </div>
      )}

      {/* Header */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#00E5FF]/25 to-[#8B5CF6]/25 border border-[#00E5FF]/55 glow-cyan flex items-center justify-center shrink-0">
            <Gamepad2 className="w-6 h-6 text-[#00E5FF]" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white leading-none">
              AZRIL CONTROLLER
            </h1>
            <p className="text-[11px] sm:text-xs font-display tracking-[0.16em] text-[#00E5FF] mt-1">
              YOUR PHONE. YOUR GAMEPAD. YOUR RACE.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenTestMode}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 border border-[#8B5CF6]/55 text-purple-200 font-display font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Activity className="w-4 h-4 text-[#8B5CF6]" />
            <span>TEST CONTROLLER</span>
          </button>

          {isConnected && (
            <button
              type="button"
              onClick={onEnterController}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#A3FF12] hover:bg-[#B8FF47] text-[#080B14] font-display font-bold text-xs sm:text-sm tracking-wide flex items-center gap-2 glow-lime transition-transform active:scale-95 whitespace-nowrap cursor-pointer"
            >
              <span>BUKA GAMEPAD</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Connection Form & Status */}
        <section className="lg:col-span-7 space-y-5">
          <ConnectionStatus
            state={connectionState}
            onDisconnect={onDisconnect}
            onReconnect={onReconnect}
          />

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-[#111827]/95 border border-slate-700/70 p-5 sm:p-6 space-y-5 shadow-xl"
          >
            {/* Illustration + Title */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div className="text-center sm:text-left">
                <h2 className="font-display text-lg font-bold text-white">
                  Hubungkan Smartphone ke Laptop
                </h2>
                <p className="text-xs text-[#94A3B8] mt-1 max-w-sm">
                  Masukkan IP Address & Port WebSocket laptop (default{' '}
                  <span className="font-mono-tabular text-[#00E5FF]">3001</span>), atau tekan{' '}
                  <strong className="text-white">SCAN QR</strong>.
                </p>
              </div>
              <ControllerIllustration />
            </div>

            {quickIpOptions.length > 0 && (
              <div>
                <span className="block text-xs text-[#94A3B8] mb-2">
                  Jaringan Terdeteksi Otomatis
                </span>
                <div className="flex flex-wrap gap-2">
                  {quickIpOptions.map((item) => {
                    const selected = host === item.host && port === item.port;
                    return (
                      <button
                        key={`${item.host}:${item.port}`}
                        type="button"
                        onClick={() => {
                          setHost(item.host);
                          setPort(item.port);
                        }}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-mono-tabular border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#00E5FF]/15 border-[#00E5FF] text-[#00E5FF]'
                            : 'bg-[#080B14] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-7">
                <label
                  htmlFor="laptop-ip"
                  className="block text-xs font-medium text-slate-200 mb-1.5"
                >
                  IP Address Laptop
                </label>
                <input
                  id="laptop-ip"
                  type="text"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="192.168.1.15"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#080B14] border border-slate-700 focus:border-[#00E5FF] focus:outline-none text-white font-mono-tabular text-sm transition-colors"
                />
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="laptop-port"
                  className="block text-xs font-medium text-slate-200 mb-1.5"
                >
                  Port WebSocket
                </label>
                <input
                  id="laptop-port"
                  type="text"
                  inputMode="numeric"
                  value={port}
                  onChange={(e) => setPort(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="3001"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#080B14] border border-slate-700 focus:border-[#00E5FF] focus:outline-none text-white font-mono-tabular text-sm transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="controller-id"
                className="block text-xs font-medium text-slate-200 mb-1.5"
              >
                Controller ID
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="controller-id"
                  type="text"
                  value={controllerId}
                  onChange={(e) => setControllerId(e.target.value)}
                  placeholder="player1"
                  maxLength={24}
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#080B14] border border-slate-700 focus:border-[#8B5CF6] focus:outline-none text-white font-mono-tabular text-sm"
                />
                <div className="flex items-center gap-1.5">
                  {['player1', 'player2', 'player3', 'player4'].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setControllerId(slot)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-mono-tabular font-semibold border transition-colors cursor-pointer ${
                        controllerId === slot
                          ? 'bg-[#8B5CF6]/25 border-[#8B5CF6] text-purple-200'
                          : 'bg-[#080B14] border-slate-700 text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      P{slot.slice(-1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={isConnecting}
                className="flex-1 min-w-[160px] min-h-[50px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#0EA5E9] hover:from-[#33EBFF] hover:to-[#38BDF8] disabled:opacity-60 text-[#080B14] font-display font-bold text-base tracking-wider flex items-center justify-center gap-2 glow-cyan transition-all active:scale-[0.98] cursor-pointer"
              >
                {isConnecting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>CONNECTING...</span>
                  </>
                ) : (
                  <>
                    <PlugZap className="w-5 h-5" />
                    <span>CONNECT</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setScanModalOpen(true)}
                className="min-h-[50px] px-4 py-3 rounded-xl bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 border border-[#8B5CF6] text-purple-100 font-display font-bold text-sm tracking-wide flex items-center gap-2 glow-purple transition-colors cursor-pointer"
              >
                <ScanLine className="w-4 h-4" />
                <span>SCAN QR</span>
              </button>

              {(isConnected || isConnecting) && (
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="min-h-[50px] px-4 py-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/45 text-rose-300 font-display font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Unplug className="w-4 h-4" />
                  <span>DISCONNECT</span>
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Right: QR Code & Network Info */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-[#111827]/95 border border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[#00E5FF]" />
                  <span>QR Code Koneksi Laptop</span>
                </h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Scan QR ini dari HP untuk membuka controller langsung.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#080B14] border border-slate-800">
              <button
                type="button"
                onClick={() => setQrMode('lan')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  qrMode === 'lan'
                    ? 'bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/40'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Wi-Fi Lokal (HP)
              </button>
              <button
                type="button"
                onClick={() => setQrMode('browser')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  qrMode === 'browser'
                    ? 'bg-[#8B5CF6]/20 text-purple-200 border border-[#8B5CF6]/45'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                URL Browser Ini
              </button>
            </div>

            <div className="flex flex-col items-center justify-center py-4 px-4 rounded-2xl bg-white">
              <QRCodeSVG
                value={qrUrl}
                size={188}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#080B14"
              />
            </div>

            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#080B14] border border-slate-800">
              <span className="font-mono-tabular text-xs text-slate-300 truncate">{qrUrl}</span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#A3FF12]" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            </div>

            {/* Network Info Box */}
            <div className="rounded-xl bg-[#080B14] border border-slate-800 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-slate-200">
                <Wifi className="w-4 h-4 text-[#A3FF12]" />
                <span>Informasi Jaringan Laptop</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-[#94A3B8] block">Hostname</span>
                  <span className="font-mono-tabular text-white">
                    {serverInfo?.hostname || 'localhost'}
                  </span>
                </div>
                <div>
                  <span className="text-[#94A3B8] block">Port WS Standar</span>
                  <span className="font-mono-tabular text-[#00E5FF]">
                    {serverInfo?.wsDefaultPort || 3001}
                  </span>
                </div>
                <div>
                  <span className="text-[#94A3B8] block">Wi-Fi LAN IP</span>
                  <span className="font-mono-tabular text-white">
                    {serverInfo?.localIps?.[0] || 'Terdeteksi saat di LAN'}
                  </span>
                </div>
                <div>
                  <span className="text-[#94A3B8] block">Protokol</span>
                  <span className="font-mono-tabular text-[#A3FF12]">
                    v{serverInfo?.protocolVersion || '1.0'} · WebSocket
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenTestMode}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#080B14] hover:bg-slate-900 border border-slate-700 hover:border-[#8B5CF6] text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Radio className="w-4 h-4 text-[#8B5CF6]" />
              <span>Buka Mode Test & Laptop Game Receiver</span>
            </button>
          </div>
        </section>
      </main>

      {/* SCAN QR MODAL */}
      {scanModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Scan QR Code Koneksi"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-slate-700 overflow-hidden shadow-2xl">
            <div className="px-4 py-3 bg-[#080B14] border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <ScanLine className="w-4 h-4 text-[#00E5FF]" />
                <span>Scan QR Code Laptop</span>
              </h3>
              <button
                type="button"
                onClick={() => setScanModalOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="aspect-video w-full rounded-xl bg-[#080B14] border border-slate-800 overflow-hidden relative flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-6 border-2 border-[#00E5FF]/55 rounded-xl pointer-events-none" />
              </div>

              {scanError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                  {scanError}
                </p>
              )}

              <div className="space-y-2">
                <label className="block text-xs text-[#94A3B8]">
                  Atau tempel URL QR Code secara manual:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualQrUrl}
                    onChange={(e) => setManualQrUrl(e.target.value)}
                    placeholder="http://192.168.1.15:3000/?host=192.168.1.15&port=3001"
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#080B14] border border-slate-700 text-xs font-mono-tabular text-white focus:border-[#00E5FF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => applyScannedUrl(manualQrUrl)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#00E5FF] text-[#080B14] font-display font-bold text-xs cursor-pointer"
                  >
                    HUBUNGKAN
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
