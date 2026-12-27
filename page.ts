/** Markdown that bb has drawn: messages and file previews. */
export const MARKDOWN = "[data-markdown-preview]";

/** Runs `scan` now and as the page changes, at most every 200 ms: a streaming reply changes it all the time. */
export function watchPage(scan: () => void): () => void {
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
 * Icons before links, one CSS rule per site or path: the message DOM belongs to React, and a pseudo-element also stays
 * out of copied text.
 */
export function createLinkIcons() {
  const style = document.createElement("style");
  document.head.append(style);
  return {
    /** `links` selects among the links in Markdown. `tint` draws the icon's shape in the color of the text. */
    draw(links: string, url: string, tint: boolean) {
      if (!style.sheet) return; // Removed while the icon was on its way.
      const link = `${MARKDOWN} a${links}:not(:has(img))`;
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
