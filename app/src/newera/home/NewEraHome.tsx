import { Gift, Rewind } from 'lucide-react';
import { useMemo } from 'react';
import { Artwork } from '@/components/music/Artwork';
import { playTrack } from '@/components/music/play';
import { ShelfTitle, ShelfView, trackItem } from '@/components/music/ShelfView';
import { shelfSection } from '@/components/shelf';
import { PlayIcon } from '@/components/icons/Transport';
import { useSearch, useSearchSongs, useLibrary } from '@/data/music/queries';
import type { MusicItem, Shelf, ShelfLayout, Track } from '@/data/music/types';
import { readLocalDoc } from '@/anxhora/sync';
import { anthemTrack, songArtist } from '@/newera/rewind/replay';
import { useNewEra } from '@/newera/state';
import { NewEraBadgeChip } from '@/newera/NewEraBadge';

/**
 * The New Year homepage, above the usual feed: the New Era 2027 banner with
 * the two doors into the year (Rewind 2026, the mystery gift), and five rows
 * the year starts with.
 *
 * Every row is the player's own machinery, nothing new behind it:
 *  - the three themed rows are the existing search (useSearch / useSearchSongs,
 *    the same Innertube search the Search page runs, through the same cache);
 *  - "Your 2027 Anthem" is the account's own history read the way Rewind reads
 *    it (the recently played library query Home already makes, plus the replay
 *    document's play counts);
 *  - "New Year Mix" is the playlists the 2027 search returned, opening on the
 *    ordinary playlist page.
 * Items play and navigate through the normal lockups, so playback, the queue
 * and the player pill behave exactly as anywhere else in the app.
 */

const Q_VIBES = '2027 new year';
const Q_MIDNIGHT = 'midnight songs';
const Q_FRESH = 'fresh start songs';

const shelfOf = (title: string, items: MusicItem[], layout: ShelfLayout = 'square'): Shelf | null =>
  items.length ? { title, strapline: null, layout, items, seeAll: null } : null;

const bannerPill =
  'inline-flex items-center gap-2 rounded-pill border border-white/14 bg-white/10 px-4 py-2.5 type-callout-emphasized text-white transition-[background-color,transform] duration-200 hover:bg-white/18 active:scale-[0.98]';

export default function NewEraHome() {
  const openRewind = useNewEra((s) => s.openRewind);
  const openGift = useNewEra((s) => s.openGift);
  const vibes = useSearch(Q_VIBES);
  const midnight = useSearchSongs(Q_MIDNIGHT);
  const fresh = useSearchSongs(Q_FRESH);
  // The same query Home's Recently Played shelf makes: no extra request.
  const recent = useLibrary('recent');
  const recentTracks = recent.data?.pages[0]?.data.tracks;

  const anthem = useMemo(
    () => (recentTracks?.length ? anthemTrack(recentTracks, readLocalDoc().playCounts) : null),
    [recentTracks],
  );

  const vibesShelf = useMemo(() => shelfOf('2027 Vibes', vibes.data?.songs.slice(0, 12) ?? [], 'square'), [vibes.data]);
  const midnightShelf = useMemo(() => shelfOf('Midnight Memories', (midnight.data ?? []).map(trackItem), 'square'), [midnight.data]);
  const freshShelf = useMemo(() => shelfOf('Fresh Starts', (fresh.data ?? []).map(trackItem), 'square'), [fresh.data]);
  const mixShelf = useMemo(() => shelfOf('New Year Mix', vibes.data?.playlists.slice(0, 12) ?? [], 'square'), [vibes.data]);

  return (
    <>
      <section className="pt-2" aria-label="New Era 2027">
        <div className="relative mx-(--body-gutter) overflow-hidden rounded-[22px] bg-[#05050d] px-6 py-7 text-white shadow-glass sm:px-9 sm:py-9">
          <div
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
            style={{
              backgroundImage:
                'radial-gradient(70% 130% at 10% 0%, rgb(139 92 246 / 0.6), transparent 62%), radial-gradient(80% 130% at 94% 100%, rgb(56 189 248 / 0.38), transparent 62%)',
            }}
          />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="type-[600_11px/14px] tracking-[0.36em] text-white/55">ANXHIFY</p>
              <h2
                className="ne-shine mt-2"
                style={{ fontSize: 'clamp(28px, 5vw, 44px)', fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.02em' }}
              >
                NEW ERA 2027
              </h2>
              <p className="mt-3 max-w-[48ch] type-body text-white/60">
                A new year of sound: your Rewind, a gift, and the songs the year starts with.
              </p>
              <NewEraBadgeChip className="mt-4" />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={openRewind} className={bannerPill}>
                <Rewind size={16} strokeWidth={2.4} aria-hidden="true" />
                REWIND ’26
              </button>
              <button type="button" onClick={openGift} className={bannerPill}>
                <Gift size={16} strokeWidth={2.4} aria-hidden="true" />
                Mystery Gift
              </button>
            </div>
          </div>
        </div>
      </section>

      {vibesShelf && <ShelfView shelf={vibesShelf} />}
      {midnightShelf && <ShelfView shelf={midnightShelf} />}
      {freshShelf && <ShelfView shelf={freshShelf} />}
      {anthem && <AnthemRow track={anthem} onRewind={openRewind} />}
      {mixShelf && <ShelfView shelf={mixShelf} />}
    </>
  );
}

function AnthemRow({ track, onRewind }: { track: Track; onRewind: () => void }) {
  return (
    <section className={shelfSection} aria-label="Your 2027 Anthem">
      <ShelfTitle title="Your 2027 Anthem" />
      <div className="mx-(--body-gutter) flex items-center gap-4 rounded-[18px] bg-[#05050d] p-4 text-white shadow-glass">
        <span className="block size-20 shrink-0 sm:size-24">
          <Artwork src={track.thumbnail} displayWidth={96} radius="12px" eager />
        </span>
        <div className="min-w-0 flex-1">
          <p className="type-[600_10px/13px] tracking-[0.3em] text-white/45">THE SONG OF YOUR YEAR</p>
          <p className="mt-1 truncate type-title-3-emphasized">{track.title}</p>
          <p className="truncate type-footnote text-white/55">{songArtist(track)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => playTrack(track, undefined, { title: 'Your 2027 Anthem', type: 'other' })}
            aria-label={`Play ${track.title}`}
            className="inline-flex items-center gap-2 rounded-pill px-4 py-2.5 type-callout-emphasized text-white transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]"
            style={{ backgroundImage: 'linear-gradient(96deg, #8b5cf6, #6d28d9 42%, #0ea5e9)' }}
          >
            <PlayIcon size={15} />
            <span className="max-sm:sr-only">Play</span>
          </button>
          <button
            type="button"
            onClick={onRewind}
            className="hidden rounded-pill border border-white/14 bg-white/8 px-4 py-2.5 type-callout-emphasized text-white transition-colors hover:bg-white/16 sm:inline-flex"
          >
            Rewind ’26
          </button>
        </div>
      </div>
    </section>
  );
}
