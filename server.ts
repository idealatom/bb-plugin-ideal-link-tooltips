import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import { extname, isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

/** A path on the machine of the thread that shows it; `null` when no thread does. */
const localLink = z.object({ path: z.string(), threadId: z.string().nullable() }).strict();

export const rpcContract = defineRpcContract({
  /** What is at each path; `null` for nothing, and for another machine than the one that runs bb. */
  locate: {
    input: z.array(localLink),
    output: z.array(z.object({ kind: z.enum(["file", "folder"]), hostId: z.string() }).nullable()),
  },
  openFolder: { input: localLink, output: z.null() },
});

const MAX_BYTES = 256 * 1024;

/**
 * Pictures that cannot carry scripts, unlike SVG: this route answers on bb's own origin. The header must hold nothing else,
 * since browsers read "image/png, text/html" as HTML.
 */
const PICTURE = /^image\/(png|jpeg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)$/i;

/** Public DNS names only: IPs and names of the user's own network must not reach third parties. */
function isPublicHost(host: string): boolean {
  return (
    /^[a-z\d.-]+\.[a-z][a-z\d-]*$/i.test(host) &&
    !/\.(local|localhost|internal|intranet|lan|home|corp|test|arpa|ts\.net)$/i.test(host)
  );
}

/**
 * A site's own icon. Many sites keep it elsewhere, so redirects are followed, but by hand: an arbitrary site must not send the
 * bb server into the local network.
 */
async function askSite(host: string, signal: AbortSignal): Promise<Response> {
  let url = new URL(`https://${host}/favicon.ico`);
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetch(url, { redirect: "manual", signal });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status > 399 || !location) return response;
    await response.body?.cancel();
    url = new URL(location, url);
    if (url.protocol !== "https:" || !isPublicHost(url.host)) break;
  }
  throw new Error(`The icon of ${host} is out of reach`);
}

/**
 * In the order they are asked unless the user picks one. This runs on the server because both services answer an unknown site
 * with 404 plus a placeholder picture, which an <img> in the page cannot tell from a real icon.
 */
const SOURCES: Record<string, (host: string, signal: AbortSignal) => Promise<Response>> = {
  duckduckgo: (host, signal) => fetch(`https://icons.duckduckgo.com/ip3/${host}.ico`, { signal }),
  google: (host, signal) => fetch(`https://www.google.com/s2/favicons?domain=${host}&sz=32`, { signal }),
  site: askSite,
};
const ALL_SOURCES = "all";

/** The whole body, or `null` for an empty one and as soon as it grows past the limit. */
async function readBody(response: Response): Promise<Uint8Array<ArrayBuffer> | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return size > 0 ? Buffer.concat(chunks) : null;
}

async function findIcon(host: string, sources: string[]): Promise<{ type: string; body: Uint8Array<ArrayBuffer> } | null> {
  for (const source of sources) {
    try {
      const response = await SOURCES[source]!(host, AbortSignal.timeout(4000));
      const type = response.headers.get("content-type") ?? "";
      const body = response.ok && PICTURE.test(type) ? await readBody(response) : null;
      if (body) return { type, body };
    } catch {
      // Unreachable or timed out: ask the next source.
    }
  }
  return null;
}

/** Shows a folder in the file manager of the computer that runs bb, with the commands bb itself uses. */
async function showFolder(path: string): Promise<void> {
  const run = promisify(execFile);
  if (process.platform === "darwin") {
    // A folder with an extension may be an app or a document to macOS: select it in Finder instead of opening it.
    await run("/usr/bin/open", extname(path) ? ["-R", path] : [path]);
  } else if (process.platform === "win32") {
    // Not explorer.exe: it reads a comma in a path as a separator, and reports a failure even when it succeeds.
    const powershell = join(process.env.SystemRoot!, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    await run(powershell, ["-NoProfile", "-NonInteractive", "-Command", "Invoke-Item -LiteralPath $env:BB_FOLDER"], {
      env: { ...process.env, BB_FOLDER: path },
      windowsHide: true,
    });
  } else {
    await run("xdg-open", [path]);
  }
}

export default function idealLinkTooltips(bb: BbPluginApi): void {
  bb.settings.define({
    tooltips: {
      type: "boolean",
      label: "Address on hover",
      description: "Show where a link leads as soon as you point at it.",
      default: true,
    },
    siteIcons: {
      type: "boolean",
      label: "Website icons",
      description: "Show a site's icon beside links to it.",
      default: true,
    },
    iconSource: {
      type: "select",
      label: "Website icon source",
      description:
        "Automatic asks DuckDuckGo, then Google, then the site. Whoever is asked learns that the site is linked in your messages or in a Markdown file you opened.",
      options: [ALL_SOURCES, ...Object.keys(SOURCES)],
      experimental_optionLabels: {
        [ALL_SOURCES]: "Automatic",
        duckduckgo: "DuckDuckGo",
        google: "Google",
        site: "The site itself",
      },
      default: ALL_SOURCES,
    },
    fileIcons: {
      type: "boolean",
      label: "File and folder icons",
      description: "Show an icon beside links to files and folders that are on the computer that runs bb.",
      default: true,
    },
  });

  async function locate(links: z.infer<typeof localLink>[]) {
    const { primaryHostId: hostId } = await bb.sdk.system.config();
    if (!hostId) return links.map(() => null);
    const runsHere = async (threadId: string | null) => {
      if (threadId === null) return true;
      const { environmentId } = await bb.sdk.threads.get({ threadId });
      return environmentId === null || (await bb.sdk.environments.get({ environmentId })).hostId === hostId;
    };
    const threads = new Map([...new Set(links.map((link) => link.threadId))].map((id) => [id, runsHere(id)]));
    return Promise.all(
      links.map(async ({ path, threadId }) => {
        if (!(await threads.get(threadId))) return null;
        // On Windows, a look at a network path signs in to its server, and a message could name any.
        if (!isAbsolute(path) || /^[\\/]{2}/.test(path)) return null;
        const found = await stat(path).catch(() => null);
        return found && { kind: found.isDirectory() ? ("folder" as const) : ("file" as const), hostId };
      }),
    );
  }

  bb.rpc.register(rpcContract, {
    locate,
    async openFolder(link) {
      // Checked again here: the commands would run a script or an app, also through a symbolic link.
      if ((await locate([link]))[0]?.kind !== "folder") throw new Error(`Not a folder: ${link.path}`);
      await showFolder(await realpath(link.path));
      return null;
    },
  });

  bb.http.route("GET", "/icon", async (context) => {
    const host = context.req.query("host") ?? "";
    const source = context.req.query("source") ?? "";
    const sources = source === ALL_SOURCES ? Object.keys(SOURCES) : Object.keys(SOURCES).filter((name) => name === source);
    const icon = isPublicHost(host) ? await findIcon(host, sources) : null;
    if (!icon) return new Response(null, { status: 404, headers: { "cache-control": "private, max-age=600" } });
    return new Response(icon.body, {
      headers: {
        "content-type": icon.type,
        "cache-control": "private, max-age=604800",
        "x-content-type-options": "nosniff",
      },
    });
  });
}
