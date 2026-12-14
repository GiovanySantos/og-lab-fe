const discussion = (id: string) => `/discussions/${encodeURIComponent(id)}`;
const message = (id: string, messageId: string) => `${discussion(id)}/messages/${encodeURIComponent(messageId)}`;

/** The backend's `/discussions` routes (`contracts/discussions/v1/`), on the app's own origin. */
export const discussionPaths = {
  list: '/discussions',
  forums: '/discussions/forums',
  pinned: '/discussions/pinned',
  discussion,
  status: (id: string) => `${discussion(id)}/status`,
  moderation: (id: string) => `${discussion(id)}/moderation`,
  removal: (id: string) => `${discussion(id)}/removal`,
  pin: (id: string) => `${discussion(id)}/pin`,
  read: (id: string) => `${discussion(id)}/read`,
  messages: (id: string) => `${discussion(id)}/messages`,
  changes: (id: string) => `${discussion(id)}/changes`,
  message,
  messageRemoval: (id: string, messageId: string) => `${message(id, messageId)}/removal`,
  reports: (id: string, messageId: string) => `${message(id, messageId)}/reports`,
} as const;
