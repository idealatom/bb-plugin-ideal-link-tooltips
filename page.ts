/** Markdown that bb has drawn: messages and file previews. */
export const MARKDOWN = "[data-markdown-preview]";

/**
 * Links that leave the current page. bb gives them target="_blank", file and folder links in messages included, while its own
 * navigation (thread rows, settings, links to threads) has none.
 */
export const LINK = 'a[href][target="_blank"]';

/** A branch in inline code that thread-links.ts has made a link to its thread. */
export const THREAD_BRANCH = "code[data-ideal-thread-title]";

/**
 * Passes on the elements in Markdown that are new or read otherwise than before: now, and as the page changes, at most every
 * 200 ms, since a streaming reply changes it all the time. Elements whose handling failed come again with the next change.
 */
export function watchMarkdown<E extends Element>(
  selector: string,
  read: (element: E) => string,
  handle: (elements: E[]) => Promise<void>,
): () => void {
  const handled = new WeakMap<E, string>();
  const scan = () => {
    const elements = [...document.querySelectorAll<E>(`${MARKDOWN} ${selector}`)].filter(
      (element) => handled.get(element) !== read(element),
    );
    if (elements.length === 0) return;
    for (const element of elements) handled.set(element, read(element));
    handle(elements).catch((error: unknown) => {
      for (const element of elements) handled.delete(element);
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

export const watchLinks = (handle: (links: HTMLAnchorElement[]) => Promise<void>) =>
  watchMarkdown<HTMLAnchorElement>(LINK, (link) => link.getAttribute("href")!, handle);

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
