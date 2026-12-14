import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RoomStatus, RoomView } from './handshake';
import { clearSdkStorage } from './sdkStorage';
import { testJoin, testSecrets, testStart } from './test/testJoin';
import { createZoomRoom, refusalGraceMs } from './zoomRoom';

type Listener = (payload: unknown) => void;
type Options = Readonly<Record<string, unknown>>;

function isCallback(value: unknown): value is (payload: unknown) => void {
  return typeof value === 'function';
}

/** The options Zoom got, once its two callbacks are checked and set aside. */
function withCallbacks(options: Options | undefined): Options {
  const { success, error, ...data } = options ?? {};

  expect(isCallback(success)).toBe(true);
  expect(isCallback(error)).toBe(true);
  return data;
}

/** Calls the SDK option `name` when it is a callback, as Zoom does on success or failure. */
function callBack(options: Options, name: 'success' | 'error', payload?: unknown): void {
  const callback = options[name];

  if (isCallback(callback)) {
    callback(payload);
  }
}

// Doubles of the two SDK entry points: nothing here reaches Zoom.
const sdk = vi.hoisted(() => {
  const componentListeners = new Map<string, Listener>();
  const clientListeners = new Map<string, Listener>();
  const componentInit = vi.fn<(options: Options) => Promise<string>>(() => Promise.resolve(''));
  const client = {
    // As 6.10.5 does: `on` throws a TypeError until `init` has resolved (B1, T9).
    on: vi.fn((event: string, listener: Listener) => {
      if (!componentInit.mock.settledResults.some((result) => result.type === 'fulfilled')) {
        throw new TypeError("Cannot read properties of undefined (reading 'on')");
      }
      componentListeners.set(event, listener);
    }),
    init: componentInit,
    join: vi.fn<(options: Options) => Promise<string>>(() => Promise.resolve('')),
    leaveMeeting: vi.fn(() => Promise.resolve('')),
    getCurrentUser: vi.fn((): { readonly isHold: boolean } | null => ({ isHold: false })),
    getCurrentMeetingInfo: vi.fn((): unknown => ({ lang: 'pt-PT' })),
    updateVideoOptions: vi.fn<(options: Options) => void>(),
  };
  const embedded = { createClient: vi.fn(() => client), destroyClient: vi.fn() };
  const zoomMtg = {
    preLoadWasm: vi.fn(),
    prepareWebSDK: vi.fn(),
    i18n: {
      load: vi.fn<(language: string) => Promise<void>>(() => Promise.resolve()),
      onLoad: vi.fn<(callback: (result: 'success' | 'timeout') => void) => void>(),
    },
    // With callbacks, Client View's init answers through `success` or `error`.
    init: vi.fn<(options: Options) => Promise<void>>((options) => {
      callBack(options, 'success');
      return Promise.resolve();
    }),
    join: vi.fn<(options: Options) => Promise<void>>(() => Promise.resolve()),
    leaveMeeting: vi.fn<(options: Options) => undefined>(() => undefined),
    inMeetingServiceListener: vi.fn((event: string, listener: Listener) => {
      clientListeners.set(event, listener);
    }),
  };

  return { client, embedded, zoomMtg, componentListeners, clientListeners };
});

vi.mock('@zoom/meetingsdk/embedded', () => ({ default: sdk.embedded }));
vi.mock('@zoom/meetingsdk', () => ({ ZoomMtg: sdk.zoomMtg }));

const leaveUrl = 'http://127.0.0.1:5174/left.html';

function element(id: string): HTMLElement {
  const found = document.getElementById(id);

  if (found === null) {
    throw new Error(`#${id} is missing`);
  }
  return found;
}

