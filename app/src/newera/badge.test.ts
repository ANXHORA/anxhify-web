// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { localBadgeTime, mergeDocs, readLocalDoc, recordLocalBadge } from '@/anxhora/sync';
import { claimNewEraBadge, NEW_ERA_BADGE_ID, refreshNewEraBadge, useNewEraBadge } from './badge';

beforeEach(() => {
  localStorage.clear();
  refreshNewEraBadge();
});

describe('the New Era 2027 badge', () => {
  it('is not held before it is unlocked', () => {
    expect(localBadgeTime(NEW_ERA_BADGE_ID)).toBeNull();
    expect(useNewEraBadge.getState().unlocked).toBe(false);
  });

  it('unlocks once, in the existing ANXHORA sync document', async () => {
    expect(await claimNewEraBadge()).toBe('unlocked');
    const stamp = readLocalDoc().badges?.[NEW_ERA_BADGE_ID];
    expect(typeof stamp).toBe('number');
    expect(localBadgeTime(NEW_ERA_BADGE_ID)).toBe(stamp);
    expect(useNewEraBadge.getState().unlocked).toBe(true);
  });

  it('never unlocks a second time, and never re-stamps it', async () => {
    await claimNewEraBadge();
    const first = readLocalDoc().badges?.[NEW_ERA_BADGE_ID] ?? 0;
    expect(await claimNewEraBadge()).toBe('already');
    expect(await claimNewEraBadge()).toBe('already');
    expect(readLocalDoc().badges?.[NEW_ERA_BADGE_ID]).toBe(first);
    expect(recordLocalBadge(NEW_ERA_BADGE_ID)).toBe(false);
  });

  it('keeps the badge when the document is merged with the account copy', () => {
    recordLocalBadge(NEW_ERA_BADGE_ID);
    const local = readLocalDoc();
    const merged = mergeDocs(local, { v: 2, updatedAt: 0, prefs: { volume: { t: 5, f: 0.4 } } });
    expect(merged.badges?.[NEW_ERA_BADGE_ID]).toBe(local.badges?.[NEW_ERA_BADGE_ID]);
    expect(merged.prefs?.volume?.f).toBe(0.4);
  });

  it('reads the stamp the account copy already holds', () => {
    const remote = mergeDocs({ v: 2, updatedAt: 0 }, { v: 2, updatedAt: 10, badges: { [NEW_ERA_BADGE_ID]: 1234 } });
    expect(remote.badges?.[NEW_ERA_BADGE_ID]).toBe(1234);
  });
});
