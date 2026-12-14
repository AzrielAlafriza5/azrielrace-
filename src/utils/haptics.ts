export type HapticPattern = 'press' | 'release' | 'horn' | 'boost' | 'connect' | 'disconnect';

export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerHaptic(pattern: HapticPattern, enabled: boolean): void {
  if (!enabled || !isHapticsSupported()) return;

  try {
    switch (pattern) {
      case 'press':
        navigator.vibrate(14);
        break;
      case 'release':
        navigator.vibrate(6);
        break;
      case 'boost':
        navigator.vibrate([18, 20, 28]);
        break;
      case 'horn':
        navigator.vibrate([25, 15, 25]);
        break;
      case 'connect':
        navigator.vibrate([20, 30, 35]);
        break;
      case 'disconnect':
        navigator.vibrate([40, 25, 40]);
        break;
    }
  } catch {
    // Ignore browser gesture restriction errors
  }
}
