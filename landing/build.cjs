const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

process.chdir(__dirname);
const src = '../pcvault/src/';
const read = file => fs.readFileSync(file,'utf8');
const markup = read(src+'index.html')
  .replace('href="favicon.png"', 'href="../pcvault/src/favicon.png"')
  .replace('href="styles.css">','href="../pcvault/src/styles.css"><link rel="stylesheet" href="demo.css">')
  .replace('<script src="theme-boot.js"></script>','')
  .replace('<script src="tauri-bridge.js"></script>','')
  .replace('<script type="module" src="renderer.js"></script>', '<script src="demo.js"></script>');

// Run the desktop UI's normal setup, then supply an in-memory sample instead of the filesystem bridge.
const source = read(src+'renderer.js');
const boot = source.indexOf('async function boot()');
const bridge = source.indexOf('  if (!window.vaultAPI)',boot);
if (boot < 0 || bridge < 0) throw new Error('Check the renderer boot sequence before packaging the demo.');
const fixture = read('sample.js').replace('JAPAN_SHEET',JSON.stringify('data:image/png;base64,'+fs.readFileSync('japan.png').toString('base64')));
const code = source.slice(0,bridge) + '  await openSample();\n}\n' + fixture;
const common = {absWorkingDir:__dirname,bundle:true,minify:true,legalComments:'eof'};
esbuild.buildSync({...common, entryPoints:['main.js'], outfile:'site.js', loader:{'.jpg':'dataurl'}});
esbuild.buildSync({...common, stdin:{contents:code,resolveDir:path.resolve(src)},outfile:'demo.js',
  external:['./vendor/pdfjs/*'],define:{'import.meta.url':'location.href','localStorage':'sampleSettings'}});
fs.writeFileSync('demo.html',markup);
