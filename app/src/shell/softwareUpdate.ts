import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { desktop, type UpdateSnapshot } from '@/desktop';

/**
 * Where the desktop app's software updates stand (desktop/src/updates.ts),
 * pushed by the main process whenever it changes. Null on the web and until
 * the first answer.
 */
let current: UpdateSnapshot | null = null;
const listeners = new Set<() => void>();
let started = false;

function set(snapshot: UpdateSnapshot | null): void {
  current = snapshot;
  for (const listener of listeners) listener();
}

function start(): void {
  if (started || !desktop?.updates) return;
  started = true;
  desktop.updates.onChange(set);
  // A push that lands before this answer is newer; keep it.
  void desktop.updates.snapshot().then((snapshot) => {
    if (snapshot && !current) set(snapshot);
  });
}

function subscribe(listener: () => void): () => void {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSoftwareUpdate(): UpdateSnapshot | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

/**
 * The Software Update popup is closed until the user asks for it: updates
 * download and install by themselves now, so nothing pops up uninvited.
 */
interface UpdateDialogState {
  open: boolean;
}

export const useUpdateDialog = create<UpdateDialogState>()(() => ({ open: false }));

/** Opens the popup: the sidebar's Update row, or "Check for Updates" in Settings. */
export const openUpdateDialog = () => useUpdateDialog.setState({ open: true });
export const closeUpdateDialog = () => useUpdateDialog.setState({ open: false });

/** For tests: forget everything this session learned. */
export function resetSoftwareUpdateForTests(snapshot: UpdateSnapshot | null = null): void {
  started = false;
  set(snapshot);
  useUpdateDialog.setState({ open: false });
}
