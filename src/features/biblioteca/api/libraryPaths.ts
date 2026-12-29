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
  marks: '/library/marks',
  mark: (markId: string) => `/library/marks/${encodeURIComponent(markId)}`,
  textMarks: (textId: string) => `/library/texts/${encodeURIComponent(textId)}/marks`,
  reviews: '/library/reviews',
  review: (markId: string) => `/library/reviews/${encodeURIComponent(markId)}`,
  reviewGoal: '/library/reviews/goal',
  search: (textId: string, query: string) => `/library/texts/${encodeURIComponent(textId)}/search?${new URLSearchParams({ q: query }).toString()}`,
  chapterStatus: (textId: string, chapterId: string) =>
    `/library/texts/${encodeURIComponent(textId)}/chapters/${encodeURIComponent(chapterId)}/status`,
} as const;
