import React from 'react';
import {
  AnalogState,
  AnalogVector,
  ControllerPreferences,
  PhysicalButtonId,
  PhysicalPressMap,
} from '../../types/controller';
import { VirtualJoystick } from './VirtualJoystick';
import { ActionButtons } from './ActionButtons';
import { ExtraButtons } from './ExtraButtons';

interface ControllerLayoutProps {
  preferences: ControllerPreferences;
  isConnected: boolean;
  physicalUI: PhysicalPressMap;
  analogUI: AnalogState;
  controllerId: string;
  playerLabel?: string;
  accentColor?: string;
  onAnalogChange: (processed: AnalogVector, raw: AnalogVector) => void;
  onButtonChange: (button: PhysicalButtonId, isPressed: boolean) => void;
  onAnalogTouchStart?: () => void;
}

export const ControllerLayout: React.FC<ControllerLayoutProps> = ({
  preferences,
  isConnected,
  physicalUI,
  analogUI,
  controllerId,
  playerLabel,
  accentColor = '#00E5FF',
  onAnalogChange,
  onButtonChange,
  onAnalogTouchStart,
}) => {
  const isLeftHanded = preferences.handedness === 'left';

  const joystickPanel = (
    <VirtualJoystick
      sensitivity={preferences.analogSensitivity}
      deadzone={preferences.analogDeadzone}
      calibrationOffset={preferences.calibrationOffset}
      sizeScale={preferences.buttonSize}
      opacity={preferences.buttonOpacity}
      verticalOffset={preferences.buttonOffsetY}
      disabled={!isConnected}
      accentColor={accentColor}
      onChange={onAnalogChange}
      onTouchStartHaptic={onAnalogTouchStart}
    />
  );

  const actionPanel = (
    <ActionButtons
      pressed={{
        A: physicalUI.A,
        B: physicalUI.B,
        X: physicalUI.X,
        Y: physicalUI.Y,
      }}
      sizeScale={preferences.buttonSize}
      opacity={preferences.buttonOpacity}
      spreadScale={preferences.buttonSpread}
      verticalOffset={preferences.buttonOffsetY}
      onButtonChange={onButtonChange}
    />
  );

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 pb-3 flex items-center justify-between gap-2 sm:gap-6 min-h-0">
      <div className="flex-1 flex items-center justify-center min-w-0">
        {isLeftHanded ? actionPanel : joystickPanel}
      </div>

      <div className="flex flex-col items-center justify-center gap-3 shrink-0 px-1 sm:px-3">
        <div className="text-center hidden sm:block">
          <span
            className="font-display text-xs font-bold tracking-[0.2em]"
            style={{ color: accentColor }}
          >
            {playerLabel || 'AZRIL'}
          </span>
          <span className="block text-[10px] text-[#94A3B8] font-mono-tabular">
            {controllerId}
          </span>
        </div>

        <ExtraButtons
          pressed={{
            HORN: physicalUI.HORN,
            START: physicalUI.START,
            SELECT: physicalUI.SELECT,
          }}
          opacity={preferences.buttonOpacity}
          onButtonChange={onButtonChange}
        />

        <div className="hidden md:flex items-center gap-2 text-[10px] font-mono-tabular text-[#94A3B8]">
          <span>STEER {analogUI.steering.toFixed(2)}</span>
          <span aria-hidden="true">·</span>
          <span>Y {analogUI.y.toFixed(2)}</span>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center min-w-0">
        {isLeftHanded ? joystickPanel : actionPanel}
      </div>
    </main>
  );
};
