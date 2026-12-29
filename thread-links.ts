import type { useBbNavigate, useSdk } from "@get-bb/plugin-sdk/app";
import { THREAD_BRANCH, watchMarkdown } from "./page";
import { branchThread } from "./paths";

/** Turns branches that bb named after their thread into links to it. */
export function mountThreadLinks(
  sdk: ReturnType<typeof useSdk>,
  openThread: ReturnType<typeof useBbNavigate>["toThread"],
): () => void {
  const style = document.createElement("style");
  style.textContent = `${THREAD_BRANCH} { cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }`;
  document.head.append(style);

  const stopWatching = watchMarkdown<HTMLElement>("code:not(pre *, a *)", (code) => code.textContent, async (codes) => {
    const threadIds = codes.flatMap((code) => branchThread(code.textContent) ?? []);
    if (threadIds.length === 0) return;
    // The answer leaves out threads that do not exist: their branches stay plain.
    const threads = await sdk.threads.resolveMentions({ threadIds: [...new Set(threadIds)] });
    const titles = new Map(threads.map(({ threadId, label }) => [threadId, label]));
    for (const code of codes) {
      const title = titles.get(branchThread(code.textContent) ?? "");
      // An attribute rather than a link around the branch: the message DOM belongs to React.
      if (title) code.dataset.idealThreadTitle = title;
    }
  });

  const listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  let pressed = { x: 0, y: 0 };
  document.addEventListener("pointerdown", ({ clientX: x, clientY: y }) => (pressed = { x, y }), options);
  document.addEventListener(
    "click",
    (event) => {
      const code = event.target instanceof Element ? event.target.closest(THREAD_BRANCH) : null;
      const threadId = code && branchThread(code.textContent);
      // A mouse that moved while pressed was selecting the branch to copy it.
      if (!threadId || Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 4) return;
      openThread(threadId, { split: event.metaKey || event.ctrlKey });
    },
    options,
  );

  return () => {
    listening.abort();
    stopWatching();
    style.remove();
  };
}
