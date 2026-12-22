import { describe, expect, it } from 'vitest';

import imageDefault from '../../../../contracts/media/v1/image.default.json';
import invalidImage from '../../../../contracts/media/v1/invalid-image.json';
import invalidInput from '../../../../contracts/media/v1/invalid-input.json';
import notFound from '../../../../contracts/media/v1/not-found.json';
import rateLimited from '../../../../contracts/media/v1/rate-limited.json';
import tooLarge from '../../../../contracts/media/v1/too-large.json';
import unavailable from '../../../../contracts/media/v1/unavailable.json';
import uploadAvatar from '../../../../contracts/media/v1/upload.avatar.json';
import uploadDefault from '../../../../contracts/media/v1/upload.default.json';
import { HttpError, NetworkError } from '../../../lib/httpErrors';
import {
  MediaContractError,
  imagePath,
  isMediaRefusal,
  mediaFailureMessage,
  mediaFailureMessages,
  mediaLimits,
  mediaRefusals,
  parseUploadedImage,
} from './mediaContract';

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) =>
  new HttpError(fixture.status, fixture.body.error);

describe('contracts/media/v1', () => {
  it('reads both upload fixtures', () => {
    expect(parseUploadedImage(uploadDefault.body)).toEqual(uploadDefault.body.image);
    const avatar = parseUploadedImage(uploadAvatar.body);
    expect([avatar.use, avatar.contentType, avatar.width]).toEqual(['avatar', 'image/webp', 512]);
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
  });
});
