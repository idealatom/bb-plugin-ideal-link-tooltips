const GAP = 4;
const EDGE = 8;

/** Readable destination: decoded like a browser status bar, but invisible characters stay encoded. */
function destination(href: string): string {
  try {
    return decodeURI(href)
      .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, encodeURIComponent)
      .replace(/^file:\/\//i, "");
  } catch {
    return href; // Malformed percent-encoding: show it as written.
  }
}

/**
 * Links that leave the current page. bb gives them target="_blank", file and folder links in messages
 * included, while its own navigation (thread rows, settings) has none and needs no tooltip.
 */
function findLink(target: EventTarget | null): HTMLAnchorElement | null {
  return target instanceof Element ? target.closest<HTMLAnchorElement>('a[href][target="_blank"]') : null;
}

/** Shows where a link leads as soon as the mouse is over it: the browser's own tooltip takes a second. */
export function mountTooltips(): () => void {
  const listening = new AbortController();
  const { signal } = listening;
  const tip = document.createElement("div");
  tip.setAttribute("role", "tooltip");
  tip.style.cssText = `
    position: fixed; z-index: 2147483647; pointer-events: none; visibility: hidden;
    width: max-content; max-width: min(40rem, calc(100vw - ${EDGE * 2}px));
    padding: 4px 8px; border: 1px solid var(--border); border-radius: 6px;
    background: var(--popover); color: var(--popover-foreground);
    font-size: 12px; line-height: 16px; overflow-wrap: anywhere;`;
  document.body.append(tip);

  let current: HTMLAnchorElement | null = null;
  let mouse = { x: 0, y: 0 };
  const hide = () => {
    tip.style.visibility = "hidden";
  };
  const show = (link: HTMLAnchorElement) => {
    tip.textContent = destination(link.getAttribute("href")!);
    // A wrapped link has one box per line; anchor to the line under the cursor.
    const line =
      [...link.getClientRects()].find((r) => mouse.y >= r.top && mouse.y <= r.bottom) ??
      link.getBoundingClientRect();
    const below = line.bottom + GAP;
    const fitsBelow = below + tip.offsetHeight + EDGE <= innerHeight;
    tip.style.top = `${fitsBelow ? below : line.top - GAP - tip.offsetHeight}px`;
    tip.style.left = `${Math.max(EDGE, Math.min(line.left, innerWidth - EDGE - tip.offsetWidth))}px`;
    tip.style.visibility = "visible";
  };

  const onOver = (event: PointerEvent) => {
    const link = event.pointerType === "mouse" ? findLink(event.target) : null;
    if (link === current) return;
    current = link;
    mouse = { x: event.clientX, y: event.clientY };
    if (link) show(link);
    else hide();
  };
  const onMove = (event: PointerEvent) => {
    mouse = { x: event.clientX, y: event.clientY };
  };
  const onLeave = () => {
    current = null;
    hide();
  };
  // A streaming reply scrolls the chat under a still cursor: follow the link while it stays there.
  const onScroll = () => {
    if (tip.style.visibility !== "visible") return;
    current = findLink(document.elementFromPoint(mouse.x, mouse.y));
    if (current) show(current);
    else hide();
  };

  document.addEventListener("pointerover", onOver, { capture: true, signal });
  document.addEventListener("pointermove", onMove, { capture: true, passive: true, signal });
  document.addEventListener("pointerdown", hide, { capture: true, signal });
  document.addEventListener("scroll", onScroll, { capture: true, passive: true, signal });
  document.documentElement.addEventListener("pointerleave", onLeave, { signal });
  return () => {
    listening.abort();
    tip.remove();
  };
}
