# OWR

OWR (One Word Reader) shows one word at a time, centred on a black screen, so you can read without the rest of the page competing for attention.

## Features

- One word at a time, with punctuation kept on its word
- Speed from 200 to 1000 words per minute
- Play, pause, rewind, and skip
- Keyboard: Space, and the arrow keys
- Tap the screen while playing to pause and bring the controls back
- Controls hide while a document is playing
- Slowdown for long words, sentence ends, and comma, semicolon, or colon pauses
- Speed and the slowdown settings are saved in the browser (localStorage)
- Progress bar and time remaining
- Paste text, pick a file, or drag and drop
- Works on phones, including a narrow cover screen

## Supported formats

Reading happens entirely in the browser. Nothing is uploaded.

- Plain text (`.txt`)
- Markdown (`.md`)
- PDF (`.pdf`), including documents with more than one page. A scanned or image only PDF has no text layer, and OWR says so instead of showing a blank reading.
- Word (`.docx`)
- OpenDocument Text (`.odt`)
- Rich Text Format (`.rtf`)
- HTML (`.html`, `.htm`)
- EPUB (`.epub`) without DRM

Older binary `.doc` files are not supported. Export those as `.docx` and open that.

Sample files live in `samples/`. `samples/image-only.pdf` is a picture with no text layer, so you can see the message for a scan.

## Run locally

Open `index.html` in a current browser, or serve the folder with any static file server:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

No install and no build step are required to read. The page loads pdf.js, Mammoth, and JSZip from the `vendor/` folder only when a file needs them.

Optional parser checks use Node.js 20 or newer:

```bash
npm install
npm test
```

`npm run samples` rewrites the files in `samples/`. `npm run vendor` copies the browser builds of the libraries into `vendor/`.

## Deploy

This is a static site. Publish the repository root on GitHub Pages, Netlify, or any host that serves the files as they are.

For GitHub Pages, set the site source to the branch and the root folder. The home page is `index.html`.

No server, no build command, and no environment variables are required. Do not add a bundler step unless you also keep `index.html` working on its own.

## Privacy

Documents, pasted text, and settings stay in your browser. OWR does not send them to a server. There is no account and no analytics. Parsing uses open source libraries that run on your device: pdf.js, Mammoth, and JSZip.

## A note on reading speed

OWR uses rapid serial visual presentation (RSVP): words appear one after another in one fixed place. That can feel faster than ordinary reading, and it is not the same as understanding more. A research review by Rayner, Schotter, Masson, Potter, and Treiman (Rayner et al. 2016, Psychological Science in the Public Interest) describes how comprehension tends to drop once people push above roughly 400 to 500 words per minute. Treat that range as a cautious guide from the reading research, not a promise about this app. If a passage starts to blur, slow down.

## License

Apache License 2.0

Copyright 2026 crypto-chad111

See [LICENSE](LICENSE) for the full text and [NOTICE](NOTICE) for the copyright line and third party terms.
