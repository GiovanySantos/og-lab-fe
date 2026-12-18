export const parceirosPaths = {
  home: '/parceiros',
  partner: (id: string) => `/parceiros/${encodeURIComponent(id)}`,
  mySpace: (id: string) => `/parceiros/meu-espaco/${encodeURIComponent(id)}`,
  newSpace: '/parceiros/novo-espaco',
  moderation: '/parceiros/moderacao',
  review: (id: string) => `/parceiros/moderacao/${encodeURIComponent(id)}`,
};
