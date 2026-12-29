import { describe, expect, it, vi } from 'vitest';

import chapterCreated from '../../../../contracts/library/v1/chapter.created.json';
import textCreated from '../../../../contracts/library/v1/text.created.json';
import uploadLibrary from '../../../../contracts/media/v1/upload.library.json';
import { parseChapterBody, parseTextBody } from '../api/libraryContract';
import { parseUploadedImage } from '../../media/api/mediaContract';
import { imageBlock, paragraph } from './importModel';
import { type ImportServices, ImportSendError, chapterSaveOfDraft, sendImport } from './publishImport';

const text = parseTextBody(textCreated.body);
const chapter = parseChapterBody(chapterCreated.body);
const image = parseUploadedImage(uploadLibrary.body);
const details = { title: 'T', author: '', topic: '', description: '', cover: 'verde' as const, audience: null, source: 'pdf' as const };

function services(overrides: Partial<ImportServices> = {}): ImportServices {
  return {
    createText: vi.fn().mockResolvedValue(text),
    createChapter: vi.fn().mockResolvedValue(chapter),
    saveChapter: vi.fn().mockResolvedValue(chapter),
    setChapterStatus: vi.fn().mockResolvedValue(chapter),
    setTextStatus: vi.fn().mockResolvedValue(text),
    sendImage: vi.fn().mockResolvedValue(image),
    ...overrides,
  };
}

describe('sendImport', () => {
  it('creates the text, sends each chapter with its images, and publishes at the end', async () => {
    const calls = services({ sendImage: vi.fn().mockResolvedValueOnce(image).mockResolvedValueOnce(null) });
    const progress = vi.fn();
    const chapters = [{ title: 'Um', blocks: [paragraph('a', [{ start: 0, end: 1, style: 'bold' }]), imageBlock(new Blob(['x']), 'Legenda'), imageBlock(new Blob(['y']))] }, { title: 'Dois', blocks: [{ kind: 'orderedList' as const, text: 'x\ny', emphasis: [], image: null }] }];

    expect(await sendImport(details, chapters, true, calls, progress)).toBe(text.id);
    expect(calls.createText).toHaveBeenCalledWith(details);
    expect(calls.saveChapter).toHaveBeenNthCalledWith(1, text.id, chapter.id, {
      title: 'Um',
      expectedVersion: 1,
      blocks: [
        { id: null, type: 'paragraph', level: null, ordered: null, text: 'a', imageId: null, emphasis: [{ start: 0, end: 1, style: 'bold' }] },
        { id: null, type: 'image', level: null, ordered: null, text: 'Legenda', imageId: image.id, emphasis: [] },
      ],
    });
    expect(calls.setChapterStatus).toHaveBeenCalledTimes(2);
    expect(calls.setTextStatus).toHaveBeenCalledWith(text.id, 'published');
    expect(progress).toHaveBeenLastCalledWith({ chapters: 2, chapterTotal: 2, images: 2, imageTotal: 2 });
  });

  it('leaves a draft unpublished, and names the draft when sending stops', async () => {
    const draft = services();
    await sendImport(details, [{ title: 'Um', blocks: [paragraph('a')] }], false, draft, () => undefined);
    expect(draft.setTextStatus).not.toHaveBeenCalled();

    const failing = services({ saveChapter: vi.fn().mockRejectedValue(new Error('down')) });
    await expect(sendImport(details, [{ title: 'Um', blocks: [paragraph('a')] }], true, failing, () => undefined)).rejects.toEqual(expect.any(ImportSendError));
    const refused = services({ createText: vi.fn().mockRejectedValue(new Error('nope')) });
    await expect(sendImport(details, [], true, refused, () => undefined)).rejects.toThrow('nope');
  });

  it('builds the first save of a chapter', () => {
    expect(chapterSaveOfDraft({ title: 'C', blocks: [{ kind: 'heading3', text: 'H', emphasis: [], image: null }] }, []).blocks[0]).toMatchObject({ type: 'heading', level: 3 });
  });
});
