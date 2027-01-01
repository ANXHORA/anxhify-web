// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  dismissIntro,
  isIntroDismissed,
  NEW_ERA_KEYS,
  readAccent,
  readGiftId,
  saveAccent,
  saveGiftId,
  shouldShowIntro,
} from './storage';

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.anxhifyAccent;
});

describe('the 2027 welcome', () => {
  it('shows on a first visit in 2027', () => {
    expect(shouldShowIntro(new Date('2027-01-01T00:05:00'))).toBe(true);
  });

  it('never shows again once dismissed', () => {
    expect(isIntroDismissed()).toBe(false);
    dismissIntro();
    expect(localStorage.getItem(NEW_ERA_KEYS.intro)).toBe('1');
    expect(isIntroDismissed()).toBe(true);
    expect(shouldShowIntro(new Date('2027-01-02T12:00:00'))).toBe(false);
    expect(shouldShowIntro(new Date('2027-12-31T23:59:00'))).toBe(false);
  });

  it('does not spend the first visit on a clock that is still in 2026', () => {
    expect(shouldShowIntro(new Date('2026-12-31T23:59:00'))).toBe(false);
    expect(isIntroDismissed()).toBe(false);
  });
});

describe('the remembered gift and accent', () => {
  it('remembers the gift id', () => {
    expect(readGiftId()).toBeNull();
    saveGiftId('aurora');
    expect(readGiftId()).toBe('aurora');
  });

  it('applies the aurora accent to the document and takes it back off', () => {
    expect(readAccent()).toBeNull();
    saveAccent('aurora');
    expect(readAccent()).toBe('aurora');
    expect(document.documentElement.dataset.anxhifyAccent).toBe('aurora');
    expect(localStorage.getItem(NEW_ERA_KEYS.accent)).toBe('aurora');
    saveAccent(null);
    expect(readAccent()).toBeNull();
    expect(document.documentElement.dataset.anxhifyAccent).toBeUndefined();
    expect(localStorage.getItem(NEW_ERA_KEYS.accent)).toBeNull();
  });
});
