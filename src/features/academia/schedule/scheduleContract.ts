import { type LiveClassStatus, liveClassStatuses } from '../api/academyContract';
import {
  fail,
  readBoolean,
  readInteger,
  readList,
  readLocalDateTime,
  readNullable,
  readOneOf,
  readRecord,
  readString,
  readText,
} from '../api/contractReaders';

/** The live class schedule of academy contract v1 (`docs/specs/live-class-scheduling.md`). */

export interface ScheduledClass {
  readonly id: string;
  readonly title: string;
  readonly startsAt: string;
  readonly durationMinutes: number;
  readonly status: LiveClassStatus;
  readonly version: number;
  /** `null` for a class that has no teacher. */
  readonly host: { readonly id: string; readonly name: string | null } | null;
  readonly isMine: boolean;
  readonly meetingNumber: string;
}

export interface Teacher {
  readonly id: string;
  readonly name: string | null;
  readonly zoomEmail: string;
}

export interface Schedule {
  readonly liveClasses: readonly ScheduledClass[];
  readonly teachers: readonly Teacher[];
  /** `false` while Zoom is not set up in this environment. */
  readonly zoomReady: boolean;
}

export function parseSchedule(data: unknown): Schedule {
  const body = readRecord(data, 'body');

  return {
    liveClasses: readList(body['liveClasses'], 'liveClasses', parseScheduledClass),
    teachers: readList(body['teachers'], 'teachers', parseTeacher),
    zoomReady: readBoolean(body['zoomReady'], 'zoomReady'),
  };
}

export function parseScheduledClassBody(data: unknown): ScheduledClass {
  return parseScheduledClass(readRecord(data, 'body')['liveClass'], 'liveClass');
}

function parseScheduledClass(value: unknown, path: string): ScheduledClass {
  const item = readRecord(value, path);

  return {
    id: readString(item['id'], `${path}.id`),
    title: readText(item['title'], `${path}.title`),
    startsAt: readLocalDateTime(item['startsAt'], `${path}.startsAt`),
    durationMinutes: readInteger(item['durationMinutes'], `${path}.durationMinutes`, 1, Number.MAX_SAFE_INTEGER),
    status: readOneOf(item['status'], liveClassStatuses, `${path}.status`),
    version: readInteger(item['version'], `${path}.version`, 1, Number.MAX_SAFE_INTEGER),
    host: readNullable(item['host'], `${path}.host`, parseHost),
    isMine: readBoolean(item['isMine'], `${path}.isMine`),
    meetingNumber: readMeetingNumber(item['meetingNumber'], `${path}.meetingNumber`),
  };
}

function parseHost(value: unknown, path: string) {
  const host = readRecord(value, path);
  return { id: readString(host['id'], `${path}.id`), name: readNullable(host['name'], `${path}.name`, readText) };
}

/** It becomes part of a Zoom address, so nothing but digits may be in it. */
function readMeetingNumber(value: unknown, path: string): string {
  const meetingNumber = readString(value, path);

  if (!/^\d{9,}$/.test(meetingNumber)) {
    fail(path, 'a meeting number');
  }
  return meetingNumber;
}

function parseTeacher(value: unknown, path: string): Teacher {
  const teacher = readRecord(value, path);

  return { ...parseHost(teacher, path), zoomEmail: readText(teacher['zoomEmail'], `${path}.zoomEmail`) };
}
