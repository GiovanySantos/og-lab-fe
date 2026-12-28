/**
 * Below `md` a conversation (an open diary, a discussion, a Comunidade tab, a voice room) holds
 * the whole window (owner, 2026-12-28): its tile loses its corners and padding and covers the
 * shell, whose bars `usePhoneFullScreen` hides; `ConversationBar` on top, the feed, then the text
 * box. From `md` these classes change nothing.
 */
export const phoneScreenClasses =
  'max-md:fixed max-md:inset-0 max-md:z-10 max-md:gap-0 max-md:rounded-none max-md:border-0 max-md:p-0';

/** Below `md`, the feed's side padding inside a conversation's full screen. */
export const phoneFeedClasses = 'max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col max-md:px-2.5';

/** Below `md`, the text box sits on the bar's green, above the home indicator. */
export const phoneComposerClasses =
  'max-md:flex-none max-md:border-t max-md:border-off-white/8 max-md:bg-oglab-green max-md:px-2.5 max-md:pt-2 max-md:pb-[calc(0.5rem+env(safe-area-inset-bottom))]';

/**
 * Below `sm`, a page's main tile spans the window's width with square corners and the page's
 * 12 px inset (owner, 2026-12-28), so no card sits inside another and no margin is paid twice.
 */
export const phoneBleedClasses = 'max-sm:-mx-3 max-sm:rounded-none max-sm:border-x-0 max-sm:px-3';
