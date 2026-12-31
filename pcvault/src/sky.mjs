// sky.mjs — a quiet star field behind the page. Shared by the vault and its
// website. Sparse and dim on purpose: text is read on top of it.
//
//   createSky(canvas, { still, strength }) -> { setActive(on), refresh(), destroy() }
//
// still() returning true keeps one unmoving frame. Ink follows the theme.

const FRAME_MS = 1000 / 24;
const AREA_PER_STAR = 5200; // px² of window for each star
const INK = { dark: ['255,255,255', 0.8], light: ['20,20,20', 0.42], cream: ['74,48,70', 0.42] };

// Same sky every time, so it never jumps on resize.
function randomFrom(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
// Positions are fractions of the window. Most stars gather along a loose band.
export function makeStars(count, seed = 4242) {
  const next = randomFrom(seed);
  return Array.from({ length: count }, () => {
    const x = next();
    const spread = (next() + next() + next()) / 3 - 0.5;
    const y = next() < 0.45 ? (((0.78 - x * 0.55 + spread * 0.5) % 1) + 1) % 1 : next();
    const size = next() ** 5;
    return { x, y, near: 0.25 + size * 0.75, radius: 0.45 + size * 1.15, glow: 0.22 + next() * 0.5 + size * 0.28, pace: 0.25 + next() * 0.9, phase: next() * 6.283, cross: size > 0.62 };
  });
}

export function createSky(canvas, { still = () => false, strength: level = 1 } = {}) {
  const ctx = canvas.getContext('2d');
  let stars = [];
  let width = 0, height = 0;
  let active = true, frame = 0, last = 0, time = 0, scrolled = -1;
  let comet = null, nextComet = 5;

  function measure() {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const count = Math.min(420, Math.round(width * height / AREA_PER_STAR));
    if (stars.length !== count) stars = makeStars(count);
    paint();
  }
  function paint() {
    if (!width || !height) return;
    const [rgb, base] = canvas.closest('.dark') ? INK.dark : document.body.classList.contains('theme-mono') ? INK.light : INK.cream;
    const strength = base * level;
    scrolled = window.scrollY;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = `rgb(${rgb})`;
    ctx.lineWidth = 0.7;
    for (const star of stars) {
      // Nearer stars slide further as you scroll.
      const y = (((star.y * height - scrolled * star.near * 0.09) % height) + height) % height;
      const x = star.x * width;
      ctx.globalAlpha = strength * star.glow * (0.72 + 0.28 * Math.sin(time * star.pace + star.phase));
      ctx.beginPath();
      ctx.arc(x, y, star.radius, 0, 6.284);
      ctx.fill();
      if (!star.cross) continue;
      const arm = star.radius * 3.4;
      ctx.globalAlpha *= 0.55;
      ctx.beginPath();
      ctx.moveTo(x - arm, y); ctx.lineTo(x + arm, y);
      ctx.moveTo(x, y - arm); ctx.lineTo(x, y + arm);
      ctx.stroke();
    }
    if (comet) {
      const t = (time - comet.at) / comet.life;
      const x = comet.x + comet.dx * t, y = comet.y + comet.dy * t;
      const tail = ctx.createLinearGradient(x, y, x - comet.dx * 0.28, y - comet.dy * 0.28);
      tail.addColorStop(0, `rgba(${rgb},1)`);
      tail.addColorStop(1, `rgba(${rgb},0)`);
      ctx.globalAlpha = strength * Math.sin(Math.PI * t);
      ctx.strokeStyle = tail;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - comet.dx * 0.28, y - comet.dy * 0.28);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME_MS - 4) return;
    const gap = Math.min(100, now - last) / 1000;
    last = now;
    if (still()) return;
    time += gap;
    if (comet && time > comet.at + comet.life) comet = null;
    if (!comet && time > nextComet) {
      const way = Math.random() < 0.5 ? -1 : 1;
      comet = { at: time, life: 0.9, x: width * (0.2 + Math.random() * 0.6), y: height * Math.random() * 0.45, dx: way * width * 0.26, dy: height * 0.2 };
      nextComet = time + 14 + Math.random() * 16;
    }
    paint();
  }
  function setActive(on) {
    active = on;
    canvas.hidden = !on;
    cancelAnimationFrame(frame);
    frame = 0;
    if (!on) return;
    measure();
    frame = requestAnimationFrame(tick);
  }
  const resizer = new ResizeObserver(() => { if (active) measure(); });
  resizer.observe(canvas);
  setActive(true);
  return {
    setActive,
    refresh() { if (active) paint(); },
    destroy() { cancelAnimationFrame(frame); resizer.disconnect(); },
  };
}
