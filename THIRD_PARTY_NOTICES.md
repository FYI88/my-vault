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

## Visual effects

These files are based on MIT-licensed work. The full license text is below.

| File | Based on | Copyright |
| ---- | -------- | --------- |
| `pcvault/src/wormhole.mjs` | [Wormhole](https://codepen.io/wodniack/pen/XJbYWXx), a public CodePen pen ([MIT by CodePen's terms](https://blog.codepen.io/documentation/licensing/)) | Copyright (c) wodniack |
| `pcvault/src/particles.mjs` | The effect and settings of [particles.js](https://github.com/VincentGarreau/particles.js) | Copyright (c) 2015 Vincent Garreau |

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The Phantom gallery (`phantom-gallery.mjs`) is this project's own WebGL2 code.
The idea of an endless photo wall was inspired by Framer's
PhantomInfiniteGallery component.

Versions up to 0.3.0 also contained `drift-wall.mjs`, a port of the DriftWall
component from [React Bits](https://reactbits.dev), Copyright (c) 2026 David Haz,
under MIT with the Commons Clause. It was never covered by this project's MIT
License. Version 0.3.1 removed it.

If you believe a file reproduces your work, please open an issue so it can be
credited or removed.

## Landing page images

The sample photos in `landing/` were generated with OpenAI tools. They do not
show real places, events or people.

## Development dependencies

Development and build dependencies (Electron, electron-builder, Tauri CLI,
PDF.js distribution) are listed in `pcvault/package.json` and keep their own
licenses. They are not part of the MIT-licensed application source except where
explicitly vendored above.
