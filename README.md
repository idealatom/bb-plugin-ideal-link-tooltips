# Ideal Links

A [bb](https://getbb.app) plugin that shows where a link leads before you click it.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="screenshots/links-light.jpg">
  <img alt="A reply with an icon beside each link and the address of the one under the mouse" src="screenshots/links-dark.jpg">
</picture>

## Install

```sh
bb plugin install https://github.com/idealatom/bb-plugin-ideal-links
```

## What it does

- **Address on hover.** Point at a link and its full address appears at once, without the second a browser tooltip takes.
  Encoded addresses and paths are readable: `/мой отчёт.md`, not `%D0%BC%D0%BE%D0%B9…`. A link whose text already is its
  address shows nothing more.
- **Website icons.** Links to a site carry its icon. A plain black, white or gray shape, such as GitHub's, takes the color of
  the text, so it stays visible in dark and light themes.
- **File and folder icons.** Links to files and folders that are on your computer are marked too.
- **Folder links work.** A folder opens in Finder, File Explorer or your Linux file manager, and a file without an extension,
  such as `LICENSE`, opens in bb's side panel. bb on its own takes such links for pages of its own address and opens a browser.
- **Thread branches are links.** bb names a branch after its thread, such as `bb/thr_…` or `bb/fix-login-thr_…`. Click one in
  a message to open the thread, or Cmd/Ctrl-click to open it in a split. Point at it to see the thread's title.

![The path of a folder link](screenshots/folder.jpg)

Icons stay out of the text you copy.

## Settings

The address and both kinds of icons can be turned off in **Settings → Ideal Links**. Changes apply right away. Folder
links and thread branches work whatever the settings.

![Switches for the address on hover, website icons, and file and folder icons, and a choice of the website icon source](screenshots/settings.jpg)

## Privacy

For a website icon, the bb server asks DuckDuckGo, then Google, then the site itself. They learn the name of the site, not the
rest of the address, for every site linked in your messages and in the Markdown files you open, clicked or not. Pick just one of
them in **Website icon source**: with **The site itself**, no third party is asked, but some sites stay without an icon.
`localhost`, IP addresses and local names such as `.local` or `.ts.net` are never looked up. Turn off **Website icons** to send
nothing.

## Limits

- Folders open only in bb on the computer that runs the bb server: bb Desktop, or a browser at `127.0.0.1` or `localhost`.
- On macOS, an app or another folder with an extension is selected in Finder, not opened.
- On Linux, folders open with `xdg-open`.
- On Windows, bb shows a path such as `C:\Users\me\docs` as plain text unless it is in the project, so there is no link to mark.
  Network paths such as `\\server\share` are never looked up.
- Links in threads that run on another machine get no file icons.
- A thread branch becomes a link only in inline code, and only while its thread exists. Archived threads count.
- The address on hover needs a mouse.

## How it works

- `tooltips.ts` draws the address, `favicons.ts` and `local-links.ts` pick the links to mark, and `page.ts` finds new links and
  draws the icons with one CSS rule per site or path, so bb's messages stay untouched. `paths.ts` reads local addresses and branch names.
- `thread-links.ts` finds branches in inline code, asks bb which of their threads exist, and opens the one you click.
- `server.ts` fetches website icons. Both icon services answer an unknown site with an error and a placeholder picture, which
  a page can't tell from a real icon. It also looks up what is at a local path and opens folders.

## Development

```sh
npm install
npm run typecheck
npm test
bb plugin install .
bb plugin dev
```

## Credits

The file and folder icons are from [Hugeicons](https://hugeicons.com) Free, as in bb
([license](THIRD-PARTY-LICENSES)).

## License

[MIT](LICENSE)
