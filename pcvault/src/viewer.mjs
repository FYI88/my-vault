// viewer.mjs — the three views inside the item viewer: photo, player, PDF.
// They own what happens on the stage; the renderer owns decryption, the toolbar
// layout and closing. No dependencies, no inline style attributes.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Zoom around a point (measured from the stage centre) so that point stays put.
export function zoomAt(view, scale, px, py) {
  const k = scale / view.scale;
  return { ...view, scale, x: px - (px - view.x) * k, y: py - (py - view.y) * k };
}
// A photo smaller than the stage stays centred; a larger one stops at its edges.
export function clampPan(offset, shown, stage) {
  const room = Math.max(0, (shown - stage) / 2);
  return clamp(offset, -room, room) + 0;
}
export function fitScale(width, height, stageW, stageH, max = 1) {
  if (!width || !height) return 1;
  return Math.min(stageW / width, stageH / height, max);
}
export function clockTime(seconds) {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const h = Math.floor(s / 3600);
  const tail = `${Math.floor(s / 60) % 60}:${String(s % 60).padStart(2, '0')}`;
  return h ? `${h}:${tail.padStart(5, '0')}` : tail;
}

// ---- photo ----
// onChange({ percent, fitted }) keeps the toolbar in step.
export function createPhotoView(stage, img, onChange) {
  let view = { scale: 1, x: 0, y: 0 };
  let turn = 0;
  let fitted = true;
  let drag = null;
  const dpr = () => window.devicePixelRatio || 1;
  const size = () => (turn % 180 ? [img.naturalHeight, img.naturalWidth] : [img.naturalWidth, img.naturalHeight]);
  const fit = () => fitScale(...size(), stage.clientWidth, stage.clientHeight);
  const live = () => !!img.naturalWidth && !img.classList.contains('hidden');

  function paint() {
    if (!live()) return;
    if (fitted) view = { scale: fit(), x: 0, y: 0 };
    const [w, h] = size();
    view.x = clampPan(view.x, w * view.scale, stage.clientWidth);
    view.y = clampPan(view.y, h * view.scale, stage.clientHeight);
    img.style.transform = `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) rotate(${turn}deg) scale(${view.scale})`;
    const roomy = w * view.scale > stage.clientWidth + 1 || h * view.scale > stage.clientHeight + 1;
    img.classList.toggle('pannable', roomy);
    onChange({ percent: Math.round(view.scale * dpr() * 100), fitted });
  }
  function zoomTo(scale, px = 0, py = 0) {
    if (!live()) return;
    const least = fit();
    const next = clamp(scale, least, Math.max(least * 8, 4 / dpr()));
    fitted = next <= least * 1.001;
    view = zoomAt(view, next, px, py);
    paint();
  }
  const fromCentre = (e) => {
    const box = stage.getBoundingClientRect();
    return [e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2];
  };

  stage.addEventListener('wheel', (e) => {
    if (!live()) return;
    e.preventDefault();
    const lines = e.deltaMode === 1 ? 16 : 1;
    zoomTo(view.scale * Math.exp(-clamp(e.deltaY * lines, -120, 120) * (e.ctrlKey ? 0.01 : 0.0022)), ...fromCentre(e));
  }, { passive: false });
  img.addEventListener('dblclick', (e) => {
    if (fitted) zoomTo(Math.max(1 / dpr(), fit() * 2), ...fromCentre(e)); else api.fit();
  });
  img.addEventListener('dragstart', (e) => e.preventDefault());
  img.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !img.classList.contains('pannable')) return;
    drag = { id: e.pointerId, x: e.clientX - view.x, y: e.clientY - view.y };
    img.setPointerCapture(e.pointerId);
    img.classList.add('dragging');
  });
  img.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    view.x = e.clientX - drag.x;
    view.y = e.clientY - drag.y;
    paint();
  });
  const drop = () => { drag = null; img.classList.remove('dragging'); };
  img.addEventListener('pointerup', drop);
  img.addEventListener('pointercancel', drop);
  new ResizeObserver(paint).observe(stage);

  const api = {
    show() { fitted = true; turn = 0; paint(); },
    fit() { fitted = true; paint(); },
    actual() { zoomTo(1 / dpr()); },
    zoom(factor) { zoomTo(view.scale * factor); },
    rotate() { turn = (turn + 90) % 360; fitted = true; paint(); }, // the stored photo is untouched
    reset() { fitted = true; turn = 0; drop(); img.style.transform = ''; img.classList.remove('pannable'); },
  };
  return api;
}

