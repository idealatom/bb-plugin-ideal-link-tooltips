import { LINK, THREAD_BRANCH } from "./page";
import { destination, showsDestination } from "./paths";

const GAP = 4;
const EDGE = 8;
/**
 * Room for the cursor, which hangs down from the point it clicks: 19px for the hand on macOS. The last 8px may lie on the
 * tooltip, since its letters start that far below its edge.
 */
const CURSOR = 12;
/** Puts the first letter of the address, not the border, over the cursor. */
const INDENT = 12;

/** The link at `target`, unless its text already says where it leads. */
function findLink(target: EventTarget | null): HTMLElement | null {
  const link = target instanceof Element ? target.closest<HTMLElement>(`${LINK}, ${THREAD_BRANCH}`) : null;
  const href = link?.getAttribute("href");
  return href && showsDestination(link!.textContent, href) ? null : link;
}

/** The title of a thread, or the address of any other link. */
const describe = (link: HTMLElement) => link.dataset.idealThreadTitle ?? destination(link.getAttribute("href")!);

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

  let current: HTMLElement | null = null;
  let mouse = { x: 0, y: 0 };
  const hide = () => {
    tip.style.visibility = "hidden";
  };
  /** A wrapped link has one box per line, and may be as long as a paragraph. */
  const lineAtMouse = (link: HTMLElement) =>
    [...link.getClientRects()].filter((line) => line.top <= mouse.y).at(-1) ?? link.getBoundingClientRect();
  let lineTop = 0;
  const show = (link: HTMLElement) => {
    tip.textContent = describe(link);
    const line = lineAtMouse(link);
    lineTop = line.top;
    const below = line.bottom + CURSOR;
    const fitsBelow = below + tip.offsetHeight + EDGE <= innerHeight;
    tip.style.top = `${fitsBelow ? below : line.top - GAP - tip.offsetHeight}px`;
    tip.style.left = `${Math.max(EDGE, Math.min(mouse.x - INDENT, innerWidth - EDGE - tip.offsetWidth))}px`;
    tip.style.visibility = "visible";
  };

  const onOver = (event: PointerEvent) => {
    // A pressed button is selecting text or dragging.
    const link = event.pointerType === "mouse" && event.buttons === 0 ? findLink(event.target) : null;
    if (link === current) return;
    current = link;
    mouse = { x: event.clientX, y: event.clientY };
    if (link) show(link);
    else hide();
  };
  const onMove = (event: PointerEvent) => {
    mouse = { x: event.clientX, y: event.clientY };
    const visible = tip.style.visibility === "visible";
    if (current && visible && lineAtMouse(current).top !== lineTop) show(current);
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
