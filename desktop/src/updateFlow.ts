/**
 * The automatic update, as a state machine: the app finds a newer release,
 * downloads its installer in the background, verifies it, and then installs it
 * by itself - right away when nothing is playing, otherwise the moment the app
 * quits. Nothing here touches Electron, so every step can be tested on its own;
 * updates.ts does the fetching, the file work and the spawning.
 *
 *   idle -> downloading -> verified -> armed -> installing
 *               |             |         |
 *               +-------------+---------+-> failed -> downloading (retry)
 *
 * A failed installer start goes back to `failed` with the app still open, so the retry is offered.
 *
 * A verified installer is the only thing that may ever be installed: `failed`
 * and `downloading` cannot reach `installing`.
 */

import type { InstallKind } from './updateRelease';

export type UpdatePhase =
  /** Nothing newer than the running app. */
  | 'idle'
  /** The installer is being fetched in the background. */
  | 'downloading'
  /** The download failed, or the installer wouldn't start; the dialog offers a retry. */
  | 'failed'
  /** Downloaded, its size and SHA-256 checked: fit to install. */
  | 'verified'
  /** Verified; the app waits for its own quit to run the installer (music is playing). */
  | 'armed'
  /** The installer has been started (or is being started) and the app is closing. */
  | 'installing';

export interface UpdateFlowState {
  phase: UpdatePhase;
  /** The release tag without its `v`, as GitHub shows it: `1.12`. */
  version: string | null;
  /** 0..1 while downloading; null when the size is unknown. */
  fraction: number | null;
  /** Why the last attempt failed, for the dialog. */
  message: string | null;
}

export const IDLE_FLOW: UpdateFlowState = { phase: 'idle', version: null, fraction: null, message: null };

export type UpdateFlowEvent =
  /** A release newer than the running app; [installable] when it has an installer for this machine. */
  | { type: 'found'; version: string; installable: boolean }
  /** The check found no newer release. */
  | { type: 'none' }
  | { type: 'progress'; fraction: number | null }
  /** The download finished and passed its size and SHA-256 checks. */
  | { type: 'verified' }
  | { type: 'failed'; message: string }
  | { type: 'cancelled' }
  /** A verified installer is waiting for the app to quit. */
  | { type: 'armed' }
  /** The installer was started. */
  | { type: 'installing' };

const STARTED: UpdatePhase[] = ['downloading', 'verified', 'armed', 'installing'];

/** Whether [flow] is past the point of a download: it has, or is about to install, a verified file. */
export const isUnderway = (flow: UpdateFlowState): boolean => STARTED.includes(flow.phase);

/** Whether the flow holds a verified installer that may be installed now or on quit. */
export const canInstall = (flow: UpdateFlowState): boolean => flow.phase === 'verified' || flow.phase === 'armed';

/** Whether the verified installer waits for the app to quit. */
export const installOnQuit = (flow: UpdateFlowState): boolean => flow.phase === 'armed';

/**
 * What to do with a freshly verified installer. A music app never stops a song
 * to update itself: with nothing playing the installer runs at once, otherwise
 * it is armed and runs the moment the app quits (with a notice offering to
 * restart now).
 */
export function afterVerified(audioPlaying: boolean): 'install' | 'arm' {
  return audioPlaying ? 'arm' : 'install';
}

/** One step of the flow. Events that don't apply to the current phase change nothing. */
export function reduceUpdateFlow(flow: UpdateFlowState, event: UpdateFlowEvent): UpdateFlowState {
  switch (event.type) {
    case 'found': {
      const same = flow.version === event.version;
      if (!event.installable) {
        // A release with no installer for this machine: nothing to fetch. A download
        // already under way for this very version is not thrown away.
        if (same && isUnderway(flow)) return flow;
        return { phase: 'idle', version: event.version, fraction: null, message: null };
      }
      // The release being downloaded (or waiting to install) is still the newest:
      // never start it again, or restart an armed install.
      if (same && isUnderway(flow)) return flow;
      // A newer release (or the first one, or a retry after a failure): fetch it.
      return { phase: 'downloading', version: event.version, fraction: 0, message: null };
    }
    case 'none':
      return IDLE_FLOW;
    case 'progress':
      if (flow.phase !== 'downloading') return flow;
      return { ...flow, fraction: event.fraction };
    case 'verified':
      if (flow.phase !== 'downloading') return flow;
      return { ...flow, phase: 'verified', fraction: 1, message: null };
    case 'armed':
      if (flow.phase !== 'verified') return flow;
      return { ...flow, phase: 'armed' };
    case 'installing':
      // Already installing: a second request changes nothing.
      if (flow.phase === 'installing') return flow;
      if (!canInstall(flow)) return flow;
      return { ...flow, phase: 'installing', message: null };
    case 'failed':
      // Even an installer that wouldn't start is reported, so the app stays open with a Retry.
      if (flow.phase === 'idle' && flow.version === null) return flow;
      return { ...flow, phase: 'failed', fraction: null, message: event.message };
    case 'cancelled':
      if (flow.phase !== 'downloading') return flow;
      return { ...flow, phase: 'idle', fraction: null, message: null };
  }
}

/** How the downloaded installer is started, for the kinds that are a program of their own. */
export interface InstallerCommand {
  command: string;
  args: string[];
}

/**
 * The command that hands [file] to this machine's installer, or null for the
 * AppImage, which the app puts in place itself. Windows' NSIS installer is run
 * silently as an update (the flags electron-updater passes) and starts the app
 * again; the others open the file with the system's own handler.
 */
export function installerCommand(kind: InstallKind, file: string): InstallerCommand | null {
  switch (kind) {
    case 'nsis':
      return { command: file, args: ['--updated', '/S', '--force-run'] };
    case 'dmg':
      return { command: 'open', args: [file] };
    case 'deb':
      return { command: 'xdg-open', args: [file] };
    case 'appimage':
      return null;
  }
}
