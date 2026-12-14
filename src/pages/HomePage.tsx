import React, { useState } from 'react';
import {
  Play,
  Users,
  CarFront,
  Settings,
  HelpCircle,
  Smartphone,
  Activity,
  X,
  QrCode,
  Wifi,
  Volume2,
  VolumeX,
  Music,
  Monitor,
  Map,
} from 'lucide-react';
import { ConsoleSettings, GraphicsQuality } from '../types/controller';
import { GarageShowcaseCanvas } from '../game/vehicles/GarageShowcaseCanvas';
import { getVehicleSpec } from '../game/vehicles/vehicleCatalog';
import { playUiClick, playUiConfirm, unlockAudio } from '../services/soundEffects';

interface HomePageProps {
  consoleSettings: ConsoleSettings;
  soloVehicleId: string;
  soloVehicleColor: string;
  onUpdateSettings: (next: ConsoleSettings) => void;
  onPlayMultiplayer: () => void;
  onQuickSoloRace: () => void;
  onOpenGarage: () => void;
  onOpenStandaloneController: () => void;
  onOpenTestMode: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  consoleSettings,
  soloVehicleId,
  soloVehicleColor,
  onUpdateSettings,
  onPlayMultiplayer,
  onQuickSoloRace,
  onOpenGarage,
  onOpenStandaloneController,
  onOpenTestMode,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);

  const heroSpec = getVehicleSpec(soloVehicleId);

  return (
    <div className="min-h-dvh w-full console-grid-bg text-white flex flex-col relative overflow-x-hidden">
      {/* Top Bar */}
      <header className="w-full max-w-7xl mx-auto px-5 sm:px-8 pt-6 pb-3 flex flex-wrap items-center justify-between gap-4 z-10">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#00E5FF]/25 to-[#8B5CF6]/25 border border-[#00E5FF]/60 glow-cyan flex items-center justify-center shrink-0">
            <CarFront className="w-6 h-6 text-[#00E5FF]" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wider text-white leading-none">
              AZRIL RACING
            </h1>
            <p className="text-[11px] sm:text-xs font-display tracking-[0.2em] text-[#00E5FF] mt-1">
              YOUR PHONE. YOUR GAMEPAD. YOUR RACE.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              playUiClick(consoleSettings.soundEnabled);
              onUpdateSettings({
                ...consoleSettings,
                musicEnabled: !consoleSettings.musicEnabled,
              });
            }}
            className={`min-h-[42px] px-3 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 border text-xs font-display font-semibold flex items-center gap-1.5 cursor-pointer ${
              consoleSettings.musicEnabled
                ? 'border-[#8B5CF6]/60 text-purple-200'
                : 'border-slate-700 text-slate-400'
            }`}
            title="Toggle Musik Latar"
          >
            <Music className="w-4 h-4 text-[#8B5CF6]" />
            <span className="hidden sm:inline">
              {consoleSettings.musicEnabled ? 'BGM ON' : 'BGM OFF'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              playUiClick(consoleSettings.soundEnabled);
              setHowToPlayOpen(true);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-display font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-[#00E5FF]" />
            <span>HOW TO PLAY</span>
          </button>
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              playUiClick(consoleSettings.soundEnabled);
              setSettingsOpen(true);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-display font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[#8B5CF6]" />
            <span>SETTINGS</span>
          </button>
        </div>
      </header>

      {/* Main Hero Grid */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-5 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center z-10">
        {/* Left: Primary Actions */}
        <section className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <span className="inline-block text-xs font-display font-bold tracking-[0.22em] text-[#A3FF12]">
              LOCAL MULTIPLAYER 3D ARCADE CONSOLE
            </span>
            <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]">
              Balap 4 Pemain di Laptop dengan HP Tanpa Instalasi
            </h2>
            <p className="text-sm sm:text-base text-[#94A3B8] max-w-xl leading-relaxed">
              Buat room di laptop, scan QR Code dari smartphone teman lewat browser HP, pilih mobil
              di garasi 3D, dan balapan split-screen bersama secara real-time di jaringan Wi-Fi lokal.
            </p>
          </div>

          {/* Primary Menu Buttons */}
          <div className="space-y-3 max-w-lg">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playUiConfirm(consoleSettings.soundEnabled);
                onPlayMultiplayer();
              }}
              className="w-full min-h-[62px] px-6 py-4 rounded-2xl bg-gradient-to-r from-[#00E5FF] via-[#0EA5E9] to-[#8B5CF6] hover:brightness-110 text-white font-display font-bold text-lg tracking-wider flex items-center justify-between glow-cyan-strong transition-transform active:scale-[0.98] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Users className="w-6 h-6" />
                <span>PLAY LOCAL MULTIPLAYER</span>
              </span>
              <span className="text-xs px-2.5 py-1 rounded-lg bg-[#080B14]/45 border border-white/20">
                1–4 HP · QR
              </span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  playUiConfirm(consoleSettings.soundEnabled);
                  onQuickSoloRace();
                }}
                className="min-h-[54px] px-5 py-3 rounded-2xl bg-[#A3FF12] hover:bg-[#B8FF47] text-[#080B14] font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 glow-lime transition-transform active:scale-[0.98] cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>QUICK SOLO RACE</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  playUiClick(consoleSettings.soundEnabled);
                  onOpenGarage();
                }}
                className="min-h-[54px] px-5 py-3 rounded-2xl bg-[#111827] hover:bg-slate-800 border border-[#00E5FF]/55 text-white font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CarFront className="w-5 h-5 text-[#00E5FF]" />
                <span>GARAGE (8 MOBIL)</span>
              </button>
            </div>

            {/* Controller & Diagnostics Row */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={onOpenStandaloneController}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#111827]/80 hover:bg-[#111827] border border-slate-700/80 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-[#00E5FF]" />
                <span>AZRIL CONTROLLER</span>
              </button>
              <button
                type="button"
                onClick={onOpenTestMode}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#111827]/80 hover:bg-[#111827] border border-slate-700/80 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Activity className="w-4 h-4 text-[#8B5CF6]" />
                <span>TEST MODE & MONITOR</span>
              </button>
            </div>
          </div>
        </section>

        {/* Right: 3D Hero Showcase */}
        <section className="lg:col-span-6 flex flex-col gap-3">
          <div className="h-[340px] sm:h-[430px] rounded-3xl overflow-hidden border border-slate-700/70 bg-[#080B14] relative shadow-2xl">
            <GarageShowcaseCanvas
              vehicleId={soloVehicleId}
              paintColor={soloVehicleColor}
              autoRotate
              interactive
            />
            <div className="absolute top-4 left-4 px-3.5 py-2 rounded-2xl bg-[#080B14]/90 border border-slate-700/80 pointer-events-none">
              <span className="text-[10px] font-display font-bold tracking-widest text-[#00E5FF] block">
                FEATURED KART
              </span>
              <span className="font-display text-base font-bold text-white">{heroSpec.name}</span>
            </div>
            <div className="absolute bottom-4 right-4 px-3 py-1.5 rounded-xl bg-[#080B14]/90 border border-slate-700/80 text-[11px] font-mono-tabular text-slate-300 pointer-events-none">
              Quality: <strong className="text-[#A3FF12]">{consoleSettings.graphicsQuality}</strong>
            </div>
          </div>
        </section>
      </main>

      {/* Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Console Settings"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#111827] border border-slate-700 overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-[#080B14] border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#8B5CF6]" />
                <span>PENGATURAN KONSOL</span>
              </h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Monitor className="w-4 h-4 text-[#00E5FF]" />
                  <span>Kualitas Grafis 3D (Optimasi Laptop)</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['LOW', 'MEDIUM', 'HIGH'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...consoleSettings, graphicsQuality: q })
                      }
                      className={`min-h-[44px] rounded-xl border font-display font-bold text-xs cursor-pointer transition-colors ${
                        consoleSettings.graphicsQuality === q
                          ? 'bg-[#00E5FF]/20 border-[#00E5FF] text-[#00E5FF]'
                          : 'bg-[#080B14] border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#94A3B8]">
                  Pilih LOW atau MEDIUM untuk frame rate paling stabil saat 4-player split-screen di Intel i3 / 8GB RAM.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  onUpdateSettings({
                    ...consoleSettings,
                    musicEnabled: !consoleSettings.musicEnabled,
                  });
                }}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#080B14] border border-slate-700 flex items-center justify-between text-xs font-semibold cursor-pointer"
              >
                <span className="flex items-center gap-2 text-slate-200">
                  <Music className="w-4 h-4 text-[#8B5CF6]" />
                  <span>Background Music (BGM)</span>
                </span>
                <span
                  className={`font-mono-tabular font-bold ${
                    consoleSettings.musicEnabled ? 'text-[#8B5CF6]' : 'text-rose-400'
                  }`}
                >
                  {consoleSettings.musicEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  onUpdateSettings({
                    ...consoleSettings,
                    soundEnabled: !consoleSettings.soundEnabled,
                  });
                }}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#080B14] border border-slate-700 flex items-center justify-between text-xs font-semibold cursor-pointer"
              >
                <span className="flex items-center gap-2 text-slate-200">
                  {consoleSettings.soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#A3FF12]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  )}
                  <span>Sound Effects & Engine SFX</span>
                </span>
                <span
                  className={`font-mono-tabular font-bold ${
                    consoleSettings.soundEnabled ? 'text-[#A3FF12]' : 'text-rose-400'
                  }`}
                >
                  {consoleSettings.soundEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...consoleSettings,
                    showMinimap: !consoleSettings.showMinimap,
                  })
                }
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#080B14] border border-slate-700 flex items-center justify-between text-xs font-semibold cursor-pointer"
              >
                <span className="flex items-center gap-2 text-slate-200">
                  <Map className="w-4 h-4 text-[#00E5FF]" />
                  <span>Tampilkan Badge Sirkuit di HUD</span>
                </span>
                <span
                  className={`font-mono-tabular font-bold ${
                    consoleSettings.showMinimap ? 'text-[#00E5FF]' : 'text-slate-500'
                  }`}
                >
                  {consoleSettings.showMinimap ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* How To Play Modal */}
      {howToPlayOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="How To Play"
        >
          <div className="w-full max-w-lg rounded-3xl bg-[#111827] border border-slate-700 overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-[#080B14] border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#00E5FF]" />
                <span>CARA BERMAIN AZRIL RACING</span>
              </h3>
              <button
                type="button"
                onClick={() => setHowToPlayOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-300 leading-relaxed">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#080B14] border border-slate-800">
                <Wifi className="w-5 h-5 text-[#00E5FF] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">1. Hubungkan ke Wi-Fi yang Sama</strong>
                  Pastikan laptop dan semua smartphone (maksimal 4 pemain) terhubung pada jaringan Wi-Fi atau hotspot yang sama.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#080B14] border border-slate-800">
                <QrCode className="w-5 h-5 text-[#A3FF12] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">2. Scan QR Code dari Browser HP</strong>
                  Klik <strong>PLAY LOCAL MULTIPLAYER</strong> di laptop. Pemain cukup scan QR Code menggunakan kamera HP untuk otomatis mendapatkan slot P1–P4.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#080B14] border border-slate-800">
                <Smartphone className="w-5 h-5 text-[#8B5CF6] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">3. Kontrol Balap di Smartphone</strong>
                  Analog Kiri untuk belok, <strong>A</strong> untuk Gas, <strong>B</strong> untuk Rem/Mundur, <strong>Y/L</strong> untuk Drift Mini-Turbo, <strong>R</strong> untuk Nitro Boost, dan <strong>X</strong> untuk Power-Up Item. Keyboard laptop (WASD/Arrow + Space + Shift + E) juga tersedia untuk Player 1.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
