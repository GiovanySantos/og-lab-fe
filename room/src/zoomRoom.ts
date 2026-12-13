import type { SuspensionViewType, SuspensionViewValue } from '@zoom/meetingsdk/embedded';

import { type RoomRequest, type RoomStatus, isRecord } from './handshake';
import { isFinalRoomStatus } from './roomEnd';

export interface ZoomRoomOptions {
  /** Component View's container, the video column. */
  readonly root: HTMLElement;
  /** The top edge of the chat column, where Component View docks its chat (confirm). */
  readonly chatAnchor: HTMLElement;
  /** Client View's `leaveUrl`: `<room origin>/left.html`. */
  readonly leaveUrl: string;
  readonly report: (status: RoomStatus) => void;
  /** Removes the SDK's keys from the room origin's storages. */
  readonly clearStorage: () => void;
}

export interface ZoomRoom {
  readonly join: (request: RoomRequest) => Promise<void>;
  readonly leave: () => Promise<void>;
}

/** Zoom's error 3705, an expired signature; 3099 and every other code are a refusal. */
const signatureExpired = 3705;

/** A teacher's host key out of time (confirm): a new start asks for another. */
const hostKeyExpired = 3623;

/** Zoom opens one meeting per host at a time (confirm). */
const otherMeetingRunning: readonly (number | null)[] = [3000, 3711];

/** The closest language Zoom ships to pt-BR; pt-BR overrides are a follow-up (spec, production gate). */
const zoomLanguage = 'pt-PT';

/**
 * Component View opens in speaker view (owner, 2026-11-29). In a meeting, 6.10.5 keeps its
 * Reactions panel, whose last row raises the hand, on the toolbar only in speaker view, a
 * gallery of several videos or a share; otherwise it sits under More. Zoom applies it once the
 * browser can show several videos and keeps its own view until then (`customize.video`).
 */
const componentViewType = 'speaker' satisfies SuspensionViewValue;

/** The values 6.10.5 accepts as `defaultViewType`; it ignores any other. */
const zoomViewTypes: readonly string[] = [
  'minimized',
  'speaker',
  'ribbon',
  'gallery',
  'active',
] satisfies readonly SuspensionViewValue[];

/** The typings' `SuspensionViewType` is an ambient const enum, which isolated modules cannot read. */
function isZoomViewType(value: string): value is SuspensionViewType {
  return zoomViewTypes.includes(value);
}

/** How long a resize must settle before Component View's video is measured again. */
export const resizeSettleMs = 150;

/**
 * Client View can report the meeting disconnected (`meetingStatus` 3) around the moment it
 * refuses the join through `join`'s error callback. Before the person ever reached the waiting
 * room or the class, the disconnection waits this long for that refusal, which names the
 * reason (H1).
 */
export const refusalGraceMs = 1_000;

/** What a loaded view offers once `init` has passed. */
interface ViewSession {
  readonly join: (entry: ZoomEntry) => Promise<void>;
  readonly leave: () => Promise<void>;
}

interface ViewContext {
  readonly options: ZoomRoomOptions;
  readonly status: (status: RoomStatus) => void;
  /** Zoom's refusal as a status; a teacher's has meanings of its own. */
  readonly refusalOf: (error: unknown) => RoomStatus;
}

/** What both views take in `join`, besides the passcode, which each names its own way. */
interface ZoomEntry {
  readonly passcode: string;
  readonly fields: {
    readonly meetingNumber: string;
    readonly signature: string;
    readonly userName: string;
    readonly userEmail?: string;
    readonly tk?: string;
    readonly zak?: string;
  };
}

/** A member enters with their registrant's e-mail and token; a teacher with the host's key. */
function entryOf(request: RoomRequest): ZoomEntry {
  if ('start' in request) {
    const { passcode, ...fields } = request.start;

    return { passcode, fields };
  }

  const { passcode, registrantToken, ...fields } = request.join;

  return { passcode, fields: { ...fields, tk: registrantToken } };
}

/**
 * The only module that imports the Meeting SDK, each view through its own dynamic import.
 * It reports `connecting` when the join arrives, `waiting` and `connected` only from Zoom's
 * own events, and one final status, after which nothing more is reported; the SDK's keys
 * are cleared before `init` and on every final status.
 */
