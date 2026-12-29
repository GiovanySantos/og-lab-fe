/**
 * Biblioteca (contracts/library/v1/, reading 12): the shelf at `/biblioteca`, a text at
 * `/biblioteca/:textId`, its reader at `/biblioteca/:textId/ler/:chapterId?`, a new text at
 * `/biblioteca/novo`, a Professor's editor at `/biblioteca/:textId/editar/:chapterId?` and the
 * reader's notebook at `/biblioteca/caderno`. `?bloco=` opens the reader at one block.
 */
export const bibliotecaPath = '/biblioteca';

export const bibliotecaPaths = {
  home: bibliotecaPath,
  mine: `${bibliotecaPath}?aba=meus`,
  newText: `${bibliotecaPath}/novo`,
  send: `${bibliotecaPath}/enviar`,
  notebook: `${bibliotecaPath}/caderno`,
  review: `${bibliotecaPath}/caderno/revisao`,
  text: (textId: string) => `${bibliotecaPath}/${encodeURIComponent(textId)}`,
  read: (textId: string, chapterId?: string, blockId?: string) =>
    `${bibliotecaPath}/${encodeURIComponent(textId)}/ler${chapterId === undefined ? '' : `/${encodeURIComponent(chapterId)}`}${
      blockId === undefined ? '' : `?bloco=${encodeURIComponent(blockId)}`
    }`,
  edit: (textId: string, chapterId?: string) =>
    `${bibliotecaPath}/${encodeURIComponent(textId)}/editar${chapterId === undefined ? '' : `/${encodeURIComponent(chapterId)}`}`,
} as const;
