# Markdown Viewer

**English** | [한국어](README.ko.md)

Markdown Viewer is an open-source, read-only app for opening Markdown files. It has a Windows installer and a browser version. The interface is in English or Korean. It follows the system language until you choose one. Documents are processed locally and are never uploaded.

## Install on Windows

Download the `-setup.exe` installer from [GitHub Releases](https://github.com/jwjp/markdown-viewer/releases). Windows 10/11 and WebView2 are required. The installer adds Markdown Viewer to **Open with** for `.md` and `.markdown`; it does not replace your existing default app. To make it the default, right-click an `.md` file, choose **Open with → Choose another app → Markdown Viewer**, and select **Always**. Double-clicking a Markdown file then opens it in a new viewer window.

The installer is currently unsigned, so Windows SmartScreen may display a warning. Verify the download source before running it.

## Features

### Reading

- CommonMark with tables, task lists, strikethrough, highlighted code with a copy button, `==highlighted==` words, and footnotes that open beside their number
- GitHub alerts, and Obsidian callouts such as `> [!info] A title`
- TeX math written as `$...$`, ``$`...`$``, `$$...$$`, `\(...\)`, or `\[...\]`
- Common HTML such as `<details>`, `<kbd>`, `<br>`, `<sub>`, and centered paragraphs. Other tags, including scripts and frames, are shown as text
- Mermaid diagrams, once **Diagrams** is turned on. Each one is drawn in a sandboxed frame that cannot read the page
- An outline that follows the section in view, links to headings in the form GitHub uses, and back and forward between notes
- Search in the preview or the source. A match can run through bold text or highlighted code
- Text size, line width, a focus view without the bars, printing, and a system, light, or dark theme
- Pictures that enlarge when clicked, with the arrow keys to move between them
- Line, character, and word counts under the note

### Folders of notes

- A file list with note titles, collapsible folders, and tags. It is refreshed when you return to the window
- `[[wiki links]]` by file name or by a front-matter `aliases` entry, and ordinary relative Markdown links. Hold the pointer over one to preview the note
- **Linked from** and **Links** panels for the open note
- `![[note]]` and `![[note#heading]]` embed another note or one of its sections. `![[image.png]]` finds an image anywhere in the folder, and `![[image.png|300]]` sets its width
- **Jump** (Ctrl+K) opens a note by title, file name, tag, or alias. Korean initial consonants work here and in the filter, so `ㄱㅅ` finds `검색`
- Enter in the file filter searches the text of every note
- The open note reloads when its file changes on disk, and keeps the scroll position and the search

Front matter is hidden in the preview. `title`, `tags`, and `aliases` are read from it, and a `title` becomes the heading when the note has none. `%%comments%%` and HTML comments are hidden too. The source view always shows the whole file.

### Privacy

- No account, no telemetry, and no uploads. Documents are read on your device
- Remote images are not loaded. Their alternative text is shown instead
- Links open in your default browser only when you click them

### Keyboard

| Keys | Action |
|---|---|
| Ctrl+O, Ctrl+Shift+O | Open a file, open a folder |
| Ctrl+F, Enter, Shift+Enter | Find in the document, next match, previous match |
| Ctrl+P | Filter the file list. The arrow keys move through it, and Enter searches the notes |
| Ctrl+K | Jump to a note |
| Alt+Left, Alt+Right | Back, forward |
| Esc | Close a panel or leave the focus view |

### Limits

| Item | Limit |
|---|---|
| Documents | `.md` and `.markdown`, up to 10 MB, in UTF-8, UTF-16, or Korean CP949 |
| Images | PNG, JPEG, GIF, WebP, AVIF, BMP, and SVG inside the open folder, up to 8 MB each |
| Folder | 500 notes, 8 levels deep. Hidden folders, `node_modules`, `target`, and `dist` are skipped |
| Folder search | 5 matches in each note, 80 in all. Only the first 200,000 characters of a note are searched, and at least 80,000 in a large folder |
| Linked notes | 40 in each panel |

The viewer says so when one of the folder limits leaves something out.

A single file opened in the browser cannot reach its neighbors, so its images appear as alternative text. Open the folder instead, in a browser that supports the File System Access API. The Windows app remembers recent files and scroll positions, and reopens the last folder.

## App updates

The installed Windows app checks GitHub Releases when it starts. **Check for updates** runs another check. When a newer version is available, the app downloads it, verifies its update signature, and offers **Install update**. The Windows installer completes the update, restarts the app, and the notes and folders of every window are opened again. Markdown files remain on your device; the update check contacts GitHub but does not upload documents.

Version 0.1.0 did not include the updater. Install version 0.1.1 or later once from GitHub Releases to enable in-app updates for subsequent releases. Update signatures are separate from Windows code signing; SmartScreen may still warn about the unsigned installer.

## Browser version

Open `docs/index.html` or visit [the web viewer](https://jiwon.io/markdown-viewer/). After the first visit it also works offline, apart from diagrams, and the browser can install it as an app. To serve it locally:

```sh
python -m http.server 8000 --directory docs
```

## Build

Install Node.js, the Rust MSVC toolchain, Microsoft C++ Build Tools, and WebView2, then run:

```sh
npm ci
npm run desktop:build
```

The NSIS installer is written to `src-tauri/target/release/bundle/nsis/`. This local build does not create an update signature. `npm run vendor` refreshes the committed browser bundles after updating dependencies. `python scripts/generate-icons.py` regenerates icons if Pillow is installed.

## Publish an update

Keep the version in `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json` identical. The update signing public key is committed in the Tauri configuration. The private key is stored outside this repository at `%USERPROFILE%\.tauri\markdown-viewer.key` and as the `TAURI_SIGNING_PRIVATE_KEY` secret of the `release` environment on GitHub, which only `main` and `v*` tags can use. Back up the private key securely: losing it prevents existing installations from trusting future updates. Do not commit it.

Run `./scripts/build-release.ps1` for a signed local build, or push a `v<version>` tag to trigger the Windows release workflow. The workflow publishes the installer, `.sig`, `latest.json`, and SHA-256 checksum to GitHub Releases. Running the workflow by hand on `main` builds and signs the installer without publishing it. The app reads `latest.json` from the latest release.

## Development

The interface lives in `docs/`. Tauri commands and installer settings live in `src-tauri/`. `npm run test:smoke` and `npm run test:features` drive the page in Microsoft Edge. `npm run test:desktop:build` and then `npm run test:desktop` drive the real app, under an identifier of its own so an installed copy is left alone. After changing `docs/index.html` or `docs/i18n.js`, run `npm run pages` to rebuild the Korean page in `docs/ko/`. `npm run test:model` checks `tests/fixtures/note-model.json` against `docs/note-model.js`. The same file is checked by the Rust unit tests, so preview titles, tags, and wiki targets stay aligned. `src-tauri/windows/installer.nsi` is based on the Tauri 2.13.1 NSIS template; review it when upgrading the Tauri CLI. Open a pull request with a reproducible issue or improvement. Please write code comments and primary docs in English and update the Korean README for user-facing changes.

Markdown rendering uses [markdown-it](https://github.com/markdown-it/markdown-it) and [DOMPurify](https://github.com/cure53/DOMPurify). Math rendering uses [KaTeX](https://github.com/KaTeX/KaTeX). Code highlighting uses [highlight.js](https://github.com/highlightjs/highlight.js). The reading font is [Noto Serif KR](https://fonts.google.com/noto/specimen/Noto+Serif+KR). License notices are in `docs/vendor/` and `docs/fonts/`.

## License

MIT. See [LICENSE](LICENSE).
