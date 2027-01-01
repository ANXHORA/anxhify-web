/**
 * The replay 2026 is read from — the app's own listening record, nothing new.
 *
 * ANXHIFY already keeps one document of what an account has listened to: the
 * ANXHORA sync document (`anxify_sync` in Supabase user_metadata, sections
 * `playCounts: { videoId: [lastPlayedMs, plays] }` and `history`, merged and
 * kept on the device by anxhora/sync.ts). Alongside it the player already
 * fetches, for Home and Library, the account's Recently Played and Liked Songs
 * (data/music/queries.ts) — the same tracks with titles, artists and lengths —
 * and the home feed carries YouTube Music's own mood and genre mixes.
 *
 * This module folds those three things together into one story: plays, time
 * listened, top songs, top artists, moods and a personality. It is pure, so
 * every rule below is tested, and it is defensive: any source may be empty, and
 * a thin history produces a thin — never broken — Rewind.
 */

import type { SyncDoc } from '@/anxhora/sync';
import type { MusicItem, Shelf, Track } from '@/data/music/types';

/** One song in the story: the track itself (to play it) and how often it was played. */
export interface RewindSong {
  track: Track;
  plays: number;
}

export interface RewindArtist {
  name: string;
  artwork: string | null;
  plays: number;
}

export interface RewindPersonality {
  title: string;
  detail: string;
}

export interface Rewind2026Data {
  year: number;
  /** Plays across everything counted. */
  plays: number;
  /** Listening time in minutes, when the songs' lengths were known (an estimate). */
  minutes: number | null;
  songCount: number;
  artistCount: number;
  topSongs: RewindSong[];
  topArtists: RewindArtist[];
  /** YouTube Music's moods and genres that met your year. */
  moods: string[];
  personality: RewindPersonality;
  /**
   * 'full' — enough for the whole story (five songs or more);
   * 'thin' — a few things to say; 'none' — nothing to tell yet.
   */
  depth: 'full' | 'thin' | 'none';
  /** Share of the year's plays after 22:00 or before 05:00, when timestamps exist. */
  nightShare: number | null;
  /** The small print: which of the account's records this came from. */
  sources: string[];
}

export interface ReplayInput {
  playCounts?: SyncDoc['playCounts'];
  history?: SyncDoc['history'];
  /** Recently Played, newest first (the account's YouTube Music history). */
  recent?: readonly Track[];
  /** Liked songs. */
  liked?: readonly Track[];
  /** Library artists. */
  artists?: readonly MusicItem[];
  /** The home feed's shelf titles — YouTube Music's mixes. */
  shelfTitles?: readonly string[];
}

const TOP_SONGS = 5;
const TOP_ARTISTS = 5;
const MAX_MOODS = 4;

/** A shelf is a mood or a genre, not a row of the app's own: these words give it away. */
const MOOD_WORDS = [
  'acoustic', 'ambient', 'bollywood', 'chill', 'classical', 'commute', 'country', 'dance', 'disco', 'edm', 'energy',
  'feel good', 'focus', 'funk', 'hip-hop', 'hiphop', 'house', 'hindi', 'indie', 'jazz', 'k-pop', 'kpop', 'latin',
  'lofi', 'lo-fi', 'love', 'metal', 'party', 'piano', 'pop', 'punjabi', 'rap', 'reggae', 'rnb', 'r&b', 'rock',
  'romance', 'romantic', 'sleep', 'soul', 'study', 'summer', 'throwback', 'workout', '90s', '80s', '2000s', '2010s',
];

const GENERIC_SHELF = /^(quick picks|mixed for|recently played|new releases|trending|for you|based on|more of|your|listen)/i;

const artistLine = (track: Track): string =>
  track.artists
    .map((artist) => artist.name)
    .filter(Boolean)
    .join(', ') || 'Unknown artist';

export const songArtist = artistLine;

function knownTracks(input: ReplayInput): Map<string, Track> {
  const byId = new Map<string, Track>();
  for (const track of input.liked ?? []) if (track.videoId && !byId.has(track.videoId)) byId.set(track.videoId, track);
  for (const track of input.recent ?? []) if (track.videoId) byId.set(track.videoId, track);
  return byId;
}

function countOf(playCounts: SyncDoc['playCounts'], videoId: string): number {
  const entry = playCounts?.[videoId];
  const plays = entry?.[1];
  return typeof plays === 'number' && plays > 0 ? Math.round(plays) : 0;
}