function setUp() {
  document.body.innerHTML = '<div id="zoom-root"></div><div id="zoom-chat"></div>';
  const root = element('zoom-root');
  const chatAnchor = element('zoom-chat');
  const statuses: RoomStatus[] = [];
  const room = createZoomRoom({
    root,
    chatAnchor,
    leaveUrl,
    report: (status) => {
      statuses.push(status);
    },
    clearStorage: () => {
      clearSdkStorage(window);
    },
  });
  const join = (view: RoomView) => room.join({ view, join: testJoin });
  const start = (view: RoomView) => room.join({ view, start: testStart });

  return { room, root, chatAnchor, statuses, join, start };
}

/** Every key and value in both storages, with base64 values decoded as the SDK writes them. */
function storedText(): string {
  const parts: string[] = [];

  for (const storage of [localStorage, sessionStorage]) {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index) ?? '';
      const value = storage.getItem(key) ?? '';

      parts.push(key, value, decoded(value));
    }
  }
  return parts.join('\n');
}

function decoded(value: string): string {
  try {
    return atob(value);
  } catch {
    return '';
  }
}

/** What the 6.10.5 bundle keeps during a session, `tk` in plain text included. */
function writeSdkKeys(): void {
  sessionStorage.setItem('WEB_CLIENT_TK', btoa(testJoin.registrantToken));
  sessionStorage.setItem('WEB_CLIENT_ZSK', btoa(testJoin.signature));
  localStorage.setItem('WEB-CLIENT_MTK', testJoin.passcode);
}

function expectNoSdkTrace(): void {
  const text = storedText();

  expect(text).not.toMatch(/WEB[-_]CLIENT/);
  for (const secret of testSecrets) {
    expect(text).not.toContain(secret);
  }
}

function deferred() {
  const handlers = { resolve: (): void => undefined };
  const promise = new Promise<void>((resolve) => {
    handlers.resolve = resolve;
  });

  return {
    promise,
    resolve: () => {
      handlers.resolve();
    },
  };
}

/** Zoom rejects with a plain object carrying `errorCode`; an Error with the same fields reads alike. */
function zoomError(fields: Readonly<Record<string, unknown>>): Error {
  return Object.assign(new Error('Zoom refused the join.'), fields);
}

function fire(listeners: Map<string, Listener>, event: string, payload: unknown): void {
  const listener = listeners.get(event);

  if (listener === undefined) {
    throw new Error(`no listener for ${event}`);
  }
  listener(payload);
}

beforeEach(() => {
  vi.resetAllMocks();
  sdk.componentListeners.clear();
  sdk.clientListeners.clear();
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute('data-view');
  document.documentElement.lang = 'pt-BR';
});

