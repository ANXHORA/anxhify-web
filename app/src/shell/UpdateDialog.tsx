import { useEffect } from 'react';
import { Dialog, DialogButton } from '@/components/Dialog';
import { desktop, type UpdateSnapshot } from '@/desktop';
import { ReleaseNotes } from './ReleaseNotes';
import { closeUpdateDialog, useUpdateDialog, useSoftwareUpdate } from './softwareUpdate';

/**
 * The desktop app's Software Update popup. ANXHIFY updates itself: the moment a
 * newer release is found its installer downloads in the background, is checked
 * against GitHub's size and SHA-256, and installs - straight away when nothing
 * is playing, otherwise as the app quits (UpdateReadyNotice offers that
 * restart). So nothing opens by itself: this popup answers the user asking,
 * from the sidebar's Update row or "Check for Updates" in Settings, and shows
 * the same flow with its version, notes and Retry. Closing it never cancels a
 * download.
 */
export function SoftwareUpdateHost() {
  const snapshot = useSoftwareUpdate();
  const open = useUpdateDialog((s) => s.open);
  const version = snapshot?.available?.version ?? null;

  useEffect(() => {
    // Nothing left to show once the release is gone (the app was updated).
    if (!version) closeUpdateDialog();
  }, [version]);

  if (!open || !snapshot?.available) return null;
  return <UpdateDialog snapshot={snapshot} onClose={closeUpdateDialog} />;
}

const INSTALL_HINT: Record<UpdateSnapshot['installKind'], string> = {
  nsis: 'ANXHIFY will close, update and open again.',
  dmg: 'ANXHIFY will close and open the installer. Drag ANXHIFY into Applications to replace this version.',
  appimage: 'ANXHIFY will restart on the new version.',
  deb: 'Your package installer will open to finish the update.',
};

export function UpdateDialog({ snapshot, onClose }: { snapshot: UpdateSnapshot; onClose: () => void }) {
  const update = snapshot.available!;
  const { download, install } = snapshot;
  const name = `ANXHIFY ${update.version}`;
  const updates = desktop?.updates;
  const openRelease = () => void updates?.openRelease();

  const message =
    install === 'installing'
      ? `Installing ${name}…`
      : download.state === 'downloading'
        ? `Downloading ${name}…`
        : install === 'armed'
          ? `${name} is ready and installs when ANXHIFY closes. ${INSTALL_HINT[snapshot.installKind]}`
          : download.state === 'ready'
            ? `${name} is ready to install. ${INSTALL_HINT[snapshot.installKind]}`
            : download.state === 'failed'
              ? `Couldn’t download ${name}.`
              : update.asset
                ? `${name} is downloading. You have ${snapshot.currentVersion}.`
                : `${name} is available on GitHub. You have ${snapshot.currentVersion}.`;

  const actions =
    install === 'installing' ? null : download.state === 'downloading' ? (
      <DialogButton onClick={() => void updates?.cancel()}>Cancel</DialogButton>
    ) : install === 'armed' ? (
      <>
        <DialogButton onClick={onClose}>Later</DialogButton>
        <DialogButton tone="primary" autoFocus onClick={() => void updates?.install()}>
          Restart Now
        </DialogButton>
      </>
    ) : download.state === 'ready' ? (
      <>
        <DialogButton onClick={onClose}>Later</DialogButton>
        <DialogButton tone="primary" autoFocus onClick={() => void updates?.install()}>
          Install Now
        </DialogButton>
      </>
    ) : download.state === 'failed' ? (
      <>
        <DialogButton onClick={openRelease}>Open Releases Page</DialogButton>
        <DialogButton tone="primary" autoFocus onClick={() => void updates?.download()}>
          Try Again
        </DialogButton>
      </>
    ) : update.asset ? (
      <>
        <DialogButton onClick={onClose}>Later</DialogButton>
        <DialogButton tone="primary" autoFocus onClick={() => void updates?.download()}>
          Download Now
        </DialogButton>
      </>
    ) : (
      <>
        <DialogButton onClick={onClose}>Later</DialogButton>
        <DialogButton tone="primary" autoFocus onClick={openRelease}>
          Open Releases Page
        </DialogButton>
      </>
    );

  const fraction = download.state === 'downloading' ? download.fraction : null;

  return (
    <Dialog role="dialog" title="Software Update" description={message} onClose={onClose} actions={actions}>
      {(download.state === 'downloading' || download.state === 'failed') && (
        <div className="flex flex-col gap-1.5">
          <div
            className="h-1 overflow-hidden rounded-full bg-quinary"
            role="progressbar"
            aria-label="Download progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
          >
            {download.state === 'downloading' && (
              <div
                className={`h-full rounded-full bg-key transition-[width] duration-150 ${fraction === null ? 'w-1/3 animate-pulse' : ''}`}
                style={fraction === null ? undefined : { width: `${fraction * 100}%` }}
              />
            )}
          </div>
          {download.state === 'failed' && <p className="type-footnote text-destructive">{download.message}</p>}
        </div>
      )}
      <p className="type-footnote text-secondary">
        Updates download and install on their own — ANXHIFY {update.version} needs nothing from you.
      </p>
      {update.notes && (
        <div className="flex flex-col gap-1.5 border-t border-quinary pt-3">
          <h3 className="type-subhead-emphasized text-secondary">What’s new</h3>
          <div className="max-h-[220px] overflow-y-auto overscroll-contain pe-1">
            <ReleaseNotes markdown={update.notes} />
          </div>
        </div>
      )}
    </Dialog>
  );
}
