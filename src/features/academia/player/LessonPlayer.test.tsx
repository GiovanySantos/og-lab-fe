import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeVideo, stubMedia } from '../../../test/fakeVideo';
import { LessonPlayer, type PlayerProgress } from './LessonPlayer';
import { formatVideoTime } from './videoTime';

const src = '/academy/playback/first';

function setup(overrides: Partial<ComponentProps<typeof LessonPlayer>> = {}) {
  const onProgress = vi.fn<(progress: PlayerProgress) => void>();
  const onFailure = vi.fn<() => void>();
  const onRetry = vi.fn<() => void>();
  const props: ComponentProps<typeof LessonPlayer> = {
    title: 'Introdução',
    src,
    unavailable: false,
    durationSeconds: 600,
    startAt: 0,
    onProgress,
    onFailure,
    onRetry,
    ending: <a href="/proxima">Próxima aula</a>,
    ...overrides,
  };
  const view = render(<LessonPlayer {...props} />);
  const update = (next: Partial<ComponentProps<typeof LessonPlayer>>) => {
    view.rerender(<LessonPlayer {...props} {...next} />);
  };

  return { ...view, update, onProgress, onFailure, onRetry, user: userEvent.setup() };
}

const seekBar = () => screen.getByRole('slider', { name: 'Posição no vídeo' });
const region = () => screen.getByRole('region', { name: 'Player da aula Introdução' });

let media: ReturnType<typeof stubMedia>;

