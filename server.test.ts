import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import plugin from "./server";

vi.mock("node:child_process", () => ({
  execFile: vi.fn((_file: string, _args: string[], done: (error: null) => void) => done(null)),
}));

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
  return { ...handlers, icon: (host: string) => icon({ req: { query: () => host } }) };
}

const picture = (type: string, body: BodyInit = "icon", status = 200) => new Response(body, { status, headers: { "content-type": type } });
/** Answers of DuckDuckGo, Google and the site itself. */
function answer(...responses: (Response | Error)[]) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    const next = responses.shift()!;
    if (next instanceof Error) throw next;
    return next;
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

let dir: string;
beforeEach(async () => {
  dir = await realpath(await mkdtemp(join(tmpdir(), "links-")));
  await mkdir(join(dir, "Some.app"));
  await mkdir(join(dir, "docs"));
  await writeFile(join(dir, "LICENSE"), "");
  await symlink(join(dir, "Some.app"), join(dir, "innocent"));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  await rm(dir, { recursive: true });
});

test("asks DuckDuckGo, then Google, then the site, and skips placeholders of unknown sites", async () => {
  const fetch = answer(picture("image/png", "placeholder", 404), new Error("timeout"), picture("image/x-icon"));
  const response = await start().icon("example.com");
  expect(await response.text()).toBe("icon");
  expect(fetch.mock.calls.map(([url]) => new URL(url).hostname)).toEqual(["icons.duckduckgo.com", "www.google.com", "example.com"]);
  expect(fetch.mock.calls[2]![1].redirect).toBe("error");
});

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

test("tells files from folders, only on the Mac that runs bb", async () => {
  const links = ["LICENSE", "docs", "missing"].map((name) => ({ path: join(dir, name), threadId: "thr_near" }));
  const { locate } = start();
  expect((await locate(links)).map((found) => found?.kind)).toEqual(["file", "folder", undefined]);
  expect(await locate([{ path: dir, threadId: "thr_far" }])).toEqual([null]);
  expect(await start(null).locate(links)).toEqual([null, null, null]);
});

test("opens folders and only shows apps, also behind a symbolic link", async () => {
  const { openFolder } = start();
  for (const name of ["docs", "Some.app", "innocent"]) await openFolder({ path: join(dir, name), threadId: null });
  const app = ["-R", join(dir, "Some.app")];
  expect(vi.mocked(execFile).mock.calls.map(([, args]) => args)).toEqual([[join(dir, "docs")], app, app]);
  await expect(openFolder({ path: join(dir, "LICENSE"), threadId: null })).rejects.toThrow("Not a folder");
});
