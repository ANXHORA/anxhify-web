import { lazy, Suspense, useEffect, useState } from 'react';
import { useUi } from '@/state/ui';
import { refreshNewEraBadge } from './badge';
import './newera.css';
import { useNewEra } from './state';
import { readAccent, shouldShowIntro } from './storage';

/**
 * The New Era 2027 overlays, mounted once in the app shell.
 *
 * All three are their own chunks (the welcome carries a canvas, Rewind a story,
 * the gift a 3D box), so none of it is in the player's first download. They are
 * rendered here — outside the page — so opening Rewind or the gift never moves
 * the page underneath, and the player bar, its audio and the YouTube deck are
 * untouched: nothing here calls into the player's store.
 *
 * Overlay depth tells the player's keyboard shortcuts to stand down for as long
 * as one of these is up (state/ui.ts), and the shell's existing modal depth
 * pushes the app back under the welcome and the gift, so dismissing them brings
 * the homepage forward with the same ease every other dialog already has.
 */
const NewEraIntro = lazy(() => import('./intro/NewEraIntro'));
const Rewind2026 = lazy(() => import('./rewind/Rewind2026'));
const MysteryGift = lazy(() => import('./gift/MysteryGift'));

export function NewEraHost() {
  const view = useNewEra((s) => s.view);
  const close = useNewEra((s) => s.close);
  const pushOverlay = useUi((s) => s.pushOverlay);
  const popOverlay = useUi((s) => s.popOverlay);
  const pushModalDepth = useUi((s) => s.pushModalDepth);
  const popModalDepth = useUi((s) => s.popModalDepth);

  // Read once, at mount: the welcome belongs to the first visit in 2027 and never returns.
  const [intro, setIntro] = useState(() => shouldShowIntro());
  // Whether the app is pushed back behind what is in front (the welcome and the gift).
  const [back, setBack] = useState(intro);

  useEffect(() => {
    const accent = readAccent();
    if (accent) document.documentElement.dataset.anxhifyAccent = accent;
    refreshNewEraBadge();
  }, []);

  // The intro and the gift push the app back; Rewind is full-bleed and sits on the page as it is.
  useEffect(() => {
    if (!back && view !== 'gift') return;
    pushModalDepth();
    return () => popModalDepth();
  }, [back, view, pushModalDepth, popModalDepth]);

  const open = intro || view !== null;
  useEffect(() => {
    if (!open) return;
    pushOverlay();
    return () => popOverlay();
  }, [open, pushOverlay, popOverlay]);

  if (!intro && !view) return null;

  return (
    <>
      {intro && (
        <Suspense fallback={null}>
          {/* onLeaveStart: the app comes forward as the welcome starts to fade. */}
          <NewEraIntro onLeaveStart={() => setBack(false)} onDone={() => setIntro(false)} />
        </Suspense>
      )}
      {view === 'rewind' && (
        <Suspense fallback={null}>
          <Rewind2026 onClose={close} />
        </Suspense>
      )}
      {view === 'gift' && (
        <Suspense fallback={null}>
          <MysteryGift onClose={close} />
        </Suspense>
      )}
    </>
  );
}
