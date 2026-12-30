export const ASCII_SCENES = ['summit', 'constellation', 'orbit'];

const INK = ' .:;=+xX#@';
const COLORS = {
  mono: ['#888', '#222', '#8b8b8b', '#555', '#222'],
  cream: ['#957886', '#bd503c', '#a48694', '#795774', '#402f45'],
};

function summit(ctx, w, h, step, colors, time) {
  const sunRadius = Math.min(w * .15, h * .22);
  for (let row = 0; row * step * 1.65 < h; row++) {
    const top = row * step * 1.65;
    const depth = top / h - .72;
    const water = depth > 0;
    const ripple = Math.sin(row * .67 - time * 2.2) * (.004 + depth * .08);
    ctx.globalAlpha = water ? .58 - depth * 1.7 : 1;
    for (let col = 0; col * step < w; col++) {
      const left = col * step;
      const noise = (Math.sin(col * 172.7 + row * 313.1) + 1) / 2;
      const x = left / w + (water ? ripple : 0);
      const y = .72 - Math.abs(depth);
      const rough = .011 * Math.sin(x * 181) + .006 * Math.sin(x * 357);
      const ridge = Math.min(.59 + .05 * Math.sin(x * 21),
        .25 + 1.87 * Math.abs(x - .68), .38 + 1.4 * Math.abs(x - .93)) + rough;
      const shore = .66 + .035 * Math.sin(x * 26) + rough;
      const distance = Math.hypot((x - .79) * w, (y - .34) * h) / sunRadius;
      let layer = 0;
      let shade = 0;
      if (distance < 1) {
        layer = 1;
        shade = 8 - distance * 3 + noise;
      }
      if (y > ridge) {
        const lit = x < .68 || (x > .8 && x < .93);
        const snow = y < .424 + rough;
        layer = lit || snow ? 2 : 3;
        shade = (snow ? 3 : 5) + 2 * noise + Math.sin(x * 107 + y * 42);
      }
      if (y > shore) {
        layer = 4;
        shade = 6 + 3 * noise;
      }
      const cloud = .45 + .027 * Math.sin(x * 20 - time * .5);
      if (!water && Math.abs(y - cloud) < .020 && Math.sin(x * 15 - time * .42) > .53) {
        layer = 2;
        shade = 1 + 2 * noise;
      }
      if (shade < 1) continue;
      ctx.fillStyle = colors[layer];
      ctx.fillText(water ? ' .-~=+*#'[Math.floor(shade * .75)] : INK[Math.floor(shade)], left, top);
    }
  }
  ctx.fillStyle = colors[3];
  ctx.globalAlpha = .5;
  for (let i = 0; i < 80; i++) {
    const x = ((i * .618 + time * (.012 + i % 3 * .008)) % 1) * w;
    const y = ((i * .377 + time * (.040 + i % 4 * .013)) % 1) * h * .72;
    ctx.fillText(i % 7 ? '.' : '+', x, y);
  }
}

const PARTICLES = Array.from({ length: 75 }, (_, i) => ({
  x: ((i * .618) % 1) * 2 * Math.PI,
  y: ((i * .371 + Math.sin(i) * .12) % 1) * 2 * Math.PI,
  speed: .12 + i % 5 * .027,
}));

function constellation(ctx, w, h, step, colors, time) {
  const points = PARTICLES.map((p) => ({
    x: w * (.56 + .43 * Math.sin(p.x + time * p.speed)),
    y: h * (.5 + .46 * Math.cos(p.y + time * p.speed)),
  }));
  const reach = Math.min(w, h) * .18;
  points.forEach((a, i) => {
    for (let j = i + 1; j < points.length; j++) {
      const b = points[j];
      const distance = Math.hypot(b.x - a.x, b.y - a.y);
      if (distance > reach) continue;
      ctx.fillStyle = colors[0];
      ctx.globalAlpha = (1 - distance / reach) * .77;
      const count = Math.ceil(distance / (step * 1.8));
      for (let dot = 1; dot < count; dot++) {
        const fraction = dot / count;
        ctx.fillText('.', a.x + (b.x - a.x) * fraction, a.y + (b.y - a.y) * fraction);
      }
    }
    ctx.fillStyle = colors[i % 5 ? 4 : 1];
    ctx.globalAlpha = .63 + .3 * Math.sin(time + i);
    ctx.fillText(i % 9 === 0 ? '@' : i % 3 === 0 ? '+' : '*', a.x, a.y);
  });
}

function orbit(ctx, w, h, step, colors, time) {
  const radius = Math.min(w * .21, h * .32);
  const cx = w * (w >= 850 ? .72 : .50);
  const cy = h * .46;
  const rings = 22;
  for (let ring = 0; ring < rings; ring++) {
    const latitude = Math.PI * (ring + .5) / rings;
    const circumference = 2 * Math.PI * radius * Math.sin(latitude);
    const count = Math.max(10, Math.round(circumference / (step * 1.6)));
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count + time * .62;
      const x = Math.sin(latitude) * Math.cos(angle);
      const y = Math.cos(latitude);
      const z = Math.sin(latitude) * Math.sin(angle);
      if (z < 0) continue;
      ctx.fillStyle = colors[ring % 5 === 0 ? 1 : 4];
      ctx.globalAlpha = .3 + z * .69;
      ctx.fillText(' .:+x#@'[Math.floor(z * 6)], cx + radius * x, cy + radius * (y * .94 + z * .25));
    }
  }
  for (let i = 0; i < 105; i++) {
    const angle = i * 2 * Math.PI / 105 - time * .80;
    const x = Math.cos(angle) * 1.43;
    const y = Math.sin(angle);
    if (y < 0 && Math.abs(x) < 1) continue;
    ctx.fillStyle = colors[1];
    ctx.globalAlpha = i % 7 ? .55 : .95;
    ctx.fillText(i % 7 ? '.' : '+', cx + radius * x, cy + radius * (y * .36 + x * .47));
  }
}

const scenes = { summit, constellation, orbit };
const visible = new Set();
let shouldReduce = () => false;
let frame = 0;
let previous = 0;

function paint(entry) {
  const { canvas } = entry;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ctx = w && h && canvas.getContext('2d');
  if (!ctx) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const step = Math.max(6, w / 180, h / 110);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.font = `bold ${step * 1.55}px monospace`;
  ctx.textBaseline = 'top';
  const palette = document.body.classList.contains('theme-mono') ? COLORS.mono : COLORS.cream;
  scenes[entry.scene](ctx, w, h, step, palette, entry.time);
}

function syncLoop() {
  if (visible.size && !shouldReduce() && !document.hidden) {
    if (!frame) frame = requestAnimationFrame(tick);
  } else {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
  }
}

function tick(now) {
  frame = 0;
  if (now - previous >= 48) {
    const elapsed = previous ? Math.min(now - previous, 100) / 1000 : 0;
    previous = now;
    for (const entry of visible) {
      entry.time += elapsed;
      paint(entry);
    }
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

function mountPrint(canvas, scene, active) {
  const entry = { canvas, scene, active, time: 0 };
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
      entry.time = 0;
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
  if (canvas) return mountPrint(canvas, ASCII_SCENES[variant], true).destroy;
}

export function initAscii(canvas, scene) {
  return mountPrint(canvas, scene, false);
}
