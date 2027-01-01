/** The room of a live class (Academia contract, section 6): `/academia/ao-vivo/:classId`. */
export function liveRoomPath(classId: string): string {
  return `/academia/ao-vivo/${encodeURIComponent(classId)}`;
}
