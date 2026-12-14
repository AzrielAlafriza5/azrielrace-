import { PowerUpType } from '../types/controller';

export type MusicMode = 'none' | 'menu' | 'race' | 'victory';

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

// Continuous Engine + Drift Audio Nodes
let engineOscA: OscillatorNode | null = null;
let engineOscB: OscillatorNode | null = null;
let engineFilter: BiquadFilterNode | null = null;
let engineGain: GainNode | null = null;
let driftSource: AudioBufferSourceNode | null = null;
let driftFilter: BiquadFilterNode | null = null;
let driftGain: GainNode | null = null;

// Sequencer State
let currentMusicMode: MusicMode = 'none';
let musicEnabledState = true;
let musicFastState = false;
let musicDuckedState = false;
let musicStep = 0;
let musicTimer: ReturnType<typeof setInterval> | null = null;

// Throttle cooldowns so simultaneous collisions don't stack loudly
let lastCollisionSfxAt = 0;
let lastHazardSfxAt = 0;

function ensureAudioGraph(): AudioContext | null {
  if (typeof window === 'undefined') return null;

  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;

    audioCtx = new Ctor();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.85;
    masterGain.connect(audioCtx.destination);

    musicGain = audioCtx.createGain();
    musicGain.gain.value = 0.24;
    musicGain.connect(masterGain);

    sfxGain = audioCtx.createGain();
    sfxGain.gain.value = 0.75;
    sfxGain.connect(masterGain);

    // Pre-generate 1.5s white noise buffer for drums, nitro & drift screech
    const len = Math.floor(audioCtx.sampleRate * 1.5);
    noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  return audioCtx;
}

export function unlockAudio(): void {
  ensureAudioGraph();
}

// Auto-unlock Web Audio on first user interaction anywhere in the app
if (typeof window !== 'undefined') {
  const unlockOnce = () => {
    const ctx = ensureAudioGraph();
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    }
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });
}

// --- Low-level Synthesis Primitives ---

function scheduleTone(
  dest: AudioNode,
  freq: number,
  startTime: number,
  durationSec: number,
  type: OscillatorType,
  peakGain: number,
  endFreq?: number
) {
  const ctx = audioCtx;
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.015, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  } catch {
    // Ignore audio scheduling errors before gesture
  }
}

function scheduleNoiseBurst(
  dest: AudioNode,
  startTime: number,
  durationSec: number,
  filterType: BiquadFilterType,
  filterFreq: number,
  peakGain: number,
  q = 1
) {
  const ctx = audioCtx;
  if (!ctx || !noiseBuffer) return;
  try {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    src.start(startTime);
    src.stop(startTime + durationSec + 0.02);
  } catch {
    // Ignore
  }
}

// --- Background Music Synthesizer (Menu, Race + Final Lap, Victory) ---

// MIDI note -> frequency helper
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Upbeat 16-step arcade racing groove (E minor / G major arcade progression)
const RACE_BASS_NOTES = [
  40, 40, 52, 40, 43, 43, 55, 43, 45, 45, 57, 45, 47, 47, 50, 47,
  40, 40, 52, 40, 43, 43, 55, 43, 48, 48, 60, 48, 47, 50, 52, 55,
];
const RACE_LEAD_NOTES = [
  76, 0, 79, 76, 83, 0, 81, 79, 76, 79, 81, 0, 83, 0, 79, 74,
  76, 0, 79, 83, 86, 0, 83, 81, 79, 76, 79, 81, 83, 0, 88, 0,
];
const MENU_ARP_NOTES = [
  52, 59, 64, 67, 55, 62, 67, 71, 57, 64, 69, 72, 59, 66, 71, 74,
];
const VICTORY_ARP_NOTES = [
  60, 64, 67, 72, 65, 69, 72, 77, 67, 71, 74, 79, 72, 76, 79, 84,
];