describe('Component View', () => {
  it('reports connecting, clears the SDK keys before init and starts with the pinned options', async () => {
    const { root, chatAnchor, statuses, join } = setUp();
    let keysAtInit = 'unread';

    writeSdkKeys();
    sdk.client.init.mockImplementationOnce(() => {
      keysAtInit = storedText();
      return Promise.resolve('');
    });

    await join('component');

    expect(statuses[0]).toBe('connecting');
    expect(keysAtInit).toBe('');
    expect(sdk.client.init).toHaveBeenCalledOnce();

    const options = sdk.client.init.mock.calls[0]?.[0] ?? {};

    expect(options['zoomAppRoot']).toBe(root);
    expect(options['language']).toBe('pt-PT');
    expect(options['patchJsMedia']).toBe(false);
    expect(options['leaveOnPageUnload']).toBe(true);
    expect(options['customize']).toEqual({
      video: { isResizable: false, popper: { disableDraggable: true }, defaultViewType: 'speaker' },
      chat: {
        popper: {
          disableDraggable: true,
          anchorReference: 'anchorEl',
          anchorElement: chatAnchor,
          placement: 'bottom-start',
        },
      },
    });
    expect(document.documentElement.getAttribute('data-view')).toBe('component');
    expect(sdk.zoomMtg.init).not.toHaveBeenCalled();
  });

  it('opens in speaker view, where Zoom keeps Reactions and the raised hand on the toolbar (owner, 2026-11-29)', async () => {
    const { join } = setUp();

    await join('component');

    expect(sdk.client.init.mock.calls[0]?.[0]?.['customize']).toMatchObject({
      video: { defaultViewType: 'speaker' },
    });
  });

  it('maps the join data: password is the passcode and tk the registrant token, nothing more', async () => {
    const { join } = setUp();

    await join('component');

    expect(sdk.client.join).toHaveBeenCalledExactlyOnceWith({
      meetingNumber: testJoin.meetingNumber,
      password: testJoin.passcode,
      signature: testJoin.signature,
      userName: testJoin.userName,
      userEmail: testJoin.userEmail,
      tk: testJoin.registrantToken,
    });
  });

  it('claims nothing until Zoom answers the join', async () => {
    const { statuses, join } = setUp();
    const answer = deferred();

    sdk.client.join.mockImplementationOnce(() => answer.promise.then(() => ''));
    void join('component');
    await vi.waitFor(() => {
      expect(sdk.client.join).toHaveBeenCalledOnce();
    });
    fire(sdk.componentListeners, 'user-updated', []);

    expect(statuses).toEqual(['connecting']);

    answer.resolve();
    await vi.waitFor(() => {
      expect(statuses).toEqual(['connecting', 'connected']);
    });
  });

  it('reports waiting while the participant is on hold, then connected once admitted', async () => {
    const { statuses, join } = setUp();

    sdk.client.getCurrentUser.mockReturnValue({ isHold: true });
    await join('component');
    expect(statuses).toEqual(['connecting', 'waiting']);

    sdk.client.getCurrentUser.mockReturnValue({ isHold: false });
    fire(sdk.componentListeners, 'user-updated', []);
    expect(statuses).toEqual(['connecting', 'waiting', 'connected']);
  });

  it('follows connection-change through a reconnection', async () => {
    const { statuses, join } = setUp();

    await join('component');
    fire(sdk.componentListeners, 'connection-change', { state: 'Reconnecting' });
    fire(sdk.componentListeners, 'connection-change', { state: 'Connected' });

    expect(statuses).toEqual(['connecting', 'connected', 'reconnecting', 'connected']);
  });

  it('closes when Zoom ends the meeting, clears the SDK keys and reports nothing after it', async () => {
    const { statuses, join } = setUp();

    sdk.client.join.mockImplementationOnce(() => {
      writeSdkKeys();
      return Promise.resolve('');
    });
    await join('component');
    fire(sdk.componentListeners, 'connection-change', { state: 'Closed' });
    fire(sdk.componentListeners, 'connection-change', { state: 'Reconnecting' });

    expect(statuses).toEqual(['connecting', 'connected', 'closed']);
    expectNoSdkTrace();
  });

  it.each([
    ['an expired signature (3705)', { errorCode: 3705 }, 'expired'],
    ['a refused registration (3099)', { errorCode: 3099 }, 'join-failed'],
    ['a code given as text', { errorCode: '3705' }, 'expired'],
    ['an error without a code', { type: 'INVALID_PARAMETERS', reason: 'x' }, 'join-failed'],
  ] as const)('turns a join refused with %s into %s and clears the SDK keys', async (_case, fields, expected) => {
    const { statuses, join } = setUp();

    sdk.client.join.mockImplementationOnce(() => {
      writeSdkKeys();
      return Promise.reject(zoomError(fields));
    });
    await join('component');

    expect(statuses).toEqual(['connecting', expected]);
    expectNoSdkTrace();
  });

  it('turns a failed connection-change into its status', async () => {
    const { statuses, join } = setUp();

    await join('component');
    fire(sdk.componentListeners, 'connection-change', { state: 'Fail', errorCode: 3705 });

    expect(statuses).toEqual(['connecting', 'connected', 'expired']);
  });

  it('listens to Zoom only once init has resolved, and joins (B1)', async () => {
    const { statuses, join } = setUp();

    await join('component');

    expect(sdk.client.on).toHaveBeenCalledWith('connection-change', expect.any(Function));
    expect(sdk.client.on).toHaveBeenCalledWith('user-updated', expect.any(Function));
    expect(sdk.client.join).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['connecting', 'connected']);
  });

  it('the SDK double refuses a listener before init, as 6.10.5 does (control for B1)', () => {
    expect(() => {
      sdk.client.on('connection-change', () => undefined);
    }).toThrow(TypeError);
  });

  it('reports load-failed, tears the client down and never joins when init fails', async () => {
    const { statuses, join } = setUp();

    sdk.client.init.mockImplementationOnce(() => Promise.reject(new Error('CSP blocked a chunk')));
    await join('component');

    expect(statuses).toEqual(['connecting', 'load-failed']);
    expect(sdk.client.join).not.toHaveBeenCalled();
    expect(sdk.embedded.destroyClient).toHaveBeenCalledOnce();
  });

  it('reports load-failed when Zoom refuses a listener after init', async () => {
    const { statuses, join } = setUp();

    sdk.client.on.mockImplementationOnce(() => {
      throw new TypeError('no emitter');
    });
    await join('component');

    expect(statuses).toEqual(['connecting', 'load-failed']);
    expect(sdk.client.join).not.toHaveBeenCalled();
    expect(sdk.embedded.destroyClient).toHaveBeenCalledOnce();
  });

  it('still reports connected when Zoom has no current user to give yet', async () => {
    const { statuses, join } = setUp();

    sdk.client.getCurrentUser.mockImplementationOnce(() => {
      throw new Error('not in a meeting');
    });
    await join('component');
    fire(sdk.componentListeners, 'user-updated', []);

    expect(statuses).toEqual(['connecting', 'connected']);
  });

  it('reports load-failed when the client cannot be created', async () => {
    const { statuses, join } = setUp();

    sdk.embedded.createClient.mockImplementationOnce(() => {
      throw new Error('unsupported browser');
    });
    await join('component');

    expect(statuses).toEqual(['connecting', 'load-failed']);
  });

  it('leaves on request: it leaves the meeting, clears the SDK keys and reports closed once', async () => {
    const { room, statuses, join } = setUp();

    sdk.client.join.mockImplementationOnce(() => {
      writeSdkKeys();
      return Promise.resolve('');
    });
    await join('component');
    await room.leave();
    await room.leave();
    fire(sdk.componentListeners, 'connection-change', { state: 'Closed' });

    expect(sdk.client.leaveMeeting).toHaveBeenCalledOnce();
    expect(sdk.embedded.destroyClient).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['connecting', 'connected', 'closed']);
    expectNoSdkTrace();
  });

  it('still closes when leaving the meeting fails', async () => {
    const { room, statuses, join } = setUp();

    sdk.client.leaveMeeting.mockImplementationOnce(() => Promise.reject(new Error('not in a meeting')));
    await join('component');
    await room.leave();

    expect(sdk.embedded.destroyClient).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['connecting', 'connected', 'closed']);
  });

  it('never joins when the leave arrives while the SDK is loading', async () => {
    const { room, statuses, join } = setUp();
    const loaded = deferred();

    sdk.client.init.mockImplementationOnce(() => loaded.promise.then(() => ''));
    const joining = join('component');
    await vi.waitFor(() => {
      expect(sdk.client.init).toHaveBeenCalledOnce();
    });
    await room.leave();
    loaded.resolve();
    await joining;

    expect(sdk.client.join).not.toHaveBeenCalled();
    expect(sdk.embedded.destroyClient).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['connecting', 'closed']);
  });

  it('starts once, whatever a second join asks', async () => {
    const { join } = setUp();

    await join('component');
    await join('client');

    expect(sdk.embedded.createClient).toHaveBeenCalledOnce();
    expect(sdk.zoomMtg.init).not.toHaveBeenCalled();
  });

  it("gives the document the language Zoom loaded: pt-PT, or English when Zoom fell back (A11Y-H5)", async () => {
    const { join } = setUp();
    const answer = deferred();

    sdk.client.join.mockImplementationOnce(() => answer.promise.then(() => ''));
    sdk.client.getCurrentMeetingInfo.mockImplementationOnce(() => {
      throw new Error('no meeting yet');
    });
    const joining = join('component');
    await vi.waitFor(() => {
      expect(sdk.client.join).toHaveBeenCalledOnce();
    });
    expect(document.documentElement.lang).toBe('pt-PT');

    sdk.client.getCurrentMeetingInfo.mockReturnValue({ lang: 'en-US' });
    answer.resolve();
    await joining;

    expect(document.documentElement.lang).toBe('en');
  });

  it('measures the video again once a resize settles, and stops after leaving (A11Y-H2)', async () => {
    vi.useFakeTimers();
    const { room, root, join } = setUp();
    let rect = new DOMRect(0, 0, 960, 540);

    vi.spyOn(root, 'getBoundingClientRect').mockImplementation(() => rect);
    await join('component');
    expect(sdk.client.init.mock.calls[0]?.[0]?.['customize']).toMatchObject({
      video: { viewSizes: { default: { width: 960, height: 540 } } },
    });

    rect = new DOMRect(0, 0, 600, 337.5);
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(149);
    expect(sdk.client.updateVideoOptions).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(sdk.client.updateVideoOptions).toHaveBeenCalledExactlyOnceWith({
      viewSizes: { default: { width: 600, height: 337 } },
    });

    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(150);
    expect(sdk.client.updateVideoOptions).toHaveBeenCalledOnce();

    await room.leave();
    rect = new DOMRect(0, 0, 800, 450);
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(150);
    expect(sdk.client.updateVideoOptions).toHaveBeenCalledOnce();
  });

  it('compares with the size given to init, so a resize during init still reaches Zoom (A11Y-R N6)', async () => {
    vi.useFakeTimers();
    const { root, join } = setUp();
    let rect = new DOMRect(0, 0, 960, 540);

    vi.spyOn(root, 'getBoundingClientRect').mockImplementation(() => rect);
    sdk.client.init.mockImplementationOnce(() => {
      rect = new DOMRect(0, 0, 600, 337.5);
      return Promise.resolve('');
    });
    await join('component');

    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(150);
    expect(sdk.client.updateVideoOptions).toHaveBeenCalledExactlyOnceWith({
      viewSizes: { default: { width: 600, height: 337 } },
    });
  });
});

