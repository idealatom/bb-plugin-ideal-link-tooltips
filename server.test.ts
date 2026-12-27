import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import plugin from "./server";

vi.mock("node:child_process", () => ({ execFile: vi.fn() }));

type Link = { path: string; threadId: string | null };
type Handlers = {
  locate(links: Link[]): Promise<({ kind: string; hostId: string } | null)[]>;
  openFolder(link: Link): Promise<null>;
};

function start(primaryHostId: string | null = "here") {
  let handlers!: Handlers;
  let icon!: (context: unknown) => Promise<Response>;
  plugin({
    settings: { define: () => {} },
    sdk: {
      system: { config: async () => ({ primaryHostId }) },
      threads: { get: async ({ threadId }: { threadId: string }) => ({ environmentId: threadId }) },
      environments: { get: async ({ environmentId }: { environmentId: string }) => ({ hostId: environmentId === "thr_far" ? "far" : "here" }) },
    },
    rpc: { register: (_contract: unknown, registered: Handlers) => (handlers = registered) },
    http: { route: (_method: string, _path: string, handler: typeof icon) => (icon = handler) },
  } as unknown as BbPluginApi);
  return {
    ...handlers,
    icon: (host: string, source = "all") => icon({ req: { query: (name: string) => ({ host, source })[name] } }),
  };
}

const picture = (type: string, body: BodyInit = "icon", status = 200) => new Response(body, { status, headers: { "content-type": type } });
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });
const asked = (fetch: ReturnType<typeof answer>) => fetch.mock.calls.map(([url]) => new URL(url).hostname);
/** Answers in the order of the requests. */
function answer(...responses: (Response | Error)[]) {
  const fetch = vi.fn(async (_url: string | URL, _init: RequestInit) => {
    const next = responses.shift()!;
    if (next instanceof Error) throw next;
    return next;
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

let dir: string;
beforeEach(async () => {
  vi.mocked(execFile).mockImplementation(((...args: unknown[]) => (args.at(-1) as (error: null) => void)(null)) as unknown as typeof execFile);
  dir = await realpath(await mkdtemp(join(tmpdir(), "links-")));
  await mkdir(join(dir, "Some.app"));
  await mkdir(join(dir, "docs"));
  await writeFile(join(dir, "LICENSE"), "");
  await symlink(join(dir, "Some.app"), join(dir, "innocent"), "junction");
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  await rm(dir, { recursive: true });
});

test("asks DuckDuckGo, then Google, then the site, and skips placeholders of unknown sites", async () => {
  const fetch = answer(picture("image/png", "placeholder", 404), new Error("timeout"), picture("image/x-icon"));
  const response = await start().icon("example.com");
  expect(await response.text()).toBe("icon");
  expect(asked(fetch)).toEqual(["icons.duckduckgo.com", "www.google.com", "example.com"]);
});

test.each([
  ["duckduckgo", ["icons.duckduckgo.com"]],
  ["google", ["www.google.com"]],
  ["site", ["example.com"]],
  ["constructor", []],
])("asks only %s when the user picks it", async (source, hosts) => {
  const fetch = answer(picture("image/png", "placeholder", 404));
  expect((await start().icon("example.com", source)).status).toBe(404);
  expect(asked(fetch)).toEqual(hosts);
});

test("follows a site to its icon elsewhere", async () => {
  const fetch = answer(redirect("https://www.example.com/favicon.ico"), redirect("/static/icon.png"), picture("image/png"));
  expect((await start().icon("example.com", "site")).status).toBe(200);
  expect(fetch.mock.calls.map(([url]) => String(url)).at(-1)).toBe("https://www.example.com/static/icon.png");
});

test.each(["https://192.168.1.1/", "https://localhost/", "https://nas.local/", "http://example.com/", "https://example.com:8443/"])(
  "does not follow a site to %s",
  async (location) => {
    const fetch = answer(redirect(location));
    expect((await start().icon("example.com", "site")).status).toBe(404);
    expect(asked(fetch)).toEqual(["example.com"]);
  },
);

test.each(["image/svg+xml", "text/html", "image/png, text/html", "image/x-icon, application/xhtml+xml"])("does not serve %s", async (type) => {
  answer(picture(type), picture(type), picture(type));
  expect((await start().icon("example.com")).status).toBe(404);
});

test("stops reading an endless picture", async () => {
  let sent = 0;
  const endless = () =>
    picture("image/png", new ReadableStream({ pull: (controller) => controller.enqueue(new Uint8Array((sent++, 64 * 1024))) }));
  answer(endless(), endless(), endless());
  expect((await start().icon("example.com")).status).toBe(404);
  expect(sent).toBeLessThan(30);
});

test.each(["localhost", "192.168.1.1", "nas.local", "box.ts.net", "example.com:22", "example.com/x", ""])("never looks up %j", async (host) => {
  const fetch = answer();
  expect((await start().icon(host)).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});

test("tells files from folders, only on the computer that runs bb", async () => {
  const links = ["LICENSE", "docs", "missing"].map((name) => ({ path: join(dir, name), threadId: "thr_near" }));
  const { locate } = start();
  expect((await locate(links)).map((found) => found?.kind)).toEqual(["file", "folder", undefined]);
  expect(await locate([{ path: dir, threadId: "thr_far" }])).toEqual([null]);
  expect(await start(null).locate(links)).toEqual([null, null, null]);
  const network = ["//server/share", "\\\\server\\share", "/\\server\\share", "docs"].map((path) => ({ path, threadId: null }));
  expect(await locate(network)).toEqual([null, null, null, null]);
});

test("on macOS, opens folders and only shows apps, also behind a symbolic link", async () => {
  vi.spyOn(process, "platform", "get").mockReturnValue("darwin");
  const { openFolder } = start();
  for (const name of ["docs", "Some.app", "innocent"]) await openFolder({ path: join(dir, name), threadId: null });
  const app = ["-R", join(dir, "Some.app")];
  expect(vi.mocked(execFile).mock.calls.map(([, args]) => args)).toEqual([[join(dir, "docs")], app, app]);
  await expect(openFolder({ path: join(dir, "LICENSE"), threadId: null })).rejects.toThrow("Not a folder");
});

test("on Linux and Windows, opens folders with the commands of the system", async () => {
  const docs = join(dir, "docs");
  const platform = vi.spyOn(process, "platform", "get").mockReturnValue("linux");
  await start().openFolder({ path: docs, threadId: null });
  expect(vi.mocked(execFile).mock.calls.at(-1)!.slice(0, 2)).toEqual(["xdg-open", [docs]]);

  platform.mockReturnValue("win32");
  vi.stubEnv("SystemRoot", "C:\\Windows");
  await start().openFolder({ path: docs, threadId: null });
  const [file, args, options] = vi.mocked(execFile).mock.calls.at(-1)! as unknown as [string, string[], { env: Record<string, string> }];
  expect(file).toMatch(/powershell\.exe$/);
  // The path travels outside the command, which PowerShell would otherwise run.
  expect(args.join(" ")).not.toContain(docs);
  expect(options.env.BB_FOLDER).toBe(docs);
});
