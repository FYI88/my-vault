// The vault in one scroll: loose things, one sealed file, everything in place.
// Each item is cut into cells. A cell is a piece of the item until it is
// sealed, a cipher character while it is packed, and a piece again once unlocked.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a, b, t) => a + (b - a) * t;
const GLYPHS = '0123456789abcdef#$%&*+=?@/\\<>{}[]~^';
const DETAIL = 2; // card pixels per screen pixel

// Where each item floats at first: centre as a fraction of the stage, width in units.
const ITEMS = [
  { photo: 1, x: 0.17, y: 0.25, w: 0.25, h: 0.19 },
  { photo: 4, x: 0.42, y: 0.17, w: 0.17, h: 0.17 },
  { kind: 'page', x: 0.68, y: 0.26, w: 0.23, h: 0.24 },
  { photo: 8, x: 0.9, y: 0.21, w: 0.15, h: 0.2 },
  { photo: 5, x: 0.12, y: 0.62, w: 0.16, h: 0.21 },
  { kind: 'login', x: 0.35, y: 0.54, w: 0.27, h: 0.15 },
  { photo: 2, x: 0.61, y: 0.61, w: 0.21, h: 0.16 },
  { photo: 3, x: 0.87, y: 0.59, w: 0.2, h: 0.2 },
];

// On a phone they float in two loose columns instead.
const TALL = [[0.25, 0.11], [0.73, 0.1], [0.29, 0.29], [0.76, 0.28], [0.22, 0.48], [0.68, 0.45], [0.3, 0.65], [0.76, 0.62]];

