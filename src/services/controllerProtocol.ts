import {
  AnalogState,
  AnalogVector,
  ButtonState,
  ControllerInputPayload,
  NEUTRAL_ANALOG,
  NEUTRAL_BUTTONS,
  PhysicalPressMap,
  PROTOCOL_VERSION,
} from '../types/controller';

export function clampNormalized(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, Math.round(value * 1000) / 1000));
}

export function buildAnalogState(vector: AnalogVector): AnalogState {
  const x = clampNormalized(vector.x);
  const y = clampNormalized(vector.y);
  return {
    x,
    y,
    steering: x,
  };
}

export function mapPhysicalToProtocolButtons(presses: PhysicalPressMap): ButtonState {
  return {
    accelerate: presses.A,
    brake: presses.B,
    item: presses.X,
    drift: presses.Y || presses.L,
    boost: presses.R,
    horn: presses.HORN,
    start: presses.START,
    select: presses.SELECT,
    leftTrigger: presses.L,
    rightTrigger: presses.R,
  };
}

export function createControllerInputPayload(
  controllerId: string,
  analog: AnalogState,
  buttons: ButtonState
): ControllerInputPayload {
  const normalizedAnalog = buildAnalogState(analog);
  return {
    type: 'controller_input',
    protocolVersion: PROTOCOL_VERSION,
    controllerId: controllerId.trim() || 'player1',
    timestamp: Date.now(),
    analog: normalizedAnalog,
    buttons: { ...buttons },
  };
}

export function createNeutralPayload(controllerId: string): ControllerInputPayload {
  return createControllerInputPayload(
    controllerId,
    { ...NEUTRAL_ANALOG },
    { ...NEUTRAL_BUTTONS }
  );
}
