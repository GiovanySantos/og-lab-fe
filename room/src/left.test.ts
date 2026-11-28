import { afterEach, describe, expect, it, vi } from 'vitest';

import type { MessagePeer } from './handshake';
import { type LeftWindow, closeRoom } from './left';

const appOrigin = 'https://app.oglab.example';

function writeSdkKeys(): void {
  sessionStorage.setItem('WEB_CLIENT_TK', btoa('fake-registrant-token'));
  localStorage.setItem('WEB-CLIENT_MTK', 'fake-meeting-token');
}

function framedWindow() {
  const parent = { postMessage: vi.fn<(message: unknown, targetOrigin: string) => undefined>() };
  const win: LeftWindow = { postMessage: vi.fn(), parent, localStorage, sessionStorage };

  return { win, parent };
}

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('closeRoom', () => {
  it('clears the SDK keys and posts closed to the exact app origin', () => {
    const { win, parent } = framedWindow();

    writeSdkKeys();
    closeRoom(win, appOrigin);

    expect(sessionStorage.length + localStorage.length).toBe(0);
    expect(parent.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'status', value: 'closed' }, appOrigin);
  });

  it('clears the keys but posts nothing without a checked app origin', () => {
    const { win, parent } = framedWindow();

    writeSdkKeys();
    closeRoom(win, null);

    expect(sessionStorage.length + localStorage.length).toBe(0);
    expect(parent.postMessage).not.toHaveBeenCalled();
  });

  it('posts nothing outside a frame', () => {
    const postMessage = vi.fn<(message: unknown, targetOrigin: string) => undefined>();
    const top: LeftWindow = {
      postMessage,
      localStorage,
      sessionStorage,
      get parent(): MessagePeer {
        return top;
      },
    };

    closeRoom(top, appOrigin);

    expect(postMessage).not.toHaveBeenCalled();
  });

  it('runs when the page loads, here outside a frame', async () => {
    const postMessage = vi.spyOn(window, 'postMessage');

    writeSdkKeys();
    vi.resetModules();
    await import('./left');

    expect(sessionStorage.length + localStorage.length).toBe(0);
    expect(postMessage).not.toHaveBeenCalled();
  });
});
