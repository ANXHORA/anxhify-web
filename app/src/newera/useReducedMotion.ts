import { useSyncExternalStore } from 'react';

/** The OS "reduce motion" switch, read with matchMedia (the same test MeshBackdrop makes). */
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** A one-off read, for code that is not a component (the canvas particles, timers). */
export function prefersReducedMotion(): boolean {
  return media?.matches ?? false;
}

/** The same answer, as a hook that updates when the switch is flipped. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      media?.addEventListener('change', onChange);
      return () => {
        media?.removeEventListener('change', onChange);
      };
    },
    () => media?.matches ?? false,
  );
}
