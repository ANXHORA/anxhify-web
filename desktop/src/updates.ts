import { app, ipcMain, net, shell, type BrowserWindow } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { join } from 'node:path';
import { openExternally } from './windows';
import { LATEST_RELEASE_API, RELEASES_PAGE, readRelease, tagNamesVersion, UPDATE_REPO, type AvailableUpdate, type InstallKind } from './updateRelease';
import {
  afterVerified,
  IDLE_FLOW,
  installerCommand,
  installOnQuit,
  isUnderway,
  reduceUpdateFlow,
  type UpdateFlowEvent,
  type UpdateFlowState,
} from './updateFlow';

/**
 * Software updates, the way desktop apps do them: the latest release of
 * ANXHORA/anxhify-releases is checked shortly after launch and every few hours
 * while the app stays open, the installer for this machine is downloaded in the
 * background with no dialog, checked against the size and SHA-256 GitHub
 * published for it, and then installed without asking:
 *
 * - Windows: the NSIS installer, silently, as an update; it closes the app,
 *   installs over it and starts it again.
 * - macOS: the DMG is opened and the app quits, so the new one can be dragged
 *   over it.
 * - Linux AppImage: the file replaces the running AppImage and the app restarts.
 * - Linux .deb: handed to the system's package installer.
 *
 * Music is never interrupted: with nothing playing the installer runs as soon as
 * the download is verified, otherwise it is armed and runs when the app quits
 * (the page shows an "Update ready - restart" notice whose button installs at
 * once). The state machine is updateFlow.ts. The Software Update dialog
 * (app/src/shell/UpdateDialog.tsx) is opened only when the user asks - from the
 * sidebar or "Check for Updates" in Settings - and shows the same flow, with Retry.
 */

export type UpdateDownload =
  | { state: 'idle' }
  | { state: 'downloading'; fraction: number | null }
  | { state: 'ready' }
  | { state: 'failed'; message: string };

/** Where the automatic install stands: not yet, waiting for the app to quit, or running. */
export type UpdateInstall = 'idle' | 'armed' | 'installing';

export interface UpdateSnapshot {
  currentVersion: string;
  available: AvailableUpdate | null;
  download: UpdateDownload;
  /** What Install does here, so the dialog can say so. */
  installKind: InstallKind;
  /** 'armed': the verified installer runs when the app quits. 'installing': it already is. */
  install: UpdateInstall;
}

type FromPage = (event: { sender: Electron.WebContents; senderFrame?: Electron.WebFrameMain | null }) => boolean;

/** What the main process knows that updates.ts needs. */
export interface UpdateHost {
  /** Whether audio is playing right now: an update never stops a song. */
  isPlaying?: () => boolean;
}

const FIRST_CHECK_DELAY_MS = 10_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const PROGRESS_INTERVAL_MS = 150;
/** How long a started installer has to fall over before the app quits behind it. */
const INSTALLER_GRACE_MS = 1_000;
/** A spawn that has neither started nor failed by now is taken as started. */
const SPAWN_TIMEOUT_MS = 3_000;

const installKind: InstallKind =
  process.platform === 'win32' ? 'nsis' : process.platform === 'darwin' ? 'dmg' : process.env.APPIMAGE ? 'appimage' : 'deb';

let flow: UpdateFlowState = IDLE_FLOW;
let available: AvailableUpdate | null = null;
let readyFile: string | null = null;
let abort: AbortController | null = null;
let checking: Promise<void> | null = null;
let playing: () => boolean = () => false;
let push: (snapshot: UpdateSnapshot) => void = () => {};
/** The installer is being started: no second one may start meanwhile. */
let handingOver = false;
/** The installer has started and the app is leaving: never start another. */
let handedOver = false;
/** A quit is being held back for the installer; the quit it starts itself must go through. */
let quittingForUpdate = false;

const updatesDir = () => join(app.getPath('userData'), 'updates');

const downloadOf = (state: UpdateFlowState): UpdateDownload => {
  switch (state.phase) {
    case 'downloading':
      return { state: 'downloading', fraction: state.fraction };
    case 'verified':
    case 'armed':
    case 'installing':
      return { state: 'ready' };
    case 'failed':
      return { state: 'failed', message: state.message ?? 'Download failed' };
    default:
      return { state: 'idle' };
  }
};

