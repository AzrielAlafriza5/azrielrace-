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

  // Showcase hero vehicle & results
  const [soloVehicleId, setSoloVehicleId] = useState('speedster');
  const [soloVehicleColor, setSoloVehicleColor] = useState('#00E5FF');
  const [raceResults, setRaceResults] = useState<RaceResultEntry[]>([]);
  const [garageOpen, setGarageOpen] = useState(false);

  const isConsoleRoute =
    route === '/' || route === '/lobby' || route === '/game' || route === '/results';

  const {
    transportMode,
    p2pStatus,
    p2pError,
    wsState,
    room,
    inputsByPlayerRef,
    attachOrCreateRoom,
    retryConnection,
    switchToP2PMode,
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

  const connectedRoomPlayers = useMemo(() => {
    if (!room) return [];
    return room.players.filter((p) => p.status === 'connected' || p.status === 'ready');
  }, [room]);

  const activeTrackId = room ? room.trackId : 'green-valley';
  const activeTotalLaps = room ? room.totalLaps : 3;

  // Enforce mandatory QR scan before entering /game (prevents direct URL bypass without connected phones)
  useEffect(() => {
    if (route === '/game' && (!room || connectedRoomPlayers.length === 0)) {
      attachOrCreateRoom();
      navigate('/lobby');
    }
  }, [route, room, connectedRoomPlayers.length, attachOrCreateRoom, navigate]);

  const handleStartMultiplayerRace = useCallback(() => {
    if (!room || connectedRoomPlayers.length === 0) return;
    updateRoomSettings({ status: 'racing' });
    navigate('/game');
  }, [room, connectedRoomPlayers.length, navigate, updateRoomSettings]);

  const handleRaceFinished = useCallback(
    (results: RaceResultEntry[]) => {
      setRaceResults(results);
      if (room) {
        updateRoomSettings({ status: 'finished', results });
      }
      navigate('/results');
    },
    [room, updateRoomSettings, navigate]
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

  if (route === '/game' && room && connectedRoomPlayers.length > 0) {
    return (
      <GamePage
        players={connectedRoomPlayers}
        trackId={activeTrackId}
        totalLaps={activeTotalLaps}
        consoleSettings={consoleSettings}
        onUpdateSettings={handleUpdateConsoleSettings}
        inputsByPlayerRef={inputsByPlayerRef}
        onRaceFinished={handleRaceFinished}
        onBackToLobby={() => {
          updateRoomSettings({ status: 'lobby' });
          navigate('/lobby');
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
          if (room && connectedRoomPlayers.length > 0) {
            updateRoomSettings({ status: 'racing' });
            navigate('/game');
          } else {
            attachOrCreateRoom();
            navigate('/lobby');
          }
        }}
        onBackToLobby={() => {
          if (room) {
            updateRoomSettings({ status: 'lobby' });
          } else {
            attachOrCreateRoom();
          }
          navigate('/lobby');
        }}
        onExitHome={() => navigate('/')}
      />
    );
  }

  if (route === '/lobby' || route === '/game') {
    return (
      <>
        <LobbyPage
          room={room}
          transportMode={transportMode}
          p2pStatus={p2pStatus}
          p2pError={p2pError}
          wsState={wsState}
          soundEnabled={consoleSettings.soundEnabled}
          onAttachOrCreateRoom={() => attachOrCreateRoom()}
          onRetryConnection={retryConnection}
          onSwitchToP2P={switchToP2PMode}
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
          attachOrCreateRoom();
          navigate('/lobby');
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
