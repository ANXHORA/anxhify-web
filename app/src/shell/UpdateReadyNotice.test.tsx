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

const { UpdateReadyNotice } = await import('./UpdateReadyNotice');
const { resetSoftwareUpdateForTests } = await import('./softwareUpdate');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const snapshot = (
  install: UpdateSnapshot['install'],
  download: UpdateSnapshot['download'] = { state: 'ready' },
): UpdateSnapshot => ({
  currentVersion: '1.11.0',
  installKind: 'nsis',
  install,
  download,
  available: {
    version: '1.12',
    releaseUrl: 'https://github.com/ANXHORA/anxhify-releases/releases/tag/v1.12',
    notes: null,
    asset: { name: 'ANXHIFY-1.12.0-win-x64.exe', url: 'https://example.com/a.exe', size: 1, sha256: null },
  },
});

let host: HTMLDivElement;
let root: Root;

const notice = () => document.querySelector('[role=status]');
const push = (value: UpdateSnapshot) => act(() => emit(value));

beforeEach(() => {
  resetSoftwareUpdateForTests();
  vi.clearAllMocks();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<UpdateReadyNotice />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('UpdateReadyNotice', () => {
  it('stays out of the way while the update downloads or installs at once', () => {
    push(snapshot('idle', { state: 'downloading', fraction: 0.5 }));
    expect(notice()).toBeNull();
    push(snapshot('idle'));
    expect(notice()).toBeNull();
    push(snapshot('installing'));
    expect(notice()).toBeNull();
  });

  it('says the update is ready to restart once it is armed, and restarts on the button', () => {
    push(snapshot('armed'));
    expect(notice()?.textContent).toContain('Update ready - restart');
    const restart = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Restart Now')!;
    act(() => restart.click());
    expect(updates.install).toHaveBeenCalledOnce();
  });

  it('can be dismissed until the next release', () => {
    push(snapshot('armed'));
    const dismiss = document.querySelector('button[aria-label=Dismiss]')!;
    act(() => (dismiss as HTMLElement).click());
    expect(notice()).toBeNull();
    // The same release coming back does not nag again.
    push(snapshot('armed'));
    expect(notice()).toBeNull();
  });
});
