/**
 * Full screen for the player: the whole player where the browser allows it, so the project's
 * controls stay. An iPhone allows only the video itself (`webkitEnterFullscreen`), with its own
 * controls.
 */
function enterVideoFullscreen(video: HTMLVideoElement): void {
  const method: unknown = Reflect.get(video, 'webkitEnterFullscreen');

  if (typeof method === 'function') {
    Reflect.apply(method, video, []);
  }
}

function elementSupported(): boolean {
  return typeof Element.prototype.requestFullscreen === 'function';
}

export function fullscreenSupported(): boolean {
  return elementSupported() || 'webkitEnterFullscreen' in HTMLVideoElement.prototype;
}

export function enterFullscreen(player: HTMLElement, video: HTMLVideoElement): void {
  if (elementSupported()) {
    player.requestFullscreen().catch(ignoreRefusal);
    return;
  }
  enterVideoFullscreen(video);
}

export function leaveFullscreen(): void {
  document.exitFullscreen().catch(ignoreRefusal);
}

/** A browser may refuse; the player stays as it is. */
function ignoreRefusal(): void {
  return undefined;
}
