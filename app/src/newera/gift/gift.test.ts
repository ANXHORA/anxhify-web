// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { GIFT_AURORA, GIFT_TIMECAPSULE, pickGift, rememberGift, storedGift } from './gift';

beforeEach(() => localStorage.clear());

describe('the mystery gift', () => {
  it('gives the aurora accent when there is no capsule to give', () => {
    expect(pickGift(null, false, () => 0.99)).toBe(GIFT_AURORA);
  });

  it('tosses a coin between the two when a capsule is possible', () => {
    expect(pickGift(null, true, () => 0.9)).toBe(GIFT_TIMECAPSULE);
    expect(pickGift(null, true, () => 0.1)).toBe(GIFT_AURORA);
  });

  it('keeps the gift it already gave', () => {
    expect(pickGift('timecapsule', true, () => 0.1)).toBe(GIFT_TIMECAPSULE);
    expect(pickGift('aurora', true, () => 0.9)).toBe(GIFT_AURORA);
  });

  it('falls back to the accent when a remembered capsule has nothing in it', () => {
    expect(pickGift('timecapsule', false, () => 0.9)).toBe(GIFT_AURORA);
  });

  it('remembers the gift it handed out', () => {
    expect(storedGift(true)).toBeNull();
    rememberGift(GIFT_AURORA);
    expect(storedGift(true)).toBe(GIFT_AURORA);
    expect(storedGift(false)).toBe(GIFT_AURORA);
  });

  it('offers both a theme and a mix', () => {
    expect(GIFT_AURORA.kind).toBe('theme');
    expect(GIFT_TIMECAPSULE.kind).toBe('mix');
    expect(GIFT_AURORA.action).not.toBe(GIFT_TIMECAPSULE.action);
  });
});
