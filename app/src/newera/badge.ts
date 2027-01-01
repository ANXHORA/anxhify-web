// The limited-edition NEW ERA 2027 badge.
//
// There is no new database and no new table: the badge is one entry in the
// account's existing ANXHORA sync document (Supabase user_metadata.anxhify_sync,
// section `badges`), the same document Settings › Account and the Android app
// exchange through anxhora/sync.ts. Signed out, the entry is written to the
// device's copy of that document, and the next sync carries it up; signed in,
// the claim reads the account's copy first, so a device that already holds the
// badge can never unlock a second one.

import { create } from 'zustand';
import { getAnxhoraSession } from '@/anxhora/session';
import {
  localBadgeTime,
  mergeDocs,
  pullAnxhoraDoc,
  readLocalDoc,
  recordLocalBadge,
  syncAnxhora,
  writeLocalDoc,
} from '@/anxhora/sync';

/** The document's id for the badge, and the name the player shows. */
export const NEW_ERA_BADGE_ID = 'newera2027';
export const NEW_ERA_BADGE_NAME = 'New Era 2027';

interface NewEraBadgeState {
  unlocked: boolean;
  /** When it was unlocked, in ms, or null. */
  at: number | null;
  /** The last claim reached the account (ANXHORA ID) — false when it is device-only. */
  synced: boolean;
}

const initial = (): Pick<NewEraBadgeState, 'unlocked' | 'at'> => {
  const at = localBadgeTime(NEW_ERA_BADGE_ID);
  return { unlocked: at !== null, at };
};

export const useNewEraBadge = create<NewEraBadgeState>()(() => ({ ...initial(), synced: false }));

/** Re-reads the badge from the document (after a sync, or on mount). */
export function refreshNewEraBadge(): void {
  const next = initial();
  useNewEraBadge.setState((s) => (s.unlocked === next.unlocked && s.at === next.at ? s : { ...s, ...next }));
}

/**
 * Unlocks the badge, once. The sync document is the source of truth: a second
 * claim — here, or after a pull of the account's copy — finds the entry and
 * changes nothing instead of stamping it again.
 */
export async function claimNewEraBadge(): Promise<'unlocked' | 'already'> {
  const session = getAnxhoraSession();
  if (session) {
    const remote = await pullAnxhoraDoc(session);
    if (remote?.badges?.[NEW_ERA_BADGE_ID]) {
      writeLocalDoc(mergeDocs(readLocalDoc(), remote));
      refreshNewEraBadge();
      return 'already';
    }
  }
  if (!recordLocalBadge(NEW_ERA_BADGE_ID)) {
    refreshNewEraBadge();
    return 'already';
  }
  refreshNewEraBadge();
  if (session) {
    const result = await syncAnxhora(session);
    useNewEraBadge.setState({ synced: result.ok });
  }
  return 'unlocked';
}
