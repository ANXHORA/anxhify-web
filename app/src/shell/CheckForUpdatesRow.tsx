import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { APP_VERSION } from '@/config';
import { desktop } from '@/desktop';
import { settingsUi } from '@/pages/settingsStyles';
import { openUpdateDialog, useSoftwareUpdate } from './softwareUpdate';

/**
 * Settings -> About: the manual side of updates. ANXHIFY updates itself in the
 * background (desktop/src/updates.ts), so this is only for asking: it checks
 * GitHub there and then, and opens the Software Update popup when there is
 * something newer. Null on the web, where there is nothing to update.
 */
export function CheckForUpdatesRow() {
  const updates = desktop?.updates;
  const snapshot = useSoftwareUpdate();
  const [checking, setChecking] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  if (!updates) return null;

  const check = async () => {
    if (checking) return;
    setChecking(true);
    setAnswer(null);
    try {
      const next = await updates.check();
      if (next?.available) {
        openUpdateDialog();
        return;
      }
      setAnswer('No newer version found.');
    } catch {
      setAnswer('Couldn’t check for updates.');
    } finally {
      setChecking(false);
    }
  };

  const available = snapshot?.available?.version ?? null;
  const detail =
    answer ??
    (available
      ? `ANXHIFY ${available} is downloading${snapshot?.install === 'armed' ? ' and installs when you quit' : ''}.`
      : 'ANXHIFY updates itself; check here to ask now.');

  return (
    <button
      type="button"
      onClick={() => void check()}
      className={`${settingsUi.integrationPlain} w-full cursor-pointer text-start hover:bg-quaternary`}
      disabled={checking}
    >
      <span className="min-w-0">
        <span className="flex items-center gap-2 type-title-3">
          <RefreshCw size={16} className={checking ? 'animate-spin' : undefined} />
          <span className="truncate">Check for Updates</span>
        </span>
        <span className="block truncate type-callout text-secondary">{detail}</span>
      </span>
      <span className={settingsUi.value}>{checking ? 'Checking…' : `Version ${snapshot?.currentVersion ?? APP_VERSION}`}</span>
    </button>
  );
}