function tickMusicStep() {
  const ctx = audioCtx;
  if (!ctx || !musicGain || !musicEnabledState || currentMusicMode === 'none') return;
  if (ctx.state !== 'running') return;

  const now = ctx.currentTime + 0.02;

  if (currentMusicMode === 'race') {
    const stepIdx = musicStep % 32;
    const bassMidi = RACE_BASS_NOTES[stepIdx];
    const leadMidi = RACE_LEAD_NOTES[stepIdx];

    // Driving 4-on-the-floor kick & off-beat hi-hat + snare on 4/12
    if (stepIdx % 4 === 0) {
      scheduleTone(musicGain, 135, now, 0.13, 'sine', 0.42, 42);
    }
    if (stepIdx % 8 === 4) {
      scheduleNoiseBurst(musicGain, now, 0.12, 'highpass', 1400, 0.2);
      scheduleTone(musicGain, 195, now, 0.08, 'triangle', 0.16, 95);
    }
    if (stepIdx % 2 === 1) {
      scheduleNoiseBurst(musicGain, now, 0.045, 'highpass', 6500, 0.08);
    }

    // Punchy synth bass
    if (bassMidi > 0) {
      const f = midiToFreq(bassMidi);
      scheduleTone(musicGain, f, now, 0.13, 'sawtooth', 0.17);
    }

    // Energetic arcade lead melody
    if (leadMidi > 0) {
      const f = midiToFreq(leadMidi);
      scheduleTone(musicGain, f, now, 0.17, 'square', 0.11);
      scheduleTone(musicGain, f * 1.004, now, 0.17, 'triangle', 0.09);
    }
  } else if (currentMusicMode === 'menu') {
    const stepIdx = musicStep % 16;
    const arpMidi = MENU_ARP_NOTES[stepIdx];
    if (stepIdx % 4 === 0) {
      scheduleTone(musicGain, 110, now, 0.16, 'sine', 0.25, 48);
      scheduleTone(musicGain, midiToFreq(arpMidi - 12), now, 0.35, 'triangle', 0.16);
    }
    if (stepIdx % 4 === 2) {
      scheduleNoiseBurst(musicGain, now, 0.05, 'highpass', 5500, 0.05);
    }
    scheduleTone(musicGain, midiToFreq(arpMidi), now, 0.18, 'triangle', 0.12);
  } else if (currentMusicMode === 'victory') {
    const stepIdx = musicStep % 16;
    const arpMidi = VICTORY_ARP_NOTES[stepIdx];
    if (stepIdx % 4 === 0) {
      scheduleTone(musicGain, 130, now, 0.14, 'sine', 0.28, 52);
    }
    scheduleTone(musicGain, midiToFreq(arpMidi), now, 0.2, 'triangle', 0.15);
  }

  musicStep += 1;
}

function restartMusicInterval() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
  if (!musicEnabledState || currentMusicMode === 'none') return;

  const stepMs =
    currentMusicMode === 'race'
      ? musicFastState
        ? 96 // ~156 BPM urgent final lap!
        : 108 // ~138 BPM energetic race groove
      : currentMusicMode === 'victory'
        ? 122
        : 136;

  musicTimer = setInterval(tickMusicStep, stepMs);
}

function updateMusicGainLevel() {
  const ctx = audioCtx;
  if (!ctx || !musicGain) return;
  const target = !musicEnabledState
    ? 0.0001
    : musicDuckedState
      ? 0.08
      : currentMusicMode === 'menu'
        ? 0.18
        : 0.25;
  musicGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
}

export function startBackgroundMusic(
  mode: MusicMode,
  options?: { enabled?: boolean; fast?: boolean; ducked?: boolean }
) {
  const enabled = options?.enabled ?? musicEnabledState;
  const fast = options?.fast ?? false;
  const ducked = options?.ducked ?? false;

  const modeChanged = currentMusicMode !== mode;
  const speedChanged = musicFastState !== fast;
  const enabledChanged = musicEnabledState !== enabled;

  currentMusicMode = mode;
  musicEnabledState = enabled;
  musicFastState = fast;
  musicDuckedState = ducked;

  if (mode === 'none' || !enabled) {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    updateMusicGainLevel();
    return;
  }

  ensureAudioGraph();
  updateMusicGainLevel();

  if (modeChanged || speedChanged || enabledChanged || !musicTimer) {
    if (modeChanged) musicStep = 0;
    restartMusicInterval();
  }
}

