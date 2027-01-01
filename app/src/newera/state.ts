import { create } from 'zustand';

/**
 * Which New Era overlay is up, if any. One at a time: the welcome is the host's
 * own (it only ever appears once), so the store carries the two the user opens
 * from the player — Rewind 2026 and the mystery gift.
 *
 * Opening one never touches the player: the queue, the audio element and the
 * YouTube deck keep running underneath, exactly as they do for the full-screen
 * player's dialogs.
 */
export type NewEraView = 'rewind' | 'gift';

interface NewEraState {
  view: NewEraView | null;
  openRewind: () => void;
  openGift: () => void;
  close: () => void;
}

export const useNewEra = create<NewEraState>()((set) => ({
  view: null,
  openRewind: () => set({ view: 'rewind' }),
  openGift: () => set({ view: 'gift' }),
  close: () => set((s) => (s.view === null ? s : { view: null })),
}));
