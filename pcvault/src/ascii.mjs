// Mounts the ASCII films on page canvases and runs the shared frame loop.
import { createAsciiGpu } from './ascii-gpu.mjs';
import { ASCII_SCENES } from './ascii-scenes.mjs';
export { ASCII_SCENES };

const FRAME_MS = 1000 / 30;
const START = 14; // seconds in: a well-composed still for reduced motion
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const PALETTES = {
  mono: { light: rgb('#7a7a7a'), dark: rgb('#0c0c0c'), accent: rgb('#3a3a3a') },
  dark: { light: rgb('#8a8a8a'), dark: rgb('#fafafa'), accent: rgb('#cfcfcf') },
  cream: { light: rgb('#a98797'), dark: rgb('#2f2033'), accent: rgb('#c23f2b') },
};

const visible = new Set();
let shouldReduce = () => false;
let frame = 0;
let previous = 0;
let gpu;
let coarseness = 1; // grows on slow graphics hardware
let slowFrames = 0;

function renderer() {
  if (gpu?.lost) gpu = undefined;
  if (gpu === undefined) {
    gpu = createAsciiGpu();
    const made = gpu;
    document.fonts?.load('bold 12px "JetBrains Mono"').then(() => {
      made?.resetGlyphs();
      refreshPrints();
    }).catch(() => {});
  }
  return gpu;
}

// Without WebGL2 the page simply keeps its plain background.
function paint(entry) {
  const { canvas } = entry;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const film = width && height && renderer();
  if (!film) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const cellH = Math.round(Math.max(7, Math.min(11, height / 120)) * scale * coarseness);
  const cellW = Math.max(3, Math.round(cellH * .56));
  // Full-page prints keep their subject clear of the form on the left.
  const shift = entry.page && width > 850 && height > 550 ? width / height * .2 : 0;
  const palette = canvas.closest('.dark') ? PALETTES.dark
    : document.body.classList.contains('theme-mono') ? PALETTES.mono : PALETTES.cream;
  entry.pending = !film.render({ scene: entry.scene, time: entry.time, w, h, cellW, cellH, shift, palette });
  if (entry.pending) return;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(film.canvas, 0, film.canvas.height - h, w, h, 0, 0, w, h);
}

function syncLoop() {
  const moving = !shouldReduce() || [...visible].some((entry) => entry.pending);
  if (visible.size && moving && !document.hidden) {
    if (!frame) frame = requestAnimationFrame(tick);
  } else {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
  }
}

function tick(now) {
  frame = 0;
  // Half a refresh of tolerance, so a 60 Hz display really gives 30 fps.
  if (now - previous >= FRAME_MS - 8) {
    const gap = previous ? now - previous : 0;
    previous = now;
    const still = shouldReduce();
    let drawn = false;
    for (const entry of visible) {
      if (still && !entry.pending) continue;
      if (!still && !entry.pending) entry.time += Math.min(gap, 100) / 1000;
      drawn ||= !entry.pending;
      paint(entry);
    }
    // Sustained slow frames: use larger characters rather than stutter.
    slowFrames = drawn && gap > 60 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 20 && coarseness < 2) { coarseness *= 1.25; slowFrames = 0; }
  }
  syncLoop();
}

export function configureAsciiMotion(reduced) {
  shouldReduce = reduced;
  document.addEventListener('visibilitychange', syncLoop);
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', syncLoop);
}

export function refreshPrints() {
  for (const entry of visible) paint(entry);
  syncLoop();
}

function mountPrint(canvas, scene, active, page) {
  const entry = { canvas, scene, active, page, time: START, pending: false };
  function refresh() {
    if (entry.active && canvas.clientWidth && canvas.clientHeight) {
      visible.add(entry);
      paint(entry);
    } else {
      visible.delete(entry);
    }
    syncLoop();
  }
  const observer = new ResizeObserver(refresh);
  observer.observe(canvas);
  refresh();
  return {
    setActive(value) {
      entry.active = value;
      canvas.hidden = !value;
      refresh();
    },
    setScene(value) {
      entry.scene = value;
      entry.time = START;
      refresh();
    },
    destroy() {
      observer.disconnect();
      visible.delete(entry);
      canvas.hidden = false;
      syncLoop();
    },
  };
}

export function observePrint(canvas, variant = 0) {
  if (canvas) return mountPrint(canvas, ASCII_SCENES[variant], true, false).destroy;
}

export function initAscii(canvas, scene) {
  return mountPrint(canvas, scene, false, true);
}
