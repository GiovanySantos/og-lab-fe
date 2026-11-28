import { type JoinPayload, type JoinRequest, type RoomStatus, isRecord } from './handshake';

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
  readonly join: (request: JoinRequest) => Promise<void>;
  readonly leave: () => Promise<void>;
}

/** Zoom's error 3705, an expired signature; 3099 and every other code are a refusal. */
const signatureExpired = 3705;

const finalStatuses: ReadonlySet<RoomStatus> = new Set<RoomStatus>([
  'closed',
  'load-failed',
  'join-failed',
  'expired',
]);

/** What a loaded view offers once `init` has passed. */
interface ViewSession {
  readonly join: (join: JoinPayload) => Promise<void>;
  readonly leave: () => Promise<void>;
}

interface ViewContext {
  readonly options: ZoomRoomOptions;
  readonly status: (status: RoomStatus) => void;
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

  const isOver = (): boolean => last !== null && finalStatuses.has(last);
  // A leave can arrive while the SDK loads, so the flag is read again after each await.
  const isLeaving = (): boolean => leaving;

  const status = (next: RoomStatus): void => {
    if (next === last || isOver() || (leaving && next !== 'closed')) {
      return;
    }
    last = next;
    if (finalStatuses.has(next)) {
      options.clearStorage();
    }
    options.report(next);
  };

  const context: ViewContext = { options, status };

  return {
    async join(request) {
      if (started || leaving || isOver()) {
        return;
      }
      started = true;
      status('connecting');
      options.clearStorage();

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
        await view.join(request.join);
      } catch (error) {
        status(errorCodeOf(error) === signatureExpired ? 'expired' : 'join-failed');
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

async function loadComponentView({ options, status }: ViewContext): Promise<ViewSession> {
  const { default: ZoomMtgEmbedded } = await import('@zoom/meetingsdk/embedded');
  const client = ZoomMtgEmbedded.createClient();
  let inMeeting = false;

  // Zoom's waiting room keeps the participant on hold (`isHold`) until the host admits them.
  const presence = (): void => {
    const user = inMeeting ? client.getCurrentUser() : null;

    if (user !== null) {
      status(user.isHold ? 'waiting' : 'connected');
    }
  };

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
      status(errorCodeOf(payload) === signatureExpired ? 'expired' : 'join-failed');
    }
  });
  client.on('user-updated', () => {
    presence();
  });

  options.root.ownerDocument.documentElement.setAttribute('data-view', 'component');

  const size = videoSize(options.root);

  await client.init({
    zoomAppRoot: options.root,
    language: 'pt-PT',
    patchJsMedia: false,
    leaveOnPageUnload: true,
    customize: {
      video: {
        isResizable: false,
        popper: { disableDraggable: true },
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

  return {
    async join(join) {
      await client.join({
        meetingNumber: join.meetingNumber,
        password: join.passcode,
        signature: join.signature,
        userName: join.userName,
        userEmail: join.userEmail,
        tk: join.registrantToken,
      });
      inMeeting = true;
      presence();
    },
    async leave() {
      try {
        await client.leaveMeeting();
      } finally {
        ZoomMtgEmbedded.destroyClient();
      }
    },
  };
}

async function loadClientView({ options, status }: ViewContext): Promise<ViewSession> {
  const { ZoomMtg } = await import('@zoom/meetingsdk');
  let inWaitingRoom = false;
  let inMeeting = false;

  const presence = (): void => {
    if (inWaitingRoom) {
      status('waiting');
    } else if (inMeeting) {
      status('connected');
    }
  };

  ZoomMtg.preLoadWasm();
  ZoomMtg.prepareWebSDK();
  // pt-PT is the closest language Zoom ships; a failed load leaves Zoom's English.
  void ZoomMtg.i18n.load('pt-PT').catch(() => undefined);

  await ZoomMtg.init({
    leaveUrl: options.leaveUrl,
    patchJsMedia: false,
    leaveOnPageUnload: true,
  });

  // {meetingStatus}: 1 connecting, 2 connected, 3 disconnected, 4 reconnecting.
  ZoomMtg.inMeetingServiceListener('onMeetingStatus', (payload: unknown) => {
    const meetingStatus = isRecord(payload) ? payload['meetingStatus'] : undefined;

    if (meetingStatus === 2) {
      inMeeting = true;
      presence();
    } else if (meetingStatus === 3) {
      status('closed');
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
    async join(join) {
      await ZoomMtg.join({
        meetingNumber: join.meetingNumber,
        passWord: join.passcode,
        signature: join.signature,
        userName: join.userName,
        userEmail: join.userEmail,
        tk: join.registrantToken,
      });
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

function videoSize(root: HTMLElement): { width: number; height: number } | null {
  const { width, height } = root.getBoundingClientRect();

  return width > 0 && height > 0 ? { width: Math.floor(width), height: Math.floor(height) } : null;
}

function errorCodeOf(error: unknown): number | null {
  const code = isRecord(error) ? error['errorCode'] : undefined;

  if (typeof code === 'number') {
    return code;
  }
  return typeof code === 'string' && /^\d+$/.test(code) ? Number(code) : null;
}
