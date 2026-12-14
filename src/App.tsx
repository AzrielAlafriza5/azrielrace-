/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HomePage } from './pages/HomePage';
import { LobbyPage } from './pages/LobbyPage';
import { ControllerPage } from './pages/ControllerPage';
import { GamePage } from './pages/GamePage';
import { ResultPage } from './pages/ResultPage';
import { TestScreen } from './pages/TestScreen';
import { GarageModal } from './components/garage/GarageModal';
import { useRoomSocket } from './hooks/useRoomSocket';
import { useWebSocket } from './hooks/useWebSocket';
import {
  AnalogState,
  ButtonState,
  ConsoleSettings,
  ControllerPreferences,
  PlayerSlot,
  RaceResultEntry,
} from './types/controller';
import {
  loadConsoleSettings,
  loadPreferences,
  resetControllerLayoutPreferences,
  saveConsoleSettings,
  savePreferences,
} from './utils/storage';
import { startBackgroundMusic, stopBackgroundMusic } from './services/soundEffects';

type RoutePath = '/' | '/lobby' | '/controller' | '/controller-standalone' | '/game' | '/results' | '/test';

function parseRouteFromLocation(): RoutePath {
  if (typeof window === 'undefined') return '/';
  const pathname = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);

  // Support Stage 1 direct links (?host=...&port=...) OR QR room links (/controller?room=...&token=...)
  if (pathname.startsWith('/controller-standalone')) return '/controller-standalone';
  if (pathname.startsWith('/controller') || (params.has('room') && params.has('token'))) {
    return '/controller';
  }
  if (pathname.startsWith('/lobby')) return '/lobby';
  if (pathname.startsWith('/game')) return '/game';
  if (pathname.startsWith('/results')) return '/results';
  if (pathname.startsWith('/test')) return '/test';
  if (params.has('host') && params.has('port')) return '/controller-standalone';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<RoutePath>(() => parseRouteFromLocation());
  const [consoleSettings, setConsoleSettings] = useState<ConsoleSettings>(() =>
    loadConsoleSettings()
  );
  const [preferences, setPreferences] = useState<ControllerPreferences>(() => loadPreferences());

  // Solo mode vehicle & results
  const [soloVehicleId, setSoloVehicleId] = useState('speedster');
  const [soloVehicleColor, setSoloVehicleColor] = useState('#00E5FF');
  const [isSoloMode, setIsSoloMode] = useState(false);
  const [raceResults, setRaceResults] = useState<RaceResultEntry[]>([]);
  const [garageOpen, setGarageOpen] = useState(false);

  const isConsoleRoute =
    route === '/' || route === '/lobby' || route === '/game' || route === '/results';

  const {
    room,
    inputsByPlayerRef,
    attachOrCreateRoom,
    addPlayerSlot,
    removePlayerSlot,
    kickPlayer,
    updateRoomSettings,
    updatePlayerFromConsole,
    closeRoom,
    injectSimulatedInput,
  } = useRoomSocket(isConsoleRoute);

  const {
    state: controllerConnState,
    reconnect: controllerReconnect,
    disconnect: controllerDisconnect,
    sendInput: controllerSendInput,
  } = useWebSocket(preferences.autoReconnect);

  const navigate = useCallback((nextRoute: RoutePath) => {
    setRoute(nextRoute);
    if (typeof window !== 'undefined') {
      const targetUrl = nextRoute === '/controller' ? window.location.pathname + window.location.search : nextRoute;
      if (nextRoute !== '/controller') {
        window.history.pushState({}, '', targetUrl);
      }
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Coordinate Menu & Victory BGM across non-race console routes (GamePage controls Race BGM)
  useEffect(() => {
    if (route === '/' || route === '/lobby') {
      startBackgroundMusic('menu', { enabled: consoleSettings.musicEnabled });
    } else if (route === '/results') {
      startBackgroundMusic('victory', { enabled: consoleSettings.musicEnabled });
    } else if (route !== '/game') {
      stopBackgroundMusic();
    }
  }, [route, consoleSettings.musicEnabled]);

  const handleUpdateConsoleSettings = useCallback((next: ConsoleSettings) => {
    setConsoleSettings(next);
    saveConsoleSettings(next);
  }, []);

  const handleUpdatePreferences = useCallback((next: ControllerPreferences) => {
    setPreferences(next);
    savePreferences(next);
  }, []);

  const handleResetPreferences = useCallback(() => {
    setPreferences((prev) => resetControllerLayoutPreferences(prev));
  }, []);

  const soloPlayerList: PlayerSlot[] = useMemo(
    () => [
      {
        slot: 1,
        controllerId: 'player1',
        name: 'Player 1',
        avatar: 'p1',
        colorName: 'Cyan',
        colorHex: '#00E5FF',
        status: 'ready',
        vehicleId: soloVehicleId,
        vehicleColor: soloVehicleColor,
        connectionId: null,
        latencyMs: null,
        connectedAt: null,
      },
    ],
    [soloVehicleId, soloVehicleColor]
  );

  const activePlayers = useMemo(() => {
    if (isSoloMode || !room || room.players.length === 0) return soloPlayerList;
    return room.players;
  }, [isSoloMode, room, soloPlayerList]);

  const activeTrackId = isSoloMode || !room ? 'green-valley' : room.trackId;
  const activeTotalLaps = isSoloMode || !room ? 3 : room.totalLaps;

  const handleStartMultiplayerRace = useCallback(() => {
    setIsSoloMode(false);
    updateRoomSettings({ status: 'racing' });
    navigate('/game');
  }, [navigate, updateRoomSettings]);

  const handleRaceFinished = useCallback(
    (results: RaceResultEntry[]) => {
      setRaceResults(results);
      if (!isSoloMode && room) {
        updateRoomSettings({ status: 'finished', results });
      }
      navigate('/results');
    },
    [isSoloMode, room, updateRoomSettings, navigate]
  );

  if (route === '/controller' || route === '/controller-standalone') {
    return (
      <ControllerPage
        preferences={preferences}
        onUpdatePreferences={handleUpdatePreferences}
        onResetPreferences={handleResetPreferences}
        onOpenTestMode={() => navigate('/test')}
        onBackHome={() => navigate('/')}
      />
    );
  }

  if (route === '/test') {
    return (
      <TestScreen
        connectionState={controllerConnState}
        preferences={preferences}
        onInputUpdate={(analog: AnalogState, buttons: ButtonState, immediate?: boolean) =>
          controllerSendInput(analog, buttons, immediate)
        }
        onReconnect={controllerReconnect}
        onDisconnect={controllerDisconnect}
        onBackToConnection={() => navigate('/')}
        onOpenController={() => navigate('/controller-standalone')}
      />
    );
  }

  if (route === '/game') {
    return (
      <GamePage
        players={activePlayers}
        trackId={activeTrackId}
        totalLaps={activeTotalLaps}
        consoleSettings={consoleSettings}
        onUpdateSettings={handleUpdateConsoleSettings}
        inputsByPlayerRef={inputsByPlayerRef}
        onRaceFinished={handleRaceFinished}
        onBackToLobby={() => {
          if (isSoloMode) {
            navigate('/');
          } else {
            updateRoomSettings({ status: 'lobby' });
            navigate('/lobby');
          }
        }}
        onExitHome={() => navigate('/')}
      />
    );
  }

  if (route === '/results') {
    return (
      <ResultPage
        results={raceResults}
        trackId={activeTrackId}
        onRaceAgain={() => {
          if (!isSoloMode && room) {
            updateRoomSettings({ status: 'racing' });
          }
          navigate('/game');
        }}
        onBackToLobby={() => {
          if (isSoloMode) {
            navigate('/lobby');
          } else {
            updateRoomSettings({ status: 'lobby' });
            navigate('/lobby');
          }
        }}
        onExitHome={() => navigate('/')}
      />
    );
  }

  if (route === '/lobby') {
    return (
      <>
        <LobbyPage
          room={room}
          onAttachOrCreateRoom={() => attachOrCreateRoom()}
          onAddPlayer={addPlayerSlot}
          onRemovePlayer={removePlayerSlot}
          onKickPlayer={kickPlayer}
          onUpdatePlayer={updatePlayerFromConsole}
          onUpdateRoomSettings={updateRoomSettings}
          onCloseRoom={closeRoom}
          onOpenGarage={() => setGarageOpen(true)}
          onStartRace={handleStartMultiplayerRace}
          onExitHome={() => navigate('/')}
          onInjectSimulatedInput={injectSimulatedInput}
        />
        <GarageModal
          open={garageOpen}
          players={room?.players}
          onSelectForPlayer={(controllerId, vehicleId, vehicleColor) => {
            updatePlayerFromConsole(controllerId, { vehicleId, vehicleColor });
          }}
          onClose={() => setGarageOpen(false)}
        />
      </>
    );
  }

  // Default: HomePage ('/')
  return (
    <>
      <HomePage
        consoleSettings={consoleSettings}
        soloVehicleId={soloVehicleId}
        soloVehicleColor={soloVehicleColor}
        onUpdateSettings={handleUpdateConsoleSettings}
        onPlayMultiplayer={() => {
          setIsSoloMode(false);
          attachOrCreateRoom();
          navigate('/lobby');
        }}
        onQuickSoloRace={() => {
          setIsSoloMode(true);
          navigate('/game');
        }}
        onOpenGarage={() => setGarageOpen(true)}
        onOpenStandaloneController={() => navigate('/controller-standalone')}
        onOpenTestMode={() => navigate('/test')}
      />
      <GarageModal
        open={garageOpen}
        initialVehicleId={soloVehicleId}
        initialColor={soloVehicleColor}
        onSelectLocal={(vehicleId, vehicleColor) => {
          setSoloVehicleId(vehicleId);
          setSoloVehicleColor(vehicleColor);
        }}
        onClose={() => setGarageOpen(false)}
      />
    </>
  );
}