export function createZoomRoom(options: ZoomRoomOptions): ZoomRoom {
  let last: RoomStatus | null = null;
  let started = false;
  let leaving = false;
  let session: ViewSession | null = null;

  const isOver = (): boolean => last !== null && isFinalRoomStatus(last);
  // A leave can arrive while the SDK loads, so the flag is read again after each await.
  const isLeaving = (): boolean => leaving;

  const status = (next: RoomStatus): void => {
    if (next === last || isOver() || (leaving && next !== 'closed')) {
      return;
    }
    last = next;
    if (isFinalRoomStatus(next)) {
      options.clearStorage();
    }
    options.report(next);
  };

  const start = async (request: RoomRequest): Promise<void> => {
    status('connecting');
    options.clearStorage();

    const refusalOf = 'start' in request ? startRefusalOf : joinRefusalOf;
    const context: ViewContext = { options, status, refusalOf };

    let view: ViewSession;

    try {
      view = request.view === 'component' ? await loadComponentView(context) : await loadClientView(context);
    } catch {
      status('load-failed');
      return;
    }
    if (isLeaving()) {
      await leaveQuietly(view);
      options.clearStorage();
      return;
    }
    session = view;
    try {
      await view.join(entryOf(request));
    } catch (error) {
      status(refusalOf(error));
    }
  };

  return {
    async join(request) {
      if (started || leaving || isOver()) {
        return;
      }
      started = true;
      // Whatever goes wrong on the way ends in a status, never in a promise nobody reads.
      try {
        await start(request);
      } catch {
        status('load-failed');
      }
    },

    async leave() {
      if (leaving) {
        return;
      }
      leaving = true;
      if (session !== null) {
        await leaveQuietly(session);
      }
      options.clearStorage();
      status('closed');
    },
  };
}

async function loadComponentView({ options, status, refusalOf }: ViewContext): Promise<ViewSession> {
  const { default: ZoomMtgEmbedded } = await import('@zoom/meetingsdk/embedded');
  const client = ZoomMtgEmbedded.createClient();
  let inMeeting = false;

  // Zoom's waiting room keeps the participant on hold (`isHold`) until the host admits them.
  const presence = (): void => {
    const user = inMeeting ? currentUser(client) : null;

    if (user !== null) {
      status(user.isHold ? 'waiting' : 'connected');
    }
  };

  const { root } = options;

  root.ownerDocument.documentElement.setAttribute('data-view', 'component');

  const size = videoSize(root);

  try {
    await client.init({
      zoomAppRoot: root,
      language: zoomLanguage,
      patchJsMedia: false,
      leaveOnPageUnload: true,
      customize: {
        video: {
          isResizable: false,
          popper: { disableDraggable: true },
          ...(isZoomViewType(componentViewType) ? { defaultViewType: componentViewType } : {}),
          ...(size === null ? {} : { viewSizes: { default: size } }),
        },
        // The chat opens below the top edge of the right column (confirm, online spike 3).
        chat: {
          popper: {
            disableDraggable: true,
            anchorReference: 'anchorEl',
            anchorElement: options.chatAnchor,
            placement: 'bottom-start',
          },
        },
      },
    });
    // Only after init: 6.10.5 throws a TypeError on `on` before it (B1, T9).
    client.on('connection-change', (payload: unknown) => {
      const state = isRecord(payload) ? payload['state'] : undefined;

      if (state === 'Connected') {
        inMeeting = true;
        presence();
      } else if (state === 'Reconnecting') {
        status('reconnecting');
      } else if (state === 'Closed') {
        status('closed');
      } else if (state === 'Fail') {
        status(refusalOf(payload));
      }
    });
    client.on('user-updated', () => {
      presence();
    });
  } catch (error) {
    destroyQuietly(ZoomMtgEmbedded);
    throw error;
  }

  // Zoom says which language it loaded only through the meeting info, so ours is the guess
  // until it does (A11Y-H5).
  const syncLanguage = (): void => {
    setDocumentLanguage(root, meetingLanguage(client) ?? zoomLanguage);
  };
  const stopResizing = followResize(root, size, (next) => {
    client.updateVideoOptions({ viewSizes: { default: next } });
  });

  syncLanguage();

  return {
    async join({ passcode, fields }) {
      await client.join({ ...fields, password: passcode });
      inMeeting = true;
      syncLanguage();
      presence();
    },
    async leave() {
      stopResizing();
      try {
        await client.leaveMeeting();
      } finally {
        ZoomMtgEmbedded.destroyClient();
      }
    },
  };
}

