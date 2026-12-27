import { toast } from "sonner";
import type { ExperimentalFileOpenOptions, useRpc } from "@get-bb/plugin-sdk/app";
import { createLinkIcons, MARKDOWN, watchLinks } from "./page";
import { isBarePath, parseHref } from "./paths";
import type { rpcContract } from "./server";

type PluginRpc = ReturnType<typeof useRpc<typeof rpcContract>>;

/** bb's own File and Folder icons (Hugeicons Free, see THIRD-PARTY-LICENSES). */
const icon = (outline: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${outline}"/></svg>`,
  )}`;
const ICONS = {
  file: icon(
    "M13 2.5V3C13 5.82843 13 7.24264 13.8787 8.12132C14.7574 9 16.1716 9 19 9H19.5M20 10.6569V14C20 17.7712 20 19.6569 18.8284 20.8284C17.6569 22 15.7712 22 12 22C8.22876 22 6.34315 22 5.17157 20.8284C4 19.6569 4 17.7712 4 14V9.45584C4 6.21082 4 4.58831 4.88607 3.48933C5.06508 3.26731 5.26731 3.06508 5.48933 2.88607C6.58831 2 8.21082 2 11.4558 2C12.1614 2 12.5141 2 12.8372 2.11401C12.9044 2.13772 12.9702 2.165 13.0345 2.19575C13.3436 2.34355 13.593 2.593 14.0919 3.09188L18.8284 7.82843C19.4065 8.40649 19.6955 8.69552 19.8478 9.06306C20 9.4306 20 9.83935 20 10.6569Z",
  ),
  folder: icon(
    "M13.6656 6.49446H16C18.8284 6.49446 20.2426 6.49446 21.1213 7.37314C22 8.25182 22 9.66603 22 12.4945V14.5C22 17.3284 22 18.7426 21.1213 19.6213C20.2426 20.5 18.8284 20.5 16 20.5H8C5.17157 20.5 3.75736 20.5 2.87868 19.6213C2 18.7426 2 17.3284 2 14.5V8.99183C2 6.65409 2 5.48521 2.61604 4.67881C2.7778 4.46706 2.96706 4.2778 3.17881 4.11604C3.98521 3.5 5.15409 3.5 7.49183 3.5C8.16633 3.5 8.50358 3.5 8.81392 3.60442C8.8976 3.63257 8.97932 3.66623 9.05854 3.70518C9.35239 3.84965 9.59179 4.08719 10.0706 4.56227L10.8483 5.33389C11.4254 5.9066 11.714 6.19295 12.08 6.3437C12.446 6.49446 12.8525 6.49446 13.6656 6.49446Z",
  ),
};

interface LocalLinksOptions {
  rpc: PluginRpc;
  /** The thread for links outside any timeline, such as those in a file preview, and in a message still being sent. */
  focusedThread: () => string | null;
  /** Opens a file in the panel of a thread; false when the thread is not on screen. */
  openFile: (threadId: string | null, options: ExperimentalFileOpenOptions) => boolean;
  showIcons: boolean;
}

/** Marks links to local files and folders with an icon, and opens the ones bb takes for pages of its own. */
export function mountLocalLinks({ rpc, focusedThread, openFile, showIcons }: LocalLinksOptions): () => void {
  const icons = createLinkIcons();
  /** What links lead to, by the selector of their icon. Nothing found is not kept: the file may appear later. */
  const kinds = new Map<string, "file" | "folder">();

  /** A path belongs to the machine of the thread whose timeline shows it: bb's row ids start with the thread. */
  const place = (link: Element, href: string) => {
    const row = link.closest("[data-timeline-row-id]");
    const rowId = row?.getAttribute("data-timeline-row-id") ?? "";
    const threadId = rowId.startsWith("thr_") ? rowId.split(":")[0]! : focusedThread();
    const area = row
      ? `[data-timeline-row-id^="${threadId}:"] ${MARKDOWN}`
      : `${MARKDOWN}:not([data-timeline-row-id] *)`;
    return { threadId, selector: `${area} a[href="${CSS.escape(href)}"]` };
  };

  const stopWatching = watchLinks(async (links) => {
    const fresh = new Map<string, { path: string; threadId: string | null }>();
    for (const link of links) {
      const href = link.getAttribute("href")!;
      const target = parseHref(href);
      if (!target) continue;
      const { threadId, selector } = place(link, href);
      if (!kinds.has(selector)) fresh.set(selector, { path: target.path, threadId });
    }
    if (fresh.size === 0) return;
    const found = await rpc.call("locate", [...fresh.values()]);
    [...fresh.keys()].forEach((selector, index) => {
      const kind = found[index]?.kind;
      if (!kind || kinds.has(selector)) return;
      kinds.set(selector, kind);
      if (showIcons) icons.draw(selector, ICONS[kind], true);
    });
  });

  const open = async (path: string, line: number | null, threadId: string | null) => {
    const [found] = await rpc.call("locate", [{ path, threadId }]);
    if (!found) throw new Error(`Not found on the Mac that runs bb: ${path}`);
    if (found.kind === "folder") {
      // Finder opens on that Mac, which a phone or another computer would not show.
      if (!["127.0.0.1", "localhost"].includes(location.hostname)) throw new Error(`This folder is on the Mac that runs bb: ${path}`);
      await rpc.call("openFolder", { path, threadId });
    } else if (
      !openFile(threadId, {
        target: { kind: "host", hostId: found.hostId, path },
        location: line === null ? null : { kind: "line", line, column: null },
      })
    ) {
      throw new Error(`Open a thread to see ${path}`);
    }
  };
  const onClick = (event: MouseEvent) => {
    if (event.button > 1) return;
    const link = event.target instanceof Element ? event.target.closest(`${MARKDOWN} a[href]`) : null;
    const href = link?.getAttribute("href") ?? "";
    const target = parseHref(href);
    if (!link || !target) return;
    const { threadId, selector } = place(link, href);
    // bb opens file URLs itself, but expects a file there, and takes a bare path for a page on its own address.
    if (!isBarePath(href) && kinds.get(selector) !== "folder") return;
    event.preventDefault();
    event.stopPropagation();
    open(target.path, target.line, threadId).catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : String(error)),
    );
  };
  document.addEventListener("click", onClick, true);
  document.addEventListener("auxclick", onClick, true);

  return () => {
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("auxclick", onClick, true);
    stopWatching();
    icons.remove();
  };
}
