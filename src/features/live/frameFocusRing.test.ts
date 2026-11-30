import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type FrameRing, followFrameFocus, frameFocusAttribute, trackInputModality } from './frameFocusRing';

let host: HTMLDivElement;
let frame: HTMLIFrameElement;
let elsewhere: HTMLButtonElement;
let ring: FrameRing;

function press(init: KeyboardEventInit = { key: 'Enter' }): void {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));
}

function pointerDown(): void {
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
}

/**
 * Focus entering the frame as a browser shows it to the page: `activeElement` becomes the
 * frame and the frame element gets a `focus` event, which jsdom does not fire for a frame.
 */
function enterFrame(): void {
  frame.focus();
  frame.dispatchEvent(new FocusEvent('focus'));
}

function hasRing(): boolean {
  return host.hasAttribute(frameFocusAttribute);
}

beforeEach(() => {
  trackInputModality(document);
  host = document.createElement('div');
  frame = document.createElement('iframe');
  elsewhere = document.createElement('button');
  host.append(frame);
  document.body.append(host, elsewhere);
  ring = followFrameFocus(host, frame);
});

afterEach(() => {
  ring.stop();
  host.remove();
  elsewhere.remove();
  vi.useRealTimers();
});

describe('followFrameFocus', () => {
  it('rings the host when focus enters the frame after a key press, and stops when it leaves', () => {
    press();
    enterFrame();
    expect(hasRing()).toBe(true);

    elsewhere.focus();
    expect(hasRing()).toBe(false);
  });

  it('never rings after a pointer press, the click that joins included', () => {
    pointerDown();
    enterFrame();

    expect(hasRing()).toBe(false);
  });

  it('rings again when Tab brings focus back into the frame', () => {
    pointerDown();
    enterFrame();
    elsewhere.focus();

    press({ key: 'Tab', shiftKey: true });
    enterFrame();

    expect(hasRing()).toBe(true);
  });

  it('counts the pointer moving into the frame as a pointer press, since its clicks stay inside it', () => {
    press({ key: 'Tab' });
    frame.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    enterFrame();

    expect(hasRing()).toBe(false);
  });

  it('ignores a shortcut with Alt, Ctrl or Meta, as the browsers do', () => {
    pointerDown();
    press({ key: 'ArrowLeft', altKey: true });
    press({ key: 'c', ctrlKey: true });
    press({ key: 'r', metaKey: true });
    enterFrame();

    expect(hasRing()).toBe(false);
  });

  it('keeps the ring while focus stays in the frame, whatever the page sees meanwhile', () => {
    vi.useFakeTimers();
    press();
    enterFrame();
    frame.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    window.dispatchEvent(new Event('blur'));
    vi.runOnlyPendingTimers();

    expect(hasRing()).toBe(true);
  });

  it('reads focus again once the window has lost it to the frame', () => {
    vi.useFakeTimers();
    press();
    frame.focus();
    expect(hasRing()).toBe(false);

    window.dispatchEvent(new Event('blur'));
    vi.runOnlyPendingTimers();

    expect(hasRing()).toBe(true);
  });

  it('reads focus when asked, as after the client moves focus into the frame itself', () => {
    press();
    frame.focus();
    ring.check();

    expect(hasRing()).toBe(true);
  });

  it('removes the ring and stops listening once stopped', () => {
    press();
    enterFrame();
    ring.stop();

    expect(hasRing()).toBe(false);

    elsewhere.focus();
    press();
    enterFrame();
    expect(hasRing()).toBe(false);
  });
});