async function loadClientView({ options, status, refusalOf }: ViewContext): Promise<ViewSession> {
  const { ZoomMtg } = await import('@zoom/meetingsdk');
  let inWaitingRoom = false;
  let inMeeting = false;
  // Whether the person ever reached the waiting room or the class.
  let reached = false;

  const presence = (): void => {
    if (inWaitingRoom) {
      reached = true;
      status('waiting');
    } else if (inMeeting) {
      reached = true;
      status('connected');
    }
  };
  // `join` resolves once Zoom starts connecting (`meetingStatus` 1); a refusal comes later,
  // through its error callback (T9, diag5: 3705, then `meetingStatus` 3).
  const refuse = (error: unknown): void => {
    status(refusalOf(error));
  };

  ZoomMtg.preLoadWasm();
  ZoomMtg.prepareWebSDK();
  // A failed load leaves Zoom's English, and the document says so (A11Y-H5). So does Zoom's
  // own 3 s timeout (A11Y-R N5): Zoom has drawn its UI in English by then, so a file that
  // arrives later does not change the document's language (confirm, online spike 15).
  let languageTimedOut = false;

  ZoomMtg.i18n.onLoad((result) => {
    if (result === 'timeout') {
      languageTimedOut = true;
      setDocumentLanguage(options.root, 'en-US');
    }
  });
  void ZoomMtg.i18n.load(zoomLanguage).then(
    () => {
      if (!languageTimedOut) {
        setDocumentLanguage(options.root, zoomLanguage);
      }
    },
    () => {
      setDocumentLanguage(options.root, 'en-US');
    },
  );

  // Typed `void` with callbacks, but 6.10.5 still answers with a promise: it rejects when Zoom's
  // code fails to load, and otherwise resolves once its init steps have run, after `success`.
  // Options it refuses ("Init invalid parameter !!!") call neither callback and still resolve
  // it (L1), so a promise that settles first is a failure; after a callback it changes nothing.
  const initWithCallbacks: (args: Parameters<typeof ZoomMtg.init>[0]) => unknown = ZoomMtg.init;

  await new Promise<void>((resolve, reject) => {
    const failed = (): void => {
      reject(new Error('Zoom could not start Client View.'));
    };
    const answer = initWithCallbacks({
      leaveUrl: options.leaveUrl,
      patchJsMedia: false,
      leaveOnPageUnload: true,
      // The person joins muted with video off (owner, Q1), so Zoom's audio and video preview
      // has nothing to offer: neither before the join nor in the waiting room, where it would
      // only stand between the click and the class.
      disablePreview: true,
      enableWaitingRoomPreview: false,
      success: () => {
        resolve();
      },
      error: failed,
    });

    if (answer instanceof Promise) {
      answer.then(failed, failed);
    }
  });

  // {meetingStatus}: 1 connecting, 2 connected, 3 disconnected, 4 reconnecting.
  ZoomMtg.inMeetingServiceListener('onMeetingStatus', (payload: unknown) => {
    const meetingStatus = isRecord(payload) ? payload['meetingStatus'] : undefined;

    if (meetingStatus === 2) {
      inMeeting = true;
      presence();
    } else if (meetingStatus === 3 && reached) {
      status('closed');
    } else if (meetingStatus === 3) {
      // Never in yet: a refusal may still name the reason; status() ignores this once it has.
      // Reaching the waiting room or the class within the grace cancels it (M1).
      setTimeout(() => {
        if (!reached) {
          status('closed');
        }
      }, refusalGraceMs);
    } else if (meetingStatus === 4) {
      status('reconnecting');
    }
  });
  ZoomMtg.inMeetingServiceListener('onUserIsInWaitingRoom', (payload: unknown) => {
    if (isRecord(payload) && payload['self'] === true && typeof payload['isInWaitingRoom'] === 'boolean') {
      inWaitingRoom = payload['isInWaitingRoom'];
      presence();
    }
  });

  return {
    async join({ passcode, fields }) {
      await Promise.resolve(
        ZoomMtg.join({
          ...fields,
          passWord: passcode,
          // Zoom's own events say when the person is in; only a refusal needs the callback.
          success: () => undefined,
          error: refuse,
        }),
      );
    },
    async leave() {
      await Promise.resolve(ZoomMtg.leaveMeeting({}));
    },
  };
}

