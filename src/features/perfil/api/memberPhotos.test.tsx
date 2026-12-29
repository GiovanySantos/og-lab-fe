import { render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import diariesDefault from '../../../../contracts/diaries/v1/diaries.default.json';
import photosDefault from '../../../../contracts/profile/v1/photos.default.json';
import unavailable from '../../../../contracts/profile/v1/unavailable.json';
import { recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { NicknameAvatar } from '../../diarios/diaryParts';
import { diaryPath } from '../../diarios/diaryPaths';
import { memberPhotoId } from './memberPhotos';
import { profilePaths } from './profileApi';

const anaPhoto = photosDefault.body.photos[0]?.imageId ?? '';
const northern = diariesDefault.body.diaries[0]?.id ?? '';

async function openNorthern() {
  renderRoute(diaryPath(northern));
  const tile = await screen.findByRole('region', { name: 'Northern Lights no armário' });
  await within(tile).findByText(/Semana 3 de vega/);
  return within(tile).getByRole('region', { name: 'Mensagens' });
}

/** The avatar beside the message whose text matches: decorative, so found by its place. */
function avatarOf(feed: HTMLElement, text: RegExp): HTMLElement {
  const avatar = within(feed).getByText(text).closest('li')?.querySelector('span[aria-hidden="true"]');
  if (!(avatar instanceof HTMLElement)) {
    throw new Error('No avatar beside that message');
  }
  return avatar;
}

describe("the members' photos in their avatars (profile v1, reading 15)", () => {
  it('asks once for every nickname on screen and draws each photo, the initials for none', async () => {
    server.use(
      http.get(profilePaths.photos, () => HttpResponse.json(photosDefault.body, { headers: { 'Cache-Control': 'no-store' } })),
      http.get(`/media/images/${anaPhoto}`, () => new HttpResponse(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/webp' } })),
    );
    const asked = recordRequests(profilePaths.photos);
    const feed = await openNorthern();

    await waitFor(() => {
      expect(avatarOf(feed, /Semana 3 de vega/).querySelector('img')).toHaveAttribute('src', expect.stringMatching(/^blob:/));
    });
    expect(avatarOf(feed, /Semana 3 de vega/).querySelector('img')).toHaveAttribute('alt', '');
    expect(avatarOf(feed, /Que vigor!/)).toHaveTextContent('CO');
    expect(avatarOf(feed, /Que vigor!/).querySelector('img')).toBeNull();

    expect(asked).toHaveLength(1);
    const nicknames = new URL(asked[0]?.url ?? '').searchParams.get('nicknames')?.split(',') ?? [];
    expect(nicknames).toEqual(expect.arrayContaining(['aninha', 'cobalo']));
    expect(new Set(nicknames).size).toBe(nicknames.length);
  });

  it('keeps the initials when the photos cannot be read', async () => {
    server.use(http.get(profilePaths.photos, () => HttpResponse.json(unavailable.body, { status: 503 })));
    const asked = recordRequests(profilePaths.photos);
    const feed = await openNorthern();

    await waitFor(() => {
      expect(asked.length).toBeGreaterThan(0);
    });
    expect(avatarOf(feed, /Semana 3 de vega/)).toHaveTextContent('AN');
    expect(avatarOf(feed, /Semana 3 de vega/).querySelector('img')).toBeNull();
  });

  it('asks for at most 50 nicknames a request, each once, lower-cased', async () => {
    const asked = recordRequests(profilePaths.photos);
    await openNorthern();
    // The feed's own avatars ask first.
    await waitFor(() => {
      expect(asked).toHaveLength(1);
    });
    asked.length = 0;
    const nicknames = Array.from({ length: 51 }, (_value, index) => `membro${String(index)}`);

    const answers = await Promise.all([...nicknames, 'MEMBRO0'].map((nickname) => memberPhotoId(nickname)));

    expect(answers.every((answer) => answer === null)).toBe(true);
    expect(asked.map((request) => new URL(request.url).searchParams.get('nicknames')?.split(',').length).sort((a = 0, b = 0) => a - b)).toEqual([1, 50]);
  });

  it('rejects every avatar of a batch that failed', async () => {
    await openNorthern();
    server.use(http.get(profilePaths.photos, () => HttpResponse.json(unavailable.body, { status: 503 })));

    await expect(Promise.all([memberPhotoId('aninha'), memberPhotoId('aninha')])).rejects.toThrow();
  });

  it('draws the initials alone outside the signed-in shell, asking for nothing', async () => {
    const asked = recordRequests(profilePaths.photos);
    render(<NicknameAvatar nickname="aninha" />);

    expect(screen.getByText('AN')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toHaveLength(0);
  });
});
