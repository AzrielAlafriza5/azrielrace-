import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Minus,
  Play,
  Copy,
  Check,
  CarFront,
  Flag,
  QrCode,
  Wifi,
  Gamepad2,
  XCircle,
  Lock,
  UserPlus,
  AlertCircle,
  RefreshCw,
  Globe,
} from 'lucide-react';
import {
  ControllerInputPayload,
  PlayerSlotNumber,
  RoomState,
  ServerInfoResponse,
  WebSocketStateSnapshot,
} from '../types/controller';
import { TRACK_DEFINITIONS } from '../game/tracks/trackDefinitions';
import { TrackPreviewCanvas } from '../game/tracks/TrackPreviewCanvas';
import { buildControllerJoinUrl, fetchServerInfo } from '../services/roomManager';
import { P2PHostStatus } from '../services/p2pTransport';
import { RoomTransportMode } from '../hooks/useRoomSocket';
import { PlayerSlotCard } from '../components/lobby/PlayerSlotCard';
import { InputSimulatorModal } from '../components/lobby/InputSimulatorModal';
import { playUiClick, playUiConfirm, unlockAudio } from '../services/soundEffects';

interface LobbyPageProps {
  room: RoomState | null;
  transportMode: RoomTransportMode;
  p2pStatus: P2PHostStatus;
  p2pError: string | null;
  wsState: WebSocketStateSnapshot | null;
  soundEnabled?: boolean;
  onAttachOrCreateRoom: () => void;
  onRetryConnection: () => void;
  onSwitchToP2P: () => void;
  onAddPlayer: () => void;
  onRemovePlayer: (slot?: PlayerSlotNumber) => void;
  onKickPlayer: (slot: PlayerSlotNumber) => void;
  onUpdatePlayer: (
    controllerId: string,
    patch: { name?: string; vehicleId?: string; vehicleColor?: string; ready?: boolean }
  ) => void;
  onUpdateRoomSettings: (patch: { trackId?: string; totalLaps?: number }) => void;
  onCloseRoom: () => void;
  onOpenGarage: () => void;
  onStartRace: () => void;
  onExitHome: () => void;
  onInjectSimulatedInput: (payload: ControllerInputPayload) => void;
}

