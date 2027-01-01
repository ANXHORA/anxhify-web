import { Check, Play, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playList } from '@/components/music/play';
import { useFocusTrap } from '@/newera/useFocusTrap';
import { useReducedMotion } from '@/newera/useReducedMotion';
import { rewindTracks } from '@/newera/rewind/replay';
import { useRewind2026 } from '@/newera/rewind/useRewind';
import { readAccent, saveAccent } from '@/newera/storage';
import { toast } from '@/state/toast';
import { pickGift, rememberGift, storedGift, type Gift } from './gift';

/** The lid takes this long to fly off (`.ne-gift__lid` transition). */
const OPEN_MS = 900;

const primary =
  'ne-focusable inline-flex items-center justify-center gap-2 rounded-pill px-6 py-3 type-callout-emphasized text-white shadow-[0_18px_50px_rgb(139_92_246/0.42)] transition-[transform,filter] duration-200 hover:brightness-110 active:scale-[0.98] motion-reduce:transition-none';
const ghost =
  'ne-focusable inline-flex items-center justify-center gap-2 rounded-pill border border-white/14 bg-white/8 px-6 py-3 type-callout-emphasized text-white transition-colors duration-200 hover:bg-white/14';

/**
 * The mystery gift: a box drawn in CSS 3D (perspective, a lid that swings
 * open, a halo that goes out) that reveals its prize with a burst of light.
 * It is a real button — Enter or Space opens it, Tab reaches it, Escape closes
 * the dialog — and the whole thing is skipped for anyone who asked for
 * reduced motion.
 *
 * The prize is one of gift.ts's two: the limited Aurora accent, or the 2026
 * Time Capsule played through the normal player. Nothing here touches the
 * player's state, so a song already playing keeps playing.
 */
export default function MysteryGift({ onClose }: { onClose: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { data } = useRewind2026();
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>('closed');
  const [gift, setGift] = useState<Gift | null>(null);
  const [accentOn, setAccentOn] = useState(() => readAccent() === 'aurora');
  const timer = useRef<number | null>(null);
  const tracks = useMemo(() => rewindTracks(data), [data]);

  useFocusTrap(rootRef, true);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [onClose]);

  const open = useCallback(() => {
    if (phase !== 'closed') return;
    const hasMix = tracks.length > 0;
    const picked = storedGift(hasMix) ?? pickGift(null, hasMix);
    rememberGift(picked);
    setGift(picked);
    setPhase('opening');
    timer.current = window.setTimeout(() => setPhase('open'), reduced ? 0 : OPEN_MS);
  }, [phase, reduced, tracks.length]);

  const toggleAccent = useCallback(() => {
    const next = !accentOn;
    saveAccent(next ? 'aurora' : null);
    setAccentOn(next);
    toast(next ? 'Aurora applied — a New Era 2027 theme' : 'Aurora removed');
  }, [accentOn]);

  const playCapsule = useCallback(() => {
    if (!tracks.length) return;
    playList(tracks, 0, { source: { title: '2026 Time Capsule', type: 'other' } });
    toast('Playing your 2026 Time Capsule');
  }, [tracks]);

  const lit = phase !== 'closed';

  return (
    <div
      ref={rootRef}
      className="ne-stage items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="newera-gift-title"
      data-newera-overlay="gift"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="ne-aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close the mystery gift"
        className="ne-focusable absolute end-5 top-5 z-3 grid size-9 place-items-center rounded-full border border-white/12 bg-white/6 text-white transition-colors hover:bg-white/14"
      >
        <X size={17} strokeWidth={2.4} aria-hidden="true" />
      </button>

      <div className="relative z-1 flex max-h-full w-full max-w-[440px] flex-col items-center overflow-y-auto px-5 py-8 text-center">
        <p className="type-[600_11px/14px] tracking-[0.4em] text-white/50">MYSTERY GIFT</p>
        <h2 id="newera-gift-title" className="ne-shine mt-3 type-[700_24px/30px]">
          {phase === 'open' && gift ? gift.title : 'One gift for 2027'}
        </h2>

        <div className="ne-gift-scene relative mt-9 grid place-items-center">
          {phase === 'closed' ? (
            <button type="button" data-autofocus onClick={open} aria-label="Open your New Era mystery gift" className="ne-focusable relative block rounded-3xl p-2">
              <GiftBox open={false} />
            </button>
          ) : (
            <>
              <GiftBox open />
              {phase === 'opening' && !reduced && <span className="ne-burst" aria-hidden="true" />}
            </>
          )}
        </div>

        {phase === 'closed' && (
          <p className="mt-7 type-footnote text-white/45">Press the box — or Enter — to open it. One gift, picked for you.</p>
        )}

        {phase === 'open' && gift && (
          <div className="ne-rise ne-glass mt-6 w-full rounded-3xl p-5">
            <p className="type-body-reduced text-white/70">{gift.blurb}</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {gift.kind === 'theme' ? (
                <button
                  type="button"
                  onClick={toggleAccent}
                  className={accentOn ? ghost : primary}
                  style={accentOn ? undefined : { backgroundImage: 'linear-gradient(96deg, #8b5cf6, #6d28d9 42%, #0ea5e9)' }}
                >
                  {accentOn ? <Check size={16} strokeWidth={2.6} aria-hidden="true" /> : <Sparkles size={16} strokeWidth={2.2} aria-hidden="true" />}
                  {accentOn ? 'Remove Aurora' : gift.action}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={playCapsule}
                  className={primary}
                  style={{ backgroundImage: 'linear-gradient(96deg, #8b5cf6, #6d28d9 42%, #0ea5e9)' }}
                >
                  <Play size={16} strokeWidth={2.4} aria-hidden="true" />
                  {gift.action}
                </button>
              )}
              <button type="button" onClick={onClose} className={ghost}>
                Done
              </button>
            </div>
            {gift.kind === 'mix' && <p className="mt-4 type-footnote text-white/35">Built from the songs Rewind 2026 counts as your most played.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function GiftBox({ open }: { open: boolean }) {
  return (
    <span className="ne-gift" data-open={open ? '' : undefined} data-shake={open ? undefined : ''} aria-hidden="true">
      <span className="ne-gift__halo" />
      <span className="ne-gift__body">
        <span className="ne-gift__ribbon ne-gift__ribbon--v" />
        <span className="ne-gift__ribbon ne-gift__ribbon--h" />
      </span>
      <span className="ne-gift__lid">
        <span className="ne-gift__bow" />
      </span>
    </span>
  );
}