const installOf = (state: UpdateFlowState): UpdateInstall =>
  state.phase === 'armed' ? 'armed' : state.phase === 'installing' ? 'installing' : 'idle';

function snapshot(): UpdateSnapshot {
  return {
    currentVersion: app.getVersion(),
    available,
    download: downloadOf(flow),
    installKind,
    install: installOf(flow),
  };
}

/** The running version's own release notes, for the version number's "What's new" popup. */
export interface VersionNotes {
  version: string;
  notes: string | null;
  releaseUrl: string | null;
}

let notesCache: { version: string; at: number; value: VersionNotes } | null = null;
const NOTES_TTL_MS = 10 * 60 * 1000;

async function versionNotes(): Promise<VersionNotes | null> {
  const version = app.getVersion();
  if (notesCache && notesCache.version === version && Date.now() - notesCache.at < NOTES_TTL_MS) return notesCache.value;
  try {
    // The release tag is not the app version exactly (v1.11 for 1.11.0), so the
    // releases are matched by their numbers.
    const response = await net.fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases?per_page=30`, {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const releases = (await response.json()) as unknown;
    if (!Array.isArray(releases)) return null;
    const release = releases.find(
      (raw): raw is Record<string, unknown> =>
        !!raw && typeof raw === 'object' && typeof (raw as Record<string, unknown>).tag_name === 'string' &&
        tagNamesVersion((raw as Record<string, unknown>).tag_name as string, version),
    );
    if (!release) return null;
    const value: VersionNotes = {
      version,
      notes: typeof release.body === 'string' && release.body.trim() ? release.body : null,
      releaseUrl: typeof release.html_url === 'string' ? release.html_url : null,
    };
    notesCache = { version, at: Date.now(), value };
    return value;
  } catch {
    // Offline or rate-limited: the popup says there is nothing to show and offers the releases page.
    return null;
  }
}

/** The flow's only door: every change goes through the state machine and is pushed to the page. */
function setFlow(event: UpdateFlowEvent): void {
  const next = reduceUpdateFlow(flow, event);
  if (next === flow) return;
  flow = next;
  push(snapshot());
}

/** Asks GitHub for the latest release; a failed check changes nothing and the next one tries again. */
export function checkForUpdate(): Promise<void> {
  checking ??= (async () => {
    try {
      const response = await net.fetch(LATEST_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        cache: 'no-store',
      });
      // 404: the repository has no release yet.
      if (!response.ok) return;
      const next = readRelease(await response.json(), app.getVersion(), installKind, process.arch);
      const unchanged = next?.version === available?.version && next?.asset?.url === available?.asset?.url;
      // The same release again: nothing to do, unless its download failed - then this is the retry.
      // An installer already downloaded or armed is never fetched a second time.
      if (unchanged && flow.phase !== 'failed') return;
      // A newer release than the one being downloaded, or none at all any more.
      if (isUnderway(flow) && flow.version !== next?.version) cancelDownload();
      available = next;
      if (!next) {
        readyFile = null;
        setFlow({ type: 'none' });
        return;
      }
      setFlow({ type: 'found', version: next.version, installable: Boolean(next.asset) });
      // The automatic part: an installer for this machine starts downloading at once,
      // with no dialog and nothing to press.
      if (flow.phase === 'downloading') void startDownload();
    } catch {
      // Offline or rate-limited: try again at the next check.
    } finally {
      checking = null;
    }
  })();
  return checking;
}

/** Leftovers from an earlier session: a finished installer is only ever offered by the session that downloaded it. */
function clearUpdatesDir(): void {
  const dir = updatesDir();
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) rmSync(join(dir, name), { force: true, recursive: true });
}

/** Downloads the released installer into the app's own folder and verifies it. No dialog, no prompt. */
async function startDownload(): Promise<void> {
  const update = available;
  const asset = update?.asset;
  if (!update || !asset || abort) return;
  if (flow.phase !== 'downloading' || flow.version !== update.version) return;

  const controller = new AbortController();
  abort = controller;
  const dir = updatesDir();
  mkdirSync(dir, { recursive: true });
  const target = join(dir, asset.name);
  const partial = `${target}.part`;
  setFlow({ type: 'progress', fraction: 0 });

  const out = createWriteStream(partial);
  try {
    const response = await net.fetch(asset.url, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status}`);
    const total = asset.size ?? (Number(response.headers.get('content-length')) || null);
    const hash = createHash('sha256');
    const reader = response.body.getReader();
    let written = 0;
    let lastReport = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      written += value.byteLength;
      if (!out.write(value)) await once(out, 'drain');
      const now = Date.now();
      if (total && now - lastReport >= PROGRESS_INTERVAL_MS) {
        lastReport = now;
        setFlow({ type: 'progress', fraction: Math.min(written / total, 1) });
      }
    }
    await new Promise<void>((resolve, reject) => out.end((error?: Error | null) => (error ? reject(error) : resolve())));
    if (asset.size !== null && written !== asset.size) throw new Error('The download is incomplete. Try again.');
    if (asset.sha256 && hash.digest('hex') !== asset.sha256) throw new Error('The download failed its SHA-256 check.');
    await rm(target, { force: true });
    await rename(partial, target);
    if (available !== update) return;
    // The only place a file becomes installable: after its size and digest checked out.
    readyFile = target;
    setFlow({ type: 'verified' });
    installVerified();
  } catch (error) {
    out.destroy();
    await rm(partial, { force: true }).catch(() => {});
    if (available !== update) return;
    if (controller.signal.aborted) setFlow({ type: 'cancelled' });
    else setFlow({ type: 'failed', message: error instanceof Error ? error.message : 'Download failed' });
  } finally {
    if (abort === controller) abort = null;
  }
}