describe('Client View', () => {
  it('clears the SDK keys, then starts with the pinned options and the left.html leaveUrl', async () => {
    const { statuses, join } = setUp();
    let keysAtInit = 'unread';

    writeSdkKeys();
    sdk.zoomMtg.init.mockImplementationOnce((options) => {
      keysAtInit = storedText();
      callBack(options, 'success');
      return Promise.resolve();
    });

    await join('client');

    expect(statuses[0]).toBe('connecting');
    expect(keysAtInit).toBe('');
    expect(sdk.zoomMtg.preLoadWasm).toHaveBeenCalledOnce();
    expect(sdk.zoomMtg.prepareWebSDK).toHaveBeenCalledOnce();
    expect(sdk.zoomMtg.i18n.load).toHaveBeenCalledWith('pt-PT');
    expect(sdk.zoomMtg.init).toHaveBeenCalledOnce();
    expect(withCallbacks(sdk.zoomMtg.init.mock.calls[0]?.[0])).toEqual({
      leaveUrl,
      patchJsMedia: false,
      leaveOnPageUnload: true,
      disablePreview: true,
      enableWaitingRoomPreview: false,
    });
    expect(sdk.client.init).not.toHaveBeenCalled();
  });

  it("keeps Zoom's own view: speaker view is Component View's alone (control)", async () => {
    const { join } = setUp();

    await join('client');

    const options = withCallbacks(sdk.zoomMtg.init.mock.calls[0]?.[0]);

    expect(options).not.toHaveProperty('customize');
    expect(options).not.toHaveProperty('defaultViewType');
    expect(Object.values(options)).not.toContain('speaker');
  });

  it('maps the join data: passWord is the passcode and tk the registrant token, nothing more', async () => {
    const { join } = setUp();

    await join('client');

    expect(sdk.zoomMtg.join).toHaveBeenCalledOnce();
    expect(withCallbacks(sdk.zoomMtg.join.mock.calls[0]?.[0])).toEqual({
      meetingNumber: testJoin.meetingNumber,
      passWord: testJoin.passcode,
      signature: testJoin.signature,
      userName: testJoin.userName,
      userEmail: testJoin.userEmail,
      tk: testJoin.registrantToken,
    });
  });

  it.each([
    ['an expired signature (3705)', { method: 'join', status: false, errorCode: 3705 }, 'expired'],
    ['a refused registration (3099)', { method: 'join', status: false, errorCode: 3099 }, 'join-failed'],
    ['an error without a code', { method: 'join', status: false }, 'join-failed'],
  ] as const)(
    'turns %s, given after join resolved, into %s and not closed (H1)',
    async (_case, refusal, expected) => {
      vi.useFakeTimers();
      const { statuses, join } = setUp();
      let refuse: Listener = () => undefined;

      sdk.zoomMtg.join.mockImplementationOnce((options) => {
        writeSdkKeys();
        refuse = (payload) => {
          callBack(options, 'error', payload);
        };
        return Promise.resolve();
      });
      await join('client');
      fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 1 });
      refuse(refusal);
      fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 3 });
      vi.runAllTimers();

      expect(statuses).toEqual(['connecting', expected]);
      expectNoSdkTrace();
    },
  );

  it('lets a refusal that follows the disconnection name the reason (H1)', async () => {
    vi.useFakeTimers();
    const { statuses, join } = setUp();
    let refuse: Listener = () => undefined;

    sdk.zoomMtg.join.mockImplementationOnce((options) => {
      refuse = (payload) => {
        callBack(options, 'error', payload);
      };
      return Promise.resolve();
    });
    await join('client');
    fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 3 });
    vi.advanceTimersByTime(refusalGraceMs - 1);
    refuse({ errorCode: 3705 });
    vi.advanceTimersByTime(1);

    expect(statuses).toEqual(['connecting', 'expired']);
  });

  it('closes when the meeting disconnects before the person got in and no refusal follows', async () => {
    vi.useFakeTimers();
    const { statuses, join } = setUp();

    await join('client');
    fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 3 });
    vi.advanceTimersByTime(refusalGraceMs - 1);
    expect(statuses).toEqual(['connecting']);

    vi.advanceTimersByTime(1);
    expect(statuses).toEqual(['connecting', 'closed']);
  });

  it.each([
    ['the waiting room', 'onUserIsInWaitingRoom', { isInWaitingRoom: true, self: true }, 'waiting'],
    ['the class', 'onMeetingStatus', { meetingStatus: 2 }, 'connected'],
  ] as const)(
    'does not close when the person reaches %s within the grace after an early disconnection (M1)',
    async (_case, event, payload, reached) => {
      vi.useFakeTimers();
      const { statuses, join } = setUp();

      await join('client');
      fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 3 });
      vi.advanceTimersByTime(refusalGraceMs - 1);
      fire(sdk.clientListeners, event, payload);
      vi.runAllTimers();

      expect(statuses).toEqual(['connecting', reached]);
    },
  );

  it('closes at once when the meeting disconnects after the waiting room', async () => {
    const { statuses, join } = setUp();

    await join('client');
    fire(sdk.clientListeners, 'onUserIsInWaitingRoom', { isInWaitingRoom: true, self: true });
    fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 3 });

    expect(statuses).toEqual(['connecting', 'waiting', 'closed']);
  });

  it('reports load-failed and never joins when init answers through its error callback', async () => {
    const { statuses, join } = setUp();

    sdk.zoomMtg.init.mockImplementationOnce((options) => {
      callBack(options, 'error', { method: 'init', status: false, errorCode: 1 });
      return Promise.resolve();
    });
    await join('client');

    expect(statuses).toEqual(['connecting', 'load-failed']);
    expect(sdk.zoomMtg.join).not.toHaveBeenCalled();
  });

  it('reports load-failed and never joins when init settles without either callback, as 6.10.5 does on options it refuses (L1)', async () => {
    const { statuses, join } = setUp();

    sdk.zoomMtg.init.mockImplementationOnce(() => Promise.resolve());
    await join('client');

    expect(statuses).toEqual(['connecting', 'load-failed']);
    expect(sdk.zoomMtg.join).not.toHaveBeenCalled();
  });

  it('joins when success runs while init is still settling, as in 6.10.5 (control for L1)', async () => {
    const { statuses, join } = setUp();

    sdk.zoomMtg.init.mockImplementationOnce((options) =>
      Promise.resolve().then(() => {
        callBack(options, 'success');
      }),
    );
    await join('client');

    expect(sdk.zoomMtg.join).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['connecting']);
  });

  it("reports only Zoom's own events: waiting room, admission, reconnection", async () => {
    const { statuses, join } = setUp();

    await join('client');
    expect(statuses).toEqual(['connecting']);

    fire(sdk.clientListeners, 'onUserIsInWaitingRoom', { isInWaitingRoom: true, self: true });
    fire(sdk.clientListeners, 'onUserIsInWaitingRoom', { isInWaitingRoom: false, self: false });
    fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 2 });
    expect(statuses).toEqual(['connecting', 'waiting']);

    fire(sdk.clientListeners, 'onUserIsInWaitingRoom', { isInWaitingRoom: false, self: true });
    fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 4 });
    fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 2 });
    expect(statuses).toEqual(['connecting', 'waiting', 'connected', 'reconnecting', 'connected']);
  });

  it('closes when the meeting disconnects and clears the SDK keys', async () => {
    const { statuses, join } = setUp();

    sdk.zoomMtg.join.mockImplementationOnce(() => {
      writeSdkKeys();
      return Promise.resolve();
    });
    await join('client');
    fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 2 });
    fire(sdk.clientListeners, 'onMeetingStatus', { meetingStatus: 3 });

    expect(statuses).toEqual(['connecting', 'connected', 'closed']);
    expectNoSdkTrace();
  });

  it('turns an expired signature into expired', async () => {
    const { statuses, join } = setUp();

    sdk.zoomMtg.join.mockImplementationOnce(() => Promise.reject(zoomError({ errorCode: 3705, status: false })));
    await join('client');

    expect(statuses).toEqual(['connecting', 'expired']);
  });

  it("reports load-failed when Zoom's loader rejects and no callback runs", async () => {
    const { statuses, join } = setUp();

    sdk.zoomMtg.init.mockImplementationOnce(() => Promise.reject(new Error('wasm blocked')));
    await join('client');

    expect(statuses).toEqual(['connecting', 'load-failed']);
    expect(sdk.zoomMtg.join).not.toHaveBeenCalled();
  });

  it('gives the document pt-PT once the language loads (A11Y-H5)', async () => {
    const { join } = setUp();

    await join('client');

    await vi.waitFor(() => {
      expect(document.documentElement.lang).toBe('pt-PT');
    });
  });

  it('joins even when the language file does not load, and the document then says English', async () => {
    const { join } = setUp();

    sdk.zoomMtg.i18n.load.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    await join('client');

    expect(sdk.zoomMtg.join).toHaveBeenCalledOnce();
    await vi.waitFor(() => {
      expect(document.documentElement.lang).toBe('en');
    });
  });

  it("says English once Zoom stops waiting for the language file, even when it arrives later (A11Y-R N5)", async () => {
    const { join } = setUp();
    const file = deferred();
    let onLoad: ((result: 'success' | 'timeout') => void) | undefined;

    sdk.zoomMtg.i18n.load.mockImplementationOnce(() => file.promise);
    sdk.zoomMtg.i18n.onLoad.mockImplementationOnce((callback) => {
      onLoad = callback;
    });
    await join('client');
    expect(document.documentElement.lang).not.toBe('en');

    onLoad?.('timeout');
    expect(document.documentElement.lang).toBe('en');

    file.resolve();
    await file.promise;
    expect(document.documentElement.lang).toBe('en');
  });

  it('leaves on request and reports closed', async () => {
    const { room, statuses, join } = setUp();

    sdk.zoomMtg.join.mockImplementationOnce(() => {
      writeSdkKeys();
      return Promise.resolve();
    });
    await join('client');
    await room.leave();

    expect(sdk.zoomMtg.leaveMeeting).toHaveBeenCalledExactlyOnceWith({});
    expect(statuses).toEqual(['connecting', 'closed']);
    expectNoSdkTrace();
  });
});

