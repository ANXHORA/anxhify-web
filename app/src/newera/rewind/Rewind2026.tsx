import { Check, ChevronLeft, ChevronRight, Download, Play, Share2, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Artwork } from '@/components/music/Artwork';
import { playList } from '@/components/music/play';
import { claimNewEraBadge, NEW_ERA_BADGE_NAME, useNewEraBadge } from '@/newera/badge';
import { useFocusTrap } from '@/newera/useFocusTrap';
import { useReducedMotion } from '@/newera/useReducedMotion';
import { toast } from '@/state/toast';
import { downloadRecapCard, shareRecapCard } from './recapCard';
import { formatListeningTime, formatNumber, rewindTracks, songArtist, type Rewind2026Data } from './replay';
import { useRewind2026 } from './useRewind';

/** The story's slides. Which ones appear depends on how much of 2026 there is to tell. */
export type SlideKey = 'cover' | 'time' | 'songs' | 'artists' | 'moods' | 'personality' | 'card' | 'empty';

export const SLIDE_TITLES: Record<SlideKey, string> = {
  cover: 'Rewind 2026',
  time: 'Time listened',
  songs: 'Top songs',
  artists: 'Top artists',
  moods: 'Your moods',
  personality: 'Music personality',
  card: 'Your recap card',
  empty: 'Still unwritten',
};

/** The slides this account's 2026 can fill. Never empty: the cover and the recap card always exist. */
export function slideKeysFor(data: Rewind2026Data): SlideKey[] {
  if (data.depth === 'none') return ['cover', 'empty'];
  const keys: SlideKey[] = ['cover', 'time', 'songs'];
  if (data.topArtists.length) keys.push('artists');
  if (data.moods.length) keys.push('moods');
  keys.push('personality', 'card');
  return keys;
}

const navButton =
  'ne-focusable grid size-11 place-items-center rounded-full border border-white/12 bg-white/6 text-white transition-[transform,background-color] duration-200 hover:bg-white/14 active:scale-95 disabled:opacity-30 disabled:hover:bg-white/6';
const pillButton =
  'ne-focusable inline-flex items-center justify-center gap-2 rounded-pill px-5 py-3 type-callout-emphasized transition-[transform,filter] duration-200 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 motion-reduce:transition-none';

/**
 * ANXHIFY REWIND 2026: a full-screen, interactive story read from the account's
 * own listening record (see replay.ts — the built-in replay document plus the
 * library the player already fetches). Nothing here stops or restarts the
 * player: a song playing underneath keeps playing, add the story never pauses
 * it. Tapping a song in the story starts it through the normal player.
 *
 * Keys: ← / → step, Escape closes. On a phone, swipe. Every control is a
 * button with a label, and the whole story is inside one dialog.
 */
