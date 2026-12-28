/** The backend's `/library` routes (`contracts/library/v1/`), on the app's own origin. */
export const libraryPaths = {
  texts: '/library/texts',
  mine: '/library/mine',
  audiences: '/library/audiences',
  text: (textId: string) => `/library/texts/${encodeURIComponent(textId)}`,
  textStatus: (textId: string) => `/library/texts/${encodeURIComponent(textId)}/status`,
  progress: (textId: string) => `/library/texts/${encodeURIComponent(textId)}/progress`,
  chapters: (textId: string) => `/library/texts/${encodeURIComponent(textId)}/chapters`,
  chapter: (textId: string, chapterId: string) =>
    `/library/texts/${encodeURIComponent(textId)}/chapters/${encodeURIComponent(chapterId)}`,
  chapterStatus: (textId: string, chapterId: string) =>
    `/library/texts/${encodeURIComponent(textId)}/chapters/${encodeURIComponent(chapterId)}/status`,
} as const;