describe("a teacher's start", () => {
  it('opens the meeting in Component View with the host key, and no registrant of a member', async () => {
    const { statuses, start } = setUp();

    await start('component');

    expect(sdk.client.join).toHaveBeenCalledExactlyOnceWith({
      meetingNumber: testStart.meetingNumber,
      password: testStart.passcode,
      signature: testStart.signature,
      userName: testStart.userName,
      zak: testStart.zak,
    });
    expect(statuses).toEqual(['connecting', 'connected']);
  });

  it('opens the meeting in Client View with the host key too', async () => {
    const { start } = setUp();

    await start('client');

    expect(withCallbacks(sdk.zoomMtg.join.mock.calls[0]?.[0])).toEqual({
      meetingNumber: testStart.meetingNumber,
      passWord: testStart.passcode,
      signature: testStart.signature,
      userName: testStart.userName,
      zak: testStart.zak,
    });
  });

  it.each([
    ['another meeting of theirs running (3000)', 3000, 'other-meeting-running'],
    ['another meeting of theirs running (3711)', 3711, 'other-meeting-running'],
    ['an expired host key (3623)', 3623, 'expired'],
    ['an expired signature (3705)', 3705, 'expired'],
    ['any other code', 4020, 'join-failed'],
  ] as const)('turns a start refused with %s into its status, in both views, and clears the SDK keys', async (_case, errorCode, expected) => {
    const component = setUp();

    sdk.client.join.mockImplementationOnce(() => {
      sessionStorage.setItem('WEB_CLIENT_ZAK', testStart.zak);
      return Promise.reject(zoomError({ errorCode }));
    });
    await component.start('component');
    expect(component.statuses).toEqual(['connecting', expected]);
    expectNoSdkTrace();

    const client = setUp();

    sdk.zoomMtg.join.mockImplementationOnce((options) => {
      sessionStorage.setItem('WEB_CLIENT_ZAK', testStart.zak);
      callBack(options, 'error', { errorCode });
      return Promise.resolve();
    });
    await client.start('client');
    expect(client.statuses).toEqual(['connecting', expected]);
    expectNoSdkTrace();
  });

  it("gives those codes no such meaning for a member, who holds no meeting", async () => {
    const { statuses, join } = setUp();

    sdk.client.join.mockImplementationOnce(() => Promise.reject(zoomError({ errorCode: 3000 })));
    await join('component');

    expect(statuses).toEqual(['connecting', 'join-failed']);
  });
});

describe('before any join', () => {
  it('a leave clears the SDK keys and reports closed', async () => {
    const { room, statuses } = setUp();

    writeSdkKeys();
    await room.leave();

    expect(statuses).toEqual(['closed']);
    expectNoSdkTrace();
  });
});
