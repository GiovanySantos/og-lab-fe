/** The live v1 endpoint (`contracts/live/v1/`): the class id is the only data in its path. */
export const liveJoinPattern = '/academy/live-classes/:id/join';

export function liveJoinPath(classId: string): string {
  return `/academy/live-classes/${encodeURIComponent(classId)}/join`;
}
