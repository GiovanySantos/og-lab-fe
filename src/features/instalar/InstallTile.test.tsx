import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { installTileStorageKey, resetInstallState, startInstallPrompt } from './installApp';
import { InstallTile } from './InstallTile';

const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const desktop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** A phone's browser tab: this user agent, and not the installed app. */
function onDevice(userAgent: string, standalone = false) {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: standalone && query === '(display-mode: standalone)' }));
}

/** Chrome hands the page its prompt. */
function handPrompt(prompt: () => Promise<unknown>) {
  const target = new EventTarget();
  startInstallPrompt(target);
  act(() => {
    target.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt }));
  });
  return target;
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetInstallState();
  window.localStorage.clear();
});

describe('InstallTile', () => {
  it('invites an iPhone to install, on phones only, and shows the steps on «Instalar»', async () => {
    onDevice(iPhone);
    const user = userEvent.setup();
    render(<InstallTile />);
    const tile = screen.getByRole('region', { name: 'Instalar o app' });

    expect(tile).toHaveClass('md:hidden');
    expect(tile).toHaveTextContent('Instale o OGLAB no celular');
    await user.click(within(tile).getByRole('button', { name: 'Instalar' }));

    const steps = screen.getByRole('dialog', { name: 'Instalar o OGLAB' });
    expect(within(steps).getAllByRole('listitem').map((step) => step.textContent)).toEqual([
      '1Toque em Compartilhar  na barra do Safari. Se a barra não aparecer, toque antes em •••.',
      '2Role a lista e toque em Adicionar à Tela de Início.',
      '3Toque em Adicionar. O OGLAB aparece na sua tela inicial.',
    ]);
    expect(steps).toHaveTextContent('Abra no Safari primeiro.');

    await user.click(within(steps).getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it("opens Chrome's prompt on Android with one tap, with no steps", async () => {
    onDevice(android);
    const user = userEvent.setup();
    const prompt = vi.fn(() => Promise.resolve());
    render(<InstallTile />);
    handPrompt(prompt);

    await user.click(screen.getByRole('button', { name: 'Instalar' }));

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it("shows Android's steps when the browser handed no prompt", async () => {
    onDevice(android);
    const user = userEvent.setup();
    render(<InstallTile />);

    await user.click(screen.getByRole('button', { name: 'Instalar' }));

    const steps = await screen.findByRole('dialog', { name: 'Instalar o OGLAB' });
    expect(steps).toHaveTextContent('Toque no menu ⋮ do navegador');
    expect(steps).toHaveTextContent('Abra no Chrome primeiro.');
  });

  it('hides for good on this device with «Agora não»', async () => {
    onDevice(iPhone);
    const user = userEvent.setup();
    const { unmount } = render(<InstallTile />);

    await user.click(screen.getByRole('button', { name: 'Agora não' }));

    expect(screen.queryByRole('region', { name: 'Instalar o app' })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(installTileStorageKey)).toBe('1');
    unmount();
    render(<InstallTile />);
    expect(screen.queryByRole('region', { name: 'Instalar o app' })).not.toBeInTheDocument();
  });

  it('goes away once the app is installed from this page', () => {
    onDevice(android);
    render(<InstallTile />);
    const target = handPrompt(() => Promise.resolve());

    act(() => {
      target.dispatchEvent(new Event('appinstalled'));
    });

    expect(screen.queryByRole('region', { name: 'Instalar o app' })).not.toBeInTheDocument();
  });

  it.each([
    ['a desktop', desktop, false],
    ['the installed app', iPhone, true],
  ])('shows nothing on %s', (_case, userAgent, standalone) => {
    onDevice(userAgent, standalone);
    const { container } = render(<InstallTile />);

    expect(container).toBeEmptyDOMElement();
  });
});
