import { expect, test } from "vitest";
import { branchThread, destination, isBarePath, parseHref, showsDestination } from "./paths";

const line = (line: number) => ({ kind: "line", line, column: null });
const range = (startLine: number, endLine: number) => ({ kind: "range", startLine, endLine });

test.each([
  ["/Users/me/LICENSE", "/Users/me/LICENSE", null],
  ["/Users/me/LICENSE:5", "/Users/me/LICENSE", line(5)],
  ["/Users/me/LICENSE:5:2", "/Users/me/LICENSE", line(5)],
  ["/Users/me/LICENSE:5-10", "/Users/me/LICENSE", range(5, 10)],
  ["/Users/me/LICENSE#L5C3", "/Users/me/LICENSE", line(5)],
  ["/Users/me/LICENSE#L5C3-L10C8", "/Users/me/LICENSE", range(5, 10)],
  ["file:///Users/me/a.ts#L12", "/Users/me/a.ts", line(12)],
  ["file:///Users/me/a.ts#L12-L15", "/Users/me/a.ts", range(12, 15)],
  ["file:///Users/me/what%3F%20%231.md", "/Users/me/what? #1.md", null],
  ["file:///Users/me/12%3A30", "/Users/me/12:30", null],
  ["/Users/me/C#", "/Users/me/C#", null],
  ["/Users/me/100%abc", "/Users/me/100%abc", null],
  ["/tmp", "/tmp", null],
  ["/home/me/.config", "/home/me/.config", null],
  ["/workspace/app/LICENSE:5", "/workspace/app/LICENSE", line(5)],
  ["file:///C:/Users/me/My%20docs", "C:/Users/me/My docs", null],
  ["file:///C:/Users/me/a.ts#L12", "C:/Users/me/a.ts", line(12)],
  ["/C:/Users/me/docs", "C:/Users/me/docs", null],
])("%s leads to %s, lines %j", (href, path, location) => {
  expect(parseHref(href)).toEqual({ path, location });
});

test("links of bb and of the web are not local", () => {
  for (const href of ["/", "/api/v1/plugins", "/assets/index.js", "//server/share", "https://example.com/tmp", "file://server/share"]) {
    expect(parseHref(href)).toBeNull();
    expect(isBarePath(href)).toBe(false);
  }
});

test("shows a destination the way it reads", () => {
  expect(destination("file:///w/%40get-bb/%D0%BC%D0%BE%D0%B9%20a%2Bb.md#L3")).toBe("/w/@get-bb/мой a+b.md#L3");
  expect(destination("file:///C:/%D0%BC/a.ts#L3")).toBe("C:/м/a.ts#L3");
  expect(destination("https://example.com/%D0%BC?q=a%26b")).toBe("https://example.com/м?q=a%26b");
  expect(destination("https://example.com/100%")).toBe("https://example.com/100%");
  // A right-to-left mark could make one address look like another.
  expect(destination("https://example.com/%E2%80%AE")).toBe("https://example.com/%E2%80%AE");
  expect(destination("file:///w/%E2%80%AEgpj.exe")).toBe("/w/%E2%80%AEgpj.exe");
});

test.each([
  ["https://example.com", "https://example.com", true],
  ["https://example.com", "https://example.com/", true],
  ["example.com/docs", "https://example.com/docs", true],
  ["me@example.com", "mailto:me@example.com", true],
  ["https://example.com/м", "https://example.com/%D0%BC", true],
  ["/Users/me/my docs", "file:///Users/me/my%20docs", true],
  ["/Users/me/a.ts:13", "file:///Users/me/a.ts#L13", true],
  ["/Users/me/a.ts:13:5", "file:///Users/me/a.ts#L13", true],
  ["/Users/me/a.ts:13-20", "file:///Users/me/a.ts#L13-L20", true],
  ["/Users/me/a.ts:13-13", "file:///Users/me/a.ts#L13", true],
  ["/Users/me/a.ts#L13C5-L20C8", "file:///Users/me/a.ts#L13-L20", true],
  ["C:/Users/me/a.ts:13", "file:///C:/Users/me/a.ts#L13", true],
  ["http://localhost:3000", "http://localhost:3000/", true],
  ["/Users/me/a.ts", "file:///Users/me/a.ts#L13", false],
  ["/Users/me/a.ts:13", "file:///Users/me/a.ts#L14", false],
  ["/Users/me/a.ts:13", "file:///Users/me/a.ts#L13-L20", false],
  ["a.ts:13", "file:///Users/me/a.ts#L13", false],
  ["https://example.com/%D0%BC", "https://example.com/%D0%BC", false],
  ["https://example.com", "https://example.org", false],
  ["https://example.com", "http://example.com", false],
  ["example.com", "https://example.com/docs", false],
  ["a.ts", "file:///Users/me/a.ts", false],
  ["", "https://example.com", false],
])("text %j shows where %s leads: %s", (text, href, shows) => {
  expect(showsDestination(text, href)).toBe(shows);
});

/** Made up: bb's ids are ten letters and digits. */
const THREAD = `thr_${"example123"}`;

test.each([`bb/${THREAD}`, `bb/fix-login-${THREAD}`, `bb/вход-через-google-${THREAD}`, `origin/bb/${THREAD}`])(
  "%s is the branch of a thread",
  (branch) => {
    expect(branchThread(branch)).toBe(THREAD);
  },
);

test.each([
  THREAD,
  `@thread:${THREAD}`,
  `bb/${THREAD.slice(0, -4)}`,
  `bb/${THREAD}2`,
  `bb/${THREAD}/docs`,
  `git switch bb/${THREAD}`,
  `/Users/me/.bb/thread-storage/${THREAD}`,
  `~/.bb/thread-storage/${THREAD}`,
  `.bb/thread-storage/${THREAD}`,
  "main",
])("%s is not", (text) => {
  expect(branchThread(text)).toBeNull();
});