beforeEach(() => {
  media = stubMedia();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('LessonPlayer', () => {
  it('waits for the person: nothing plays or downloads by itself', () => {
    const { container } = setup();

    expect(media.play).not.toHaveBeenCalled();
    expect(container.querySelector('video')).toHaveAttribute('preload', 'none');
    expect(screen.getByText('00:00 / 10:00')).toBeInTheDocument();
  });

  it('opens where the member stopped', async () => {
    const { container, user } = setup({ startAt: 372 });
    const video = fakeVideo(container);

    await user.click(screen.getByRole('button', { name: 'Continuar de 06:12' }));
    expect(media.play).toHaveBeenCalledTimes(1);
    video.load(600);
    expect(video.element.currentTime).toBe(372);
    expect(region()).toHaveFocus();
  });

  it('opens a lesson that was seen to its end from its start', () => {
    setup({ startAt: 598 });

    expect(screen.getByRole('button', { name: 'Assistir à aula' })).toBeInTheDocument();
  });

  it('tells each stretch played, and the moment it pauses', async () => {
    const { container, onProgress, user } = setup();
    const video = fakeVideo(container);

    await user.click(screen.getByRole('button', { name: 'Assistir à aula' }));
    video.load(600);
    video.start();
    video.playTo(0.25);
    video.playTo(0.5);
    video.pause();

    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
      { position: 0.25, stretch: { from: 0, to: 0.25 }, settled: false },
      { position: 0.5, stretch: { from: 0.25, to: 0.5 }, settled: false },
      { position: 0.5, stretch: null, settled: true },
    ]);
    expect(screen.getByRole('button', { name: 'Assistir' })).toBeInTheDocument();
  });

  it('never counts what was jumped over', async () => {
    const { container, onProgress, user } = setup();
    const video = fakeVideo(container);

    await user.click(screen.getByRole('button', { name: 'Assistir à aula' }));
    video.load(600);
    video.start();
    video.playTo(1);
    fireEvent.change(seekBar(), { target: { value: '590' } });
    video.playTo(591);

    const stretches = onProgress.mock.calls.flatMap(([{ stretch }]) => (stretch === null ? [] : [stretch]));
    expect(stretches).toEqual([
      { from: 0, to: 1 },
      { from: 590, to: 591 },
    ]);
  });

  it('says nothing of a position before the video has loaded', () => {
    const { container, onProgress } = setup({ startAt: 100 });
    const video = fakeVideo(container);

    video.playTo(0);

    expect(onProgress).not.toHaveBeenCalled();
    expect(screen.getByText('01:40 / 10:00')).toBeInTheDocument();
  });

  it('plays as soon as the address arrives, when the person already asked to', async () => {
    const { container, update, user } = setup({ src: undefined });

    await user.click(screen.getByRole('button', { name: 'Assistir à aula' }));
    expect(media.play).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando o vídeo…');

    update({ src });
    expect(media.play).toHaveBeenCalledTimes(1);
    fakeVideo(container).start();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('goes on from the same second with a renewed address', async () => {
    const { container, onFailure, update, user } = setup();
    const video = fakeVideo(container);

    await user.click(screen.getByRole('button', { name: 'Assistir à aula' }));
    video.load(600);
    video.start();
    video.playTo(42);
    video.fail();
    expect(onFailure).toHaveBeenCalledTimes(1);

    update({ src: '/academy/playback/second' });
    expect(media.play).toHaveBeenCalledTimes(2);
    video.load(600);
    expect(video.element.currentTime).toBe(42);
  });

  it('goes back to paused when the browser refuses to play', async () => {
    media.play.mockRejectedValueOnce(new Error('NotAllowedError'));
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: 'Assistir à aula' }));

    expect(await screen.findByRole('button', { name: 'Assistir' })).toBeInTheDocument();
  });

  it('ends with the way to the next lesson, and plays again from the start', async () => {
    const { container, onProgress, user } = setup();
    const video = fakeVideo(container);

    await user.click(screen.getByRole('button', { name: 'Assistir à aula' }));
    video.load(600);
    video.start();
    video.end();

    expect(screen.getByText('Fim da aula')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Fim da aula.');
    expect(screen.getByRole('link', { name: 'Próxima aula' })).toBeInTheDocument();
    expect(media.play).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Assistir' }));
    expect(onProgress).toHaveBeenLastCalledWith({ position: 0, stretch: null, settled: false });
    expect(media.play).toHaveBeenCalledTimes(2);
  });

  it('says the video is unavailable and offers another try', async () => {
    const { container, onRetry, user } = setup({ unavailable: true });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'O vídeo desta aula está indisponível agora. Tente de novo mais tarde.',
    );
    expect(container.querySelector('video')).toBeNull();
    region().focus();
    await user.keyboard('k');
    expect(media.play).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(region()).toHaveFocus();
  });

  it('answers the keyboard while focus is inside it', async () => {
    const { container, user } = setup({ startAt: 100 });
    const video = fakeVideo(container);
    video.load(600);

    region().focus();
    await user.keyboard(' ');
    expect(media.play).toHaveBeenCalledTimes(1);
    await user.keyboard('k');
    expect(media.pause).toHaveBeenCalledTimes(1);
    await user.keyboard('{ArrowRight}');
    expect(video.element.currentTime).toBe(110);
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(video.element.currentTime).toBe(90);
    await user.keyboard('m');
    expect(video.element.muted).toBe(true);
    expect(screen.getByRole('button', { name: 'Ativar som' })).toBeInTheDocument();
    await user.keyboard('{Control>}k{/Control}x');
    expect(media.play).toHaveBeenCalledTimes(1);
  });

  it('jumps 10 seconds, never past either end', async () => {
    const { container, user } = setup({ startAt: 4 });
    const video = fakeVideo(container);
    video.load(600);

    await user.click(screen.getByRole('button', { name: 'Voltar 10 segundos' }));
    expect(video.element.currentTime).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Avançar 10 segundos' }));
    expect(video.element.currentTime).toBe(10);
    fireEvent.change(seekBar(), { target: { value: '597' } });
    await user.click(screen.getByRole('button', { name: 'Avançar 10 segundos' }));
    expect(video.element.currentTime).toBe(600);
  });

  it('changes the volume, with silence at zero', () => {
    const { container } = setup();
    const video = fakeVideo(container);
    const slider = screen.getByRole('slider', { name: 'Volume' });

    fireEvent.change(slider, { target: { value: '0.5' } });
    expect(video.element.volume).toBe(0.5);
    expect(slider).toHaveAttribute('aria-valuetext', '50%');
    fireEvent.change(slider, { target: { value: '0' } });
    expect(video.element.muted).toBe(true);
  });

  it('gives back the last volume heard when the sound returns from zero', async () => {
    const { container, user } = setup();
    const video = fakeVideo(container);
    const slider = screen.getByRole('slider', { name: 'Volume' });

    fireEvent.change(slider, { target: { value: '0.5' } });
    fireEvent.change(slider, { target: { value: '0' } });
    await user.click(screen.getByRole('button', { name: 'Ativar som' }));

    expect(video.element.muted).toBe(false);
    expect(video.element.volume).toBe(0.5);
    expect(slider).toHaveAttribute('aria-valuetext', '50%');
  });

  it('keeps the sound and the speed chosen when the video comes back', async () => {
    const { container, update, user } = setup();

    fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '0.5' } });
    await user.click(screen.getByRole('button', { name: 'Silenciar' }));
    await user.click(screen.getByRole('button', { name: 'Velocidade: 1 vez' }));
    update({ unavailable: true });
    update({ unavailable: false });

    const { element } = fakeVideo(container);
    expect(element.muted).toBe(true);
    expect(element.volume).toBe(0.5);
    expect(element.playbackRate).toBe(1.25);
    expect(element.defaultPlaybackRate).toBe(1.25);
  });

  it('stays paused with a renewed address when the system paused it', async () => {
    const { container, update, user } = setup();
    const video = fakeVideo(container);

    await user.click(screen.getByRole('button', { name: 'Assistir à aula' }));
    video.load(600);
    video.start();
    video.playTo(5);
    // A call, or the headphones taken off.
    video.pause();
    update({ src: '/academy/playback/second' });

    expect(media.play).toHaveBeenCalledTimes(1);
  });

  it('goes on with a renewed address when the system started it again', async () => {
    const { container, update, user } = setup();
    const video = fakeVideo(container);

    await user.click(screen.getByRole('button', { name: 'Assistir à aula' }));
    video.load(600);
    video.start();
    video.pause();
    video.start();
    video.fail();
    update({ src: '/academy/playback/second' });

    expect(media.play).toHaveBeenCalledTimes(2);
  });

  it('takes no key and loses no focus while the video is unavailable', async () => {
    const { onProgress, update, user } = setup({ startAt: 100 });

    screen.getByRole('button', { name: 'Avançar 10 segundos' }).focus();
    update({ unavailable: true });

    expect(region()).toHaveFocus();
    await user.keyboard('{ArrowRight}m');
    expect(onProgress).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Ativar som', hidden: true })).toBeNull();
  });

  it('goes round the speeds and keeps the one chosen when the video loads again', async () => {
    const { container, user } = setup();
    const video = fakeVideo(container);

    await user.click(screen.getByRole('button', { name: 'Velocidade: 1 vez' }));
    expect(video.element.playbackRate).toBe(1.25);
    expect(video.element.defaultPlaybackRate).toBe(1.25);
    await user.click(screen.getByRole('button', { name: 'Velocidade: 1,25 vezes' }));
    await user.click(screen.getByRole('button', { name: 'Velocidade: 1,5 vezes' }));
    await user.click(screen.getByRole('button', { name: 'Velocidade: 2 vezes' }));
    expect(screen.getByRole('button', { name: 'Velocidade: 0,75 vezes' })).toBeInTheDocument();
  });
});

