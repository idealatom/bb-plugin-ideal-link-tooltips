# Ideal Link Tooltips

A [bb](https://getbb.app) plugin that shows where a link leads before you click it.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="screenshots/links-light.jpg">
  <img alt="A reply with an icon beside each link and the address of the one under the mouse" src="screenshots/links-dark.jpg">
</picture>

## Install

```sh
bb plugin install https://github.com/idealatom/bb-plugin-ideal-link-tooltips
```

## What it does

- **Address on hover.** Point at a link and its full address appears at once, without the second a browser tooltip takes.
  Encoded addresses and paths are readable: `/мой отчёт.md`, not `%D0%BC%D0%BE%D0%B9…`.
- **Website icons.** Links to a site carry its icon. Black-and-white ones, such as GitHub's, take the color of the text, so
  they stay visible in dark and light themes.
- **File and folder icons.** Links to local files and folders are marked too. A link without an icon has nothing at its path.
- **Folder links work.** A folder opens in Finder, and a file without an extension, such as `LICENSE`, opens in bb's side
  panel. bb on its own takes such links for pages of its own address and opens a browser.

![The path of a folder link](screenshots/folder.jpg)

Icons stay out of the text you copy.

## Settings

Each part can be turned off in **Settings → Ideal Link Tooltips**. Changes apply right away.

![Switches for the address on hover, website icons, and file and folder icons](screenshots/settings.jpg)

## Privacy

For a website icon, the bb server asks DuckDuckGo, then Google, then the site itself. They learn the name of the site, not the
rest of the address, for every site your messages link to, clicked or not. `localhost`, IP addresses and local names such as
`.local` or `.ts.net` are never looked up. Turn off **Website icons** to send nothing.

## Limits

- Folders open in Finder only in bb on the Mac that runs the bb server: bb Desktop, or a browser at `127.0.0.1` or
  `localhost`. An app or another folder with an extension is selected in Finder, not opened.
- Links in threads that run on another machine get no file icons.
- The address on hover needs a mouse.

## How it works

- `tooltips.ts` draws the address, `favicons.ts` and `local-links.ts` find the links to mark, and `page.ts` draws the icons
  with one CSS rule per site or path, so bb's messages stay untouched.
- `server.ts` fetches website icons. Both icon services answer an unknown site with an error and a placeholder picture, which
  a page can't tell from a real icon. It also looks up what is at a local path and opens folders.

## Development

```sh
npm install
npm run typecheck
bb plugin install .
bb plugin dev
```

## Credits

The idea comes from [Link Tooltips](https://github.com/SergeyZh/bb-plugin-link-tooltips) by SergeyZh. The file and folder icons
are from [Hugeicons](https://hugeicons.com) Free, as in bb.

## License

[MIT](LICENSE)
