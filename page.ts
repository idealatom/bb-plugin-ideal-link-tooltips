/** Markdown that bb has drawn: messages and file previews. */
export const MARKDOWN = "[data-markdown-preview]";

/**
 * Links that leave the current page. bb gives them target="_blank", file and folder links in messages included, while its own
 * navigation (thread rows, settings, links to threads) has none.
 */
export const LINK = 'a[href][target="_blank"]';

/**
 * Passes on the links in Markdown that are new or lead elsewhere than before: now, and as the page changes, at most every
 * 200 ms, since a streaming reply changes it all the time. Links whose handling failed come again with the next change.
 */
export function watchLinks(handle: (links: HTMLAnchorElement[]) => Promise<void>): () => void {
  const handled = new WeakMap<HTMLAnchorElement, string>();
  const scan = () => {
    const links = [...document.querySelectorAll<HTMLAnchorElement>(`${MARKDOWN} ${LINK}`)].filter(
      (link) => handled.get(link) !== link.getAttribute("href"),
    );
    if (links.length === 0) return;
    for (const link of links) handled.set(link, link.getAttribute("href")!);
    handle(links).catch((error: unknown) => {
      for (const link of links) handled.delete(link);
      console.error("Could not mark links", error);
    });
  };

  let timer = 0;
  const observer = new MutationObserver(() => {
    timer ||= window.setTimeout(() => {
      timer = 0;
      scan();
    }, 200);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  scan();
  return () => {
    observer.disconnect();
    clearTimeout(timer);
  };
}

/**
 * Icons before links, one CSS rule per site or path: the message DOM belongs to React, bb creates it anew as the chat
 * scrolls, and a pseudo-element also stays out of copied text.
 */
export function createLinkIcons() {
  const style = document.createElement("style");
  document.head.append(style);
  return {
    /** `tint` draws the icon's shape in the color of the text. */
    draw(links: string, url: string, tint: boolean) {
      if (!style.sheet) return; // Removed while the icon was on its way.
      const link = `${links}:not(:has(img))`;
      const picture = `url("${url}") center / 1em 1em no-repeat`;
      // The link's own padding holds the place: an inline icon could stay behind at the end of a line.
      style.sheet.insertRule(`${link} { position: relative; padding-left: 1.3em; }`);
      style.sheet.insertRule(
        `${link}::before {
          content: ""; position: absolute; left: 0; top: 0; width: 1em; height: 1.2em;
          ${tint ? `background: currentColor; mask: ${picture};` : `background: ${picture};`}
        }`,
      );
    },
    remove: () => style.remove(),
  };
}
