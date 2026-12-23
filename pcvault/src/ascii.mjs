// A print made entirely from fixed-pitch glyphs. Each ridge has a different
// spatial frequency. Below the shoreline we sample the same scene in reverse.
function drawLandscape(canvas, variant) {
  if (!canvas) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;
  const scale = Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  const step = Math.max(6, width / 260, height / 170);
  ctx.font = 'bold ' + step * 1.65 + 'px monospace';
  ctx.textBaseline = 'top';
  const mono = !!document.body && document.body.classList.contains('theme-mono');
  const colors = mono
    ? ['#888', '#222', '#969696', '#616161', '#191919']
    : ['#957886', '#c24b32', '#a48694', '#795774', '#402f45'];
  const sun = [.745, .67, .82][variant] || .745;
  const radius = Math.min(width * .148, height * .215);
  const phase = variant * 4;
  const wave = Math.sin;
  const ramp = ' .:;=+xX%#@';
  for (let row = 0; row * step * 1.6 < height; row++) {
    const top = row * step * 1.6;
    const depth = top / height - .72;
    const ripple = wave(row * 73) * (.004 + depth * .08);
    for (let col = 0; col * step < width; col++) {
      const left = col * step;
      const grain = (wave(col * 172.7 + row * 313.1) + 1) / 2;
      const water = depth > 0;
      const x = left / width + (water ? ripple + grain * depth * .04 : 0);
      const y = .72 - Math.abs(depth) + (water ? .012 * wave(row * 13) : 0);
      const t = x * 17 + phase;
      const rough = .009 * wave(9 * t) + .006 * wave(21 * t);
      const far = .48 + .072 * wave(t) + .035 * wave(3 * t) + rough;
      const mid = .57 + .066 * wave(1.4 * t + 2) + rough * .7;
      const near = .70 - .14 * Math.abs(wave(.75 * t + 3)) + rough;
      const distance = Math.hypot((x - sun) * width, (y - .36) * height) / radius;
      let layer = 0;
      let ink = grain > .999 ? 5 : 0;
      if (distance < 1) {
        layer = 1;
        ink = 9 - distance * 3 + grain + wave(row * .5);
      }
      if (y > far) {
        layer = 2;
        ink = 2 + grain * 2 + (y - far) * 10;
      }
      if (y > mid) {
        layer = 3;
        ink = 4 + grain * 3 + wave(t * 6 + y * 44);
      }
      if (y > near) {
        layer = 4;
        ink = 6 + grain * 4;
      }
      if (!ink) continue;
      ink = Math.min(ink, ramp.length - 1);
      const glyph = water ? ' .-~=+*#'[Math.floor(ink * .72)] : ramp[Math.floor(ink)];
      ctx.fillStyle = colors[layer];
      ctx.globalAlpha = water ? .65 - depth * 2 : 1;
      ctx.fillText(glyph, left, top);
    }
  }
}

// Every mounted print (empty states, viewer, help) registers here so a theme
// change can repaint them with the other palette.
const prints = new Set();

export function refreshPrints() {
  for (const entry of prints) drawLandscape(entry.canvas, entry.variant);
}

export function observePrint(canvas, variant = 0) {
  if (!canvas) return () => {};
  const entry = { canvas, variant };
  prints.add(entry);
  let observer = null;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => drawLandscape(canvas, variant));
    observer.observe(canvas);
  }
  drawLandscape(canvas, variant);
  if (!observer && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => drawLandscape(canvas, variant));
  }
  return () => {
    prints.delete(entry);
    if (observer) observer.disconnect();
  };
}

export function initAscii(canvas) {
  if (!canvas) {
    return { setActive() {}, shuffle() {}, refresh() {}, destroy() {} };
  }
  let active = false;
  let variant = 0;
  const paint = () => {
    if (active) drawLandscape(canvas, variant);
  };
  let observer = null;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(paint);
    observer.observe(canvas);
  }
  return {
    setActive(value) {
      active = value;
      canvas.hidden = !value;
      if (active) paint();
    },
    shuffle() {
      variant = (variant + 1) % 3;
      paint();
    },
    refresh() {
      paint();
    },
    destroy() {
      if (observer) observer.disconnect();
      canvas.hidden = false;
    },
  };
}
