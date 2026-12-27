/**
 * Absolute paths that bb links as they are: folders, and files without an extension. bb links other files with a file URL.
 * A list, because a link such as `/api/v1/…` looks the same and leads to bb itself.
 */
const BARE_PATH = /^\/(Users|Volumes|Applications|Library|System|opt|private|tmp|var|etc|usr|bin|sbin|home|nix)(\/|$)/;

export const isBarePath = (href: string) => BARE_PATH.test(href);
const isLocal = (href: string) => isBarePath(href) || href.startsWith("file:///");
const withoutScheme = (href: string) => href.replace(/^file:\/\//, "");

/** Text with a stray `%` was never encoded: it already reads as it should. */
function decode(text: string, decoder: (text: string) => string): string {
  try {
    return decoder(text);
  } catch {
    return text;
  }
}

/** The local path a link leads to, without the lines that may follow it: `#L12`, `#L12-L15`, `:12` or `:12-15`. */
export function parseHref(href: string): { path: string; line: number | null } | null {
  if (!isLocal(href)) return null;
  const [, path, hash, colon] = withoutScheme(href).match(/^(.+?)(?:#L(\d+)(?:-L?\d+)?|:(\d+)(?:[:-]\d+)?)?$/s)!;
  return { path: decode(path!, decodeURIComponent), line: Number(hash ?? colon) || null };
}

/** Readable destination: decoded like a browser status bar, but invisible characters stay encoded. */
export function destination(href: string): string {
  const text = isLocal(href) ? decode(withoutScheme(href), decodeURIComponent) : decode(href, decodeURI);
  return text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, encodeURIComponent);
}
