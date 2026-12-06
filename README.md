# PassageView

PassageView is a small browser tool for reading text one paragraph at a time. Paste an article, notes, or any block of text, and it splits the text into readable sections so you can focus without losing your place.

## Features

- **Paste-and-split** – Paste text and split it into paragraphs automatically.
- **File import** – Load a `.txt` or `.md` file, or drag and drop a file into the paste box.
- **Split options** – Choose Auto, blank-line paragraph splitting, or line-by-line splitting.
- **Smart split warning** – Get a hint when the text may not have split the way you intended.
- **One-at-a-time reading view** – Focus on a single paragraph with Previous/Next navigation.
- **Next unread** – Jump to the next paragraph you haven’t marked done.
- **Filter list** – Search the paragraph list to find a specific section quickly.
- **Readable by default** – Adjustable text size, line spacing, and font.
- **Progress tracking** – Mark paragraphs as done and see how many are left.
- **Copy & export** – Copy the current paragraph, copy all text, or download it as a `.txt` file.
- **Focus mode** – Hide distractions and keep the current paragraph front and center.
- **Dark/light theme** – Choose the look that's comfortable for you.
- **Local-only** – Runs in your browser. Nothing is uploaded.
- **Auto-save** – Settings and progress are saved in LocalStorage.
- **Offline-ready** – Includes a basic manifest and service worker.

## How to use

1. Open `index.html` in a browser (or visit the GitHub Pages site).
2. Paste your text into the input box, or load a `.txt` file.
3. Choose a split mode if needed (Auto works for most text).
4. Click **Load text**.
5. Use **Previous** / **Next** (or **Next unread**) to move through paragraphs and **Mark done** as you go.

### Keyboard shortcuts

- `Left Arrow` / `Right Arrow` — previous/next paragraph
- `C` — mark the current paragraph as done/undone
- `N` — jump to next unread paragraph
- `F` — toggle Focus mode

## Run locally

No build step required. Open `index.html` in a modern browser.

## Project structure

```text
PassageView/
├── index.html      # App structure
├── styles.css      # Styling and themes
├── app.js          # Splitting, navigation, settings, persistence
├── favicon.svg     # Site icon
├── manifest.json   # PWA manifest
├── sw.js           # Simple offline cache
├── LICENSE         # MIT license
└── README.md
```

## License

This project is licensed under the [MIT License](LICENSE).
