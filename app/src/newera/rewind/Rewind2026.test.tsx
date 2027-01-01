// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@/data/music/types';
import { buildRewind2026, type Rewind2026Data } from './replay';

const recorded = vi.hoisted(() => ({ data: null as Rewind2026Data | null }));

vi.mock('./useRewind', () => ({
  useRewind2026: () => ({ data: recorded.data, loading: false }),
}));

import Rewind2026, { slideKeysFor } from './Rewind2026';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const track = (videoId: string, title: string, artist: string, durationSec: number | null = 210): Track => ({
  videoId,
  title,
  artists: [{ name: artist, id: null }],
  album: null,
  durationSec,
  explicit: false,
  thumbnail: null,
  index: null,
  plays: null,
});

const full: Rewind2026Data = buildRewind2026({
  recent: [
    track('aaaaaaaaaaa', 'Midnight City', 'M83'),
    track('bbbbbbbbbbb', 'Blinding Lights', 'The Weeknd'),
    track('ccccccccccc', 'Intro', 'The xx'),
    track('ddddddddddd', 'Electric Feel', 'MGMT'),
    track('eeeeeeeeeee', 'Sunset Lover', 'Petit Biscuit'),
  ],
  playCounts: { aaaaaaaaaaa: [Date.parse('2026-04-01T23:10:00'), 12], bbbbbbbbbbb: [Date.parse('2026-05-01T10:00:00'), 20] },
  shelfTitles: ['Chill Covers'],
});

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  recorded.data = full;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const button = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

describe('slideKeysFor', () => {
  it('lays out the whole story when there is plenty of 2026', () => {
    expect(slideKeysFor(full)).toEqual(['cover', 'time', 'songs', 'artists', 'moods', 'personality', 'card']);
  });

  it('drops the mood slide when the home feed had no moods to name', () => {
    const noMoods = buildRewind2026({ recent: [track('aaaaaaaaaaa', 'One', 'Someone')] });
    expect(slideKeysFor(noMoods)).toEqual(['cover', 'time', 'songs', 'artists', 'personality', 'card']);
  });

  it('is just the cover and an explanation when there is nothing yet', () => {
    expect(slideKeysFor(buildRewind2026({}))).toEqual(['cover', 'empty']);
  });
});

describe('Rewind2026', () => {
  it('opens as a labelled dialog on the cover', () => {
    act(() => root.render(<Rewind2026 onClose={() => {}} />));
    const dialog = document.querySelector('[data-newera-overlay="rewind"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.getAttribute('aria-label')).toBe('ANXHIFY Rewind 2026');
    expect(document.body.textContent).toContain('REWIND 2026');
  });

  it('steps through the story with its buttons and the arrow keys', () => {
    act(() => root.render(<Rewind2026 onClose={() => {}} />));
    act(() => button('Next slide')!.click());
    expect(document.body.textContent).toContain('TIME LISTENED');
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
    expect(document.body.textContent).toContain('YOUR TOP SONGS');
    expect(document.body.textContent).toContain('Blinding Lights');
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' })));
    expect(document.body.textContent).toContain('TIME LISTENED');
  });

  it('goes straight to a slide from its progress button, and every one has a label', () => {
    act(() => root.render(<Rewind2026 onClose={() => {}} />));
    expect(button('Slide 7: Your recap card')).not.toBeNull();
    act(() => button('Slide 7: Your recap card')!.click());
    expect(document.body.textContent).toContain('YOUR RECAP CARD');
    expect(document.body.textContent).toContain('Download card');
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    act(() => root.render(<Rewind2026 onClose={onClose} />));
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('offers the songs to the player, labelled with what they are', () => {
    act(() => root.render(<Rewind2026 onClose={() => {}} />));
    act(() => button('Next slide')!.click());
    act(() => button('Next slide')!.click());
    expect(button('Play Blinding Lights by The Weeknd')).not.toBeNull();
  });

  it('tells the truth when there is no history to tell', () => {
    recorded.data = buildRewind2026({});
    act(() => root.render(<Rewind2026 onClose={() => {}} />));
    act(() => button('Next slide')!.click());
    expect(document.body.textContent).toContain('Still unwritten');
    expect(document.body.textContent).toContain('isn’t enough of your 2026');
  });
});
