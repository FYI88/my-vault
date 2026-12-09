# Third-Party Notices

My Vault is MIT licensed, but it includes or adapts third-party work. The
notices below apply to those components.

## Bundled libraries

| Component | Version | License | Location |
| --------- | ------- | ------- | -------- |
| [PDF.js](https://github.com/mozilla/pdf.js) | 6.2.108 | Apache-2.0 | `pcvault/src/vendor/pdfjs/` |
| [Electron](https://www.electronjs.org/) | 43.x | MIT | build/runtime dependency |
| [Tauri](https://tauri.app/) | 2.x | Apache-2.0 / MIT | `pcvault/src-tauri/` |
| [Lucide](https://lucide.dev/) icons | — | ISC | inline SVG paths in `pcvault/src/` |

The PDF.js license text is retained at
`pcvault/src/vendor/pdfjs/LICENSE`. The Tauri and Electron licenses are
available in their upstream repositories and packaged application notices.

## Fonts

The bundled fonts are licensed under the SIL Open Font License 1.1. The full
license and copyright holders are in `pcvault/src/fonts/OFL.txt`.

- Cormorant Garamond
- DM Serif Display
- JetBrains Mono

The commercial **GC Beluga Mono Demo** font that appeared in early development
builds has been removed and is not part of this repository.

## BIP-39 wordlist

`pcvault/src/bip39-words.mjs` contains the English BIP-39 wordlist from the
Bitcoin BIPs specification (<https://github.com/bitcoin/bips>).

## Visual-effect references

The animated backgrounds and galleries were written for this project after
studying published demos. Attribution:

- `phantom-gallery.mjs` / `phantom-gallery-v2.mjs` — inspired by Framer's
  PhantomInfiniteGallery component.
- `wormhole.mjs` — inspired by wodniack's "Wormhole" CodePen.
- `drift-wall.mjs` — inspired by React Bits' DriftWall component.

These files are original vanilla-JavaScript implementations for the My Vault
renderer, with no React, no CDN, and no remote assets. If you believe a file
reproduces your work beyond inspiration, please open an issue so it can be
reviewed.

## Development dependencies

Development and build dependencies (Electron, electron-builder, Tauri CLI,
PDF.js distribution) are listed in `pcvault/package.json` and keep their own
licenses. They are not part of the MIT-licensed application source except where
explicitly vendored above.
