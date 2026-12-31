// Landing page. The films and the encryption are the app's own modules.
import { ASCII_SCENES, configureAsciiMotion, initAscii, refreshPrints } from '../pcvault/src/ascii.mjs';
import { createPhantomGallery } from '../pcvault/src/phantom-gallery.mjs';
import { createSky } from '../pcvault/src/sky.mjs';
import { createStory } from './story.js';
import sheetUrl from './wall.jpg';
import { encBytes, vaultImportAESKey } from '../pcvault/src/vault-crypto.mjs';

const $ = (id) => document.getElementById(id);
const frame = document.querySelector('iframe');

// ---- films: only the section on screen is drawn ----
const NAMES = { summit: 'Summit', tide: 'Tide', constellation: 'Galaxy', orbit: 'Orbit', metropolis: 'Metropolis' };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;
let scene = 0;
configureAsciiMotion(() => paused);

function film(canvas, name) {
  const control = initAscii(canvas, name);
  new IntersectionObserver(([entry]) => control.setActive(entry.isIntersecting)).observe(canvas.parentElement);
  return control;
}
const day = film($('day'), ASCII_SCENES[scene]);
film($('night'), 'constellation');

const sky = createSky($('sky'), { still: () => paused });

// ---- the vault in one scroll ----
const sheet = new Image();
sheet.src = sheetUrl;
const sheetReady = sheet.decode();
let story = null;
sheetReady.then(() => { story = createStory($('story'), $('seal'), sheet, () => paused); }).catch(() => { $('story').hidden = true; });

function describe() {
  $('motion').textContent = paused ? 'Play' : 'Pause';
  const next = NAMES[ASCII_SCENES[(scene + 1) % ASCII_SCENES.length]];
  $('scene').textContent = `${NAMES[ASCII_SCENES[scene]]} \u203a`;
  $('scene').setAttribute('aria-label', `Scene: ${NAMES[ASCII_SCENES[scene]]}. Show ${next}`);
}
$('motion').onclick = () => { paused = !paused; describe(); refreshPrints(); };
$('scene').onclick = () => {
  scene = (scene + 1) % ASCII_SCENES.length;
  day.setScene(ASCII_SCENES[scene]);
  describe();
};
reduced.addEventListener('change', () => { paused = reduced.matches; describe(); refreshPrints(); });
describe();

// ---- light and dark ----
const root = document.documentElement;
const isDark = () => root.classList.contains('dark');
const nameTheme = () => { $('theme').textContent = isDark() ? 'Light mode' : 'Dark mode'; };
let sampleThemed = () => {};
function applyTheme(dark) {
  root.classList.toggle('dark', dark);
  nameTheme();
  refreshPrints(); // the scenes are drawn again in the new ink
  sky.refresh();
  story?.refresh();
  if (!frame.contentWindow) return;
  const answered = new Promise((done) => { sampleThemed = done; setTimeout(done, 200); });
  frame.contentWindow.postMessage(dark ? 'dark' : 'light', '*');
  return answered;
}
// The new theme spreads from the button that asked for it.
$('theme').onclick = () => {
  const dark = !isDark();
  try { localStorage.setItem('vault.theme', dark ? 'dark' : 'light'); } catch { /* the choice lasts for this visit */ }
  if (!document.startViewTransition || reduced.matches) { applyTheme(dark); return; }
  const box = $('theme').getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(() => applyTheme(dark)).ready.then(() => {
    root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
  let saved = null;
  try { saved = localStorage.getItem('vault.theme'); } catch { /* follow the system */ }
  if (!saved) applyTheme(event.matches);
});
nameTheme();

// ---- the wordmark is completed once, at the end ----
const whole = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('whole');
  whole.disconnect();
}, { threshold: 1 });
whole.observe($('whole'));

