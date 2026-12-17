const partner = (id: string) => `/partners/${encodeURIComponent(id)}`;
const ownSpace = (id: string) => `/partners/mine/${encodeURIComponent(id)}`;
const review = (id: string) => `/partners/reviews/${encodeURIComponent(id)}`;

/** The backend's `/partners` routes (`contracts/partners/v1/`), on the app's own origin. */
export const partnerPaths = {
  list: '/partners',
  overview: '/partners/overview',
  coupons: '/partners/coupons',
  partner,
  reports: (id: string) => `${partner(id)}/reports`,
  mine: '/partners/mine',
  ownSpace,
  submission: (id: string) => `${ownSpace(id)}/submission`,
  draft: (id: string) => `${ownSpace(id)}/draft`,
  reviews: '/partners/reviews',
  review,
  decision: (id: string) => `${review(id)}/decision`,
  pause: (id: string) => `${review(id)}/pause`,
} as const;
