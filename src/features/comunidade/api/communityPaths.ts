const tab = (tabId: string) => `/community/tabs/${encodeURIComponent(tabId)}`;
const message = (tabId: string, messageId: string) => `${tab(tabId)}/messages/${encodeURIComponent(messageId)}`;

/** The backend's `/community` routes (`contracts/community/v1/`), on the app's own origin. */
export const communityPaths = {
  tabs: '/community/tabs',
  pinned: '/community/pinned',
  tab,
  pin: (tabId: string) => `${tab(tabId)}/pin`,
  read: (tabId: string) => `${tab(tabId)}/read`,
  messages: (tabId: string) => `${tab(tabId)}/messages`,
  changes: (tabId: string) => `${tab(tabId)}/changes`,
  message,
  removal: (tabId: string, messageId: string) => `${message(tabId, messageId)}/removal`,
  reports: (tabId: string, messageId: string) => `${message(tabId, messageId)}/reports`,
  /** The admins' routes (readings chosen 12 and 13). */
  managed: '/admin/community/tabs',
  managedTab: (tabId: string) => `/admin/community/tabs/${encodeURIComponent(tabId)}`,
  archived: (tabId: string) => `/admin/community/tabs/${encodeURIComponent(tabId)}/archived`,
} as const;