// ---- video and audio ----
const SPEEDS = [1, 1.25, 1.5, 2, 0.5, 0.75];
// ui: { play, seek, now, total, mute, volume, speed }. onState runs on play, pause and end.
export function createPlayer(media, ui, onState) {
  let seeking = false;
  const ready = () => Number.isFinite(media.duration) && media.duration > 0;
  function paint() {
    const at = seeking ? Number(ui.seek.value) : media.currentTime;
    ui.seek.disabled = !ready();
    ui.seek.max = ready() ? media.duration : 1;
    if (!seeking) ui.seek.value = at;
    ui.seek.setAttribute('aria-valuetext', `${clockTime(at)} of ${clockTime(media.duration)}`);
    ui.now.textContent = clockTime(at);
    ui.total.textContent = clockTime(media.duration);
    const silent = media.muted || media.volume === 0;
    ui.volume.value = silent ? 0 : media.volume;
    ui.mute.setAttribute('aria-pressed', String(silent));
    ui.mute.title = silent ? 'unmute (M)' : 'mute (M)';
    ui.speed.textContent = `${media.playbackRate}×`;
    ui.play.dataset.playing = String(!media.paused);
    ui.play.setAttribute('aria-label', media.paused ? 'play' : 'pause');
  }
  const toggle = () => { if (media.paused) media.play().catch(() => {}); else media.pause(); };
  const seekBy = (seconds) => { if (ready()) media.currentTime = clamp(media.currentTime + seconds, 0, media.duration); };
  const mute = () => {
    if (media.volume === 0) { media.volume = 1; media.muted = false; } else media.muted = !media.muted;
  };

  for (const type of ['timeupdate', 'durationchange', 'loadedmetadata', 'seeked', 'volumechange', 'ratechange', 'emptied']) media.addEventListener(type, paint);
  for (const type of ['play', 'pause', 'ended']) media.addEventListener(type, () => { paint(); onState(!media.paused); });
  ui.play.addEventListener('click', toggle);
  ui.seek.addEventListener('input', () => { seeking = true; media.currentTime = Number(ui.seek.value); paint(); });
  ui.seek.addEventListener('change', () => { seeking = false; paint(); });
  ui.mute.addEventListener('click', mute);
  ui.volume.addEventListener('input', () => { media.volume = Number(ui.volume.value); media.muted = false; });
  ui.speed.addEventListener('click', () => { media.playbackRate = SPEEDS[(SPEEDS.indexOf(media.playbackRate) + 1) % SPEEDS.length]; });
  paint();
  return { toggle, seekBy, mute };
}

