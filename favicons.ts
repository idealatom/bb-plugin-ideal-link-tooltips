import { createLinkIcons, MARKDOWN, watchPage } from "./page";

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

/** Draws a site's icon before the links to it. */
export function mountFavicons(pluginId: string): () => void {
  const icons = createLinkIcons();
  const seen = new Set<string>();

  const addSite = async (site: string) => {
    const starts = ["/", "?", "#"].map((next) => `[href^="${CSS.escape(site + next)}"]`);
    const links = `:is([href="${CSS.escape(site)}"], ${starts.join(", ")})`;

    // A bare URL grows while it streams in ("https://git", "https://github.co"): look up settled ones only.
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (!document.querySelector(`${MARKDOWN} a${links}`)) {
      seen.delete(site);
      return;
    }

    const icon = new Image();
    icon.src = `/api/v1/plugins/${pluginId}/http/icon?host=${encodeURIComponent(new URL(site).hostname)}`;
    try {
      await icon.decode();
    } catch {
      return; // No icon anywhere: the link stays as it is.
    }
    icons.draw(links, icon.src, isGlyph(icon));
  };

  const stopWatching = watchPage(() => {
    for (const link of document.querySelectorAll(`${MARKDOWN} a[href^="http"]`)) {
      const site = link.getAttribute("href")!.match(/^https?:\/\/[^/?#]+/i)?.[0];
      if (!site || seen.has(site) || !URL.canParse(site)) continue;
      seen.add(site);
      void addSite(site);
    }
  });
  return () => {
    stopWatching();
    icons.remove();
  };
}