function cancelDownload(): void {
  abort?.abort();
  abort = null;
  setFlow({ type: 'cancelled' });
}

/**
 * A freshly verified installer: with nothing playing it runs at once; with music
 * playing it is armed, and the page offers "Update ready - restart" while the
 * app's own quit runs it.
 */
function installVerified(): void {
  if (flow.phase !== 'verified') return;
  if (afterVerified(wantQuietInstall()) === 'arm') {
    setFlow({ type: 'armed' });
    return;
  }
  void install();
}

/** Whether the user would rather not be interrupted right now. */
function wantQuietInstall(): boolean {
  try {
    return playing();
  } catch {
    return false;
  }
}

/**
 * Starts the downloaded installer, detached, so it outlives this app. Resolves
 * once the installer is running; rejects when it never started or fell over at
 * once with an error, in which case the app stays open and the dialog offers Retry.
 */
function startInstaller(command: string, args: string[]): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(grace);
      clearTimeout(giveUp);
      child.removeAllListeners('spawn');
      child.removeAllListeners('error');
      child.removeAllListeners('exit');
      if (error) {
        child.kill();
        reject(error);
      } else {
        // Outlives us: no pipes, no child handle holding the app open.
        child.unref();
        resolve();
      }
    };
    // A spawn that never reports either way (a hung antivirus scan, say) is taken as started:
    // the app must not hold a quit hostage to it.
    const giveUp = setTimeout(() => finish(), SPAWN_TIMEOUT_MS);
    // How long the installer has to fall over before the app quits behind it.
    const grace = setTimeout(() => finish(), INSTALLER_GRACE_MS);
    child.once('error', (error) => finish(error));
    child.once('spawn', () => {
      child.once('exit', (code) => {
        // 0: it finished quickly and fine (nothing left to wait for). Anything else: it failed.
        finish(code === 0 ? undefined : new Error(`The installer stopped with code ${code ?? 'unknown'}.`));
      });
    });
  });
}

/** Puts a new AppImage in place of the running one: the same folder, atomically, executable. */
function replaceAppImage(file: string): string {
  const current = process.env.APPIMAGE;
  if (!current) throw new Error('ANXHIFY isn’t running from an AppImage.');
  const staged = `${current}.update`;
  copyFileSync(file, staged);
  chmodSync(staged, 0o755);
  renameSync(staged, current);
  return current;
}

