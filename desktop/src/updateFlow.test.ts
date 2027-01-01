import { describe, expect, it } from 'vitest';
import {
  afterVerified,
  canInstall,
  IDLE_FLOW,
  installerCommand,
  installOnQuit,
  isUnderway,
  reduceUpdateFlow,
  type UpdateFlowEvent,
  type UpdateFlowState,
} from './updateFlow';

const run = (events: UpdateFlowEvent[], from: UpdateFlowState = IDLE_FLOW): UpdateFlowState =>
  events.reduce(reduceUpdateFlow, from);

describe('the automatic update flow', () => {
  it('goes from found to downloading to verified', () => {
    const found = run([{ type: 'found', version: '1.12', installable: true }]);
    expect(found).toEqual({ phase: 'downloading', version: '1.12', fraction: 0, message: null });

    const half = run([{ type: 'progress', fraction: 0.5 }], found);
    expect(half).toEqual({ phase: 'downloading', version: '1.12', fraction: 0.5, message: null });

    const verified = run([{ type: 'verified' }], half);
    expect(verified.phase).toBe('verified');
    expect(canInstall(verified)).toBe(true);
  });

  it('installs at once when nothing is playing, and arms the install when music is playing', () => {
    const verified = run([
      { type: 'found', version: '1.12', installable: true },
      { type: 'verified' },
    ]);
    expect(afterVerified(false)).toBe('install');
    expect(afterVerified(true)).toBe('arm');

    const armed = run([{ type: 'armed' }], verified);
    expect(armed.phase).toBe('armed');
    expect(installOnQuit(armed)).toBe(true);

    // A quit while armed runs the installer, exactly once.
    const quitting = run([{ type: 'installing' }], armed);
    expect(quitting.phase).toBe('installing');
    expect(run([{ type: 'installing' }], quitting)).toBe(quitting);
    expect(installOnQuit(quitting)).toBe(false);
    expect(canInstall(quitting)).toBe(false);
  });

  it('never installs an unverified download', () => {
    const downloading = run([{ type: 'found', version: '1.12', installable: true }]);
    expect(canInstall(downloading)).toBe(false);
    expect(run([{ type: 'installing' }], downloading)).toBe(downloading);
    expect(run([{ type: 'armed' }], downloading)).toBe(downloading);

    // A download that fails its size or SHA-256 check stops at `failed`.
    const failed = run([{ type: 'failed', message: 'The download failed its SHA-256 check.' }], downloading);
    expect(failed).toEqual({ phase: 'failed', version: '1.12', fraction: null, message: 'The download failed its SHA-256 check.' });
    expect(canInstall(failed)).toBe(false);
    expect(run([{ type: 'installing' }], failed)).toBe(failed);
    expect(run([{ type: 'armed' }], failed)).toBe(failed);
    expect(installOnQuit(failed)).toBe(false);
  });

  it('retries a failed download for the same release, but never restarts one already under way', () => {
    const failed = run([
      { type: 'found', version: '1.12', installable: true },
      { type: 'failed', message: 'Offline' },
    ]);
    // The next check (or the dialog's Try Again) picks the same release up again.
    expect(run([{ type: 'found', version: '1.12', installable: true }], failed).phase).toBe('downloading');

    const armed = run([
      { type: 'found', version: '1.12', installable: true },
      { type: 'verified' },
      { type: 'armed' },
    ]);
    // The six-hourly check finds the same release again: the armed install stays armed,
    // and the finished download is not fetched a second time.
    expect(run([{ type: 'found', version: '1.12', installable: true }], armed)).toBe(armed);
    const downloading = run([{ type: 'progress', fraction: 0.3 }], run([{ type: 'found', version: '1.12', installable: true }]));
    expect(run([{ type: 'found', version: '1.12', installable: true }], downloading)).toBe(downloading);
  });

  it('replaces the download when a newer release turns up', () => {
    const downloading = run([
      { type: 'found', version: '1.12', installable: true },
      { type: 'progress', fraction: 0.6 },
    ]);
    expect(run([{ type: 'found', version: '1.13', installable: true }], downloading)).toEqual({
      phase: 'downloading',
      version: '1.13',
      fraction: 0,
      message: null,
    });
  });

  it('cancels a download back to idle, keeping the release to offer again', () => {
    const cancelled = run([
      { type: 'found', version: '1.12', installable: true },
      { type: 'cancelled' },
    ]);
    expect(cancelled).toEqual({ phase: 'idle', version: '1.12', fraction: null, message: null });
    expect(canInstall(cancelled)).toBe(false);
    // Retry: the same release downloads again.
    expect(run([{ type: 'found', version: '1.12', installable: true }], cancelled).phase).toBe('downloading');
  });

  it('stays idle for a release with no installer, and when there is no release at all', () => {
    const noAsset = run([{ type: 'found', version: '1.12', installable: false }]);
    expect(noAsset).toEqual({ phase: 'idle', version: '1.12', fraction: null, message: null });
    expect(isUnderway(noAsset)).toBe(false);
    expect(run([{ type: 'none' }])).toEqual(IDLE_FLOW);
  });

  it('reports an installer that would not start, and lets the retry through', () => {
    const armed = run([
      { type: 'found', version: '1.12', installable: true },
      { type: 'verified' },
      { type: 'armed' },
    ]);
    const broken = run([{ type: 'installing' }, { type: 'failed', message: 'The installer stopped with code 1.' }], armed);
    expect(broken.phase).toBe('failed');
    expect(canInstall(broken)).toBe(false);
    expect(installOnQuit(broken)).toBe(false);

    // Once the installer has taken over, the app is leaving and the flow is done.
    const installing = run([{ type: 'installing' }], armed);
    expect(canInstall(installing)).toBe(false);
    expect(installOnQuit(installing)).toBe(false);
    expect(run([{ type: 'installing' }], installing)).toBe(installing);
    expect(run([{ type: 'armed' }], installing)).toBe(installing);
  });
});

describe('installerCommand', () => {
  it('runs the Windows installer silently as an update that starts the app again', () => {
    expect(installerCommand('nsis', 'C:\\Users\\me\\ANXHIFY-1.12-win-x64.exe')).toEqual({
      command: 'C:\\Users\\me\\ANXHIFY-1.12-win-x64.exe',
      args: ['--updated', '/S', '--force-run'],
    });
  });

  it('hands the other installers to the system, and leaves the AppImage to the app itself', () => {
    expect(installerCommand('dmg', '/tmp/ANXHIFY-1.12-mac-arm64.dmg')).toEqual({
      command: 'open',
      args: ['/tmp/ANXHIFY-1.12-mac-arm64.dmg'],
    });
    expect(installerCommand('deb', '/tmp/anxhify_1.12_amd64.deb')).toEqual({
      command: 'xdg-open',
      args: ['/tmp/anxhify_1.12_amd64.deb'],
    });
    expect(installerCommand('appimage', '/tmp/ANXHIFY-1.12-linux-x86_64.AppImage')).toBeNull();
  });
});
