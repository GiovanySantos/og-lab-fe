/** Where a missing or rejected `voltar` leads. */
export const defaultRedirect = '/';

const maxRedirectLength = 2048;

/**
 * Whether `pathname` is the login page as the router sees it: matching is case-insensitive,
 * ignores trailing slashes and decodes the path, so `/Entrar`, `/entrar/` and `/%65ntrar`
 * all count. An undecodable path is not the login page.
 */
export function isLoginPath(pathname: string): boolean {
  const decoded = decodePath(pathname);
  return decoded !== null && decoded.toLowerCase().replace(/\/+$/, '') === '/entrar';
}

/**
 * Whether `pathname` is one of the pages a person opens without a session: the sign-in,
 * «Esqueci minha senha» and «Definir senha», with the login page's matching rules.
 */
export function isPublicAuthPath(pathname: string): boolean {
  const decoded = decodePath(pathname);
  const path = decoded?.toLowerCase().replace(/\/+$/, '');
  return path === '/entrar' || path === '/esqueci-senha' || path === '/definir-senha';
}

/**
 * `voltar` when it is an internal path of this app, otherwise the home page (criterion 2).
 * The value must already be in canonical form, so dot segments and empty `?` or `#` are
 * rejected instead of resolved: `/.//evil.example` resolves to `//evil.example`.
 */
export function safeRedirect(voltar: string | null | undefined): string {
  if (
    voltar === null ||
    voltar === undefined ||
    voltar.length > maxRedirectLength ||
    hasForbiddenCharacter(voltar)
  ) {
    return defaultRedirect;
  }

  const origin = window.location.origin;
  let url: URL;
  try {
    url = new URL(voltar, origin);
  } catch {
    return defaultRedirect;
  }

  const canonical = url.pathname + url.search + url.hash;
  const internal =
    url.origin === origin &&
    url.pathname.startsWith('/') &&
    !url.pathname.startsWith('//') &&
    canonical === voltar &&
    decodePath(url.pathname) !== null &&
    !isLoginPath(url.pathname);

  return internal ? canonical : defaultRedirect;
}

function decodePath(pathname: string): string | null {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return null;
  }
}

/** Backslashes, whitespace and control characters (C0, DEL and C1). */
function hasForbiddenCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (
      character === '\\' ||
      code <= 0x20 ||
      (code >= 0x7f && code <= 0x9f) ||
      /\s/u.test(character)
    ) {
      return true;
    }
  }
  return false;
}