export function createStory(section, canvas, sheet, still) {
  const ctx = canvas.getContext('2d');
  let W = 1, H = 1, cell = 12, cards = [], cells = [], atlas = null, colors = {}, block = null, frameBox = null;
  let progress = 0, seen = false, frame = 0, dirty = true, step = 0;

  function drawCard(item, w, h) {
    const card = document.createElement('canvas');
    card.width = Math.round(w * DETAIL);
    card.height = Math.round(h * DETAIL);
    const pen = card.getContext('2d');
    pen.scale(DETAIL, DETAIL);
    if (item.photo != null) {
      const ratio = w / h;
      const sw = ratio > 1 ? 412 : 412 * ratio, sh = ratio > 1 ? 412 / ratio : 412;
      pen.drawImage(sheet, 418 * (item.photo % 3) + 3 + (412 - sw) / 2, 418 * Math.floor(item.photo / 3) + 3 + (412 - sh) / 2, sw, sh, 0, 0, w, h);
      return card;
    }
    const pad = w * 0.08;
    pen.fillStyle = colors.raise;
    pen.fillRect(0, 0, w, h);
    pen.strokeStyle = colors.edge;
    pen.strokeRect(0.5, 0.5, w - 1, h - 1);
    pen.textBaseline = 'top';
    const write = (text, x, y, size, color = colors.ink, weight = 400) => {
      pen.font = `${weight} ${size}px "JetBrains Mono", monospace`;
      pen.fillStyle = color;
      pen.fillText(text, x, y);
    };
    if (item.kind === 'page') {
      write('12 October', pad, pad, w * 0.085, colors.ink, 500);
      ['First train to the lake.', 'Clouds lifted off Fuji', 'and I sat there until', 'my coffee went cold.', '', '[ ] post Nana’s card'].forEach((line, i) => write(line, pad, pad + w * (0.19 + i * 0.105), w * 0.056));
    } else {
      write('Rail pass', pad, pad * 0.8, w * 0.075, colors.ink, 500);
      write('alex@example.com', pad, pad * 0.8 + w * 0.15, w * 0.05, colors.soft);
      write('••••••••••••', pad, pad * 0.8 + w * 0.26, w * 0.07);
    }
    return card;
  }

  function makeAtlas() {
    const size = Math.ceil(cell * DETAIL);
    atlas = document.createElement('canvas');
    atlas.width = size * GLYPHS.length;
    atlas.height = size;
    atlas.cell = size;
    const pen = atlas.getContext('2d');
    pen.font = `500 ${size * 0.86}px "JetBrains Mono", monospace`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = colors.ink;
    [...GLYPHS].forEach((glyph, i) => pen.fillText(glyph, size * (i + 0.5), size * 0.54));
  }

  function build() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth || 1;
    H = canvas.clientHeight || 1;
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const css = getComputedStyle(section);
    colors = Object.fromEntries(['paper', 'raise', 'ink', 'soft', 'edge'].map((name) => [name, css.getPropertyValue('--' + name).trim()]));

    const tall = W < 700;
    const unit = Math.min(W, H * 1.35) * (tall ? 1.35 : 1);
    cell = Math.max(8, unit * 0.0105);
    cards = ITEMS.map((item, i) => {
      const cols = Math.round(item.w * unit / cell), rows = Math.round(item.h * unit / cell);
      const w = cols * cell, h = rows * cell;
      return { cols, rows, w, h, x: clamp((tall ? TALL[i][0] : item.x) * W, w / 2 + 10, W - w / 2 - 10), y: (tall ? TALL[i][1] : item.y) * H, image: drawCard(item, w, h) };
    });

    // In place: two even rows (four on a phone) inside a window.
    const perRow = tall ? 2 : 4;
    const rows = [];
    for (let i = 0; i < cards.length; i += perRow) rows.push(cards.slice(i, i + perRow));
    // As wide as fits while leaving the caption its own space below.
    const bar = 34, shape = rows.reduce((sum, row) => sum + 1 / row.reduce((s, card) => s + card.w / card.h, 0), 0);
    const gridW = Math.min(W * (tall ? 0.86 : 0.7), (H * 0.72 - bar - 50) / shape), gap = Math.max(6, gridW * 0.014);
    let y = 0;
    for (const row of rows) {
      const rowH = (gridW - gap * (row.length - 1)) / row.reduce((sum, card) => sum + card.w / card.h, 0);
      let x = -gridW / 2;
      for (const card of row) {
        card.size = rowH / card.h;
        card.homeX = W / 2 + x + card.w * card.size / 2;
        card.homeY = y + rowH / 2;
        x += card.w * card.size + gap;
      }
      y += rowH + gap;
    }
    const gridH = y - gap, pad = gap * 1.6;
    const top = Math.max(bar + pad + 14, H * 0.41 - gridH / 2 + bar / 2);
    for (const card of cards) card.homeY += top;
    frameBox = { x: W / 2 - gridW / 2 - pad, y: top - bar - pad, w: gridW + pad * 2, h: gridH + bar + pad * 2, bar };

    // Sealed: every cell of every item in one block, in no useful order.
    const total = cards.reduce((sum, card) => sum + card.cols * card.rows, 0);
    const wide = tall ? 0.8 : 1.6;
    const cols = Math.ceil(Math.sqrt(total * wide)), lines = Math.ceil(total / cols);
    const packed = Math.min(cell, W * 0.84 / cols, H * 0.54 / lines);
    block = { x: W / 2 - cols * packed / 2, y: H * 0.42 - lines * packed / 2, w: cols * packed, h: lines * packed, cell: packed };
    let seed = 77;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const slots = Array.from({ length: total }, (_, i) => i);
    for (let i = total - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    cells = [];
    for (const card of cards) {
      for (let r = 0; r < card.rows; r++) for (let c = 0; c < card.cols; c++) {
        const slot = slots[cells.length];
        cells.push({
          card, c, r,
          x: block.x + (slot % cols + 0.5) * packed, y: block.y + (Math.floor(slot / cols) + 0.5) * packed,
          wait: random() * 0.35 + (c / card.cols) * 0.25, bend: (random() - 0.5) * 2, glyph: Math.floor(random() * GLYPHS.length), tone: 0.35 + random() * 0.65,
        });
      }
    }
    makeAtlas();
    dirty = true;
  }

  function draw(p, now) {
    ctx.clearRect(0, 0, W, H);
    const sealing = clamp((p - 0.2) / 0.3), opening = clamp((p - 0.7) / 0.24);
    const float = still() ? 0 : (1 - clamp(p / 0.2)) * 5;
    const away = (card, i) => [card.x, card.y + Math.sin(now / 1500 + i * 1.7) * float];

    // the window forms as the pieces come home
    if (opening > 0.35) {
      ctx.globalAlpha = clamp((opening - 0.35) / 0.4);
      ctx.fillStyle = colors.paper;
      ctx.strokeStyle = colors.edge;
      ctx.beginPath();
      ctx.roundRect(frameBox.x, frameBox.y, frameBox.w, frameBox.h, 12);
      ctx.fill();
      ctx.moveTo(frameBox.x, frameBox.y + frameBox.bar);
      ctx.lineTo(frameBox.x + frameBox.w, frameBox.y + frameBox.bar);
      ctx.stroke();
      ctx.fillStyle = colors.ink;
      ctx.font = '400 12px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText('japan.cvault', frameBox.x + 16, frameBox.y + frameBox.bar / 2 + 1);
    }
    ctx.globalAlpha = 1;
    if (sealing <= 0 || opening >= 1) { // whole items: no seams
      cards.forEach((card, i) => {
        const [x, y] = opening >= 1 ? [card.homeX, card.homeY] : away(card, i);
        const size = opening >= 1 ? card.size : 1;
        ctx.drawImage(card.image, x - card.w * size / 2, y - card.h * size / 2, card.w * size, card.h * size);
      });
      return;
    }
    const flick = still() ? 0 : Math.floor(now / 140);
    for (let i = 0; i < cells.length; i++) {
      const it = cells[i], card = it.card;
      const out = clamp((sealing - it.wait) / 0.4), back = clamp((opening - it.wait) / 0.4);
      const ox = (it.c + 0.5) * cell - card.w / 2, oy = (it.r + 0.5) * cell - card.h / 2;
      let x, y, size, code;
      if (back > 0) {
        const t = ease(back), arc = Math.sin(Math.PI * t) * it.bend * 46;
        x = mix(it.x, card.homeX + ox * card.size, t) + arc; y = mix(it.y, card.homeY + oy * card.size, t) - Math.abs(arc);
        size = mix(block.cell, cell * card.size, t); code = 1 - clamp((back - 0.55) / 0.4);
      } else {
        const t = ease(out), arc = Math.sin(Math.PI * t) * it.bend * 46;
        x = mix(card.x + ox, it.x, t) + arc; y = mix(card.y + oy, it.y, t) - Math.abs(arc);
        size = mix(cell, block.cell, t); code = clamp(out / 0.4);
      }
      if (code < 1) {
        ctx.globalAlpha = 1 - code;
        const px = cell * DETAIL;
        ctx.drawImage(card.image, it.c * px, it.r * px, px, px, x - size / 2, y - size / 2, size + 0.4, size + 0.4);
      }
      if (code > 0) {
        ctx.globalAlpha = code * it.tone;
        const g = (i % 11 === flick % 11 ? it.glyph + flick : it.glyph) % GLYPHS.length;
        ctx.drawImage(atlas, g * atlas.cell, 0, atlas.cell, atlas.cell, x - size / 2, y - size / 2, size, size);
      }
    }
    // the passphrase, typed over the sealed file
    const field = Math.min(clamp((p - 0.5) / 0.05), 1 - clamp((opening - 0.02) / 0.12));
    if (field > 0) {
      const w = Math.min(320, W * 0.7), h = 52, x = W / 2 - w / 2, y = H * 0.42 - h / 2;
      ctx.globalAlpha = field;
      ctx.fillStyle = colors.paper;
      ctx.strokeStyle = colors.ink;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = colors.ink;
      const typed = Math.round(clamp((p - 0.56) / 0.12) * 14);
      for (let i = 0; i < typed; i++) { ctx.beginPath(); ctx.arc(x + 24 + i * (w - 48) / 14, y + h / 2, 3.2, 0, 6.284); ctx.fill(); }
      if (still() || Math.floor(now / 500) % 2 === 0) ctx.fillRect(x + 20 + typed * (w - 48) / 14, y + 16, 1.5, h - 32);
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    frame = 0;
    const box = section.getBoundingClientRect();
    const target = clamp(-box.top / Math.max(1, box.height - innerHeight));
    const before = progress;
    if (still()) progress = target < 0.3 ? 0 : target < 0.72 ? 0.6 : 1; // three stills, no flight
    else progress = Math.abs(target - progress) < 0.0005 ? target : progress + (target - progress) * 0.16;
    const next = progress < 0.3 ? 1 : progress < 0.8 ? 2 : 3;
    if (next !== step) { step = next; section.dataset.step = String(step); }
    if (dirty || progress !== before || !still()) { dirty = false; draw(progress, now); }
    if (seen) frame = requestAnimationFrame(tick);
  }
  new ResizeObserver(build).observe(canvas);
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen && !frame) frame = requestAnimationFrame(tick);
  }).observe(section);
  document.fonts.ready.then(build);
  return { refresh: build };
}
