# Markdown Viewer

**English** | [한국어](README.ko.md)

Markdown Viewer is an open-source, read-only app for opening Markdown files. It has a Windows installer and a browser version. The interface starts in English and can be switched to Korean. Documents are processed locally and are never uploaded.

## Install on Windows

Download the `-setup.exe` installer from [GitHub Releases](https://github.com/jwjp/markdown-viewer/releases). Windows 10/11 and WebView2 are required. The installer adds Markdown Viewer to **Open with** for `.md` and `.markdown`; it does not replace your existing default app. To make it the default, right-click an `.md` file, choose **Open with → Choose another app → Markdown Viewer**, and select **Always**. Double-clicking a Markdown file then opens it in a new viewer window.

The installer is currently unsigned, so Windows SmartScreen may display a warning. Verify the download source before running it.

## Features

- Read CommonMark-style Markdown with tables, task lists, strikethrough, GitHub alerts, code blocks, links, and images in the document folder
- Highlight common code languages and copy a code block
- Navigate with a heading outline that follows the section in view and keeps that heading on screen, search the rendered page or source, and move back and forward between documents
- Read folder notes with YAML front matter, footnotes, TeX math, and `[[wiki links]]` to other files in the folder
- See the other notes in the folder that link to the note you are reading, and the notes this page links to, labeled with their titles
- Open `[[an alias]]` when that name is listed in a front-matter `aliases` or `alias` field, and find it from the file filter or Jump
- Browse the file list by note title, collapse folders, and embed a local image with `![[image.png]]`
- Embed another note, or one of its sections, with `![[note]]` or `![[note#heading]]`
- Filter the file list with a front-matter tag, including Korean initial consonants such as `ㄱㅅ`
- Jump to a note in the open folder by title, filename, or tag with **Jump** or Ctrl+K
- Reload the open note when its file changes on disk, keeping the scroll position and the current search
- Filter the file list by name. Ctrl+P jumps to that filter when a folder is open, the arrow keys move through the matching notes, and Enter searches inside the folder. The Windows app restores a file's scroll position and reopens the last folder and note
- Adjust text size and line width, print, and cycle the theme through system, light, and dark. Focus hides the bars and the sidebar. Click a picture in the note to enlarge it, then use the arrow keys to move between pictures
- Show `==highlighted==` words in the preview, hide `%%comments%%` there, and open a footnote beside its number
- Switch between English and Korean, with a Korean serif face for the document body
- Count lines, characters, and words under the note
- Say when the file list, folder search, or backlinks stop at a limit, and when a note was only partly indexed
- Mark a heading that is not in the linked note, and a name that matches more than one note
- Leave Mermaid diagrams off until **Diagrams** is turned on, then draw them in a sandboxed frame
- Open a file or a folder through the picker, drag and drop, or Windows Explorer. Recent files are remembered in the Windows app
- Read documents offline with no account or telemetry
- Check for a new Windows version and install a verified update in the app

Raw HTML in Markdown is displayed as text. Remote images are not loaded. Local PNG, JPEG, GIF, and WebP images are shown when they are inside the opened document's folder. Opening a folder in the Windows app, or in a browser that supports the File System Access API, also makes those neighboring images and relative Markdown links available. The file list can be filtered by name. Ctrl+P moves to that filter when a folder is open, the arrow keys move through the matching notes, and Enter searches the text of the Markdown files in that folder. The search lists up to five matches in each note and eighty matches in all. A long note in a small folder is searched past its first 80,000 characters. The file filter and the note jumper also match Korean initial consonants, so `ㄱㅅ` finds a title such as `검색`. **Jump** or Ctrl+K opens a note in the current folder by title, filename, tag, or front-matter alias. When no folder is open, the jumper lists recent files. Holding the pointer over a note link shows that note's title and opening lines, and follows a heading in the link. When the open file changes on disk, the note reloads in place and keeps the scroll position and the current search. A `[[note]]` link opens the matching file. A heading in a wiki link or a Markdown link scrolls to that section. The sidebar lists the other notes in that folder that link back to the current note, and the notes this page links to, using the same titles as the file list. A front-matter `aliases` or `alias` field makes `[[that name]]` open the note. The file filter and the jumper match those names too. The file list groups notes by folder, and each folder can be collapsed. Each file is labeled with its `title` or first heading, and the filename stays available underneath. A `tags` or `tag` field in that front matter filters the file list. The open note shows those tags under the text, and choosing one filters the folder. `![[image.png]]` shows a PNG, JPEG, GIF, or WebP image from the note's folder. `![[note]]` embeds another note in that folder, and `![[note#heading]]` embeds one section. The outline stays on the open note. Nested embeds stay links. The Windows app opens the last folder again and returns to the last note read there. A leading YAML block is hidden in the preview; its `title` is shown when the note has no heading. TeX math written as `$...$`, `$$...$$`, `\(...\)`, or `\[...\]` is rendered in the preview. Preview search skips rendered math; the source view still shows the formula. Footnotes written as `[^id]` are collected at the end of the preview. The Windows app restores the scroll position the next time that file is opened. The theme button cycles through the system theme, light, and dark. Focus hides the bars and the sidebar until Escape. Clicking a picture in the note enlarges it, and the arrow keys move between the pictures in that note. `==highlighted==` words are marked in the preview. `%%comments%%` stay in the source and are hidden in the preview, including inside an embedded note. A footnote opens beside its number. The outline keeps the current heading in view. Choosing a single file in the browser cannot grant access to neighboring files, so images fall back to their alt text. Documents can be UTF-8, UTF-16, or Korean CP949, up to 10 MB. Local images are limited to 8 MB each. Folder view skips hidden directories and `node_modules`, `target`, and `dist`. It lists at most 500 Markdown files and stops at 8 folder levels. The file list says when either limit left notes out. Folder search stops after 80 matches and says when a note was indexed only in part. Backlinks and outgoing links stop after 40 notes and say so. A `[[note#heading]]` or embed whose heading is missing is marked, and a name that matches more than one note is marked before the closest note opens. The footer counts lines, characters, and words in the note body. **Diagrams** is off until it is turned on. A Mermaid block then renders in a sandboxed frame and cannot read the rest of the page.

## App updates

The installed Windows app checks GitHub Releases when it starts. **Check for updates** runs another check. When a newer version is available, the app downloads it, verifies its update signature, and offers **Install update**. The Windows installer completes the update and restarts the app. Markdown files remain on your device; the update check contacts GitHub but does not upload documents.

Version 0.1.0 did not include the updater. Install version 0.1.1 or later once from GitHub Releases to enable in-app updates for subsequent releases. Update signatures are separate from Windows code signing; SmartScreen may still warn about the unsigned installer.

## Browser version

Open `docs/index.html` or visit [the web viewer](https://jwjp.github.io/markdown-viewer/). To serve it locally:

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

The interface lives in `docs/`. Tauri commands and installer settings live in `src-tauri/`. `npm run test:model` checks `tests/fixtures/note-model.json` against `docs/note-model.js`. The same file is checked by the Rust unit tests, so preview titles, tags, and wiki targets stay aligned. `src-tauri/windows/installer.nsi` is based on the Tauri 2.11.5 NSIS template; review it when upgrading the Tauri CLI. Open a pull request with a reproducible issue or improvement. Please write code comments and primary docs in English and update the Korean README for user-facing changes.

Markdown rendering uses [markdown-it](https://github.com/markdown-it/markdown-it) and [DOMPurify](https://github.com/cure53/DOMPurify). Math rendering uses [KaTeX](https://github.com/KaTeX/KaTeX). Code highlighting uses [highlight.js](https://github.com/highlightjs/highlight.js). The reading font is [Noto Serif KR](https://fonts.google.com/noto/specimen/Noto+Serif+KR). License notices are in `docs/vendor/` and `docs/fonts/`.

## License

MIT. See [LICENSE](LICENSE).
