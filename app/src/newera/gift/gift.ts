/**
 * What is inside the mystery gift. Two gifts, both built from what the player
 * already has — no new catalogue, no new service:
 *
 *  - the aurora accent, a limited-edition theme (one token override, applied
 *    with `data-anxhify-accent` and remembered);
 *  - the 2026 Time Capsule, the account's most-played songs of the year, played
 *    through the normal player (the same tracks Rewind 2026 shows).
 *
 * The pick is made the first time the box is opened and remembered, so the
 * gift never changes under the user's feet; a capsule without any tracks to
 * put in it falls back to the theme.
 */

import { readGiftId, saveGiftId } from '@/newera/storage';

export type GiftKind = 'theme' | 'mix';

export interface Gift {
  id: string;
  kind: GiftKind;
  title: string;
  blurb: string;
  /** The reveal's action button. */
  action: string;
}

export const GIFT_AURORA: Gift = {
  id: 'aurora',
  kind: 'theme',
  title: 'Aurora Accent',
  blurb: 'A limited-edition theme for 2027: electric violet and ice-blue light across ANXHIFY, from the player to the buttons.',
  action: 'Apply Aurora',
};

export const GIFT_TIMECAPSULE: Gift = {
  id: 'timecapsule',
  kind: 'mix',
  title: 'Your 2026 Time Capsule',
  blurb: 'The songs you had on repeat all year, in one run. It plays through your player, like any other mix.',
  action: 'Play the capsule',
};

export const GIFTS: readonly Gift[] = [GIFT_AURORA, GIFT_TIMECAPSULE];

/**
 * The gift this box holds: the one remembered, else one picked now (an even
 * coin toss between the two, when there is a capsule to give at all).
 */
export function pickGift(stored: string | null, hasMix: boolean, random: () => number = Math.random): Gift {
  const known = GIFTS.find((gift) => gift.id === stored);
  if (known) return known.kind === 'mix' && !hasMix ? GIFT_AURORA : known;
  return hasMix && random() >= 0.5 ? GIFT_TIMECAPSULE : GIFT_AURORA;
}

/** The gift this device has already been given, if it has been opened before. */
export function storedGift(hasMix: boolean): Gift | null {
  const id = readGiftId();
  if (!id) return null;
  return pickGift(id, hasMix);
}

export function rememberGift(gift: Gift): void {
  saveGiftId(gift.id);
}
