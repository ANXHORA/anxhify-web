// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateSnapshot } from '@/desktop';

const { updates, emit } = vi.hoisted(() => {
  let listener: ((snapshot: UpdateSnapshot) => void) | null = null;
  return {
    updates: {
      snapshot: vi.fn(async () => null as UpdateSnapshot | null),
      check: vi.fn(),
      download: vi.fn(async () => {}),
      cancel: vi.fn(async () => {}),
      install: vi.fn(async () => true),
      openRelease: vi.fn(async () => {}),
      onChange: vi.fn((callback: (snapshot: UpdateSnapshot) => void) => {
        listener = callback;
        return () => {
          listener = null;
        };
      }),
    },
    emit: (snapshot: UpdateSnapshot) => listener?.(snapshot),
  };
});

vi.mock('@/desktop', () => ({ desktop: { platform: 'win32', updates, openExternal: vi.fn() } }));

const { SoftwareUpdateHost } = await import('./UpdateDialog');
const { parseBlocks } = await import('./ReleaseNotes');
const { openUpdateDialog, resetSoftwareUpdateForTests } = await import('./softwareUpdate');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const snapshot = (
  download: UpdateSnapshot['download'] = { state: 'idle' },
  version = '1.12',
  install: UpdateSnapshot['install'] = 'idle',
): UpdateSnapshot => ({
  currentVersion: '1.11.0',
  installKind: 'nsis',
  install,
  download,
  available: {
    version,
    releaseUrl: `https://github.com/ANXHORA/anxhify-releases/releases/tag/v${version}`,
    notes: '## Fixes\n- **Bit-Perfect** works again\n- See https://example.com',
    asset: { name: `ANXHIFY-${version}.0-win-x64.exe`, url: 'https://example.com/a.exe', size: 1, sha256: null },
  },
});

beforeEach(() => {
  resetSoftwareUpdateForTests();
  vi.clearAllMocks();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<SoftwareUpdateHost />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const dialog = () => document.querySelector('[role=dialog]');
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === label)!;
const click = (el: Element) => act(() => (el as HTMLElement).click());
const push = (value: UpdateSnapshot) => act(() => emit(value));
/** The app updates itself, so the popup only ever opens because the user asked. */
const ask = () => act(() => openUpdateDialog());

describe('SoftwareUpdateHost', () => {
  it('never opens by itself: updates download and install without a dialog', () => {
    push(snapshot());
    expect(dialog()).toBeNull();
    push(snapshot({ state: 'downloading', fraction: 0.4 }));
    expect(dialog()).toBeNull();
    push(snapshot({ state: 'ready' }, '1.12', 'armed'));
    expect(dialog()).toBeNull();
    push(snapshot({ state: 'ready' }, '1.12', 'installing'));
    expect(dialog()).toBeNull();
  });

  it('shows the release and its notes when the user asks', () => {
    push(snapshot());
    ask();
    expect(dialog()?.textContent).toContain('Software Update');
    expect(dialog()?.textContent).toContain('ANXHIFY 1.12 is downloading. You have 1.11.0.');
    expect(dialog()?.querySelector('strong')?.textContent).toBe('Bit-Perfect');
    click(button('Download Now'));
    expect(updates.download).toHaveBeenCalledOnce();
  });

  it('shows progress while downloading, and Cancel stops it', () => {
    push(snapshot({ state: 'downloading', fraction: 0.4 }));
    ask();
    expect(dialog()?.textContent).toContain('Downloading ANXHIFY 1.12…');
    expect(document.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('40');
    click(button('Cancel'));
    expect(updates.cancel).toHaveBeenCalledOnce();
  });

  it('offers to restart when the verified installer is waiting for the app to quit', () => {
    push(snapshot({ state: 'ready' }, '1.12', 'armed'));
    ask();
    expect(dialog()?.textContent).toContain('ANXHIFY 1.12 is ready and installs when ANXHIFY closes.');
    click(button('Restart Now'));
    expect(updates.install).toHaveBeenCalledOnce();
  });

  it('offers Install Now once downloaded and hands over at once otherwise', () => {
    push(snapshot({ state: 'ready' }));
    ask();
    expect(dialog()?.textContent).toContain('ANXHIFY will close, update and open again.');
    click(button('Install Now'));
    expect(updates.install).toHaveBeenCalledOnce();
  });

  it('asks nothing of the user while the installer takes over', () => {
    push(snapshot({ state: 'ready' }, '1.12', 'installing'));
    ask();
    expect(dialog()?.textContent).toContain('Installing ANXHIFY 1.12…');
    expect([...document.querySelectorAll('[role=dialog] button')]).toHaveLength(0);
  });

  it('offers Try Again and the release page after a failure', () => {
    push(snapshot({ state: 'failed', message: 'The download failed its SHA-256 check.' }));
    ask();
    expect(dialog()?.textContent).toContain('The download failed its SHA-256 check.');
    click(button('Open Releases Page'));
    expect(updates.openRelease).toHaveBeenCalledOnce();
    click(button('Try Again'));
    expect(updates.download).toHaveBeenCalledOnce();
  });

  it('closes for good once the release is gone', () => {
    push(snapshot());
    ask();
    expect(dialog()).not.toBeNull();
    push({ ...snapshot(), available: null });
    expect(dialog()).toBeNull();
    ask();
    expect(dialog()).toBeNull();
  });
});

describe('parseBlocks', () => {
  it('reads headings, lists and paragraphs, and drops HTML comments', () => {
    expect(parseBlocks("<!-- template -->\n## What's Changed\n* One\n* Two\n  continued\n\nFull text\nhere")).toEqual([
      { kind: 'heading', text: "What's Changed" },
      { kind: 'list', items: ['One', 'Two continued'] },
      { kind: 'paragraph', text: 'Full text here' },
    ]);
  });
});
