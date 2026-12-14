import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConsoleSettings,
  ControllerInputPayload,
  NEUTRAL_ANALOG,
  NEUTRAL_BUTTONS,
  PlayerSlot,
  PowerUpType,
  RaceResultEntry,
} from '../types/controller';
import {
  PlayerHudSnapshot,
  RaceSoundEventType,
  SplitScreenRenderer,
} from '../game/camera/SplitScreenRenderer';
import { SplitScreenHud } from '../components/game/SplitScreenHud';
import { getTrackDefinition } from '../game/tracks/trackDefinitions';
import {
  playCollisionSound,
  playCountdownBeep,
  playFinishFanfare,
  playHazardHitSound,
  playHornSound,
  playItemPickupSound,
  playItemUseSound,
  playLapCompleteSound,
  playNitroSound,
  startBackgroundMusic,
  stopBackgroundMusic,
  stopRaceEngineAudio,
  unlockAudio,
  updateRaceEngineAudio,
} from '../services/soundEffects';
import { KartRuntimeState } from '../game/physics/kartPhysics';

interface GamePageProps {
  players: PlayerSlot[];
  trackId: string;
  totalLaps: number;
  consoleSettings: ConsoleSettings;
  onUpdateSettings: (next: ConsoleSettings) => void;
  inputsByPlayerRef: React.MutableRefObject<Record<string, ControllerInputPayload>>;
  onRaceFinished: (results: RaceResultEntry[]) => void;
  onBackToLobby: () => void;
  onExitHome: () => void;
}