// ---- photo wall: the app's own gallery, built when it is nearly in view ----
const SHAPES = [[412, 412], [412, 280], [290, 412], [412, 330], [330, 412]];
async function buildWall() {
  await sheetReady;
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d');
  const items = [];
  for (let i = 0; i < 36; i++) {
    const photo = (i * 4) % 9;
    const [w, h] = SHAPES[(i + Math.floor(i / 9)) % SHAPES.length];
    canvas.width = w;
    canvas.height = h;
    const slack = [[0, 0], [1, 1], [0.5, 0.5], [1, 0]][Math.floor(i / 9)];
    pen.drawImage(sheet, 418 * (photo % 3) + 3 + (412 - w) * slack[0], 418 * Math.floor(photo / 3) + 3 + (412 - h) * slack[1], w, h, 0, 0, w, h);
    items.push({ id: String(i), kind: 'photo', name: '', thumbUrl: canvas.toDataURL('image/jpeg', 0.9) });
  }
  const wall = createPhantomGallery($('photos'), {
    grey: 1, wheel: false, tileScale: 1.1, reduced: () => paused,
    onItemClick: () => { tabs.find((tab) => tab.dataset.tab === 'gallery').click(); $('sample').scrollIntoView(); },
  });
  if (!wall) { $('wall').hidden = true; return; }
  $('photos').setAttribute('aria-label', 'Sample photo wall. Arrow keys look around, Enter opens the sample gallery.');
  wall.setItems(items);
}
const nearWall = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  nearWall.disconnect();
  buildWall().catch(() => { $('wall').hidden = true; });
}, { rootMargin: '60%' });
nearWall.observe($('wall'));

// ---- sample vault ----
const openSample = () => { frame.src = 'demo.html' + (isDark() ? '#dark' : ''); };
const tabs = [...document.querySelectorAll('[data-tab]')];
const pill = document.querySelector('.tabs i');
function placePill() {
  const on = tabs.find((tab) => tab.getAttribute('aria-pressed') === 'true');
  pill.style.width = `${on.offsetWidth}px`;
  pill.style.transform = `translateX(${on.offsetLeft}px)`;
}
function select(tab) {
  for (const other of tabs) other.setAttribute('aria-pressed', String(other === tab));
  placePill();
}
for (const tab of tabs) {
  tab.onclick = () => {
    select(tab);
    frame.contentWindow.postMessage(tab.dataset.tab, '*');
  };
}
new ResizeObserver(placePill).observe($('tabs'));
document.fonts.ready.then(placePill);
$('reset').onclick = () => {
  $('feedback').textContent = 'resetting…';
  select(tabs[0]);
  frame.removeAttribute('src'); // a changed #hash alone would not reload it
  requestAnimationFrame(openSample);
};
window.addEventListener('message', (event) => {
  if (event.source !== frame.contentWindow) return;
  if (event.data === 'vault-ready') { $('feedback').textContent = ''; applyTheme(isDark()); }
  if (event.data === 'themed') sampleThemed();
  if (event.data === 'sample-error') $('feedback').textContent = "The sample didn't load. Try Reset.";
});

openSample();

// ---- live encryption, as the app does it: a fresh key for every save ----
const narrow = matchMedia('(max-width:1100px)');
let turn = 0;
async function encrypt() {
  const mine = ++turn;
  const text = new TextEncoder().encode($('plain').value);
  const key = await vaultImportAESKey(crypto.getRandomValues(new Uint8Array(32)));
  const { data } = await encBytes(key, text);
  if (mine !== turn) return; // a newer keystroke finished first
  const width = narrow.matches ? 8 : 16;
  const dump = document.createDocumentFragment();
  for (let at = 0; at < data.length; at += width) {
    const row = data.subarray(at, at + width);
    const offset = document.createElement('b');
    offset.textContent = at.toString(16).padStart(4, '0');
    const ascii = document.createElement('b');
    ascii.textContent = [...row].map((byte) => (byte > 32 && byte < 127 ? String.fromCharCode(byte) : '.')).join('');
    const hex = [...row].map((byte) => byte.toString(16).padStart(2, '0')).join(' ').padEnd(width * 3 - 1);
    dump.append(offset, `  ${hex}  `, ascii, '\n');
  }
  $('dump').replaceChildren(dump);
  $('count').textContent = `${text.length} bytes in, ${data.length} bytes out. The extra 16 reveal any tampering.`;
}
$('plain').addEventListener('input', encrypt);
narrow.addEventListener('change', encrypt);
encrypt();