export function stopBackgroundMusic() {
  currentMusicMode = 'none';
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

// --- Continuous Kart Engine Hum & Tire Drift Screech ---

function ensureEngineNodes() {
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return false;
  if (engineOscA && engineGain && driftGain) return true;

  try {
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 260;
    engineFilter.Q.value = 3.2;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;

    engineOscA = ctx.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscA.frequency.value = 55;

    engineOscB = ctx.createOscillator();
    engineOscB.type = 'triangle';
    engineOscB.frequency.value = 110;

    engineOscA.connect(engineFilter);
    engineOscB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(sfxGain);

    engineOscA.start();
    engineOscB.start();

    // Looping noise for drift tire screech
    if (noiseBuffer) {
      driftSource = ctx.createBufferSource();
      driftSource.buffer = noiseBuffer;
      driftSource.loop = true;

      driftFilter = ctx.createBiquadFilter();
      driftFilter.type = 'bandpass';
      driftFilter.frequency.value = 1900;
      driftFilter.Q.value = 4.5;

      driftGain = ctx.createGain();
      driftGain.gain.value = 0.0001;

      driftSource.connect(driftFilter);
      driftFilter.connect(driftGain);
      driftGain.connect(sfxGain);
      driftSource.start();
    }
    return true;
  } catch {
    return false;
  }
}

export function updateRaceEngineAudio(params: {
  active: boolean;
  speedRatio: number; // 0..1.3
  isDrifting: boolean;
  isBoosting: boolean;
  paused: boolean;
  enabled: boolean;
}) {
  if (!params.enabled || !params.active || params.paused) {
    if (audioCtx && engineGain && driftGain) {
      const now = audioCtx.currentTime;
      engineGain.gain.setTargetAtTime(0.0001, now, 0.06);
      driftGain.gain.setTargetAtTime(0.0001, now, 0.05);
    }
    return;
  }

  if (!ensureEngineNodes() || !audioCtx || !engineOscA || !engineOscB || !engineFilter || !engineGain) {
    return;
  }

  const now = audioCtx.currentTime;
  const clamped = Math.max(0, Math.min(1.4, params.speedRatio));
  const baseHz = 48 + clamped * 92 + (params.isBoosting ? 24 : 0);

  engineOscA.frequency.setTargetAtTime(baseHz, now, 0.05);
  engineOscB.frequency.setTargetAtTime(baseHz * 1.98, now, 0.05);
  engineFilter.frequency.setTargetAtTime(220 + clamped * 760 + (params.isBoosting ? 350 : 0), now, 0.06);
  engineGain.gain.setTargetAtTime(0.035 + Math.min(0.06, clamped * 0.055), now, 0.06);

  if (driftGain && driftFilter) {
    const showScreech = params.isDrifting && clamped > 0.25;
    driftFilter.frequency.setTargetAtTime(1600 + clamped * 700, now, 0.05);
    driftGain.gain.setTargetAtTime(showScreech ? 0.065 : 0.0001, now, 0.04);
  }
}

export function stopRaceEngineAudio() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  if (engineGain) engineGain.gain.setTargetAtTime(0.0001, now, 0.04);
  if (driftGain) driftGain.gain.setTargetAtTime(0.0001, now, 0.04);
}

// --- Sound Effects (SFX) ---

