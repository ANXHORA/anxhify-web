import { useEffect, useMemo, useState } from 'react';
import type { InfiniteData } from '@tanstack/react-query';
import { getAnxhoraSession } from '@/anxhora/session';
import { mergeDocs, pullAnxhoraDoc, readLocalDoc, type SyncDoc } from '@/anxhora/sync';
import type { Paged } from '@/data/music/api';
import { homeQuery, useLibrary } from '@/data/music/queries';
import type { Shelf } from '@/data/music/types';
import { queryClient } from '@/lib/queryClient';
import { buildRewind2026, shelfTitlesOf, type Rewind2026Data } from './replay';

export interface RewindState {
  data: Rewind2026Data;
  /** The account's library is still on its way in (the story can be read already). */
  loading: boolean;
}

/**
 * Rewind 2026's data, from what the app already has: the account's sync document
 * (this device's copy, merged with the account's when an ANXHORA ID session is
 * here), Recently Played and Liked Songs through the library queries Home and
 * Library already use, and the home feed's shelf titles if it is cached.
 *
 * Opening Rewind therefore starts no new kind of request — only the library
 * pages the player fetches anyway, and only when signed in to YouTube Music.
 */
export function useRewind2026(): RewindState {
  const recent = useLibrary('recent');
  const liked = useLibrary('songs');
  const artists = useLibrary('artists');
  const [remote, setRemote] = useState<SyncDoc | null>(null);

  // The account's copy of the document, read-only: the same pull Settings › Sync does.
  useEffect(() => {
    const session = getAnxhoraSession();
    if (!session) return;
    let live = true;
    void pullAnxhoraDoc(session).then((doc) => {
      if (live && doc) setRemote(doc);
    });
    return () => {
      live = false;
    };
  }, []);

  const recentTracks = recent.data?.pages[0]?.data.tracks;
  const likedTracks = liked.data?.pages[0]?.data.tracks;
  const libraryArtists = artists.data?.pages[0]?.data.grid;

  const data = useMemo(() => {
    const local = readLocalDoc();
    const doc = remote ? mergeDocs(local, remote) : local;
    const home = queryClient.getQueryData<InfiniteData<Paged<Shelf[]>>>(homeQuery().queryKey);
    return buildRewind2026({
      ...(doc.playCounts ? { playCounts: doc.playCounts } : {}),
      ...(doc.history ? { history: doc.history } : {}),
      recent: recentTracks ?? [],
      liked: likedTracks ?? [],
      artists: libraryArtists ?? [],
      shelfTitles: shelfTitlesOf(home?.pages),
    });
  }, [remote, recentTracks, likedTracks, libraryArtists]);

  return { data, loading: recent.isLoading || liked.isLoading || artists.isLoading };
}
