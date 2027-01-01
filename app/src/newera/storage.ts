/**
 * What the New Era 2027 experience remembers on this device.
 *
 * Three small keys, all localStorage, all optional: nothing here is needed for
 * the player to work. The intro's key is the one that matters — it is written
 * the first time the intro is dismissed, so a returning visitor never sees it
 * again. The gift's pick and the special accent are the same idea on a smaller
 * scale: chosen once, then kept.
 */

export const NEW_ERA_YEAR = 2027;

export const NEW_ERA_KEYS = {
  /** The 2027 welcome was dismissed: '1' from then on. */
  intro: 'anxhify:newera2027',
  /** Which gift the mystery box holds. */
  gift: 'anxhify:newera2027:gift',
  /** The limited-edition accent the gift may unlock. */
  accent: 'anxhify:newera2027:accent',
} as const;

/** The one special theme the gift can hand out: electric violet + ice blue. */
export type NewEraAccent = 'aurora';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode, or storage full: the experience simply asks again */
  }
}

export function isIntroDismissed(): boolean {
  return read(NEW_ERA_KEYS.intro) === '1';
}

export function dismissIntro(): void {
  write(NEW_ERA_KEYS.intro, '1');
}

/**
 * The welcome is for the first visit from New Year 2027 on: not shown once it
 * has been dismissed, and not shown at all on a device whose clock is still in
 * 2026 (a build landing a little early must not spend the first visit).
 */
export function shouldShowIntro(now: Date = new Date()): boolean {
  return !isIntroDismissed() && now.getFullYear() >= NEW_ERA_YEAR;
}

export function readAccent(): NewEraAccent | null {
  return read(NEW_ERA_KEYS.accent) === 'aurora' ? 'aurora' : null;
}

export function saveAccent(accent: NewEraAccent | null): void {
  const root = document.documentElement;
  if (accent) {
    write(NEW_ERA_KEYS.accent, accent);
    root.dataset.anxhifyAccent = accent;
  } else {
    try {
      localStorage.removeItem(NEW_ERA_KEYS.accent);
    } catch {
      /* ignore */
    }
    delete root.dataset.anxhifyAccent;
  }
}

export function readGiftId(): string | null {
  return read(NEW_ERA_KEYS.gift);
}

export function saveGiftId(id: string): void {
  write(NEW_ERA_KEYS.gift, id);
}