/** Every song the record can name, most played first (history order breaks ties). */
function songsFrom(input: ReplayInput, byId: Map<string, Track>): RewindSong[] {
  const seen = new Set<string>();
  const songs: RewindSong[] = [];
  const push = (track: Track) => {
    if (seen.has(track.videoId)) return;
    seen.add(track.videoId);
    // A track in the history was played at least once, even with no count recorded.
    songs.push({ track, plays: Math.max(1, countOf(input.playCounts, track.videoId)) });
  };
  for (const track of input.recent ?? []) push(track);
  for (const track of input.liked ?? []) push(track);
  for (const videoId of Object.keys(input.playCounts ?? {})) {
    const track = byId.get(videoId);
    if (track) push(track);
  }
  return songs.sort((a, b) => b.plays - a.plays);
}

function totalPlays(input: ReplayInput, songs: readonly RewindSong[]): number {
  let counted = 0;
  let any = false;
  for (const entry of Object.values(input.playCounts ?? {})) {
    const plays = entry?.[1];
    if (typeof plays === 'number' && plays > 0) {
      counted += Math.round(plays);
      any = true;
    }
  }
  if (any) return Math.max(counted, songs.length);
  return songs.reduce((sum, song) => sum + song.plays, 0);
}

/** Minutes from the songs whose lengths are known; null when none of them are. */
function listeningMinutes(songs: readonly RewindSong[]): number | null {
  let seconds = 0;
  let known = 0;
  for (const song of songs) {
    const length = song.track.durationSec;
    if (typeof length === 'number' && length > 0) {
      seconds += length * song.plays;
      known += 1;
    }
  }
  if (!known || seconds <= 0) return null;
  return Math.max(1, Math.round(seconds / 60));
}

function artistsFrom(songs: readonly RewindSong[], library: readonly MusicItem[]): RewindArtist[] {
  const tally = new Map<string, RewindArtist>();
  for (const song of songs) {
    for (const artist of song.track.artists) {
      const name = artist.name.trim();
      if (!name) continue;
      const existing = tally.get(name);
      if (existing) existing.plays += song.plays;
      else tally.set(name, { name, artwork: song.track.thumbnail, plays: song.plays });
    }
  }
  for (const artist of library) {
    const name = artist.title.trim();
    if (name && !tally.has(name)) tally.set(name, { name, artwork: artist.thumbnail, plays: 0 });
  }
  return [...tally.values()]
    .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name))
    .slice(0, TOP_ARTISTS);
}

function moodsFrom(shelfTitles: readonly string[] | undefined): string[] {
  const titles = (shelfTitles ?? []).map((title) => title.trim()).filter(Boolean);
  const found: string[] = [];
  for (const title of titles) {
    const lower = title.toLowerCase();
    const word = MOOD_WORDS.find((mood) => lower.includes(mood));
    if (!word) continue;
    const label = title.length <= 28 ? title : word.replace(/\b\w/g, (c) => c.toUpperCase());
    if (!found.some((existing) => existing.toLowerCase() === label.toLowerCase())) found.push(label);
    if (found.length >= MAX_MOODS) return found;
  }
  if (found.length) return found;
  // No named mood: the feed's own mix titles still say something.
  for (const title of titles) {
    if (GENERIC_SHELF.test(title)) continue;
    if (!found.includes(title)) found.push(title);
    if (found.length >= 2) break;
  }
  return found;
}

function nightShareFrom(playCounts: SyncDoc['playCounts']): number | null {
  const stamps = Object.values(playCounts ?? {})
    .map((entry) => entry?.[0])
    .filter((stamp): stamp is number => typeof stamp === 'number' && stamp > 0);
  if (stamps.length < 3) return null;
  const night = stamps.filter((stamp) => {
    const hour = new Date(stamp).getHours();
    return hour >= 22 || hour < 5;
  }).length;
  return night / stamps.length;
}

interface PersonalityInput {
  plays: number;
  minutes: number | null;
  artistCount: number;
  nightShare: number | null;
  topSongs: readonly RewindSong[];
  topArtists: readonly RewindArtist[];
}

