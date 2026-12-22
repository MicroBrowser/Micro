<div align="center">
  <img src="public/micro-logo.png" alt="Micro logo" width="112" />
  <h1>Micro</h1>
  <p>A desktop browser for Windows with vertical tabs, spaces and split view.</p>
  <p><a href="#getting-started">Getting started</a> · <a href="#usage">Usage</a> · <a href="docs/ARCHITECTURE.md">Architecture</a> · <a href="LICENSE">MPL-2.0</a></p>
</div>

Keep projects in separate spaces, group related tabs and compare two pages in one window. Micro uses WebView2 to render pages, React for the interface and Rust with Tauri to manage native windows and tabs.

## Getting started

### Prerequisites

- Node.js 24 and pnpm (CI uses pnpm 12.29.0)
- Stable Rust with Cargo
- [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/), including Microsoft C++ Build Tools and WebView2

### Run from source

```powershell
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

To build the desktop application, run `pnpm tauri build` from the repository root.

## Usage

### Profiles

Open **Settings > Profiles** or select your name in the browser menu. Create a profile for separate sign-ins, bookmarks, history, tabs, spaces, notes and tasks. Import data from **General** while the destination profile is active.

Select another profile's avatar to switch in the same window. Save unfinished work and let downloads finish first. Micro restores the selected profile's tabs. Language, keyboard shortcuts and performance preferences follow you. Each profile keeps its own list of sites to keep awake.

The original Personal profile keeps your existing data. You can rename it. To delete an added profile, switch away from it first and type its name to confirm. Files already downloaded stay on disk. Anyone with access to the same Windows account can switch profiles.

### Organize your tabs

| Feature | How to use it |
| --- | --- |
| Vertical tabs | Right-click a tab and select **Use vertical tabs**. Hide the sidebar and move the pointer to the left edge to reveal it. |
| Groups | Select tabs, right-click one and choose **Add tabs to group…**. Open the group's three-dot menu to rename it, change its color or ungroup the tabs. |
| Spaces | Open the space menu to create a separate set of tabs. Spaces share bookmarks. Deleting a space closes its tabs after confirmation. |
| Tab sleep | Open **Settings → Performance** to choose when inactive tabs sleep and which sites stay awake. |

### Split view

1. Open two pages. Hold **Ctrl** and click the other tab to select both.
2. Right-click either selected tab and choose **Arrange split view → Add tabs to split view**.
3. Click a pane to focus it. The address bar and navigation controls follow that pane.

Use **Arrange split view** again to stack the pages, swap positions or unsplit them. Dragging a split pair moves both tabs together.

### Customize Micro

In **Settings > General > Languages**, choose from 18 interface languages including Amharic and Arabic, or match the system. English is the default. Untranslated controls use English. This preference does not change the language requested by websites.

Open Settings with the gear beside Find or press **Ctrl+,**. Under **Startup**, choose whether to start Micro at Windows sign-in and set the home page for **Alt+Home**. Leave the address blank to open a new tab.

Use **Settings > Features** to hide Notes, Tasks or Time and Focus without deleting saved data. Disabling Time and Focus ends the current session and pauses tracking. Manage blocking, site preferences and browsing data under **Privacy & security**.

### Move to Micro

On Windows, close your previous browser and open **Settings > General > Import or restore**. Choose a detected profile, select bookmarks or recent history, then click **Import**. Micro checks standard local profile folders for Brave, Chrome, Chromium, Edge, Firefox, LibreWolf, Opera, Opera GX, Vivaldi and Zen. For other browsers, choose **HTML or CSV** to import bookmark HTML or history CSV. History accepts Micro’s four columns or a visit log with `date,title,url` and ISO dates.

To move profiles between computers, choose **Encrypted backup** on the same page, select one profile or all profiles, choose the categories to include and protect the `.micro` file with a password of at least 12 characters. Keep the password separately. Micro cannot recover it. On the other computer, choose **Micro**, select the file, unlock it with the password, choose the profiles to restore and click **Restore**. Each restored profile gets a new identity. Duplicate names get a number.

All seven categories are selected by default. Profile names always travel with the backup. Deselecting history also removes Back and Forward entries from exported tabs. With all categories selected, the encrypted file includes bookmarks, retained history, tabs, spaces, groups, tasks, saved Markdown notes and their pins, wallpaper and browser preferences. Keep it private and restore only trusted files. Cookies, site storage, private tabs, downloaded files and sign-ins stay on the original computer. Recently deleted notes and unsaved drafts are excluded. You’ll need to sign in to websites again. The limit is 64 MB before encryption. Anyone with an exported HTML or CSV file can read it.

Micro keeps existing bookmarks, flattens folders and skips duplicate or unsupported links. History has a total capacity of 250 unique addresses. Import fills free slots with recent addresses and leaves existing entries intact. Passwords, cookies and sign-ins stay in your previous browser.

General also offers bookmark export as HTML and history export as CSV. History contains the last recorded visit and count for each retained address. Under **Downloads**, choose a folder or ask for a destination each time.

### Notes

Open **Notes** from the browser menu (**Ctrl+Shift+E**) or press **Ctrl+Alt+N** to start writing. Notes opens on the left with the active tab on the right. Switch to **Floating preview** to write across tabs in a movable, resizable panel or **Full view** to cover the current page without navigating away. Choose your default in **Settings > Features > Notes**. Narrow windows use preview when there is no room to dock. Right-click the sidebar footer for the browser menu.

Type `/` for formatting or `[[` to link another note by title. **New note from page** captures the page title and URL. Use **Show Notes folder** to find the local Markdown files. Micro edits UTF-8 notes up to 1 MiB each. Recently Deleted keeps notes for 30 days and removes expired files when Notes opens. Private windows cannot access Notes.

### Customize Micro

Choose a light, dark or system theme, set the default zoom, and customize the greeting, clock, wallpaper and edge texture. Search settings let you choose a default engine and add site shortcuts. Use **Settings → Privacy** to clear browsing data or remove data for one site.

### Windows page tools

Press `Ctrl+Alt+E` to save a JPEG of the visible page to Downloads. Pinned tabs show unread counts when the title starts with a number in parentheses or square brackets.

Under **Settings → Search**, enter a custom HTTPS search URL with `{query}` where the search text belongs. Address completions come from open tabs, history and bookmarks.

Micro gets site icons directly from WebView2 and keeps a small in-memory cache. Use **Settings → Tabs** to hide icons. Click a tab’s speaker to mute it, or right-click selected tabs to mute them together.

Use **Settings → General** to turn automatic floating video on or off. Supported videos in the main page can follow you across tabs. The player keeps the original tab awake. Use **Space** to play or pause, **M** to mute, and the arrow keys to skip ten seconds on seekable videos. Select **Back to tab** to return.

Choose **Settings → General → Make Micro my default browser** and confirm your choice in Windows Default apps. HTTP and HTTPS links from other apps open in a regular Micro tab.

### Notifications

Use **Settings → Notifications** to manage pinned-tab counts, download alerts, bookmark confirmations and privacy messages. You can also silence website notifications and new requests without resetting saved permissions. To manage one site, open site controls in the address bar and choose **Ask**, **Allow** or **Block**.

### Windows command line

Run `micro.exe` to open the browser. A single HTTP or HTTPS URL opens a compact window without changing your Windows defaults. Quote URLs containing shell characters.

```powershell
micro.exe --help
micro.exe --version
micro.exe "https://example.org/"
micro.exe --external "https://example.org/"
```

### Private windows

Use `Ctrl+Shift+N` or `micro.exe --private-window`. Every tab opened in that window uses WebView2 InPrivate. Close all private windows to end the session. Micro leaves these pages out of saved sessions and history. Downloaded files remain. Private mode does not hide your activity from websites or your network.

### Keyboard shortcuts

| Action | Default shortcut |
| --- | --- |
| Focus the address bar | `Ctrl+L` |
| Split with the previous tab or unsplit | `Ctrl+Shift+S` |
| Swap panes | `Ctrl+Shift+X` |
| Reload without cache | `Ctrl+Shift+R` |
| Toggle a bookmark | `Ctrl+D` |
| Open downloads | `Ctrl+J` |
| Toggle recent downloads | `Ctrl+Shift+J` |
| Open a private window | `Ctrl+Shift+N` |
| Capture the visible page | `Ctrl+Alt+E` |
| Float or return a video | `Ctrl+Shift+P` |
| Toggle a sleep exception for the current site | `Ctrl+Alt+K` |
| Open Web Inspector for the focused page | `Ctrl+Shift+I` |
| Open settings | `Ctrl+,` |

Reassign these under **Settings → Shortcuts**.

## Ads and trackers

On Windows, Micro checks requests against a built-in list of advertising and tracking domains. You can switch either category off or add exceptions under **Settings → Ads & trackers**. Ads served directly by a site can still appear.

The new tab shows **requests blocked today** across all spaces. A single ad can trigger several requests. The count resets at local midnight and survives normal restarts. Micro saves only the date and total for this counter. It batches changes for up to a minute and saves pending changes when the window closes.

## Development

### Checks

Run these commands from the repository root.

```powershell
pnpm test
pnpm build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo check --locked --manifest-path src-tauri/Cargo.toml
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
```

See the [test guide](tests/README.md) for coverage and the [benchmark guide](benchmark/README.md) for Windows and Linux runs. [Published results](benchmark/results/latest.md) describe the machine and workload used for that run.

### Project layout

| Directory | Responsibility |
| --- | --- |
| [src/shell](src/shell) | Tabs, address bar, settings and new tab |
| [src/browser](src/browser) | Typed commands and events between the interface and engine |
| [src-tauri/src/engine](src-tauri/src/engine) | Tab state, native webviews, navigation and request filtering |

## Support and contributing

Micro is maintained by [MicroBrowser](https://github.com/MicroBrowser). [Report a bug](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) or [request a feature](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml) on GitHub.

Before opening a pull request, read the [architecture guide](docs/ARCHITECTURE.md) and run the relevant [checks](#checks). Describe the user-visible change and how you verified it. Include a regression test for behavioral fixes.

## License

Micro source code is licensed under the [Mozilla Public License 2.0](LICENSE). Third-party dependencies and assets retain their own licenses.

New tabs follow the browser theme by default. The optional [landscape](https://images.unsplash.com/photo-1470770841072-f978cf4d019e) is bundled under the [Unsplash License](https://unsplash.com/license).