export const LobbyPage: React.FC<LobbyPageProps> = ({
  room,
  transportMode,
  p2pStatus,
  p2pError,
  wsState,
  soundEnabled = true,
  onAttachOrCreateRoom,
  onRetryConnection,
  onSwitchToP2P,
  onAddPlayer,
  onRemovePlayer,
  onKickPlayer,
  onUpdatePlayer,
  onUpdateRoomSettings,
  onCloseRoom,
  onOpenGarage,
  onStartRace,
  onExitHome,
  onInjectSimulatedInput,
}) => {
  const [serverInfo, setServerInfo] = useState<ServerInfoResponse | null>(null);
  const [urlMode, setUrlMode] = useState<'lan' | 'origin'>('lan');
  const [copied, setCopied] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);

  useEffect(() => {
    if (transportMode !== 'ws') return;
    fetchServerInfo().then((info) => {
      if (info) setServerInfo(info);
    });
  }, [transportMode]);

  useEffect(() => {
    if (!room) {
      onAttachOrCreateRoom();
    }
  }, [room, onAttachOrCreateRoom]);

  const joinUrl = useMemo(() => {
    if (!room) return '';
    return buildControllerJoinUrl({
      roomId: room.roomId,
      roomToken: room.roomToken,
      lanIp: serverInfo?.primaryIp,
      port: serverInfo?.port || 3000,
      preferLan: urlMode === 'lan',
      transportMode: transportMode === 'p2p' ? 'p2p' : 'ws',
    });
  }, [room, serverInfo, urlMode, transportMode]);

  const handleCopy = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  if (!room) {
    return (
      <div className="min-h-dvh w-full console-grid-bg text-white flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl bg-[#111827] border border-slate-700 p-6 text-center space-y-4 shadow-2xl">
          <p className="font-display text-lg font-bold text-[#00E5FF]">
            MEMBUAT ROOM MULTIPLAYER...
          </p>
          <p className="text-xs text-[#94A3B8]">
            {transportMode === 'detecting'
              ? 'Mendeteksi server lokal & koneksi jaringan...'
              : wsState?.lastError || 'Menghubungkan ke server konsol...'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onRetryConnection}
              className="min-h-[42px] px-4 rounded-xl bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF]/60 text-[#00E5FF] text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>COBA LAGI</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToP2P}
              className="min-h-[42px] px-4 rounded-xl bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 border border-[#8B5CF6]/60 text-purple-200 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>MODE CLOUD P2P</span>
            </button>
            <button
              type="button"
              onClick={onExitHome}
              className="min-h-[42px] px-4 rounded-xl bg-[#080B14] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
            >
              Kembali
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activePlayers = room.players.filter(
    (p) => p.status === 'connected' || p.status === 'ready'
  );
  const canStartRace = activePlayers.length >= 1;
  const selectedTrack =
    TRACK_DEFINITIONS.find((t) => t.id === room.trackId) || TRACK_DEFINITIONS[0];

  return (
    <div className="min-h-dvh w-full console-grid-bg text-white flex flex-col">
      {/* Header */}
      <header className="w-full max-w-7xl mx-auto px-4 sm:px-8 pt-4 pb-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExitHome}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#111827] hover:bg-slate-800 border border-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Menu</span>
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-lg sm:text-xl font-bold text-white">
                MULTIPLAYER LOBBY
              </h1>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/45 font-mono-tabular text-xs font-bold text-[#00E5FF]">
                {room.roomId}
              </span>
            </div>
            <p className="text-[11px] text-[#94A3B8]">
              Scan QR Code dari HP untuk otomatis mendapat slot Player 1–4
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulatorOpen(true)}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 border border-[#8B5CF6]/50 text-purple-200 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4 text-[#8B5CF6]" />
            <span>INTERNAL SIMULATOR</span>
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 border border-[#00E5FF]/50 text-[#00E5FF] text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <CarFront className="w-4 h-4" />
            <span>3D GARAGE</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseRoom();
              onExitHome();
            }}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <XCircle className="w-4 h-4" />
            <span>CLOSE ROOM</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: QR Code + Track & Lap Settings */}
        <section className="lg:col-span-7 space-y-5">
          {/* QR Join Card */}
          <div className="rounded-3xl bg-[#111827] border border-slate-700/75 p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-5 flex flex-col items-center">
              <div className="p-3.5 rounded-2xl bg-white shadow-lg">
                <QRCodeSVG
                  value={joinUrl}
                  size={176}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#080B14"
                />
              </div>
            </div>

            <div className="md:col-span-7 space-y-3.5">
              <div>
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[#00E5FF]" />
                  <span>JOIN VIA QR CODE</span>
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Token Room: <strong className="font-mono-tabular text-white">{room.roomToken}</strong> · Maksimal 4 HP
                </p>
              </div>

              {transportMode === 'p2p' ? (
                <div
                  className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                    p2pStatus === 'ready'
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : p2pStatus === 'error'
                        ? 'bg-rose-500/15 border-rose-500/45 text-rose-200'
                        : 'bg-[#8B5CF6]/15 border-[#8B5CF6]/45 text-purple-200'
                  }`}
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <Globe className="w-4 h-4 shrink-0" />
                    <span>
                      {p2pStatus === 'ready'
                        ? 'Cloud P2P Siap · Scan QR dari HP mana saja'
                        : p2pStatus === 'error'
                          ? p2pError || 'Sinyal P2P terputus'
                          : 'Menyiapkan sinyal Cloud P2P...'}
                    </span>
                  </span>
                  {p2pStatus === 'error' && (
                    <button
                      type="button"
                      onClick={onRetryConnection}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-display font-bold shrink-0 cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#080B14] border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setUrlMode('lan')}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      urlMode === 'lan'
                        ? 'bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/40'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Wi-Fi LAN IP ({serverInfo?.primaryIp || 'auto'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setUrlMode('origin')}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      urlMode === 'origin'
                        ? 'bg-[#8B5CF6]/20 text-purple-200 border border-[#8B5CF6]/40'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    URL Browser Ini
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#080B14] border border-slate-800">
                <span className="font-mono-tabular text-[11px] text-slate-300 truncate flex-1">
                  {joinUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copied ? (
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

              <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                <Wifi className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                <span>
                  Buka URL di browser HP tanpa instalasi. Pemain bisa scan langsung dengan kamera.
                </span>
              </div>
            </div>
          </div>

          {/* Track Selector & 3D Preview */}
          <div className="rounded-3xl bg-[#111827] border border-slate-700/75 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Flag className="w-4 h-4 text-[#A3FF12]" />
                  <span>PILIH SIRKUIT & JUMLAH LAP</span>
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">{selectedTrack.subtitle}</p>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-[#94A3B8] mr-1">Laps:</span>
                {[1, 2, 3, 4, 5].map((lapNum) => (
                  <button
                    key={lapNum}
                    type="button"
                    onClick={() => onUpdateRoomSettings({ totalLaps: lapNum })}
                    className={`w-9 h-9 rounded-xl border font-mono-tabular text-xs font-bold cursor-pointer ${
                      room.totalLaps === lapNum
                        ? 'bg-[#A3FF12] border-[#A3FF12] text-[#080B14]'
                        : 'bg-[#080B14] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {lapNum}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-5 h-[170px] rounded-2xl overflow-hidden border border-slate-800 bg-[#080B14]">
                <TrackPreviewCanvas trackId={room.trackId} />
              </div>

              <div className="md:col-span-7 grid grid-cols-2 gap-2.5">
                {TRACK_DEFINITIONS.map((trk) => {
                  const selected = trk.id === room.trackId;
                  return (
                    <button
                      key={trk.id}
                      type="button"
                      onClick={() => onUpdateRoomSettings({ trackId: trk.id })}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#00E5FF]/12 border-[#00E5FF] glow-cyan'
                          : 'bg-[#080B14] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: trk.accentColor }}
                        />
                        <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                          {trk.difficulty}
                        </span>
                      </div>
                      <span className="font-display text-sm font-bold text-white block mt-2">
                        {trk.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Right: Players List & Start Game */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl bg-[#111827] border border-slate-700/75 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  PEMAIN ({activePlayers.length}/{room.maxPlayers} TERHUBUNG)
                </h2>
                <p className="text-[11px] text-[#94A3B8]">
                  Wajib scan QR di awal · Tambah hingga 4 player
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playUiClick(soundEnabled);
                    onRemovePlayer();
                  }}
                  disabled={room.maxPlayers <= 1}
                  className="w-9 h-9 rounded-xl bg-[#080B14] border border-slate-700 disabled:opacity-40 text-white flex items-center justify-center hover:border-slate-500 cursor-pointer disabled:cursor-not-allowed"
                  title="Kurangi slot pemain"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playUiClick(soundEnabled);
                    onAddPlayer();
                  }}
                  disabled={room.maxPlayers >= 4}
                  className="min-h-[36px] px-3 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/60 disabled:opacity-40 text-[#00E5FF] font-display font-bold text-xs flex items-center gap-1.5 hover:bg-[#00E5FF]/25 cursor-pointer disabled:cursor-not-allowed"
                  title="Tambah slot pemain (maksimal 4)"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{room.maxPlayers >= 4 ? 'MAKS 4P' : '+ TAMBAH PLAYER'}</span>
                </button>
              </div>
            </div>

            {!canStartRace ? (
              <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/45 text-amber-200 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-300 block">
                    Scan QR Code Wajib Sebelum Balapan
                  </strong>
                  Scan QR Code di samping menggunakan HP untuk menghubungkan Player 1. Pemain lain juga bisa langsung scan QR atau ditambahkan lewat tombol <strong>+ TAMBAH PLAYER</strong>.
                </div>
              </div>
            ) : activePlayers.length < room.players.length ? (
              <div className="p-3 rounded-2xl bg-[#00E5FF]/10 border border-[#00E5FF]/35 text-[#00E5FF] text-[11px] flex items-center gap-2">
                <QrCode className="w-4 h-4 shrink-0" />
                <span>
                  {activePlayers.length} dari {room.players.length} slot sudah scan QR. Hanya pemain yang terhubung yang masuk lintasan.
                </span>
              </div>
            ) : null}

            <div className="space-y-3">
              {room.players.map((p) => (
                <PlayerSlotCard
                  key={p.slot}
                  player={p}
                  canRemove={room.maxPlayers > 1}
                  onUpdatePlayer={onUpdatePlayer}
                  onKickPlayer={onKickPlayer}
                  onRemoveSlot={(slot) => onRemovePlayer(slot)}
                  onOpenGarage={onOpenGarage}
                />
              ))}
            </div>

            {room.maxPlayers < 4 && (
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  playUiClick(soundEnabled);
                  onAddPlayer();
                }}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[#080B14] hover:bg-slate-900 border border-dashed border-[#00E5FF]/55 text-[#00E5FF] font-display font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>TAMBAH PLAYER {room.maxPlayers + 1} (SLOT {room.maxPlayers}/4)</span>
              </button>
            )}

            <button
              type="button"
              disabled={!canStartRace}
              onClick={() => {
                if (!canStartRace) return;
                unlockAudio();
                playUiConfirm(soundEnabled);
                onStartRace();
              }}
              className={`w-full min-h-[56px] px-6 py-3.5 rounded-2xl font-display font-bold text-base sm:text-lg tracking-wider flex items-center justify-center gap-2 transition-all ${
                canStartRace
                  ? 'bg-gradient-to-r from-[#A3FF12] to-[#22C55E] hover:brightness-105 text-[#080B14] glow-lime-strong active:scale-[0.98] cursor-pointer'
                  : 'bg-slate-800/90 border border-slate-700 text-slate-400 cursor-not-allowed'
              }`}
            >
              {canStartRace ? (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  <span>START GAME ({activePlayers.length} PEMAIN)</span>
                </>
              ) : (
                <>
                  <Lock className="w-5 h-5" />
                  <span>SCAN QR UNTUK MULAI (0 HP TERHUBUNG)</span>
                </>
              )}
            </button>
          </div>
        </section>
      </main>

      <InputSimulatorModal
        open={simulatorOpen}
        players={room.players}
        onInjectInput={onInjectSimulatedInput}
        onClose={() => setSimulatorOpen(false)}
      />
    </div>
  );
};
