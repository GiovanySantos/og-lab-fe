/** Which source lets the SDK compile code: Client View's lazy chunks call `eval` directly. */
export type EvalSource = "'unsafe-eval'" | "'wasm-unsafe-eval'";

export interface RoomCspOptions {
  /** The app's origin, already checked by the guard: the only page that may frame the room. */
  readonly appOrigin: string;
  /** The dev server's HMR socket, such as `ws://127.0.0.1:5174`. */
  readonly devSocket?: string | undefined;
  /** `'unsafe-eval'` unless the spike shows `'wasm-unsafe-eval'` is enough (offline item 4). */
  readonly evalSource?: EvalSource | undefined;
}

const zoomWeb = ['https://zoom.us', 'https://*.zoom.us'];
const zoomConnect = [
  ...zoomWeb,
  'wss://*.zoom.us',
  'https://zoom.com',
  'https://*.zoom.com',
  'wss://*.zoom.com',
  'https://zoom.com.cn',
  'https://*.zoom.com.cn',
  'wss://*.zoom.com.cn',
];

/**
 * The room's Content-Security-Policy for `index.html` and `left.html`: Zoom's documented
 * policy (`meeting-sdk/web/browser-support`, CSP header) plus `frame-ancestors <app origin>`.
 * Two sources go beyond it, both read from the 6.10.5 bundle and still to be confirmed in a
 * browser: Client View links its stylesheet from source.zoom.us, and that stylesheet holds
 * data: images. `object-src` and `form-action` are closed, since the room embeds no plugin
 * and submits no form (CR-L9); the browser checks watch the console for a block.
 */
export function roomCsp({ appOrigin, devSocket, evalSource = "'unsafe-eval'" }: RoomCspOptions): string {
  const ancestors = singleSource(appOrigin);
  const socket = devSocket === undefined ? [] : [singleSource(devSocket)];

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'none'",
    'worker-src blob:',
    ["style-src 'self' 'unsafe-inline'", ...zoomWeb].join(' '),
    [
      "script-src 'self' 'unsafe-inline'",
      evalSource,
      ...zoomWeb,
      'https://dmogdx0jrul3u.cloudfront.net',
      'blob:',
    ].join(' '),
    ["connect-src 'self'", ...socket, ...zoomConnect].join(' '),
    "img-src 'self' https: data:",
    "media-src 'self' https:",
    "font-src 'self' https:",
    `frame-ancestors ${ancestors}`,
  ].join('; ');
}

/** One source expression: anything that could end it or start another is refused. */
function singleSource(source: string): string {
  if (source === '' || /[\s;,'*]/.test(source)) {
    throw new Error('A CSP source must be one origin, with no space, comma, semicolon, quote or wildcard.');
  }
  return source;
}