/**
 * Runs the downloaded installer for this kind of install. Returns false when
 * there is nothing to install (or an install already started). On success the
 * app is on its way out: the installer takes over and starts the new version.
 */
async function install(): Promise<boolean> {
  if (handingOver || handedOver) return false;
  const file = readyFile;
  if (flow.phase !== 'verified' && flow.phase !== 'armed') return false;
  if (!file || !existsSync(file)) {
    setFlow({ type: 'failed', message: 'The downloaded installer is gone. Download it again.' });
    return false;
  }
  // A development run isn't installed anywhere: show the file instead of installing over the real app.
  if (!app.isPackaged) {
    shell.showItemInFolder(file);
    return true;
  }
  handingOver = true;
  setFlow({ type: 'installing' });
  try {
    const command = installerCommand(installKind, file);
    if (installKind === 'appimage') {
      const current = replaceAppImage(file);
      app.relaunch({ execPath: current, args: process.argv.slice(1) });
      handedOver = true;
      app.quit();
    } else if (command) {
      await startInstaller(command.command, command.args);
      handedOver = true;
      // The .deb passes to the system's package installer; everything else has taken over.
      if (installKind !== 'deb') app.quit();
    } else {
      throw new Error('This install can’t update itself.');
    }
    handingOver = false;
    return true;
  } catch (error) {
    handingOver = false;
    const message = error instanceof Error ? error.message : 'Couldn’t start the installer';
    setFlow({ type: 'failed', message });
    return false;
  }
}

/**
 * Runs the armed installer as the app quits. The quit is held back for the
 * moment the installer needs to start, so a failed start is reported instead of
 * quitting into nothing; if it can't start, the quit goes through anyway.
 */
async function installOnQuitNow(): Promise<void> {
  if (quittingForUpdate || handedOver || handingOver) return;
  if (!installOnQuit(flow)) return;
  quittingForUpdate = true;
  const started = await install();
  if (!started) {
    // Nothing to install after all (the file vanished): let the quit through.
    quittingForUpdate = false;
    app.quit();
  }
}

/** The page's door to updates (preload.ts's `anxhifyDesktop.updates`), and the checks themselves. */
export function serveUpdates(window: () => BrowserWindow | null, fromPage: FromPage, host: UpdateHost = {}): void {
  playing = host.isPlaying ?? (() => false);
  push = (value) => {
    const contents = window()?.webContents;
    if (contents && !contents.isDestroyed()) contents.send('anxhify-update:event', value);
  };

  ipcMain.handle('anxhify-update:snapshot', (event) => (fromPage(event) ? snapshot() : null));
  ipcMain.handle('anxhify-update:check', async (event) => {
    if (!fromPage(event)) return null;
    await checkForUpdate();
    return snapshot();
  });
  ipcMain.handle('anxhify-update:download', (event) => {
    if (!fromPage(event)) return;
    // The dialog's Retry: the same background download the automatic flow uses.
    if (flow.phase !== 'downloading' && available?.asset) {
      setFlow({ type: 'found', version: available.version, installable: true });
      void startDownload();
    }
  });
  ipcMain.handle('anxhify-update:cancel', (event) => {
    if (fromPage(event)) cancelDownload();
  });
  ipcMain.handle('anxhify-update:install', async (event) => (fromPage(event) ? install() : false));
  ipcMain.handle('anxhify-update:open-release', (event) => {
    if (fromPage(event)) openExternally(available?.releaseUrl ?? RELEASES_PAGE);
  });
  ipcMain.handle('anxhify-update:notes', (event) => (fromPage(event) ? versionNotes() : null));

  // The armed installer runs when the app quits; the quit waits only for it to start.
  app.on('before-quit', (event) => {
    if (!installOnQuit(flow) || quittingForUpdate || handedOver || handingOver) return;
    event.preventDefault();
    void installOnQuitNow();
  });

  try {
    clearUpdatesDir();
  } catch {
    // A file still held open; it's replaced by the next download.
  }
  setTimeout(() => void checkForUpdate(), FIRST_CHECK_DELAY_MS);
  setInterval(() => void checkForUpdate(), CHECK_INTERVAL_MS).unref();
}