export default function Rewind2026({ onClose }: { onClose: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { data } = useRewind2026();
  const reduced = useReducedMotion();
  const badge = useNewEraBadge((s) => s.unlocked);
  const keys = useMemo(() => slideKeysFor(data), [data]);
  const [index, setIndex] = useState(0);
  const [backwards, setBackwards] = useState(false);
  const [busy, setBusy] = useState<'share' | 'download' | 'badge' | null>(null);
  const swipeFrom = useRef<number | null>(null);

  const current = Math.min(index, keys.length - 1);
  const slide = keys[current] ?? 'cover';
  const isLast = current >= keys.length - 1;
  const tracks = useMemo(() => rewindTracks(data), [data]);

  useFocusTrap(rootRef, true);

  const go = useCallback(
    (delta: number) => {
      const next = Math.min(keys.length - 1, Math.max(0, current + delta));
      if (next === current) return;
      setBackwards(delta < 0);
      setIndex(next);
    },
    [current, keys.length],
  );
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        goRef.current(1);
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        goRef.current(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const claimBadge = useCallback(async () => {
    setBusy('badge');
    const result = await claimNewEraBadge();
    setBusy(null);
    toast(result === 'unlocked' ? `${NEW_ERA_BADGE_NAME} badge unlocked` : `${NEW_ERA_BADGE_NAME} is already on your profile`);
  }, []);

  const download = useCallback(async () => {
    setBusy('download');
    const saved = await downloadRecapCard(data);
    setBusy(null);
    toast(saved ? 'Recap card saved' : 'Couldn’t draw the recap card here');
  }, [data]);

  const share = useCallback(async () => {
    setBusy('share');
    const outcome = await shareRecapCard(data);
    setBusy(null);
    if (outcome === 'downloaded') toast('Recap card saved — share it anywhere');
    else if (outcome === 'failed') toast('Couldn’t share the recap card here');
    else if (outcome === 'shared') toast('Shared');
  }, [data]);

  const animation = reduced ? '' : backwards ? 'ne-slide-back' : 'ne-slide';
  const animationKey = `${slide}-${current}`;

  return (
    <div
      ref={rootRef}
      className="ne-stage"
      role="dialog"
      aria-modal="true"
      aria-label="ANXHIFY Rewind 2026"
      data-newera-overlay="rewind"
      onPointerDown={(e) => {
        swipeFrom.current = e.pointerType === 'mouse' ? null : e.clientX;
      }}
      onPointerUp={(e) => {
        const from = swipeFrom.current;
        swipeFrom.current = null;
        if (from === null) return;
        const dx = e.clientX - from;
        if (Math.abs(dx) > 56) goRef.current(dx < 0 ? 1 : -1);
      }}
    >
      <div className="ne-aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <header className="relative z-2 flex items-center gap-3 px-5 pt-5 sm:px-8">
        <p className="ne-aurora-text type-[700_11px/14px] tracking-[0.34em]">ANXHIFY REWIND</p>
        <div className="ms-auto flex items-center gap-2">
          {keys.map((key, i) => (
            <button
              key={key}
              type="button"
              aria-label={`Slide ${i + 1}: ${SLIDE_TITLES[key]}`}
              aria-current={i === current ? 'true' : undefined}
              onClick={() => {
                setBackwards(i < current);
                setIndex(i);
              }}
              className="ne-focusable h-1.5 w-6 rounded-pill bg-white/20 transition-colors duration-300 data-[on=true]:bg-white sm:w-9"
              data-on={i <= current}
            />
          ))}
          <button type="button" onClick={onClose} className={`${navButton} ms-2 size-9`} aria-label="Close Rewind 2026">
            <X size={17} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        key={animationKey}
        className={`${animation} relative z-1 flex min-h-0 flex-1 flex-col items-center justify-center px-5 py-6 text-center sm:px-10`}
        aria-live="polite"
      >
        {slide === 'cover' && (
          <>
            <p className="type-[600_11px/14px] tracking-[0.4em] text-white/50">TWENTY TWENTY-SIX</p>
            <h2 className="ne-shine mt-3" style={{ fontSize: 'clamp(42px, 9vw, 86px)', fontWeight: 800, lineHeight: 1, letterSpacing: '-0.02em' }}>
              REWIND 2026
            </h2>
            <p className="mt-5 max-w-[38ch] type-body-reduced text-white/58">
              A year of your listening, read back from your own record — every play, every artist, every late night.
            </p>
            {data.depth === 'thin' && (
              <p className="mt-3 max-w-[38ch] type-footnote text-white/40">
                Only {data.songCount} song{data.songCount === 1 ? '' : 's'} to go on so far — the story is short, and honest about it.
              </p>
            )}
            <button type="button" onClick={() => go(1)} className={`${pillButton} mt-8 text-white`} style={{ backgroundImage: 'linear-gradient(96deg, #8b5cf6, #6d28d9 42%, #0ea5e9)' }}>
              Start the story
              <ChevronRight size={16} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </>
        )}

        {slide === 'time' && <TimeSlide data={data} />}

        {slide === 'songs' && (
          <>
            <SlideHeading eyebrow="YOUR TOP SONGS" title="On repeat" />
            <ul className="mt-6 flex w-full max-w-[520px] flex-col gap-1.5">
              {data.topSongs.map((song, i) => (
                <li key={song.track.videoId}>
                  <button
                    type="button"
                    onClick={() => playList(tracks, i, { source: { title: 'Rewind 2026', type: 'other' } })}
                    className="ne-focusable group flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors duration-200 hover:bg-white/8"
                    aria-label={`Play ${song.track.title} by ${songArtist(song.track)}`}
                  >
                    <span className="w-4 shrink-0 text-right type-callout-emphasized text-white/40">{i + 1}</span>
                    <span className="block size-11 shrink-0">
                      <Artwork src={song.track.thumbnail} displayWidth={44} radius="8px" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate type-body-emphasized text-white">{song.track.title}</span>
                      <span className="block truncate type-footnote text-white/50">{songArtist(song.track)}</span>
                    </span>
                    <span className="hidden shrink-0 items-center gap-1 type-footnote text-white/40 sm:flex">
                      <Play size={12} strokeWidth={2.4} aria-hidden="true" />
                      {formatNumber(song.plays)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-4 type-footnote text-white/35">Tap a song to play it — through the player, as always.</p>
          </>
        )}

        {slide === 'artists' && (
          <>
            <SlideHeading eyebrow="YOUR TOP ARTISTS" title="The ones who scored it" />
            <ul className="mt-6 flex w-full max-w-[480px] flex-col gap-2.5">
              {data.topArtists.map((artist, i) => (
                <li key={artist.name} className="flex items-center gap-3 rounded-2xl bg-white/5 px-3 py-2.5 text-left">
                  <span className="w-4 shrink-0 text-right type-callout-emphasized text-white/40">{i + 1}</span>
                  <span className="block size-11 shrink-0">
                    <Artwork src={artist.artwork} displayWidth={44} radius="999px" />
                  </span>
                  <span className="min-w-0 flex-1 truncate type-title-3-emphasized text-white">{artist.name}</span>
                  {artist.plays > 0 && <span className="shrink-0 type-footnote text-white/40">{formatNumber(artist.plays)} plays</span>}
                </li>
              ))}
            </ul>
          </>
        )}

        {slide === 'moods' && (
          <>
            <SlideHeading eyebrow="YOUR MOODS" title="The colours of the year" />
            <ul className="mt-7 flex max-w-[520px] flex-wrap justify-center gap-2.5">
              {data.moods.map((mood, i) => (
                <li
                  key={mood}
                  className="ne-rise rounded-pill border border-white/12 bg-white/8 px-4 py-2 type-callout-emphasized text-white/90"
                  style={{ '--ne-delay': `${i * 90}ms` } as CSSProperties}
                >
                  {mood}
                </li>
              ))}
            </ul>
            <p className="mt-6 max-w-[36ch] type-footnote text-white/40">From the mixes your home feed put in front of you this year.</p>
          </>
        )}

        {slide === 'personality' && (
          <>
            <SlideHeading eyebrow="YOUR MUSIC PERSONALITY" title={data.personality.title} />
            <p className="mt-5 max-w-[40ch] type-body-reduced text-white/58">{data.personality.detail}</p>
            {data.nightShare !== null && (
              <p className="mt-4 type-footnote text-white/40">
                {Math.round(data.nightShare * 100)}% of your plays happened between 10pm and 5am.
              </p>
            )}
          </>
        )}

        {slide === 'card' && (
          <>
            <SlideHeading eyebrow="YOUR RECAP CARD" title="Take 2026 with you" />
            <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-2.5">
              <button type="button" onClick={() => void download()} disabled={busy !== null} className={`${pillButton} text-white`} style={{ backgroundImage: 'linear-gradient(96deg, #8b5cf6, #6d28d9 42%, #0ea5e9)' }}>
                <Download size={16} strokeWidth={2.4} aria-hidden="true" />
                {busy === 'download' ? 'Drawing…' : 'Download card'}
              </button>
              <button type="button" onClick={() => void share()} disabled={busy !== null} className={`${pillButton} border border-white/14 bg-white/8 text-white`}>
                <Share2 size={16} strokeWidth={2.4} aria-hidden="true" />
                {busy === 'share' ? 'Preparing…' : 'Share'}
              </button>
              {badge ? (
                <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/14 bg-white/8 px-4 py-2.5 type-callout-emphasized text-white/80">
                  <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                  {NEW_ERA_BADGE_NAME} on your profile
                </span>
              ) : (
                <button type="button" onClick={() => void claimBadge()} disabled={busy !== null} className={`${pillButton} border border-white/14 bg-white/8 text-white`}>
                  <Sparkles size={16} strokeWidth={2.2} aria-hidden="true" />
                  {busy === 'badge' ? 'Unlocking…' : `Claim the ${NEW_ERA_BADGE_NAME} badge`}
                </button>
              )}
            </div>
            <p className="mt-5 max-w-[42ch] type-footnote text-white/40">
              {data.sources.length ? `Read from: ${data.sources.join(' · ')}.` : 'Nothing to read from yet — play a few songs.'}
            </p>
          </>
        )}

        {slide === 'empty' && (
          <>
            <SlideHeading eyebrow="REWIND 2026" title="Still unwritten" />
            <p className="mt-5 max-w-[42ch] type-body-reduced text-white/58">
              There isn’t enough of your 2026 here to tell a story yet. Sign in to YouTube Music so ANXHIFY can read your history,
              play a few songs, and come back — the Rewind is built from your own record, never from anything kept on a server of ours.
            </p>
          </>
        )}
      </div>

      <footer className="relative z-2 flex items-center justify-between gap-3 px-5 pb-6 pt-2 sm:px-8">
        <button type="button" className={navButton} aria-label="Previous slide" disabled={current === 0} onClick={() => go(-1)}>
          <ChevronLeft size={19} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <p className="type-footnote text-white/40" aria-hidden="true">
          {current + 1} / {keys.length}
        </p>
        <button type="button" className={navButton} aria-label={isLast ? 'Close Rewind 2026' : 'Next slide'} onClick={() => (isLast ? onClose() : go(1))}>
          {isLast ? <Check size={19} strokeWidth={2.6} aria-hidden="true" /> : <ChevronRight size={19} strokeWidth={2.4} aria-hidden="true" />}
        </button>
      </footer>
    </div>
  );
}

function SlideHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <>
      <p className="type-[600_11px/14px] tracking-[0.32em] text-white/50">{eyebrow}</p>
      <h2 className="mt-3 type-[700_22px/28px] sm:type-[700_30px/36px]">
        <span className="ne-shine">{title}</span>
      </h2>
    </>
  );
}

function TimeSlide({ data }: { data: Rewind2026Data }) {
  const listened = formatListeningTime(data.minutes);
  const big = listened ?? formatNumber(data.plays);
  return (
    <>
      <p className="type-[600_11px/14px] tracking-[0.32em] text-white/50">{listened ? 'TIME LISTENED' : 'PLAYS'}</p>
      <p className="ne-count ne-aurora-text mt-4">{big}</p>
      <p className="mt-4 type-body-reduced text-white/58">
        {listened ? `${formatNumber(data.plays)} plays` : `${data.songCount} songs`} · across {data.artistCount} artist{data.artistCount === 1 ? '' : 's'}
      </p>
      {data.minutes !== null && <p className="mt-2 type-footnote text-white/35">Estimated from the lengths of the songs you played.</p>}
    </>
  );
}
