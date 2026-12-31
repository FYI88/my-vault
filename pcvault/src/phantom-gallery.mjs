// phantom-gallery.mjs — Phantom v5, an endless photo dome.
//
// You stand inside a sphere papered with photos: drag to turn it, hold to step
// back, click to open. One WebGL2 draw call paints every visible photo, so the
// wall costs the same for thirty files or thirty thousand. Photos keep their
// own proportions in endless columns, and only what is near the view is held on
// the GPU. Everything is released by destroy(), which the vault calls on lock.
//
// Items: { id, thumbUrl, title, meta, name, kind }. thumbUrl may be filled in
// later; the wall notices. No dependencies, no inline style attributes.
//
//   createPhantomGallery(host, options) -> { destroy(), setItems(items) } | null

const MESH = 10;            // quad subdivisions, so the curve is smooth
const MAX_LAYERS = 96;      // photos held on the GPU at once
const MAX_TILES = 420;
const FLOATS = 8;           // x, y, w, h, layer, reveal, lift, fade
const HOLD_ZOOM = 0.62;
const FRICTION = 0.0032;    // momentum decay per ms
const DRIFT = 0.011;        // idle px per ms
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mod = (a, n) => ((a % n) + n) % n;

// Shared by the vertex shader and by hit testing. Returns screen px from centre.
function project(x, y, view) {
  const a = clamp(x / view.radius, -1.35, 1.35);
  const b = clamp(y / view.radius, -1.35, 1.35);
  const depth = Math.cos(a) * Math.cos(b) + view.back;
  const k = view.radius * (1 + view.back) / depth;
  return [Math.sin(a) * Math.cos(b) * k, Math.sin(b) * k];
}