function personalityFor({ plays, artistCount, nightShare, topSongs, topArtists }: PersonalityInput): RewindPersonality {
  const top = topArtists[0];
  const topArtistPlays = top?.plays ?? 0;
  const artistShare = plays > 0 ? topArtistPlays / plays : 0;

  if (nightShare !== null && nightShare >= 0.35) {
    return {
      title: 'The Midnight Romantic',
      detail: 'Most of your listening happened after dark — headphones on, lights off, the city quiet.',
    };
  }
  if (top && artistShare >= 0.3 && topArtistPlays >= 5) {
    return {
      title: 'The Devoted',
      detail: `${top.name} was yours more than anyone else this year — and you never tired of it.`,
    };
  }
  if (artistCount >= 10) {
    return {
      title: 'The Genre Nomad',
      detail: `${artistCount} artists, barely a repeat: you went looking for something new and found it.`,
    };
  }
  if (plays >= 300) {
    return {
      title: 'The Heavy Rotation',
      detail: `${formatNumber(plays)} plays and counting. Music wasn't the soundtrack — it was the plan.`,
    };
  }
  if (topSongs.length >= 5) {
    return {
      title: 'The Open Ear',
      detail: 'A little of everything, chosen by you: a year of listening, quietly curated.',
    };
  }
  return {
    title: 'The First Chapter',
    detail: 'Your 2026 story is still short. Play on, and next year writes itself.',
  };
}

/** Folds the replay record into one Rewind 2026. Never throws; an empty record gives `depth: 'none'`. */
export function buildRewind2026(input: ReplayInput): Rewind2026Data {
  const byId = knownTracks(input);
  const songs = songsFrom(input, byId);
  const plays = totalPlays(input, songs);
  const minutes = listeningMinutes(songs);
  const topSongs = songs.slice(0, TOP_SONGS);
  const topArtists = artistsFrom(topSongs, input.artists ?? []);
  const moods = moodsFrom(input.shelfTitles);
  const nightShare = nightShareFrom(input.playCounts);
  const artistNames = new Set(songs.flatMap((song) => song.track.artists.map((artist) => artist.name.trim())).filter(Boolean));
  const artistCount = Math.max(artistNames.size, topArtists.filter((artist) => artist.plays > 0).length);
  const depth: Rewind2026Data['depth'] = songs.length >= 5 ? 'full' : songs.length > 0 ? 'thin' : 'none';

  const sources: string[] = [];
  if (Object.keys(input.playCounts ?? {}).length) sources.push('ANXHIFY play counts');
  if ((input.recent ?? []).length) sources.push('YouTube Music history');
  if ((input.liked ?? []).length) sources.push('Liked Songs');

  return {
    year: 2026,
    plays,
    minutes: songs.length ? minutes : null,
    songCount: songs.length,
    artistCount,
    topSongs,
    topArtists,
    moods,
    personality: personalityFor({ plays, minutes, artistCount, nightShare, topSongs, topArtists }),
    depth,
    nightShare,
    sources,
  };
}

/**
 * "Your 2027 Anthem": the most played of the songs in the account's history,
 * or the one played most recently when no play counts are held. Null when the
 * history is empty, so the home section can simply stay out of the way.
 */
export function anthemTrack(recent: readonly Track[], playCounts: SyncDoc['playCounts']): Track | null {
  let best: Track | undefined;
  let bestPlays = 0;
  for (const track of recent) {
    if (!track.videoId) continue;
    const plays = countOf(playCounts, track.videoId);
    if (!best || plays > bestPlays) {
      best = track;
      bestPlays = plays;
    }
  }
  return best ?? null;
}

/** The top songs as playable queue tracks (for the rows, the gift and the recap). */
export function rewindTracks(rewind: Rewind2026Data): Track[] {
  return rewind.topSongs.map((song) => song.track);
}

/** The home feed's shelf titles, for the moods. */
export function shelfTitlesOf(pages: readonly { data: Shelf[] }[] | undefined): string[] {
  return (pages ?? []).flatMap((page) => page.data.map((shelf) => shelf.title));
}

/** 12,480 → "12,480". */
export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

/** 42,180 → "42,180 minutes" · 190 → "3 hours 10 minutes" as a short label. */
export function formatListeningTime(minutes: number | null): string | null {
  if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) return null;
  if (minutes < 60) return `${formatNumber(minutes)} minute${Math.round(minutes) === 1 ? '' : 's'}`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest ? `${formatNumber(hours)} hr ${rest} min` : `${formatNumber(hours)} hr`;
}