export const GamePage: React.FC<GamePageProps> = ({
  players,
  trackId,
  totalLaps,
  consoleSettings,
  onUpdateSettings,
  inputsByPlayerRef,
  onRaceFinished,
  onBackToLobby,
  onExitHome,
}) => {
  const [raceRunId, setRaceRunId] = useState(1);
  const [countdownText, setCountdownText] = useState<string | null>('3');
  const [raceStarted, setRaceStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [huds, setHuds] = useState<PlayerHudSnapshot[]>(() =>
    players.map((p, idx) => ({
      slot: p.slot,
      controllerId: p.controllerId,
      name: p.name,
      colorHex: p.colorHex,
      speedKmh: 0,
      lap: 1,
      rank: idx + 1,
      nitroFuel: 100,
      isBoosting: false,
      isDrifting: false,
      itemHeld: null,
      hasShield: false,
      finished: false,
    }))
  );
  const [elapsedMs, setElapsedMs] = useState(0);

  const trackDef = useMemo(() => getTrackDefinition(trackId), [trackId]);
  const prevStartPressedRef = useRef<Record<string, boolean>>({});
  const keyStateRef = useRef<Set<string>>(new Set());

  const isFinalLap = useMemo(
    () => totalLaps > 1 && huds.some((h) => h.lap >= totalLaps),
    [huds, totalLaps]
  );

  // Manage live race background music (starts right on GO!, speeds up on Final Lap, ducks on Pause)
  useEffect(() => {
    unlockAudio();
    if (raceStarted) {
      startBackgroundMusic('race', {
        enabled: consoleSettings.musicEnabled,
        fast: isFinalLap,
        ducked: paused,
      });
    } else {
      stopBackgroundMusic();
    }
  }, [raceStarted, isFinalLap, paused, consoleSettings.musicEnabled]);

  useEffect(() => {
    return () => {
      stopBackgroundMusic();
      stopRaceEngineAudio();
    };
  }, []);

  // 3 - 2 - 1 - GO! Countdown sequence
  useEffect(() => {
    setRaceStarted(false);
    setPaused(false);
    setElapsedMs(0);
    setCountdownText('3');

    playCountdownBeep(false, consoleSettings.soundEnabled);

    const t1 = setTimeout(() => {
      setCountdownText('2');
      playCountdownBeep(false, consoleSettings.soundEnabled);
    }, 900);

    const t2 = setTimeout(() => {
      setCountdownText('1');
      playCountdownBeep(false, consoleSettings.soundEnabled);
    }, 1800);

    const t3 = setTimeout(() => {
      setCountdownText('GO!');
      setRaceStarted(true);
      playCountdownBeep(true, consoleSettings.soundEnabled);
    }, 2700);

    const t4 = setTimeout(() => {
      setCountdownText(null);
    }, 3450);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [raceRunId, trackId, consoleSettings.soundEnabled]);

  // Continuous engine RPM & drift tire screech synthesis
  useEffect(() => {
    let topSpeedRatio = 0;
    let anyDrifting = false;
    let anyBoosting = false;

    for (const h of huds) {
      const ratio = Math.min(1.3, h.speedKmh / 160);
      if (ratio > topSpeedRatio) topSpeedRatio = ratio;
      if (h.isDrifting) anyDrifting = true;
      if (h.isBoosting) anyBoosting = true;
    }

    updateRaceEngineAudio({
      active: raceStarted,
      speedRatio: topSpeedRatio,
      isDrifting: anyDrifting,
      isBoosting: anyBoosting,
      paused,
      enabled: consoleSettings.soundEnabled,
    });
  }, [huds, raceStarted, paused, consoleSettings.soundEnabled]);

  // Keyboard fallback for P1 + Escape pause
  useEffect(() => {
    const syncKeyboardToP1 = () => {
      const keys = keyStateRef.current;
      const p1ActivePhone =
        inputsByPlayerRef.current.player1 &&
        Date.now() - inputsByPlayerRef.current.player1.timestamp < 400 &&
        (Math.abs(inputsByPlayerRef.current.player1.analog.x) > 0.05 ||
          inputsByPlayerRef.current.player1.buttons.accelerate ||
          inputsByPlayerRef.current.player1.buttons.brake);

      if (p1ActivePhone) return;

      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      const steer = (right ? 1 : 0) - (left ? 1 : 0);

      inputsByPlayerRef.current.player1 = {
        type: 'controller_input',
        protocolVersion: '1.0',
        controllerId: 'player1',
        timestamp: Date.now(),
        analog: {
          ...NEUTRAL_ANALOG,
          x: steer,
          steering: steer,
        },
        buttons: {
          ...NEUTRAL_BUTTONS,
          accelerate: keys.has('ArrowUp') || keys.has('KeyW'),
          brake: keys.has('ArrowDown') || keys.has('KeyS'),
          drift: keys.has('Space'),
          boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
          item: keys.has('KeyE'),
          horn: keys.has('KeyH'),
        },
      };
    };

    const onKeyDown = (e: KeyboardEvent) => {
      unlockAudio();
      if (e.code === 'Escape') {
        setPaused((prev) => !prev);
        return;
      }
      keyStateRef.current.add(e.code);
      syncKeyboardToP1();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keyStateRef.current.delete(e.code);
      syncKeyboardToP1();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [inputsByPlayerRef]);

  // Listen to START button edge trigger from any smartphone controller to toggle Pause
  useEffect(() => {
    const timer = setInterval(() => {
      for (const p of players) {
        const input = inputsByPlayerRef.current[p.controllerId];
        const pressed = Boolean(input?.buttons?.start);
        const prev = Boolean(prevStartPressedRef.current[p.controllerId]);
        if (pressed && !prev) {
          setPaused((curr) => !curr);
        }
        prevStartPressedRef.current[p.controllerId] = pressed;
      }
    }, 60);
    return () => clearInterval(timer);
  }, [players, inputsByPlayerRef]);

  const handleHudUpdate = useCallback((nextHuds: PlayerHudSnapshot[], timeMs: number) => {
    setHuds(nextHuds);
    setElapsedMs(timeMs);
  }, []);

  const handleSoundEvent = useCallback(
    (type: RaceSoundEventType, kart: KartRuntimeState, extra?: PowerUpType | number) => {
      const enabled = consoleSettings.soundEnabled;
      if (type === 'horn') playHornSound(kart.slot, enabled);
      else if (type === 'item') playItemPickupSound(enabled);
      else if (type === 'item_use') playItemUseSound((extra as PowerUpType) || 'speed_boost', enabled);
      else if (type === 'boost') playNitroSound(enabled);
      else if (type === 'lap') playLapCompleteSound(false, enabled);
      else if (type === 'final_lap') playLapCompleteSound(true, enabled);
      else if (type === 'collision') playCollisionSound(typeof extra === 'number' ? extra : 0.7, enabled);
      else if (type === 'hazard') playHazardHitSound(enabled);
    },
    [consoleSettings.soundEnabled]
  );

  const handleRaceFinished = useCallback(
    (results: RaceResultEntry[]) => {
      stopRaceEngineAudio();
      stopBackgroundMusic();
      playFinishFanfare(consoleSettings.soundEnabled);
      onRaceFinished(results);
    },
    [consoleSettings.soundEnabled, onRaceFinished]
  );

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#080B14] relative">
      <SplitScreenRenderer
        key={`${raceRunId}-${trackId}-${players.length}`}
        players={players}
        trackId={trackId}
        totalLaps={totalLaps}
        quality={consoleSettings.graphicsQuality}
        raceStarted={raceStarted}
        paused={paused}
        inputsByPlayerRef={inputsByPlayerRef}
        onHudUpdate={handleHudUpdate}
        onRaceFinished={handleRaceFinished}
        onSoundEvent={handleSoundEvent}
      />

      <SplitScreenHud
        huds={huds}
        totalLaps={totalLaps}
        elapsedMs={elapsedMs}
        countdownText={countdownText}
        paused={paused}
        showMinimap={consoleSettings.showMinimap}
        musicEnabled={consoleSettings.musicEnabled}
        soundEnabled={consoleSettings.soundEnabled}
        trackName={trackDef.name}
        onToggleMusic={() => {
          unlockAudio();
          onUpdateSettings({
            ...consoleSettings,
            musicEnabled: !consoleSettings.musicEnabled,
          });
        }}
        onToggleSound={() => {
          unlockAudio();
          onUpdateSettings({
            ...consoleSettings,
            soundEnabled: !consoleSettings.soundEnabled,
          });
        }}
        onTogglePause={() => setPaused((p) => !p)}
        onResume={() => setPaused(false)}
        onRestart={() => setRaceRunId((n) => n + 1)}
        onBackToLobby={onBackToLobby}
        onExitHome={onExitHome}
      />
    </div>
  );
};
