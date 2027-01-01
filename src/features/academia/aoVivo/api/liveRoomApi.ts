import { requestJson } from '../../../../lib/http';
import { type LiveTicket, parseLiveTicketBody } from './liveSocketContract';
import { liveRoomPaths } from './liveRoomPaths';

/** A ticket is never cancelled from the screen: once asked, its answer always lands. */
const writeSignal = () => new AbortController().signal;

export const liveRoomApi = {
  ticket: (classId: string): Promise<LiveTicket> =>
    requestJson('POST', liveRoomPaths.ticket(classId), { parse: parseLiveTicketBody, signal: writeSignal() }),
};