const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aRect;
layout(location=2) in vec4 aLook;
uniform vec2 uHalf;
uniform float uRadius, uBack;
out vec2 vAt, vSize, vScreen;
flat out vec4 vLook;
void main() {
  float reveal = aLook.y;
  vec2 size = aRect.zw * (1. + aLook.z * .045) * mix(.82, 1., reveal);
  vec2 p = aRect.xy + aCorner * size;
  vec2 a = clamp(p / uRadius, -1.35, 1.35);
  // Hovered photos come toward you; new ones arrive from behind the wall.
  float back = uBack - aLook.z * .035 + (1. - reveal) * .5;
  float depth = cos(a.x) * cos(a.y) + back;
  vec2 screen = vec2(sin(a.x) * cos(a.y), sin(a.y)) * uRadius * (1. + uBack) / depth;
  vScreen = screen / uHalf;
  vAt = aCorner; vSize = size; vLook = aLook;
  gl_Position = vec4(vScreen.x, -vScreen.y, -aLook.z * .5, 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uPhotos;
uniform float uCorner, uGrey, uHush, uDepth;
uniform vec3 uGround;
in vec2 vAt, vSize, vScreen;
flat in vec4 vLook;
out vec4 outColor;
void main() {
  vec2 q = abs(vAt * vSize) - vSize * .5 + uCorner;
  float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uCorner;
  float mask = clamp(.5 - edge / max(fwidth(edge), 1e-4), 0., 1.);
  // Each frame is a window: the photo behind it slides against your movement.
  vec2 uv = vAt * mix(.90, .86, vLook.z) + .5 - vScreen * .05 * uDepth;
  vec3 color = uGround + .035;
  if (vLook.x >= 0.) color = mix(color, texture(uPhotos, vec3(uv, vLook.x)).rgb, vLook.w);
  color = mix(color, vec3(dot(color, vec3(.299, .587, .114))), uGrey);
  float far = dot(vScreen, vScreen);
  float light = mix(1., .34, smoothstep(.25, 2.1, far)) * mix(1., .62, uHush * (1. - vLook.z));
  color = mix(uGround, color, light);
  outColor = vec4(color, 1.) * mask * smoothstep(0., .5, vLook.y);
}`;

// Files without a preview get a typeset card instead of an empty tile.
function drawCard(ctx, size, item) {
  const name = item.name || item.title || 'file';
  const ext = (name.includes('.') ? name.split('.').pop() : item.kind || 'file').slice(0, 5).toUpperCase();
  ctx.fillStyle = '#242424';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#ededed';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `500 ${size * 0.2}px "JetBrains Mono", monospace`;
  ctx.fillText(ext, size * 0.1, size * 0.88);
  ctx.font = `400 ${size * 0.052}px "JetBrains Mono", monospace`;
  const words = name.replace(/\.[^.]+$/, '').match(/.{1,24}(\s|$)|.{1,24}/g) || [];
  words.slice(0, 4).forEach((line, i) => ctx.fillText(line.trim(), size * 0.1, size * (0.15 + i * 0.075)));
}

export function createPhantomGallery(host, options = {}) {
  const opts = { ground: '#0c0c0c', grey: 0, tileScale: 1, drift: true, reduced: () => false, onItemClick: null, ...options };
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const ground = [1, 3, 5].map((i) => parseInt(opts.ground.slice(i, i + 2), 16) / 255);

  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', touchAction: opts.wheel === false ? 'pan-y' : 'none', cursor: 'grab', display: 'block' });
  const caption = document.createElement('div');
  Object.assign(caption.style, { position: 'absolute', left: 'clamp(1rem, 2.4vw, 2.2rem)', bottom: 'clamp(1rem, 2.4vw, 2rem)', maxWidth: '60%', color: '#fff',
    font: '400 .8rem/1.6 "JetBrains Mono", monospace', pointerEvents: 'none', opacity: '0', transition: 'opacity .3s', textShadow: '0 0 14px #000, 0 0 4px #000' });
  const captionName = document.createElement('div');
  const captionMeta = document.createElement('div');
  Object.assign(captionName.style, { fontSize: '1.05rem', letterSpacing: '-.02em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
  captionMeta.style.opacity = '.7';
  caption.append(captionName, captionMeta);
  host.style.overflow = 'hidden';
  host.style.background = opts.ground;
  host.tabIndex = 0;
  host.setAttribute('role', 'application');
  host.setAttribute('aria-label', 'Photo wall. Arrow keys move between files, Enter opens one.');
  host.append(canvas, caption);

  // ---- state ----
  let items = [];
  let columns = [];
  const known = new Map();   // item id -> { ratio, height, url, layer, used, fade, born, loading }
  let shown = [];            // tiles drawn last frame, for hit testing
  let width = 1, height = 1, dpr = 1, tileW = 240, gap = 16;
  const view = { radius: 1000, back: 0.28 };
  let camX = 0, camY = 0, velX = 0, velY = 0;
  let zoom = 1, userZoom = 1, holding = false, holdTimer = 0;
  let press = null;
  let pointer = null;        // last hover position, null when outside
  let focus = null;          // { column, index, turn } — the lit tile
  let keyboard = false;
  let flight = null;         // camera move toward a tile
  let hush = 0;
  let lifts = new Map();     // tile key -> lift 0..1
  let raf = 0, last = 0, lastInput = 0, seen = true, dead = false, dirty = true, mounted = 0;

  // ---- GPU ----
  let program, uniforms, tileBuffer, vao, photos, layers = [], layerSize = 512, stale = false;
  const tileData = new Float32Array(MAX_TILES * FLOATS);
  const scratch = document.createElement('canvas');
  const pen = scratch.getContext('2d');

  function setup() {
    program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error('phantom shader: ' + gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s)).join('\n'));
    }
    uniforms = Object.fromEntries(['uHalf', 'uRadius', 'uBack', 'uPhotos', 'uCorner', 'uGrey', 'uHush', 'uDepth', 'uGround'].map((n) => [n, gl.getUniformLocation(program, n)]));
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const mesh = [];
    for (let y = 0; y < MESH; y++) for (let x = 0; x < MESH; x++) {
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) mesh.push((x + i) / MESH - 0.5, (y + j) / MESH - 0.5);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    tileBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tileBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, tileData.byteLength, gl.DYNAMIC_DRAW);
    for (const at of [1, 2]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, FLOATS * 4, (at - 1) * 16);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    allocate();
  }

  function allocate() {
    if (photos) gl.deleteTexture(photos);
    const count = clamp(items.length, 1, MAX_LAYERS);
    layerSize = count <= 48 ? 512 : 384;
    layers = new Array(count).fill(null);
    for (const entry of known.values()) { entry.layer = -1; entry.fade = 0; entry.url = undefined; }
    photos = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, photos);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(layerSize)) + 1, gl.RGBA8, layerSize, layerSize, count);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    scratch.width = scratch.height = layerSize;
  }

  function claimLayer(id, now) {
    let at = layers.indexOf(null);
    if (at < 0) {
      let oldest = now - 400; // never steal from something on screen
      layers.forEach((owner, i) => { const used = known.get(owner)?.used ?? 0; if (used < oldest) { oldest = used; at = i; } });
      if (at < 0) return -1;
      const previous = known.get(layers[at]);
      if (previous) { previous.layer = -1; previous.fade = 0; previous.url = undefined; }
    }
    layers[at] = id;
    return at;
  }

  // Stretch the whole photo over its square layer: full resolution, any shape.
  function upload(entry, item, source, now) {
    const at = entry.layer >= 0 ? entry.layer : claimLayer(item.id, now);
    if (at < 0) { entry.url = undefined; return; }
    entry.layer = at;
    if (source) {
      entry.ratio = clamp(source.naturalWidth / source.naturalHeight, 0.62, 1.7);
      pen.drawImage(source, 0, 0, layerSize, layerSize);
    } else drawCard(pen, layerSize, item);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, photos);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, at, layerSize, layerSize, 1, gl.RGBA, gl.UNSIGNED_BYTE, scratch);
    pen.clearRect(0, 0, layerSize, layerSize); // no decrypted pixels left behind
    stale = dirty = true;
  }

  function ensurePhoto(entry, item, now) {
    entry.used = now;
    const url = item.thumbUrl || '';
    if (entry.url === url || entry.loading) return;
    if (!url) {
      // Photos and videos may still be decrypting; other files never get a preview.
      if (item.kind === 'photo' || item.kind === 'video') return;
      entry.url = url;
      upload(entry, item, null, now);
      return;
    }
    entry.url = url;
    entry.loading = true;
    const image = new Image();
    const done = (ok) => {
      entry.loading = false;
      if (dead || known.get(item.id) !== entry || gl.isContextLost()) return;
      if (ok) upload(entry, item, image, performance.now());
    };
    image.onload = () => done(true);
    image.onerror = () => done(false);
    image.src = url;
  }

  // ---- layout: endless columns of naturally shaped photos ----
  function arrange() {
    const count = clamp(Math.floor(items.length / 3), 1, 24);
    columns = Array.from({ length: Math.min(count, items.length || 1) }, () => []);
    items.forEach((item, i) => {
      columns[i % columns.length].push(item);
      if (!known.has(item.id)) known.set(item.id, { ratio: 1, height: 0, layer: -1, used: 0, fade: 0, born: 0, loading: false });
    });
    const ids = new Set(items.map((item) => item.id));
    for (const [id, entry] of known) {
      if (ids.has(id)) continue;
      if (entry.layer >= 0) layers[entry.layer] = null;
      known.delete(id);
    }
  }

  function measure() {
    width = host.clientWidth || 1;
    height = host.clientHeight || 1;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    tileW = Math.round(clamp(width / 5, 150, 330) * opts.tileScale);
    gap = Math.max(8, Math.round(tileW * 0.06));
    view.radius = Math.max(width, height * 1.25) * 0.74;
    dirty = true;
  }

  // Visit every tile near the view. Column offsets differ on each repeat, so a
  // small collection never lines up into an obvious pattern.
  function visit(callback) {
    if (!items.length) return;
    const step = tileW + gap;
    const reachX = width / 2 / zoom + tileW;
    const reachY = height / 2 / zoom + tileW;
    for (let c = Math.floor((camX - reachX) / step); c <= Math.ceil((camX + reachX) / step); c++) {
      const base = mod(c, columns.length);
      const column = columns[base];
      let total = 0;
      for (const item of column) total += known.get(item.id).height + gap;
      const start = mod(c * 0.381966, 1) * total;
      const from = Math.floor((camY - reachY - start) / total);
      const to = Math.floor((camY + reachY - start) / total);
      for (let turn = from; turn <= to; turn++) {
        let y = start + turn * total;
        for (let i = 0; i < column.length; i++) {
          const h = known.get(column[i].id).height;
          if (y + h > camY - reachY && y < camY + reachY) callback(column[i], c * step, y + h / 2, h, `${c}|${turn}|${i}`);
          y += h + gap;
        }
      }
    }
  }

  function tileAt(px, py) {
    const x = px - width / 2;
    const y = py - height / 2;
    for (const tile of shown) {
      const w = tileW * zoom / 2;
      const h = tile.h * zoom / 2;
      const cx = (tile.x - camX) * zoom;
      const cy = (tile.y - camY) * zoom;
      const corners = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => project(cx + a, cy + b, view));
      if (corners.every(([ax, ay], i) => {
        const [bx, by] = corners[(i + 1) % 4];
        return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
      })) return tile;
    }
    return null;
  }

  function setFocus(tile) {
    const key = tile ? tile.key : null;
    if ((focus && focus.key) === key) return;
    focus = tile;
    canvas.style.cursor = press ? 'grabbing' : tile ? 'pointer' : 'grab';
    if (tile) {
      captionName.textContent = tile.item.name || tile.item.title || '';
      captionMeta.textContent = tile.item.meta || '';
    }
    caption.style.opacity = tile ? '1' : '0';
    dirty = true;
  }

  function open(tile) {
    if (!opts.onItemClick) return;
    if (opts.reduced()) { opts.onItemClick(tile.item); return; }
    flight = { fromX: camX, fromY: camY, toX: tile.x, toY: tile.y, start: performance.now(), length: 380, zoom: 1.3, then: () => { userZoom = 1; opts.onItemClick(tile.item); } };
    velX = velY = 0;
  }

  // ---- frame ----
  function frame(now) {
    raf = 0;
    if (dead || !seen) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(48, now - (last || now));
    last = now;
    const calm = opts.reduced();
    const ease = (rate) => (calm ? 1 : 1 - Math.exp(-dt / rate));
    let moving = false;

    if (flight) {
      const t = clamp((now - flight.start) / flight.length, 0, 1);
      const s = 1 - (1 - t) ** 3;
      camX = flight.fromX + (flight.toX - flight.fromX) * s;
      camY = flight.fromY + (flight.toY - flight.fromY) * s;
      moving = true;
      if (t === 1) { const { then } = flight; flight = null; then?.(); }
    } else if (!press) {
      camX += velX * dt;
      camY += velY * dt;
      const keep = Math.exp(-FRICTION * dt);
      const idle = opts.drift && !calm && !pointer && !keyboard && now - lastInput > 2500;
      velX = velX * keep + (idle ? DRIFT * (1 - keep) : 0);
      velY = velY * keep + (idle ? DRIFT * 0.45 * (1 - keep) : 0);
      if (Math.abs(velX) + Math.abs(velY) > 0.0006) moving = true; else velX = velY = 0;
    }
    const wantZoom = flight?.zoom ?? userZoom * (holding ? HOLD_ZOOM : 1);
    if (Math.abs(wantZoom - zoom) > 0.0005) { zoom += (wantZoom - zoom) * ease(130); moving = true; } else zoom = wantZoom;

    // Tiles ease to their real shape once the photo is known.
    for (const item of items) {
      const entry = known.get(item.id);
      const want = tileW / entry.ratio;
      if (!entry.height) entry.height = want;
      else if (Math.abs(want - entry.height) > 0.3) { entry.height += (want - entry.height) * ease(160); moving = true; } else entry.height = want;
    }

    shown = [];
    visit((item, x, y, h, key) => { if (shown.length < MAX_TILES) shown.push({ item, x, y, h, key }); });
    for (const tile of shown) ensurePhoto(known.get(tile.item.id), tile.item, now);
    if (pointer && !press && !keyboard && !flight) setFocus(tileAt(pointer.x, pointer.y));

    const wantHush = focus && !press ? 1 : 0;
    if (Math.abs(wantHush - hush) > 0.004) { hush += (wantHush - hush) * ease(170); moving = true; } else hush = wantHush;

    const nextLifts = new Map();
    let n = 0;
    // The lit tile is drawn last so it overlaps its neighbours.
    const order = focus ? [...shown.filter((t) => t.key !== focus.key), ...shown.filter((t) => t.key === focus.key)] : shown;
    for (const tile of order) {
      const entry = known.get(tile.item.id);
      const want = focus && focus.key === tile.key && !press ? 1 : 0;
      let lift = lifts.get(tile.key) || 0;
      if (Math.abs(want - lift) > 0.004) { lift += (want - lift) * ease(110); moving = true; } else lift = want;
      if (lift) nextLifts.set(tile.key, lift);
      if (entry.layer >= 0 && entry.fade < 1) { entry.fade = calm ? 1 : Math.min(1, entry.fade + dt / 420); moving = true; }
      // Opening: photos arrive from the middle outward.
      const cx = (tile.x - camX) * zoom;
      const cy = (tile.y - camY) * zoom;
      const delay = Math.hypot(cx, cy) * 0.55;
      const age = calm ? 1 : clamp((now - mounted - delay) / 700, 0, 1);
      if (age < 1) moving = true;
      const at = n++ * FLOATS;
      tileData[at] = cx; tileData[at + 1] = cy;
      tileData[at + 2] = tileW * zoom; tileData[at + 3] = tile.h * zoom;
      tileData[at + 4] = entry.layer; tileData[at + 5] = 1 - (1 - age) ** 4;
      tileData[at + 6] = lift; tileData[at + 7] = entry.fade;
    }
    lifts = nextLifts;
    if (!moving && !dirty) return;
    dirty = false;
    if (gl.isContextLost()) return;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...ground, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, photos);
    if (stale) { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); stale = false; }
    gl.uniform2f(uniforms.uHalf, width / 2, height / 2);
    gl.uniform1f(uniforms.uRadius, view.radius);
    gl.uniform1f(uniforms.uBack, view.back);
    gl.uniform1f(uniforms.uCorner, 7 * zoom);
    gl.uniform1f(uniforms.uGrey, opts.grey);
    gl.uniform1f(uniforms.uHush, hush);
    gl.uniform1f(uniforms.uDepth, calm ? 0 : 1);
    gl.uniform3fv(uniforms.uGround, ground);
    gl.bindBuffer(gl.ARRAY_BUFFER, tileBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, tileData.subarray(0, n * FLOATS));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, MESH * MESH * 6, n);
  }
  const wake = () => { if (!raf && !dead && seen) { last = 0; raf = requestAnimationFrame(frame); } };

  // ---- input ----
  const stop = new AbortController();
  const on = (target, type, handler, extra) => target.addEventListener(type, handler, { signal: stop.signal, ...extra });
  const local = (event) => { const box = canvas.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top }; };

  on(canvas, 'pointerdown', (event) => {
    if (event.button !== 0 || flight) return;
    canvas.setPointerCapture(event.pointerId);
    const at = local(event);
    keyboard = false;
    lastInput = performance.now();
    press = { id: event.pointerId, ...at, startX: at.x, startY: at.y, time: event.timeStamp, tile: tileAt(at.x, at.y), moved: false };
    velX = velY = 0;
    canvas.style.cursor = 'grabbing';
    holdTimer = setTimeout(() => { holding = true; if (press) press.moved = true; dirty = true; }, 260);
  });
  on(canvas, 'pointermove', (event) => {
    const at = local(event);
    if (event.pointerType === 'mouse') pointer = at;
    lastInput = performance.now();
    if (!press || press.id !== event.pointerId) { keyboard = false; return; }
    const dx = at.x - press.x;
    const dy = at.y - press.y;
    if (!press.moved && Math.hypot(at.x - press.startX, at.y - press.startY) < 5) return;
    if (!press.moved) { press.moved = holding = true; clearTimeout(holdTimer); setFocus(null); }
    const dt = Math.max(6, event.timeStamp - press.time);
    camX -= dx / zoom; camY -= dy / zoom;
    velX = velX * 0.6 - dx / zoom / dt * 0.4;
    velY = velY * 0.6 - dy / zoom / dt * 0.4;
    Object.assign(press, at, { time: event.timeStamp });
    dirty = true;
  });
  function release(event) {
    if (!press || press.id !== event.pointerId) return;
    clearTimeout(holdTimer);
    const { tile, moved, time } = press;
    press = null;
    holding = false;
    dirty = true;
    canvas.style.cursor = 'grab';
    if (event.timeStamp - time > 90 || opts.reduced()) velX = velY = 0;
    if (event.type === 'pointerup' && !moved && tile) open(tile);
  }
  on(canvas, 'pointerup', release);
  on(canvas, 'pointercancel', release);
  on(canvas, 'pointerleave', () => { pointer = null; if (!press && !keyboard) setFocus(null); });
  on(canvas, 'wheel', (event) => {
    if (opts.wheel === false && !event.ctrlKey) return; // let a page scroll past
    event.preventDefault();
    lastInput = performance.now();
    if (event.ctrlKey) userZoom = clamp(userZoom * Math.exp(-event.deltaY * 0.0035), 0.5, 1.8);
    else {
      const [dx, dy] = event.shiftKey ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      velX = clamp(velX + dx * 0.0032 / zoom, -6, 6);
      velY = clamp(velY + dy * 0.0032 / zoom, -6, 6);
    }
    dirty = true;
  }, { passive: false });
  on(host, 'keydown', (event) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (way) {
      event.preventDefault();
      event.stopPropagation();
      const from = (keyboard && focus) || { x: camX, y: camY, key: '' };
      let best = null;
      let least = Infinity;
      for (const tile of shown) {
        const dx = tile.x - from.x;
        const dy = tile.y - from.y;
        const ahead = dx * way[0] + dy * way[1];
        const cost = ahead + 2.2 * Math.abs(dx * way[1] + dy * way[0]);
        if (tile.key !== from.key && ahead > tileW * 0.3 && cost < least) { least = cost; best = tile; }
      }
      if (!best) return;
      keyboard = true;
      setFocus(best);
      flight = { fromX: camX, fromY: camY, toX: best.x, toY: best.y, start: performance.now(), length: opts.reduced() ? 1 : 420, zoom: userZoom };
    } else if (event.key === 'Enter' && focus) {
      event.preventDefault();
      open(focus);
    } else if (event.key === '+' || event.key === '=' || event.key === '-') {
      userZoom = clamp(userZoom * (event.key === '-' ? 0.85 : 1.18), 0.5, 1.8);
      dirty = true;
    }
  });
  on(canvas, 'webglcontextlost', (event) => event.preventDefault());
  on(canvas, 'webglcontextrestored', () => { photos = null; setup(); dirty = true; });

  const resizer = new ResizeObserver(measure);
  resizer.observe(host);
  const watcher = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen && !mounted) mounted = performance.now(); wake(); });
  watcher.observe(host);

  setup();
  measure();
  gl.clearColor(...ground, 1);
  gl.clear(gl.COLOR_BUFFER_BIT); // dark from the very first frame

  return {
    setItems(next) {
      items = next || [];
      arrange();
      allocate();
      focus = null;
      caption.style.opacity = '0';
      mounted = seen ? performance.now() : 0;
      dirty = true;
      wake();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      clearTimeout(holdTimer);
      stop.abort();
      resizer.disconnect();
      watcher.disconnect();
      known.clear();
      scratch.width = scratch.height = 1;
      gl.deleteTexture(photos);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); // free the decrypted pixels now
      canvas.width = canvas.height = 1;
      host.replaceChildren();
      for (const name of ['role', 'aria-label', 'tabindex']) host.removeAttribute(name);
      host.style.background = '';
    },
  };
}