async function leaveQuietly(view: ViewSession): Promise<void> {
  try {
    await view.leave();
  } catch {
    // Not in a meeting yet, or already out of it: there is nothing left to leave.
  }
}

function destroyQuietly(embedded: { readonly destroyClient: () => void }): void {
  try {
    embedded.destroyClient();
  } catch {
    // The client never started: there is nothing to tear down.
  }
}

interface ZoomUser {
  readonly isHold: boolean;
}

/** The person in Component View, or `null` while Zoom has none to give. */
function currentUser(client: { readonly getCurrentUser: () => ZoomUser | null }): ZoomUser | null {
  try {
    return client.getCurrentUser();
  } catch {
    return null;
  }
}

/** Zoom's error 3705 is an expired signature; 3099 and every other refusal fail the join. */
function joinRefusalOf(error: unknown): RoomStatus {
  return errorCodeOf(error) === signatureExpired ? 'expired' : 'join-failed';
}

function startRefusalOf(error: unknown): RoomStatus {
  const code = errorCodeOf(error);

  if (otherMeetingRunning.includes(code)) {
    return 'other-meeting-running';
  }
  return code === hostKeyExpired ? 'expired' : joinRefusalOf(error);
}

interface VideoSize {
  readonly width: number;
  readonly height: number;
}

function videoSize(root: HTMLElement): VideoSize | null {
  const { width, height } = root.getBoundingClientRect();

  return width > 0 && height > 0 ? { width: Math.floor(width), height: Math.floor(height) } : null;
}

/**
 * Component View sizes its video once, at `init`, so a resized frame (a narrow one stacks the
 * chat under the video) is measured again once the resize settles and handed to Zoom through
 * `updateVideoOptions`. It compares with the size Zoom last got, starting from the one given to
 * `init`, so a resize during `init` is not taken as already handed over. Returns the function
 * that stops following.
 */
function followResize(
  root: HTMLElement,
  initial: VideoSize | null,
  resize: (size: VideoSize) => void,
): () => void {
  const win = root.ownerDocument.defaultView;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = initial;

  const measure = (): void => {
    const next = videoSize(root);

    if (next === null || (next.width === last?.width && next.height === last.height)) {
      return;
    }
    last = next;
    try {
      resize(next);
    } catch {
      // The meeting is already over: there is no video left to size.
    }
  };
  const onResize = (): void => {
    clearTimeout(timer);
    timer = setTimeout(measure, resizeSettleMs);
  };

  win?.addEventListener('resize', onResize);
  return () => {
    clearTimeout(timer);
    win?.removeEventListener('resize', onResize);
  };
}

/** The language Zoom reports for the meeting, or `null` while it reports none. */
function meetingLanguage(client: { readonly getCurrentMeetingInfo: () => unknown }): string | null {
  try {
    const info = client.getCurrentMeetingInfo();
    const language = isRecord(info) ? info['lang'] : undefined;

    return typeof language === 'string' && language !== '' ? language : null;
  } catch {
    return null;
  }
}

/** The room document's language follows Zoom's UI: pt-PT when it loaded, English otherwise. */
function setDocumentLanguage(root: HTMLElement, zoomLanguageCode: string): void {
  root.ownerDocument.documentElement.lang = zoomLanguageCode.startsWith('pt') ? 'pt-PT' : 'en';
}

function errorCodeOf(error: unknown): number | null {
  const code = isRecord(error) ? error['errorCode'] : undefined;

  if (typeof code === 'number') {
    return code;
  }
  return typeof code === 'string' && /^\d+$/.test(code) ? Number(code) : null;
}
