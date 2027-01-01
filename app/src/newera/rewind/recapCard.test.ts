import { describe, expect, it } from 'vitest';
import type { Track } from '@/data/music/types';
import { recapFilename, recapText } from './recapCard';
import { buildRewind2026 } from './replay';

const track = (videoId: string, title: string, artist: string, durationSec: number | null): Track => ({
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

describe('the recap card’s words', () => {
  const rewind = buildRewind2026({
    recent: [track('aaaaaaaaaaa', 'Midnight City', 'M83', 240)],
    playCounts: { aaaaaaaaaaa: [Date.parse('2026-05-05T22:30:00'), 30] },
    shelfTitles: ['Chill Covers'],
  });

  it('leads with the year and the personality', () => {
    const text = recapText(rewind);
    expect(text.eyebrow).toBe('ANXHIFY REWIND 2026');
    expect(text.title).toBe(rewind.personality.title);
    expect(text.detail).toBe(rewind.personality.detail);
  });

  it('shows the time listened when it is known, the plays when it is not', () => {
    const timed = recapText(rewind);
    expect(timed.stat).toBe('2 hr'); // 30 × 240 s = 7200 s
    expect(timed.statLabel).toBe('LISTENED IN 2026');

    const untimed = recapText(buildRewind2026({ recent: [track('bbbbbbbbbbb', 'No Length', 'Someone', null)] }));
    expect(untimed.stat).toBe('1 plays');
    expect(untimed.statLabel).toBe('PLAYS IN 2026');
  });

  it('names the top song, the top artist and the moods', () => {
    const rows = recapText(rewind).rows;
    expect(rows[0]).toEqual({ label: 'Top song', value: 'Midnight City — M83' });
    expect(rows[1]).toEqual({ label: 'Top artist', value: 'M83' });
    expect(rows[2]).toEqual({ label: 'Your moods', value: 'Chill Covers' });
  });

  it('has a file name per year and signs the footer', () => {
    expect(recapFilename(rewind)).toBe('anxhify-rewind-2026.png');
    expect(recapText(rewind).footer).toContain('New Era 2027');
  });

  it('still describes a year with nothing in it', () => {
    const empty = recapText(buildRewind2026({}));
    expect(empty.rows).toEqual([]);
    expect(empty.stat).toBe('0 plays');
    expect(empty.title).toBe('The First Chapter');
  });
});
