// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEW_ERA_KEYS } from '@/newera/storage';
import NewEraIntro from './NewEraIntro';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

/** Mounts the welcome and lets its lazy dust finish loading, all inside act(). */
async function mount(props: { onLeaveStart?: () => void; onDone?: () => void }) {
  await act(async () => {
    root.render(<NewEraIntro onLeaveStart={props.onLeaveStart ?? (() => {})} onDone={props.onDone ?? (() => {})} />);
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

const buttonWith = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;

describe('the 2027 welcome', () => {
  it('is a labelled dialog with the year, the way in and a way out', async () => {
    await mount({});
    const dialog = document.querySelector('[data-newera-overlay="intro"]');
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.getAttribute('aria-labelledby')).toBe('newera-title');
    expect(document.body.textContent).toContain('ENTER THE NEW ERA');
    expect(buttonWith('Skip')).toBeTruthy();
    expect(document.body.textContent).toContain('2027');
  });

  it('leaves at once on Skip, and remembers that it was seen', async () => {
    const onDone = vi.fn();
    const onLeave = vi.fn();
    await mount({ onDone, onLeaveStart: onLeave });
    act(() => buttonWith('Skip').click());
    expect(localStorage.getItem(NEW_ERA_KEYS.intro)).toBe('1');
    expect(onDone).toHaveBeenCalledOnce();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('enters the new era: remembers it, brings the app forward, then goes', async () => {
    const onDone = vi.fn();
    const onLeave = vi.fn();
    await mount({ onDone, onLeaveStart: onLeave });
    vi.useFakeTimers();
    act(() => buttonWith('ENTER THE NEW ERA').click());
    expect(localStorage.getItem(NEW_ERA_KEYS.intro)).toBe('1');
    expect(onLeave).toHaveBeenCalledOnce();
    expect(onDone).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('skips on Escape and remembers it', async () => {
    const onDone = vi.fn();
    await mount({ onDone });
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(onDone).toHaveBeenCalledOnce();
    expect(localStorage.getItem(NEW_ERA_KEYS.intro)).toBe('1');
  });

  it('leaves exactly once, however many times it is asked', async () => {
    const onDone = vi.fn();
    await mount({ onDone });
    act(() => {
      buttonWith('Skip').click();
      buttonWith('Skip').click();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onDone).toHaveBeenCalledOnce();
  });
});