Replies are full of links, and their text rarely says where they go. Is it a website, a file or a folder? Which one? Now you know before you click.

## What you get

- **Address on hover.** Point at a link and its full address appears at once, decoded so you can read it.
- **Website icons.** Links to a site carry its icon. A plain black, white or gray shape takes the color of the text, so it stays visible in dark and light themes.
- **File and folder icons.** Links to files and folders that are on your computer are marked too.
- **Folder links that work.** A folder opens in Finder, File Explorer or your Linux file manager, and a file without an extension, such as `LICENSE`, opens in bb's side panel at the linked line. bb on its own opens a browser for these.
- **Thread branches that open.** Click a branch such as `bb/thr_…` in a message to go to its thread. Point at it to see the thread's title.

The address and both kinds of icons have their own switch in the plugin's settings. Icons stay out of the text you copy.

## Privacy

For a website icon, the bb server asks DuckDuckGo, then Google, then the site itself. They learn the name of each site linked in your messages and in the Markdown files you open, not the rest of the address. IP addresses and local names are never looked up. Pick just one of the three in the settings, or turn off **Website icons** to send nothing.

## Requirements

- macOS, Windows or Linux with `xdg-open`.
- Folders open only in bb on the computer that runs the bb server: bb Desktop, or a browser at `localhost`.
- No account and no other installs.
