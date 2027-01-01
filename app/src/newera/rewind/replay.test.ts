import { describe, expect, it } from 'vitest';
import type { MusicItem, Track } from '@/data/music/types';
import { anthemTrack, buildRewind2026, formatListeningTime, formatNumber, rewindTracks, shelfTitlesOf } from './replay';

const track = (videoId: string, title: string, artist: string, durationSec: number | null = 200, thumbnail: string | null = null): Track => ({
  videoId,
  title,
  artists: [{ name: artist, id: null }],
  album: null,
  durationSec,
  explicit: false,
  thumbnail,
  index: null,
  plays: null,
});

const recent: Track[] = [
  track('aaaaaaaaaaa', 'Midnight City', 'M83', 243),
  track('bbbbbbbbbbb', 'Blinding Lights', 'The Weeknd', 200),
  track('ccccccccccc', 'Intro', 'The xx', 128),
  // No length known: the listening-time estimate must not invent one.
  track('eeeeeeeeeee', 'Sunset Lover', 'Petit Biscuit', null),
];
const liked: Track[] = [track('ddddddddddd', 'Electric Feel', 'MGMT', 230)];
/** [lastPlayedMs, plays] */
const playCounts: Record<string, [number, number]> = {
  bbbbbbbbbbb: [Date.parse('2026-06-01T23:30:00'), 40],
  aaaaaaaaaaa: [Date.parse('2026-03-01T02:00:00'), 12],
  ccccccccccc: [Date.parse('2026-08-01T14:00:00'), 4],
  ddddddddddd: [Date.parse('2026-09-01T23:50:00'), 9],
};
const artists: MusicItem[] = [
  {
    kind: 'artist',
    id: 'UC1',
    title: 'The Weeknd',
    subtitle: '',
    artists: [],
    album: null,
    thumbnail: 'https://example.test/w.jpg',
    wide: false,
    durationSec: null,
    explicit: false,
  },
];

describe('buildRewind2026', () => {
  const rewind = buildRewind2026({
    playCounts,
    recent,
    liked,
    artists,
    shelfTitles: ['Chill Covers', 'Quick picks', 'Pop Hits 2026', 'Mixed for you'],
  });

  it('counts every play in the replay document', () => {
    expect(rewind.plays).toBe(65);
    expect(rewind.songCount).toBe(5);
  });

  it('puts the most played songs first, and keeps them playable', () => {
    expect(rewind.topSongs.map((song) => song.track.title)).toEqual([
      'Blinding Lights',
      'Midnight City',
      'Electric Feel',
      'Intro',
      'Sunset Lover',
    ]);
    expect(rewind.topSongs[0]?.plays).toBe(40);
    expect(rewindTracks(rewind)).toHaveLength(5);
  });

  it('estimates listening time from the songs it knows the length of', () => {
    // 40*200 + 12*243 + 4*128 + 9*230 = 8000 + 2916 + 512 + 2070 = 13498s → 225 min
    expect(rewind.minutes).toBe(225);
    expect(formatListeningTime(rewind.minutes)).toBe('3 hr 45 min');
  });

  it('tallies artists by plays and names the moods from the home feed', () => {
    expect(rewind.topArtists[0]).toMatchObject({ name: 'The Weeknd', plays: 40 });
    expect(rewind.topArtists.map((artist) => artist.name)).toContain('M83');
    expect(rewind.moods).toEqual(['Chill Covers', 'Pop Hits 2026']);
  });

  it('reads the late nights out of the play timestamps', () => {
    // 22:00–05:00: bbbbbbbbbbb (23:30), aaaaaaaaaaa (02:00), ddddddddddd (23:50) of four → 0.75
    expect(rewind.nightShare).toBe(0.75);
    expect(rewind.personality.title).toBe('The Midnight Romantic');
  });

  it('is a full story with five songs or more, and says which records it came from', () => {
    expect(rewind.depth).toBe('full');
    expect(rewind.sources).toEqual(['ANXHIFY play counts', 'YouTube Music history', 'Liked Songs']);
  });

  it('is thin, not broken, with only a song or two', () => {
    const thin = buildRewind2026({ recent: [track('zzzzzzzzzzz', 'One Song', 'Someone', null)], playCounts: {} });
    expect(thin.depth).toBe('thin');
    expect(thin.songCount).toBe(1);
    expect(thin.plays).toBe(1);
    expect(thin.minutes).toBeNull();
    expect(thin.topSongs[0]?.track.videoId).toBe('zzzzzzzzzzz');
    expect(thin.personality.title).toBe('The First Chapter');
  });

  it('says so when there is nothing at all', () => {
    const empty = buildRewind2026({});
    expect(empty.depth).toBe('none');
    expect(empty.plays).toBe(0);
    expect(empty.topSongs).toEqual([]);
    expect(empty.sources).toEqual([]);
    expect(empty.minutes).toBeNull();
    expect(empty.nightShare).toBeNull();
  });

  it('keeps the play counts when the songs themselves are unknown', () => {
    const unnamed = buildRewind2026({ playCounts: { qqqqqqqqqqq: [1, 7] } });
    expect(unnamed.plays).toBe(7);
    expect(unnamed.depth).toBe('none');
  });
});

describe('the helpers around it', () => {
  it('picks the most played song of the history as the anthem', () => {
    const anthem = anthemTrack(recent, playCounts);
    expect(anthem?.title).toBe('Blinding Lights');
  });

  it('falls back to the most recent song without play counts', () => {
    expect(anthemTrack(recent, {})?.title).toBe('Midnight City');
    expect(anthemTrack([], {})).toBeNull();
  });

  it('flattens the home feed’s shelf titles', () => {
    expect(
      shelfTitlesOf([
        { data: [{ title: 'A', strapline: null, layout: 'square', items: [], seeAll: null }] },
        { data: [{ title: 'B', strapline: null, layout: 'square', items: [], seeAll: null }] },
      ]),
    ).toEqual(['A', 'B']);
    expect(shelfTitlesOf(undefined)).toEqual([]);
  });

  it('formats numbers and times the way the story shows them', () => {
    expect(formatNumber(12480)).toBe('12,480');
    expect(formatListeningTime(null)).toBeNull();
    expect(formatListeningTime(0)).toBeNull();
    expect(formatListeningTime(1)).toBe('1 minute');
    expect(formatListeningTime(42)).toBe('42 minutes');
    expect(formatListeningTime(120)).toBe('2 hr');
  });
});
