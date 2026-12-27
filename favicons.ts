import { createLinkIcons, MARKDOWN, watchLinks } from "./page";

const GLYPH_SIZE = 32;

/** A silhouette in one shade of gray on transparency, such as GitHub's: it vanishes on a theme of its own shade. */
function isGlyph(icon: HTMLImageElement): boolean {
  const context = new OffscreenCanvas(GLYPH_SIZE, GLYPH_SIZE).getContext("2d")!;
  context.drawImage(icon, 0, 0, GLYPH_SIZE, GLYPH_SIZE);
  const { data } = context.getImageData(0, 0, GLYPH_SIZE, GLYPH_SIZE);
  let clear = 0;
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 32) clear++;
    // Half-transparent edges carry no reliable color.
    if (data[i + 3]! < 224) continue;
    min = Math.min(min, data[i]!, data[i + 1]!, data[i + 2]!);
    max = Math.max(max, data[i]!, data[i + 1]!, data[i + 2]!);
  }
  return clear > (GLYPH_SIZE * GLYPH_SIZE) / 20 && max - min < 48;
}

/** Draws a site's icon before the links to it. `source` is the user's choice of whom to ask. */
export function mountFavicons(pluginId: string, source: string): () => void {
  const icons = createLinkIcons();
  /** Sites with an icon, and those whose icon is on its way. */
  const known = new Set<string>();
  let stopped = false;

  const addSite = async (site: string) => {
    const starts = ["/", "?", "#"].map((next) => `[href^="${CSS.escape(site + next)}"]`);
    const links = `${MARKDOWN} a:is([href="${CSS.escape(site)}"], ${starts.join(", ")})`;

    // A bare URL grows while it streams in ("https://git", "https://github.co"): look up settled ones only.
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (stopped) return;
    if (!document.querySelector(links)) {
      known.delete(site);
      return;
    }

    const icon = new Image();
    icon.src = `/api/v1/plugins/${pluginId}/http/icon?${new URLSearchParams({ host: new URL(site).hostname, source })}`;
    try {
      await icon.decode();
    } catch {
      known.delete(site); // No icon anywhere: the link stays as it is, and the next one asks again.
      return;
    }
    icons.draw(links, icon.src, isGlyph(icon));
  };

  const stopWatching = watchLinks(async (links) => {
    for (const link of links) {
      const site = link.getAttribute("href")!.match(/^https?:\/\/[^/?#]+/i)?.[0];
      if (!site || known.has(site) || !URL.canParse(site)) continue;
      known.add(site);
      void addSite(site);
    }
  });
  return () => {
    stopped = true;
    stopWatching();
    icons.remove();
  };
}
