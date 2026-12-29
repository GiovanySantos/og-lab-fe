import { describe, expect, it } from 'vitest';

import imageDefault from '../../../../contracts/media/v1/image.default.json';
import invalidImage from '../../../../contracts/media/v1/invalid-image.json';
import forbidden from '../../../../contracts/media/v1/forbidden.json';
import invalidInput from '../../../../contracts/media/v1/invalid-input.json';
import notFound from '../../../../contracts/media/v1/not-found.json';
import paused from '../../../../contracts/media/v1/paused.json';
import rateLimited from '../../../../contracts/media/v1/rate-limited.json';
import ceilingTooLow from '../../../../contracts/media/v1/space.ceiling-too-low.json';
import spaceDefault from '../../../../contracts/media/v1/space.default.json';
import spacePaused from '../../../../contracts/media/v1/space.paused.json';
import spaceWarning from '../../../../contracts/media/v1/space.warning.json';
import tooLarge from '../../../../contracts/media/v1/too-large.json';
import unavailable from '../../../../contracts/media/v1/unavailable.json';
import uploadAvatar from '../../../../contracts/media/v1/upload.avatar.json';
import uploadDefault from '../../../../contracts/media/v1/upload.default.json';
import uploadLibrary from '../../../../contracts/media/v1/upload.library.json';
import uploadsOpen from '../../../../contracts/media/v1/uploads.open.json';
import uploadsPaused from '../../../../contracts/media/v1/uploads.paused.json';
import { HttpError, NetworkError } from '../../../lib/httpErrors';
import {
  MediaContractError,
  imagePath,
  isMediaRefusal,
  mediaFailureMessage,
  mediaFailureMessages,
  mediaLimits,
  mediaRefusals,
  parseMediaSpace,
  parseUploadedImage,
  parseUploadsStatus,
  spaceFailureMessage,
  spaceFailureMessages,
} from './mediaContract';

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) =>
  new HttpError(fixture.status, fixture.body.error);

