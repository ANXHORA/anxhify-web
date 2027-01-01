import { X } from 'lucide-react';
import { useState } from 'react';
import { desktop } from '@/desktop';
import { useSoftwareUpdate } from './softwareUpdate';

/**
 * The update downloads and installs itself (desktop/src/updates.ts). When music
 * is playing the verified installer waits for the app to quit instead of cutting
 * the song off, and this non-blocking notice says so, with a button that
 * installs at once: ANXHIFY closes, the installer runs and the new version opens.
 */
export function UpdateReadyNotice() {
  const snapshot = useSoftwareUpdate();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const version = snapshot?.available?.version ?? null;
  if (snapshot?.install !== 'armed' || !version || dismissed === version) return null;
  const updates = desktop?.updates;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[104px] z-(--z-modal) flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex max-w-[min(520px,100%)] animate-zoom items-center gap-3 rounded-pill bg-[rgba(30,30,34,0.92)] py-1.5 ps-5 pe-1.5 type-callout-medium text-white shadow-glass ring-1 ring-white/10 [backdrop-filter:blur(20px)_saturate(180%)]"
      >
        <span className="min-w-0 truncate">
          Update ready - restart <span className="opacity-75">ANXHIFY {version} installs when you quit</span>
        </span>
        <button
          type="button"
          className="shrink-0 rounded-pill bg-white/14 px-3.5 py-1.5 type-callout-emphasized text-white hover:bg-white/22"
          onClick={() => void updates?.install()}
        >
          Restart Now
        </button>
        <button
          type="button"
          className="grid size-7 shrink-0 place-items-center rounded-full opacity-75 hover:bg-white/14 hover:opacity-100"
          aria-label="Dismiss"
          onClick={() => setDismissed(version)}
        >
          <X size={15} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