// ---- PDF: every page in one scroll, drawn only near the view ----
const PDF_SCALES = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4];
const PDF_MAX_PIXELS = 16e6; // per page canvas
// onChange({ page, pages, percent, fitted })
export function createPdfView(host, onChange) {
  let doc = null;
  let pages = [];       // { el, width, height, canvas, task }
  let scale = 1;
  let fitted = true;
  let current = 1;
  let watcher = null;
  let queue = Promise.resolve();
  let epoch = 0;        // changes on zoom, resize and close; older renders give up

  const fitWidth = () => clamp((host.clientWidth - 48) / Math.max(...pages.map((p) => p.width)), 0.25, 1.5);
  const tell = () => onChange({ page: current, pages: pages.length, percent: Math.round(scale * 100), fitted });

  function erase(page) {
    page.task?.cancel();
    page.task = null;
    if (!page.canvas) return;
    page.canvas.width = page.canvas.height = 0; // free the pixels now
    page.canvas.remove();
    page.canvas = null;
  }
  function size(page) {
    page.el.style.width = `${Math.floor(page.width * scale)}px`;
    page.el.style.height = `${Math.floor(page.height * scale)}px`;
  }
  async function draw(page, mine) {
    if (mine !== epoch || !page.near || page.canvas) return;
    const source = await doc.getPage(page.number);
    if (mine !== epoch || !page.near) return;
    const natural = source.getViewport({ scale: 1 });
    if (natural.width !== page.width || natural.height !== page.height) {
      const above = page.el.offsetTop < host.scrollTop;
      const before = page.el.offsetHeight;
      page.width = natural.width; page.height = natural.height;
      size(page);
      if (above) host.scrollTop += page.el.offsetHeight - before; // keep the reader's place
    }
    const viewport = source.getViewport({ scale });
    const density = Math.min(window.devicePixelRatio || 1, Math.sqrt(PDF_MAX_PIXELS / (viewport.width * viewport.height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width * density);
    canvas.height = Math.floor(viewport.height * density);
    page.canvas = canvas;
    page.task = source.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport, transform: density === 1 ? null : [density, 0, 0, density, 0, 0] });
    try {
      await page.task.promise;
      page.task = null;
      if (page.canvas === canvas) page.el.append(canvas);
    } catch (err) {
      if (page.canvas === canvas) erase(page);
      if (err?.name !== 'RenderingCancelledException') page.el.dataset.failed = 'true';
    }
  }
  function enqueue(page) {
    const mine = epoch;
    queue = queue.then(() => draw(page, mine)).catch(() => { page.el.dataset.failed = 'true'; });
  }
  function layout() {
    if (!pages.length) return;
    const page = pages[current - 1];
    const within = (host.scrollTop - page.el.offsetTop) / (page.el.offsetHeight || 1);
    epoch++;
    if (fitted) scale = fitWidth();
    for (const each of pages) { erase(each); size(each); }
    host.scrollTop = page.el.offsetTop + within * page.el.offsetHeight;
    for (const each of pages) if (each.near) enqueue(each);
    tell();
  }
  function setScale(next) { fitted = false; scale = clamp(next, 0.25, 4); layout(); }

  host.addEventListener('scroll', () => {
    if (!pages.length) return;
    const line = host.scrollTop + host.clientHeight * 0.4;
    let at = pages.findIndex((p) => p.el.offsetTop + p.el.offsetHeight > line);
    if (at < 0) at = pages.length - 1;
    if (at + 1 !== current) { current = at + 1; tell(); }
  }, { passive: true });
  host.addEventListener('wheel', (e) => {
    if (!e.ctrlKey || !pages.length) return;
    e.preventDefault();
    step(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  let width = 0;
  new ResizeObserver(() => {
    if (host.clientWidth === width) return;
    width = host.clientWidth;
    if (fitted && width) layout();
  }).observe(host);

  function step(way) {
    const next = way > 0 ? PDF_SCALES.find((s) => s > scale + 0.01) : [...PDF_SCALES].reverse().find((s) => s < scale - 0.01);
    if (next) setScale(next);
  }
  return {
    async open(document_, alive) {
      const first = await document_.getPage(1);
      if (!alive()) return false;
      const { width: w, height: h } = first.getViewport({ scale: 1 });
      doc = document_;
      current = 1;
      fitted = true;
      const rows = document.createDocumentFragment();
      pages = Array.from({ length: doc.numPages }, (_, i) => {
        const el = document.createElement('div');
        el.className = 'pdf-sheet';
        el.dataset.page = String(i + 1);
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', `page ${i + 1}`);
        rows.append(el);
        return { el, number: i + 1, width: w, height: h, near: false, canvas: null, task: null };
      });
      host.replaceChildren(rows);
      host.scrollTop = 0;
      width = host.clientWidth;
      layout();
      watcher = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const page = pages[entry.target.dataset.page - 1];
          if (!page) continue;
          page.near = entry.isIntersecting;
          if (page.near) enqueue(page); else erase(page);
        }
      }, { root: host, rootMargin: '60% 0px' });
      for (const page of pages) watcher.observe(page.el);
      return true;
    },
    go(number) {
      const page = pages[clamp(Math.round(number) || 1, 1, pages.length) - 1];
      if (page) host.scrollTop = page.el.offsetTop - 16;
      tell();
    },
    turn(delta) { this.go(current + delta); },
    zoom: step,
    fit() { fitted = true; layout(); },
    close() {
      epoch++;
      watcher?.disconnect();
      watcher = null;
      pages.forEach(erase);
      pages = [];
      doc = null;
      current = 1;
      host.replaceChildren();
    },
  };
}
