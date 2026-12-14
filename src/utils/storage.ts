import {
  ConsoleSettings,
  ControllerPreferences,
  DEFAULT_CONSOLE_SETTINGS,
  DEFAULT_PREFERENCES,
} from '../types/controller';

const STORAGE_KEY = 'azril_controller_prefs_v2';
const CONSOLE_SETTINGS_KEY = 'azril_console_settings_v1';

export function loadConsoleSettings(): ConsoleSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_CONSOLE_SETTINGS };
  try {
    const raw = window.localStorage.getItem(CONSOLE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_CONSOLE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ConsoleSettings>;
    return {
      graphicsQuality:
        parsed.graphicsQuality === 'LOW' ||
        parsed.graphicsQuality === 'MEDIUM' ||
        parsed.graphicsQuality === 'HIGH'
          ? parsed.graphicsQuality
          : DEFAULT_CONSOLE_SETTINGS.graphicsQuality,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_CONSOLE_SETTINGS.soundEnabled,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_CONSOLE_SETTINGS.musicEnabled,
      showMinimap:
        typeof parsed.showMinimap === 'boolean'
          ? parsed.showMinimap
          : DEFAULT_CONSOLE_SETTINGS.showMinimap,
    };
  } catch {
    return { ...DEFAULT_CONSOLE_SETTINGS };
  }
}

export function saveConsoleSettings(settings: ConsoleSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSOLE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadPreferences(): ControllerPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFERENCES };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<ControllerPreferences>;

    return {
      analogSensitivity:
        typeof parsed.analogSensitivity === 'number'
          ? Math.max(0.5, Math.min(2.0, parsed.analogSensitivity))
          : DEFAULT_PREFERENCES.analogSensitivity,
      analogDeadzone:
        typeof parsed.analogDeadzone === 'number'
          ? Math.max(0, Math.min(0.25, parsed.analogDeadzone))
          : DEFAULT_PREFERENCES.analogDeadzone,
      buttonSize:
        typeof parsed.buttonSize === 'number'
          ? Math.max(0.8, Math.min(1.3, parsed.buttonSize))
          : DEFAULT_PREFERENCES.buttonSize,
      buttonOpacity:
        typeof parsed.buttonOpacity === 'number'
          ? Math.max(0.45, Math.min(1.0, parsed.buttonOpacity))
          : DEFAULT_PREFERENCES.buttonOpacity,
      buttonOffsetY:
        typeof parsed.buttonOffsetY === 'number'
          ? Math.max(-24, Math.min(24, parsed.buttonOffsetY))
          : DEFAULT_PREFERENCES.buttonOffsetY,
      buttonSpread:
        typeof parsed.buttonSpread === 'number'
          ? Math.max(0.85, Math.min(1.25, parsed.buttonSpread))
          : DEFAULT_PREFERENCES.buttonSpread,
      handedness: parsed.handedness === 'left' ? 'left' : 'right',
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : DEFAULT_PREFERENCES.hapticsEnabled,
      autoReconnect:
        typeof parsed.autoReconnect === 'boolean'
          ? parsed.autoReconnect
          : DEFAULT_PREFERENCES.autoReconnect,
      calibrationOffset: {
        x:
          typeof parsed.calibrationOffset?.x === 'number'
            ? Math.max(-0.4, Math.min(0.4, parsed.calibrationOffset.x))
            : 0,
        y:
          typeof parsed.calibrationOffset?.y === 'number'
            ? Math.max(-0.4, Math.min(0.4, parsed.calibrationOffset.y))
            : 0,
      },
      lastIp: typeof parsed.lastIp === 'string' ? parsed.lastIp : DEFAULT_PREFERENCES.lastIp,
      lastPort: typeof parsed.lastPort === 'string' ? parsed.lastPort : DEFAULT_PREFERENCES.lastPort,
      lastControllerId:
        typeof parsed.lastControllerId === 'string' && parsed.lastControllerId.trim()
          ? parsed.lastControllerId
          : DEFAULT_PREFERENCES.lastControllerId,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: ControllerPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetControllerLayoutPreferences(
  current: ControllerPreferences
): ControllerPreferences {
  const next: ControllerPreferences = {
    ...DEFAULT_PREFERENCES,
    lastIp: current.lastIp,
    lastPort: current.lastPort,
    lastControllerId: current.lastControllerId,
  };
  savePreferences(next);
  return next;
}
