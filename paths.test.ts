import { expect, test } from "vitest";
import { destination, isBarePath, parseHref } from "./paths";

test.each([
  ["/Users/me/LICENSE", "/Users/me/LICENSE", null],
  ["/Users/me/LICENSE:5", "/Users/me/LICENSE", 5],
  ["/Users/me/LICENSE:5-10", "/Users/me/LICENSE", 5],
  ["file:///Users/me/a.ts#L12", "/Users/me/a.ts", 12],
  ["file:///Users/me/a.ts#L12-L15", "/Users/me/a.ts", 12],
  ["file:///Users/me/what%3F%20%231.md", "/Users/me/what? #1.md", null],
  ["file:///Users/me/12%3A30", "/Users/me/12:30", null],
  ["/Users/me/C#", "/Users/me/C#", null],
  ["/Users/me/100%abc", "/Users/me/100%abc", null],
  ["/tmp", "/tmp", null],
])("%s leads to %s, line %s", (href, path, line) => {
  expect(parseHref(href)).toEqual({ path, line });
});

test("links of bb and of the web are not local", () => {
  for (const href of ["/projects/a/threads/b", "/api/v1/plugins", "/Userspace", "https://example.com/tmp", "file://server/share"]) {
    expect(parseHref(href)).toBeNull();
    expect(isBarePath(href)).toBe(false);
  }
});

test("shows a destination the way it reads", () => {
  expect(destination("file:///w/%40get-bb/%D0%BC%D0%BE%D0%B9%20a%2Bb.md#L3")).toBe("/w/@get-bb/мой a+b.md#L3");
  expect(destination("https://example.com/%D0%BC?q=a%26b")).toBe("https://example.com/м?q=a%26b");
  expect(destination("https://example.com/100%")).toBe("https://example.com/100%");
  // A right-to-left mark could make one address look like another.
  expect(destination("https://example.com/%E2%80%AE")).toBe("https://example.com/%E2%80%AE");
  expect(destination("file:///w/%E2%80%AEgpj.exe")).toBe("/w/%E2%80%AEgpj.exe");
});