export function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'triangle',
  volume = 0.14,
  enabled = true
) {
  if (!enabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  scheduleTone(sfxGain, freq, ctx.currentTime, durationSec, type, volume);
}

export function playCountdownBeep(isGo: boolean, enabled = true) {
  if (!enabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;

  if (isGo) {
    scheduleTone(sfxGain, 587.33, now, 0.18, 'sawtooth', 0.16);
    scheduleTone(sfxGain, 880, now, 0.38, 'square', 0.15);
    scheduleTone(sfxGain, 1174.66, now + 0.04, 0.36, 'triangle', 0.18);
  } else {
    scheduleTone(sfxGain, 440, now, 0.18, 'triangle', 0.18);
    scheduleTone(sfxGain, 220, now, 0.16, 'sine', 0.12);
  }
}

export function playHornSound(slotOrEnabled: number | boolean = 1, maybeEnabled?: boolean) {
  const enabled = typeof slotOrEnabled === 'boolean' ? slotOrEnabled : (maybeEnabled ?? true);
  const slot = typeof slotOrEnabled === 'number' ? slotOrEnabled : 1;
  if (!enabled) return;

  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;

  // Distinct Mario-Kart style horn intervals per player slot (P1..P4)
  const baseNotes = [349.23, 392.0, 440.0, 493.88];
  const f1 = baseNotes[(slot - 1) % baseNotes.length];
  const f2 = f1 * 1.25; // Major third dual horn

  scheduleTone(sfxGain, f1, now, 0.14, 'sawtooth', 0.12);
  scheduleTone(sfxGain, f2, now, 0.14, 'sawtooth', 0.11);
  scheduleTone(sfxGain, f1, now + 0.13, 0.2, 'sawtooth', 0.13);
  scheduleTone(sfxGain, f2, now + 0.13, 0.2, 'sawtooth', 0.12);
}

export function playItemPickupSound(enabled = true) {
  if (!enabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;

  const notes = [587.33, 698.46, 880, 1046.5, 1318.5];
  notes.forEach((n, idx) => {
    scheduleTone(sfxGain!, n, now + idx * 0.045, 0.11, 'sine', 0.15);
  });
}

export function playItemUseSound(item: PowerUpType, enabled = true) {
  if (!enabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;

  if (item === 'rocket') {
    scheduleNoiseBurst(sfxGain, now, 0.32, 'bandpass', 950, 0.26);
    scheduleTone(sfxGain, 520, now, 0.28, 'sawtooth', 0.14, 180);
  } else if (item === 'shield') {
    scheduleTone(sfxGain, 440, now, 0.25, 'sine', 0.16, 880);
    scheduleTone(sfxGain, 660, now + 0.06, 0.25, 'triangle', 0.14, 1320);
  } else if (item === 'oil_trap') {
    scheduleTone(sfxGain, 240, now, 0.16, 'triangle', 0.18, 95);
    scheduleNoiseBurst(sfxGain, now, 0.1, 'lowpass', 700, 0.16);
  } else if (item === 'slow_down') {
    scheduleTone(sfxGain, 980, now, 0.26, 'sawtooth', 0.15, 140);
    scheduleTone(sfxGain, 640, now + 0.05, 0.24, 'square', 0.12, 110);
  } else {
    playNitroSound(enabled);
  }
}

export function playNitroSound(enabled = true) {
  if (!enabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;

  scheduleNoiseBurst(sfxGain, now, 0.34, 'bandpass', 1200, 0.24);
  scheduleTone(sfxGain, 180, now, 0.28, 'sawtooth', 0.14, 420);
  scheduleTone(sfxGain, 360, now, 0.24, 'triangle', 0.12, 680);
}

export function playCollisionSound(intensity = 0.7, enabled = true) {
  if (!enabled) return;
  const nowMs = Date.now();
  if (nowMs - lastCollisionSfxAt < 140) return;
  lastCollisionSfxAt = nowMs;

  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;
  const vol = Math.max(0.08, Math.min(0.3, intensity * 0.28));

  scheduleTone(sfxGain, 145, now, 0.11, 'sine', vol, 48);
  scheduleNoiseBurst(sfxGain, now, 0.09, 'lowpass', 900, vol * 0.85);
}

export function playHazardHitSound(enabled = true) {
  if (!enabled) return;
  const nowMs = Date.now();
  if (nowMs - lastHazardSfxAt < 250) return;
  lastHazardSfxAt = nowMs;

  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;

  scheduleTone(sfxGain, 620, now, 0.35, 'sawtooth', 0.18, 130);
  scheduleNoiseBurst(sfxGain, now, 0.25, 'bandpass', 1400, 0.25);
}

export function playLapCompleteSound(isFinalLap = false, enabled = true) {
  if (!enabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;

  if (isFinalLap) {
    // Urgent Mario Kart style Final Lap fanfare!
    const notes = [587.33, 659.25, 783.99, 1046.5, 1174.66];
    notes.forEach((f, idx) => {
      scheduleTone(sfxGain!, f, now + idx * 0.075, 0.16, 'square', 0.14);
    });
  } else {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      scheduleTone(sfxGain!, f, now + idx * 0.065, 0.14, 'triangle', 0.16);
    });
  }
}

export function playFinishFanfare(enabled = true) {
  if (!enabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;

  const melody = [
    { f: 523.25, t: 0, d: 0.14 },
    { f: 659.25, t: 0.11, d: 0.14 },
    { f: 783.99, t: 0.22, d: 0.14 },
    { f: 1046.5, t: 0.34, d: 0.45 },
    { f: 783.99, t: 0.52, d: 0.14 },
    { f: 1046.5, t: 0.65, d: 0.55 },
  ];
  melody.forEach((n) => {
    scheduleTone(sfxGain!, n.f, now + n.t, n.d, 'square', 0.13);
    scheduleTone(sfxGain!, n.f * 0.5, now + n.t, n.d, 'triangle', 0.14);
  });
}

export function playUiClick(enabled = true) {
  if (!enabled) return;
  playTone(720, 0.045, 'sine', 0.08, true);
}

export function playUiConfirm(enabled = true) {
  if (!enabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || !sfxGain) return;
  const now = ctx.currentTime;
  scheduleTone(sfxGain, 587.33, now, 0.06, 'triangle', 0.1);
  scheduleTone(sfxGain, 880, now + 0.05, 0.1, 'triangle', 0.12);
}