describe('contracts/media/v1', () => {
  it('reads the upload fixtures', () => {
    expect(parseUploadedImage(uploadDefault.body)).toEqual(uploadDefault.body.image);
    const avatar = parseUploadedImage(uploadAvatar.body);
    expect([avatar.use, avatar.contentType, avatar.width]).toEqual(['avatar', 'image/webp', 512]);
    expect(parseUploadedImage(uploadLibrary.body)).toEqual(uploadLibrary.body.image);
  });

  it('refuses an upload body that says more or less than the contract', () => {
    const image = uploadDefault.body.image;
    const off = (change: object) => () => parseUploadedImage({ image: { ...image, ...change } });

    expect(off({ extra: 1 })).toThrow(MediaContractError);
    expect(off({ id: 'IMG-1' })).toThrow(MediaContractError);
    expect(off({ id: image.id.toUpperCase() })).toThrow(MediaContractError);
    expect(off({ use: 'banner' })).toThrow(MediaContractError);
    expect(off({ contentType: 'image/gif' })).toThrow(MediaContractError);
    expect(off({ bytes: 0 })).toThrow(MediaContractError);
    expect(off({ bytes: 1.5 })).toThrow(MediaContractError);
    expect(off({ bytes: '1' })).toThrow(MediaContractError);
    expect(off({ bytes: mediaLimits.maxBytes.message + 1 })).toThrow(MediaContractError);
    expect(off({ use: 'avatar', bytes: mediaLimits.maxBytes.avatar + 1 })).toThrow(MediaContractError);
    expect(off({ width: 0 })).toThrow(MediaContractError);
    expect(off({ height: mediaLimits.maxSide + 1 })).toThrow(MediaContractError);
    expect(off({ expiresAt: 'amanhã' })).toThrow(MediaContractError);
    expect(off({ expiresAt: null })).toThrow(MediaContractError);
    expect(() => parseUploadedImage({ upload: image })).toThrow(MediaContractError);
  });

  it('keeps the image answer private to the browser for one day', () => {
    expect(imageDefault.headers['Cache-Control']).toBe('private, max-age=86400');
    expect(imageDefault.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(imagePath(uploadDefault.body.image.id)).toBe('/media/images/7c9e6679-7425-40de-944b-e07fc1f90ae7');
  });

  it('pins the refusals it tells apart to the fixtures, and says each in Portuguese', () => {
    expect(mediaRefusals.tooLarge.error).toBe(tooLarge.body.error);
    expect(mediaRefusals.invalidImage.error).toBe(invalidImage.body.error);
    expect(isMediaRefusal(refusal(tooLarge), 'tooLarge')).toBe(true);
    expect(isMediaRefusal(refusal(notFound), 'tooLarge')).toBe(false);

    expect(mediaFailureMessage(refusal(tooLarge))).toBe(mediaFailureMessages[0]);
    expect(mediaFailureMessage(refusal(invalidImage))).toBe(mediaFailureMessages[1]);
    expect(mediaFailureMessage(refusal(rateLimited))).toBe(mediaFailureMessages[2]);
    expect(mediaFailureMessage(refusal(unavailable))).toBe(mediaFailureMessages[3]);
    expect(mediaFailureMessage(refusal(invalidInput))).toBe(mediaFailureMessages[3]);
    expect(mediaFailureMessage(new NetworkError('down'))).toBe(mediaFailureMessages[3]);
    expect(mediaFailureMessage(refusal(paused))).toBe('O envio de imagens está pausado enquanto a equipe revisa o espaço.');
  });
});

describe('contracts/media/v1, reading 8: the uploads pause', () => {
  it('reads both uploads fixtures and refuses any other shape', () => {
    expect(parseUploadsStatus(uploadsOpen.body)).toEqual({ paused: false });
    expect(parseUploadsStatus(uploadsPaused.body)).toEqual({ paused: true });

    expect(() => parseUploadsStatus({ paused: true })).toThrow(MediaContractError);
    expect(() => parseUploadsStatus({ uploads: { paused: 'yes' } })).toThrow(MediaContractError);
    expect(() => parseUploadsStatus({ uploads: { paused: true, since: null } })).toThrow(MediaContractError);
  });

  it('reads the three space fixtures as they are', () => {
    expect(parseMediaSpace(spaceDefault.body)).toEqual(spaceDefault.body.space);
    expect(parseMediaSpace(spaceWarning.body)).toEqual(spaceWarning.body.space);
    expect(parseMediaSpace(spacePaused.body)).toEqual(spacePaused.body.space);
  });

  it('refuses a space that says more or less than the contract', () => {
    const space = spacePaused.body.space;
    const decision = space.lastDecision;
    const off = (change: object) => () => parseMediaSpace({ space: { ...space, ...change } });
    const offDecision = (change: object) => off({ lastDecision: { ...decision, ...change } });

    expect(() => parseMediaSpace({ media: space })).toThrow(MediaContractError);
    expect(off({ extra: 1 })).toThrow(MediaContractError);
    expect(off({ env: 'staging' })).toThrow(MediaContractError);
    expect(off({ usedBytes: -1 })).toThrow(MediaContractError);
    expect(off({ usedBytes: 1.5 })).toThrow(MediaContractError);
    expect(off({ ceilingBytes: 0 })).toThrow(MediaContractError);
    expect(off({ ceilingBytes: '9000000000' })).toThrow(MediaContractError);
    expect(off({ state: 'blocked' })).toThrow(MediaContractError);
    expect(off({ held: 'no' })).toThrow(MediaContractError);
    expect(off({ lastDecision: {} })).toThrow(MediaContractError);
    expect(offDecision({ by: null })).toThrow(MediaContractError);
    expect(offDecision({ at: 'ontem' })).toThrow(MediaContractError);
    expect(offDecision({ at: 1 })).toThrow(MediaContractError);
    expect(offDecision({ ceilingBytes: 0 })).toThrow(MediaContractError);
    expect(offDecision({ held: null })).toThrow(MediaContractError);
    expect(parseMediaSpace({ space: { ...space, usedBytes: 0, env: 'beta' } }).env).toBe('beta');
    expect(parseMediaSpace({ space: { ...space, lastDecision: { ...decision, by: '' } } }).lastDecision?.by).toBe('');
  });

  it('pins the pause and the refused ceiling to the fixtures, and says each in Portuguese', () => {
    expect(mediaRefusals.paused).toEqual({ status: paused.status, error: paused.body.error });
    expect(mediaRefusals.ceilingTooLow).toEqual({ status: ceilingTooLow.status, error: ceilingTooLow.body.error });
    expect(mediaRefusals.forbidden).toEqual({ status: forbidden.status, error: forbidden.body.error });
    expect(isMediaRefusal(refusal(ceilingTooLow), 'invalidImage')).toBe(false);
    expect(isMediaRefusal(refusal(invalidImage), 'ceilingTooLow')).toBe(false);

    expect(spaceFailureMessage(refusal(ceilingTooLow))).toBe(
      'Esse teto ainda deixa os envios pausados. Escolha um teto maior ou mantenha pausado.',
    );
    expect(spaceFailureMessage(refusal(forbidden))).toBe('Sua conta não tem acesso à gestão.');
    expect(spaceFailureMessage(refusal(invalidInput))).toBe(spaceFailureMessages[2]);
    expect(spaceFailureMessage(refusal(rateLimited))).toBe(spaceFailureMessages[3]);
    expect(spaceFailureMessage(refusal(unavailable))).toBe(spaceFailureMessages[4]);
    expect(spaceFailureMessage(new NetworkError('down'))).toBe(spaceFailureMessages[4]);
  });
});
