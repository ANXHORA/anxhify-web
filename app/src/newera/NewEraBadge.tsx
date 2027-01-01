import { Sparkles } from 'lucide-react';
import { useEffect } from 'react';
import { NEW_ERA_BADGE_NAME, refreshNewEraBadge, useNewEraBadge } from './badge';
import { useNewEra } from './state';

const chipBase =
  'inline-flex items-center gap-1.5 rounded-pill px-3 py-1 type-[700_10px/13px] tracking-[0.14em] text-white shadow-[0_10px_24px_rgb(139_92_246/0.35)]';
const chipPaint = { backgroundImage: 'linear-gradient(96deg, #8b5cf6, #6d28d9 45%, #0ea5e9)' } as const;

/**
 * The limited-edition NEW ERA 2027 badge as a chip. Renders nothing until the
 * account has unlocked it (badge.ts writes it into the ANXHORA sync document).
 */
export function NewEraBadgeChip({ className = '' }: { className?: string }) {
  const unlocked = useNewEraBadge((s) => s.unlocked);
  const at = useNewEraBadge((s) => s.at);
  useEffect(() => refreshNewEraBadge(), []);
  if (!unlocked) return null;
  return (
    <span
      className={`${chipBase} ${className}`}
      style={chipPaint}
      title={at ? `Unlocked ${new Date(at).toLocaleDateString()}` : undefined}
    >
      <Sparkles size={12} strokeWidth={2.4} aria-hidden="true" />
      NEW ERA 2027
    </span>
  );
}

/**
 * Settings › Account's row for the badge: what it is, whether this account has
 * it, and — while it does not — the way to the story that unlocks it.
 */
export function NewEraBadgeRow() {
  const unlocked = useNewEraBadge((s) => s.unlocked);
  const at = useNewEraBadge((s) => s.at);
  const openRewind = useNewEra((s) => s.openRewind);
  useEffect(() => refreshNewEraBadge(), []);
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-[15px] font-medium">{NEW_ERA_BADGE_NAME}</p>
        <p className="truncate text-[13px] opacity-60">
          {unlocked
            ? `Limited-edition badge${at ? ` · unlocked ${new Date(at).toLocaleDateString()}` : ' · unlocked'}`
            : 'Limited-edition badge · open Rewind 2026 to unlock it'}
        </p>
      </div>
      {unlocked ? (
        <span className={`${chipBase} shrink-0`} style={chipPaint}>
          <Sparkles size={12} strokeWidth={2.4} aria-hidden="true" />
          NEW ERA 2027
        </span>
      ) : (
        <button
          type="button"
          onClick={openRewind}
          className="shrink-0 rounded-full border border-white/15 px-4 py-1.5 text-[13px] font-medium hover:bg-white/10"
        >
          Open Rewind
        </button>
      )}
    </div>
  );
}
