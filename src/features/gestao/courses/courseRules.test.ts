import { describe, expect, it } from 'vitest';

import { cleanDescription, courseDescriptionError, courseTitleError, lessonTitleError, videoLinkError } from './courseRules';

describe('courseRules', () => {
  it('asks for a name, of at most 80 characters as people count them', () => {
    expect(courseTitleError('  ')).toBe('Informe o nome do curso.');
    expect(lessonTitleError('')).toBe('Informe o título da aula.');
    expect(courseTitleError('🌱'.repeat(80))).toBeUndefined();
    expect(courseTitleError('a'.repeat(81))).toBe('Use no máximo 80 caracteres.');
    expect(courseTitleError('Solo​vivo')).toBe('Tire do nome os caracteres invisíveis ou de controle.');
  });

  it('keeps the description on one line, and lets it be empty', () => {
    expect(cleanDescription(' Da semente\r\n\n à colheita ')).toBe('Da semente à colheita');
    expect(courseDescriptionError('')).toBeUndefined();
    expect(courseDescriptionError('a'.repeat(241))).toBe('Use no máximo 240 caracteres.');
    expect(courseDescriptionError('a‮b')).toBe('Tire da descrição os caracteres invisíveis ou de controle.');
  });

  it.each([
    'https://drive.google.com/file/d/1OgLabExampleFile1001/view',
    'https://drive.google.com/file/d/1OgLabExampleFile1001/view?usp=sharing',
    ' https://drive.google.com/file/d/1OgLabExampleFile1001 ',
    'https://drive.google.com/open?id=1OgLabExampleFile1001',
  ])('takes %s', (link) => {
    expect(videoLinkError(link)).toBeUndefined();
  });

  it.each([
    'https://drive.google.com/drive/folders/1OgLabExampleFile1001',
    'https://docs.google.com/document/d/1OgLabExampleFile1001/edit',
    'http://drive.google.com/file/d/1OgLabExampleFile1001/view',
    'https://drive.google.com.evil.example/file/d/1OgLabExampleFile1001/view',
    'https://youtu.be/abcdefghijk',
    `https://drive.google.com/file/d/1OgLabExampleFile1001/view?x=${'a'.repeat(500)}`,
  ])('refuses %s', (link) => {
    expect(videoLinkError(link)).toMatch(/^Este não é o link de um arquivo do Google Drive/);
  });

  it('asks for the link when there is none', () => {
    expect(videoLinkError(' ')).toBe('Cole o link do vídeo no Google Drive.');
  });
});
