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

/** The lines that may follow a path: `#L12`, `#L12-L15`, `:12` or `:12-15`, with or without columns. */
const LINES = /(?:#L|:)(\d+)(?:C\d+)?(?:-L?(\d+)(?:C\d+)?|:\d+)?$/;

/** The local path a link leads to, and the lines that may follow it. */
export function parseHref(href: string): { path: string; location: ExperimentalFileOpenOptions["location"] } | null {
  if (!isLocal(href)) return null;
  const address = withoutScheme(href);
  const [, line, lastLine] = address.match(LINES) ?? [];
  const startLine = Number(line);
  const endLine = Number(lastLine);
  return {
    path: readPath(address.replace(LINES, "")),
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

/**
 * The thread in the name of its branch, as bb names them: `bb/thr_…` or `bb/fix-login-thr_…`. Not in a path, nor in a plain
 * thread id, which bb links itself.
 */
export const branchThread = (text: string) => text.match(/^[^\s/~.]\S*[/-](thr_[a-z\d]{10})$/)?.[1] ?? null;

/** One spelling for the same destination: bb turns `a.ts:12:5` into a link to `a.ts#L12`. */
const normalize = (address: string) =>
  address
    .replace(LINES, (_, line: string, lastLine?: string) => `:${line}${lastLine && lastLine !== line ? `-${lastLine}` : ""}`)
    .replace(/\/$/, "");

/** Whether a link's text already is its destination, give or take the scheme, the final slash and the spelling of lines. */
export function showsDestination(text: string, href: string): boolean {
  const shown = normalize(text.trim());
  const address = normalize(destination(href));
  return shown === address || shown === address.replace(/^(https?:\/\/|mailto:)/, "");
}