describe('LessonPlayer full screen', () => {
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'requestFullscreen');
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'webkitEnterFullscreen');
    Reflect.deleteProperty(document, 'fullscreenElement');
    Reflect.deleteProperty(document, 'exitFullscreen');
  });

  it('has no button where the browser has no full screen', () => {
    setup();

    expect(screen.queryByRole('button', { name: 'Tela cheia' })).toBeNull();
  });

  it('takes the whole player, and leaves', async () => {
    const enter = vi.fn(() => Promise.resolve());
    const leave = vi.fn(() => Promise.reject(new Error('refused')));
    Object.defineProperty(Element.prototype, 'requestFullscreen', { configurable: true, value: enter });
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: leave });
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: 'Tela cheia' }));
    expect(enter.mock.contexts).toEqual([region()]);

    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: region() });
    fireEvent(document, new Event('fullscreenchange'));
    expect(screen.getByRole('button', { name: 'Sair da tela cheia' })).toBeInTheDocument();
    await user.keyboard('f');
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('takes only the video on an iPhone', async () => {
    const enter = vi.fn();
    Object.defineProperty(HTMLVideoElement.prototype, 'webkitEnterFullscreen', { configurable: true, value: enter });
    const { container, user } = setup();

    await user.click(screen.getByRole('button', { name: 'Tela cheia' }));
    expect(enter.mock.contexts).toEqual([container.querySelector('video')]);
  });
});

describe('formatVideoTime', () => {
  it.each([
    [0, '00:00'],
    [372.9, '06:12'],
    [3729, '1:02:09'],
    [-4, '00:00'],
    [Number.NaN, '00:00'],
  ])('writes %s as %s', (seconds, text) => {
    expect(formatVideoTime(seconds)).toBe(text);
  });
});
