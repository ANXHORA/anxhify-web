import { ArrowRight, Sparkles } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { claimNewEraBadge } from '@/newera/badge';
import { dismissIntro } from '@/newera/storage';
import { useFocusTrap } from '@/newera/useFocusTrap';
import { useReducedMotion } from '@/newera/useReducedMotion';
import { toast } from '@/state/toast';

/** The dust is the heavy part of the welcome: its own chunk, asked for after the type has painted. */
const NewEraParticles = lazy(() => import('./particles'));

const DIGITS = ['2', '0', '2', '7'] as const;
/** The leaving animation in newera.css (`.ne-leave`). */
const LEAVE_MS = 640;

const primary =
  'ne-focusable inline-flex items-center gap-2 rounded-pill px-8 py-3.5 type-[700_15px/20px] text-white shadow-[0_20px_60px_rgb(139_92_246/0.45)] transition-[transform,box-shadow,filter] duration-300 ease-out hover:scale-[1.03] hover:shadow-[0_26px_70px_rgb(139_92_246/0.55)] hover:brightness-[1.06] active:scale-[0.98] motion-reduce:transition-none';
const secondary =
  'ne-focusable rounded-pill px-6 py-3 type-[600_13px/18px] text-white/70 transition-colors duration-200 hover:bg-white/10 hover:text-white';

const PRIMARY_STYLE: CSSProperties = {
  backgroundImage: 'linear-gradient(96deg, #8b5cf6 0%, #6d28d9 42%, #0ea5e9 100%)',
};

/**
 * The 2027 welcome: the whole screen, once — the first visit from New Year
 * 2027 on. "ENTER THE NEW ERA" dismisses it (and hands over the New Era 2027
 * badge, once), "Skip" leaves at once, Escape skips, and either way the key
 * `anxhify:newera2027` is written so no later visit shows it again.
 *
 * Nothing here touches the player: a song already playing keeps playing under
 * the overlay and through the transition into the homepage.
 */
export default function NewEraIntro({
  onLeaveStart,
  onDone,
}: {
  /** Called as the welcome starts fading, so the app can come back into focus under it. */
  onLeaveStart: () => void;
  /** Called once the welcome is gone (or at once, on Skip). */
  onDone: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [dust, setDust] = useState(false);
  const left = useRef(false);

  useFocusTrap(rootRef, !leaving);

  // A frame of nothing first, so the 2027 is on screen before the canvas is built.
  useEffect(() => {
    if (reduced) return;
    const id = requestAnimationFrame(() => setDust(true));
    return () => cancelAnimationFrame(id);
  }, [reduced]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      dismissIntro();
      if (left.current) return;
      left.current = true;
      onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);

  const enter = useCallback(() => {
    if (left.current) return;
    left.current = true;
    dismissIntro();
    setLeaving(true);
    onLeaveStart();
    void claimNewEraBadge().then((result) => {
      if (result === 'unlocked') toast('New Era 2027 badge unlocked');
    });
    // Reduced motion: the welcome is simply gone, no fade to wait for.
    if (reduced) onDone();
    else window.setTimeout(onDone, LEAVE_MS);
  }, [onDone, onLeaveStart, reduced]);

  return (
    <div
      ref={rootRef}
      className={`ne-stage${leaving ? ' ne-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="newera-title"
      data-newera-overlay="intro"
    >
      <div className="ne-aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      {dust && (
        <Suspense fallback={null}>
          <NewEraParticles />
        </Suspense>
      )}

      <div className="relative z-1 flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <p
          className="ne-rise type-[600_12px/16px] tracking-[0.45em] text-white/55"
          style={{ '--ne-delay': '60ms' } as CSSProperties}
        >
          ANXHIFY
        </p>

        <h1 id="newera-title" className="mt-5 flex flex-col items-center">
          <span className="ne-year" aria-hidden="true">
            {DIGITS.map((digit, i) => (
              <span key={`${digit}-${i}`} style={{ '--ne-i': i } as CSSProperties}>
                {digit}
              </span>
            ))}
          </span>
          <span className="sr-only">ANXHIFY 2027</span>
        </h1>

        <p
          className="ne-rise ne-aurora-text mt-4 type-[600_13px/20px] tracking-[0.34em]"
          style={{ '--ne-delay': '620ms' } as CSSProperties}
        >
          A NEW ERA OF SOUND
        </p>
        <p
          className="ne-rise mt-5 max-w-[34ch] type-body-reduced text-white/55 sm:max-w-[46ch]"
          style={{ '--ne-delay': '760ms' } as CSSProperties}
        >
          Your music, your library, your people — carried into the new year, with a look that feels like midnight.
        </p>

        <div
          className="ne-rise mt-10 flex flex-col items-center gap-3 sm:flex-row sm:gap-4"
          style={{ '--ne-delay': '900ms' } as CSSProperties}
        >
          <button type="button" data-autofocus onClick={enter} className={primary} style={PRIMARY_STYLE}>
            <Sparkles size={17} strokeWidth={2.2} aria-hidden="true" />
            ENTER THE NEW ERA
            <ArrowRight size={17} strokeWidth={2.4} aria-hidden="true" />
          </button>
          <button type="button" onClick={skip} className={secondary}>
            Skip
          </button>
        </div>
      </div>

      <p className="relative z-1 pb-8 text-center type-footnote text-white/35">anxhify.anxhora.shop</p>
    </div>
  );

  function skip() {
    if (left.current) return;
    left.current = true;
    dismissIntro();
    onDone();
  }
}
