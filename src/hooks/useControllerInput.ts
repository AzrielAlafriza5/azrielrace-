import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnalogState,
  AnalogVector,
  ButtonState,
  INITIAL_PHYSICAL_PRESSES,
  NEUTRAL_ANALOG,
  NEUTRAL_BUTTONS,
  PhysicalButtonId,
  PhysicalPressMap,
} from '../types/controller';
import {
  buildAnalogState,
  mapPhysicalToProtocolButtons,
} from '../services/controllerProtocol';
import { triggerHaptic } from '../utils/haptics';

interface UseControllerInputOptions {
  isConnected: boolean;
  hapticsEnabled: boolean;
  keyboardEnabled?: boolean;
  onEmit: (analog: AnalogState, buttons: ButtonState, immediate?: boolean) => void;
}

export function useControllerInput({
  isConnected,
  hapticsEnabled,
  keyboardEnabled = true,
  onEmit,
}: UseControllerInputOptions) {
  const physicalRef = useRef<PhysicalPressMap>({ ...INITIAL_PHYSICAL_PRESSES });
  const analogRef = useRef<AnalogState>({ ...NEUTRAL_ANALOG });
  const rawAnalogRef = useRef<AnalogVector>({ x: 0, y: 0 });

  const [physicalUI, setPhysicalUI] = useState<PhysicalPressMap>({
    ...INITIAL_PHYSICAL_PRESSES,
  });
  const [analogUI, setAnalogUI] = useState<AnalogState>({ ...NEUTRAL_ANALOG });
  const [buttonsUI, setButtonsUI] = useState<ButtonState>({ ...NEUTRAL_BUTTONS });

  const emitNow = useCallback(
    (immediate = false) => {
      const mappedButtons = mapPhysicalToProtocolButtons(physicalRef.current);
      setButtonsUI(mappedButtons);
      onEmit(analogRef.current, mappedButtons, immediate);
    },
    [onEmit]
  );

  const resetAllInputs = useCallback(() => {
    physicalRef.current = { ...INITIAL_PHYSICAL_PRESSES };
    analogRef.current = { ...NEUTRAL_ANALOG };
    rawAnalogRef.current = { x: 0, y: 0 };
    setPhysicalUI({ ...INITIAL_PHYSICAL_PRESSES });
    setAnalogUI({ ...NEUTRAL_ANALOG });
    setButtonsUI({ ...NEUTRAL_BUTTONS });
    onEmit({ ...NEUTRAL_ANALOG }, { ...NEUTRAL_BUTTONS }, true);
  }, [onEmit]);

  const setAnalog = useCallback(
    (processed: AnalogVector, raw: AnalogVector) => {
      rawAnalogRef.current = raw;
      const nextAnalog = buildAnalogState(processed);
      analogRef.current = nextAnalog;
      setAnalogUI(nextAnalog);
      emitNow(nextAnalog.x === 0 && nextAnalog.y === 0);
    },
    [emitNow]
  );

  const setPhysicalButton = useCallback(
    (button: PhysicalButtonId, isPressed: boolean) => {
      if (physicalRef.current[button] === isPressed) return;

      physicalRef.current = {
        ...physicalRef.current,
        [button]: isPressed,
      };
      setPhysicalUI({ ...physicalRef.current });

      if (isPressed) {
        if (button === 'HORN') {
          triggerHaptic('horn', hapticsEnabled);
        } else if (button === 'R') {
          triggerHaptic('boost', hapticsEnabled);
        } else {
          triggerHaptic('press', hapticsEnabled);
        }
      } else {
        triggerHaptic('release', hapticsEnabled);
      }

      emitNow(true);
    },
    [emitNow, hapticsEnabled]
  );

  // Automatic safety reset when connection drops
  useEffect(() => {
    if (!isConnected) {
      resetAllInputs();
    }
  }, [isConnected, resetAllInputs]);

  // §8 Input Safety: Reset all inputs to neutral if window loses focus, tab hides, or page unloads
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        resetAllInputs();
      }
    };
    const handleBlurOrExit = () => {
      resetAllInputs();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlurOrExit);
    window.addEventListener('pagehide', handleBlurOrExit);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlurOrExit);
      window.removeEventListener('pagehide', handleBlurOrExit);
    };
  }, [resetAllInputs]);

  // Keyboard bindings for quick laptop browser testing alongside smartphone touch
  useEffect(() => {
    if (!keyboardEnabled) return;

    const keyMap: Record<string, PhysicalButtonId> = {
      KeyW: 'A',
      ArrowUp: 'A',
      KeyS: 'B',
      ArrowDown: 'B',
      Space: 'Y',
      ShiftLeft: 'L',
      ShiftRight: 'R',
      KeyE: 'X',
      KeyH: 'HORN',
      Enter: 'START',
      Backspace: 'SELECT',
    };

    const arrows = { left: false, right: false };

    const syncKeyboardAnalog = () => {
      const x = (arrows.right ? 1 : 0) - (arrows.left ? 1 : 0);
      const next = buildAnalogState({ x, y: analogRef.current.y });
      analogRef.current = next;
      setAnalogUI(next);
      emitNow(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        arrows.left = true;
        syncKeyboardAnalog();
        return;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        arrows.right = true;
        syncKeyboardAnalog();
        return;
      }
      const btn = keyMap[e.code];
      if (btn) setPhysicalButton(btn, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        arrows.left = false;
        syncKeyboardAnalog();
        return;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        arrows.right = false;
        syncKeyboardAnalog();
        return;
      }
      const btn = keyMap[e.code];
      if (btn) setPhysicalButton(btn, false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [emitNow, keyboardEnabled, setPhysicalButton]);

  return {
    physicalUI,
    analogUI,
    buttonsUI,
    rawAnalogRef,
    setAnalog,
    setPhysicalButton,
    resetAllInputs,
  };
}
