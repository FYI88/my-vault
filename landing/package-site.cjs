const { copyFileSync, cpSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const output = join(__dirname, 'dist');
const desktopAssets = join(output, 'pcvault', 'src');
const desktopSource = join(root, 'pcvault', 'src');
const showcase = join(output, 'docs', 'images');

mkdirSync(desktopAssets, { recursive: true });
for (const file of ['index.html', 'style.css', 'site.js', 'demo.html', 'demo.css', 'demo.js']) {
  copyFileSync(join(__dirname, file), join(output, file));
}
for (const file of ['favicon.png', 'styles.css', 'vault-mark.png', 'vault-mark.svg']) {
  copyFileSync(join(desktopSource, file), join(desktopAssets, file));
}
cpSync(join(desktopSource, 'fonts'), join(desktopAssets, 'fonts'), { recursive: true });
cpSync(join(desktopSource, 'vendor', 'pdfjs'), join(output, 'vendor', 'pdfjs'), { recursive: true });
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  copyFileSync(join(root, file), join(output, file));
}
mkdirSync(showcase, { recursive: true });
for (const file of ['desktop-library.jpg', 'desktop-journal.jpg', 'desktop-secrets.jpg']) {
  copyFileSync(join(root, 'docs', 'images', file), join(showcase, file));
}
