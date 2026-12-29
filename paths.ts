import type { ExperimentalFileOpenOptions } from "@get-bb/plugin-sdk/app";

/**
 * Absolute paths that bb links as they are: folders, and files without an extension. bb links other files with a file URL.
 * `/api` and `/assets` are bb's own. The links to its pages look like paths too, but have no target: see LINK.
 */
const BARE_PATH = /^\/(?!\/|api\/|assets\/)./;

export const isBarePath = (href: string) => BARE_PATH.test(href);
const isLocal = (href: string) => isBarePath(href) || href.startsWith("file:///");

/** Text with a stray `%` was never encoded: it already reads as it should. */
function decode(text: string, decoder: (text: string) => string): string {
  try {
    return decoder(text);
  } catch {
    return text;
  }
}

/** `/C:/docs` is how a link writes the Windows path `C:/docs`. */
const readPath = (text: string) => decode(text, decodeURIComponent).replace(/^\/(?=[a-z]:\/)/i, "");
const withoutScheme = (href: string) => href.replace(/^file:\/\//, "");

/** The local path a link leads to, and the lines that may follow it: `#L12`, `#L12-L15`, `:12` or `:12-15`. */
export function parseHref(href: string): { path: string; location: ExperimentalFileOpenOptions["location"] } | null {
  if (!isLocal(href)) return null;
  const [, path, line, lastLine] = withoutScheme(href).match(/^(.+?)(?:(?:#L|:)(\d+)(?:C\d+)?(?:-L?(\d+)(?:C\d+)?|:\d+)?)?$/s)!;
  const startLine = Number(line);
  const endLine = Number(lastLine);
  return {
    path: readPath(path!),
    location: !startLine
      ? null
      : endLine > startLine
        ? { kind: "range", startLine, endLine }
        : { kind: "line", line: startLine, column: null },
  };
}

/** Readable destination: decoded like a browser status bar, but invisible characters stay encoded. */
export function destination(href: string): string {
  const text = isLocal(href) ? readPath(withoutScheme(href)) : decode(href, decodeURI);
  return text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, encodeURIComponent);
}

/** Whether a link's text already is its destination, give or take the scheme and the final slash. */
export function showsDestination(text: string, href: string): boolean {
  const shown = text.trim().replace(/\/$/, "");
  const address = destination(href).replace(/\/$/, "");
  return shown === address || shown === address.replace(/^(https?:\/\/|mailto:)/, "");
}
