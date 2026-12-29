/**
 * Biblioteca (contracts/library/v1/, reading 12): the shelf at `/biblioteca`, a text at
 * `/biblioteca/:textId`, its reader at `/biblioteca/:textId/ler/:chapterId?`, a new text at
 * `/biblioteca/novo` and a Professor's editor at `/biblioteca/:textId/editar/:chapterId?`.
 */
export const bibliotecaPath = '/biblioteca';

export const bibliotecaPaths = {
  home: bibliotecaPath,
  mine: `${bibliotecaPath}?aba=meus`,
  newText: `${bibliotecaPath}/novo`,
  send: `${bibliotecaPath}/enviar`,
  text: (textId: string) => `${bibliotecaPath}/${encodeURIComponent(textId)}`,
  read: (textId: string, chapterId?: string) =>
    `${bibliotecaPath}/${encodeURIComponent(textId)}/ler${chapterId === undefined ? '' : `/${encodeURIComponent(chapterId)}`}`,
  edit: (textId: string, chapterId?: string) =>
    `${bibliotecaPath}/${encodeURIComponent(textId)}/editar${chapterId === undefined ? '' : `/${encodeURIComponent(chapterId)}`}`,
} as const;
