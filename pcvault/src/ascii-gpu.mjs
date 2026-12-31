// The ASCII film renderer: one offscreen WebGL2 canvas shared by every print.
//   1. scene  - ray-march the scene at 2x3 samples per character cell
//   2. match  - for each cell, pick the glyph whose shape best fits its samples
//   3. print  - draw the chosen glyphs as ink, plus a faint wash for tone
import { sceneShader } from './ascii-scenes.mjs';

const GLYPHS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
const ATLAS_COLUMNS = 16;
const ATLAS_ROWS = 6;

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;

const MATCH = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec3 uLeft[${GLYPHS.length}], uRight[${GLYPHS.length}];
out vec4 outColor;
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy), at = cell * ivec2(2, 3);
  vec3 left, right;
  float accent = 0.;
  for (int y = 0; y < 3; y++) {
    vec2 a = texelFetch(uScene, at + ivec2(0, y), 0).xy, b = texelFetch(uScene, at + ivec2(1, y), 0).xy;
    left[y] = 1. - a.x; right[y] = 1. - b.x;
    accent += (a.y + b.y) / 6.;
  }
  left = mix(left, left * left * (3. - 2. * left), .65);
  right = mix(right, right * right * (3. - 2. * right), .65);
  // Leave near-white areas as bare paper.
  left = max(left - .045, 0.) / .955;
  right = max(right - .045, 0.) / .955;
  float ink = (dot(left, vec3(1.)) + dot(right, vec3(1.))) / 6.;
  // Exaggerate contrast inside the cell so edges choose edge-shaped glyphs.
  left = clamp(ink + (left - ink) * 1.5, 0., 1.);
  right = clamp(ink + (right - ink) * 1.5, 0., 1.);
  // Each cell also has fixed random preferences, so a flat tone mixes several
  // equally good glyphs instead of becoming a wallpaper of one letter.
  uint seed = uint(cell.x) * 1973u + uint(cell.y) * 9277u;
  int best = 0;
  float least = 1e9;
  for (int i = 0; i < ${GLYPHS.length}; i++) {
    vec3 l = left - uLeft[i], r = right - uRight[i];
    uint n = (seed + uint(i) * 26699u) * 2654435761u;
    float miss = dot(l, l) + dot(r, r) + float((n ^ (n >> 15)) & 1023u) * .00016 * ink;
    if (miss < least) { least = miss; best = i; }
  }
  outColor = vec4(float(best) / 255., ink, accent, 1.);
}`;

const PRINT = `#version 300 es
precision highp float;
uniform sampler2D uCells, uAtlas;
uniform ivec2 uCell;
uniform vec3 uLight, uDark, uAccent;
out vec4 outColor;
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), cell = px / uCell;
  vec4 c = texelFetch(uCells, cell, 0);
  int glyph = int(c.r * 255. + .5);
  ivec2 slot = ivec2(glyph % ${ATLAS_COLUMNS}, ${ATLAS_ROWS - 1} - glyph / ${ATLAS_COLUMNS});
  float mark = texelFetch(uAtlas, slot * uCell + px - cell * uCell, 0).a;
  float ink = c.g;
  vec3 color = mix(mix(uLight, uDark, smoothstep(.0, .6, ink)), uAccent, min(1., c.b * 1.15));
  float alpha = max(mark * (.6 + .4 * ink), ink * ink * .46);
  outColor = vec4(color * alpha, alpha);
}`;

function drawGlyph(ctx, glyph, x, y, w, h) {
  ctx.fillText(glyph, x + w / 2, y + h * .53);
}
function setFont(ctx, w, h) {
  ctx.font = `bold ${Math.min(w / .58, h * .98)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
}

// Ink coverage of every glyph in a 2x3 grid, bottom row first like the samples.
function measureGlyphs() {
  const w = 24;
  const h = 42;
  const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  setFont(ctx, w, h);
  const shapes = GLYPHS.map((glyph) => {
    ctx.clearRect(0, 0, w, h);
    drawGlyph(ctx, glyph, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const zones = new Float32Array(6);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) zones[(x < w / 2 ? 0 : 3) + 2 - Math.floor(y / 14)] += data[(y * w + x) * 4 + 3];
    }
    return zones;
  });
  // Even '@' leaves gaps, so scale coverage until the densest zones read as solid.
  const peak = shapes.flatMap((zones) => [...zones]).sort((a, b) => b - a)[24];
  const side = (offset) => new Float32Array(shapes.flatMap((zones) => [0, 1, 2].map((i) => Math.min(1, zones[offset + i] / peak))));
  return { left: side(0), right: side(3) };
}

export function createAsciiGpu() {
  const canvas = new OffscreenCanvas(1, 1);
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const programs = new Map();

  // Drivers can take a second to compile a scene. Poll instead of blocking the UI.
  function program(key, fragment) {
    let entry = programs.get(key);
    if (!entry) {
      const id = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(id, shader);
      }
      gl.linkProgram(id);
      programs.set(key, entry = { id, ready: false, uniforms: new Map() });
    }
    if (!entry.ready) {
      if (parallel && !gl.getProgramParameter(entry.id, parallel.COMPLETION_STATUS_KHR)) return null;
      if (!gl.getProgramParameter(entry.id, gl.LINK_STATUS)) {
        const log = gl.getAttachedShaders(entry.id).map((s) => gl.getShaderInfoLog(s)).join('\n');
        throw new Error(`ASCII shader ${key}: ${gl.getProgramInfoLog(entry.id)}\n${log}`);
      }
      entry.ready = true;
    }
    return entry;
  }
  const uniform = (entry, name) => {
    if (!entry.uniforms.has(name)) entry.uniforms.set(name, gl.getUniformLocation(entry.id, name));
    return entry.uniforms.get(name);
  };

  function texture() {
    const id = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, id);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    return id;
  }
  function target() {
    const buffer = { texture: texture(), frame: gl.createFramebuffer(), w: 0, h: 0 };
    return (w, h) => {
      if (w > buffer.w || h > buffer.h) {
        buffer.w = Math.max(w, buffer.w);
        buffer.h = Math.max(h, buffer.h);
        gl.bindTexture(gl.TEXTURE_2D, buffer.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, buffer.w, buffer.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer.frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, buffer.texture, 0);
      }
      return buffer;
    };
  }
  const sceneTarget = target();
  const cellTarget = target();

  let shapes = null;
  const atlases = new Map();
  function atlas(w, h) {
    const key = `${w}x${h}`;
    if (!atlases.has(key)) {
      const ctx = new OffscreenCanvas(w * ATLAS_COLUMNS, h * ATLAS_ROWS).getContext('2d');
      setFont(ctx, w, h);
      GLYPHS.forEach((glyph, i) => {
        const x = i % ATLAS_COLUMNS * w;
        const y = Math.floor(i / ATLAS_COLUMNS) * h;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        drawGlyph(ctx, glyph, x, y, w, h);
        ctx.restore();
      });
      const id = texture();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      atlases.set(key, id);
    }
    return atlases.get(key);
  }

  function pass(entry, frame, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, w, h);
    gl.scissor(0, 0, w, h);
    gl.useProgram(entry.id);
  }
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const bind = (unit, id) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, id); };

  return {
    canvas,
    get lost() { return gl.isContextLost(); },
    // The bundled font may arrive after the first frame; measure it again then.
    resetGlyphs() {
      shapes = null;
      for (const id of atlases.values()) gl.deleteTexture(id);
      atlases.clear();
    },
    // Draws w x h device pixels at the canvas bottom-left. False while compiling.
    render({ scene, time, w, h, cellW, cellH, shift, palette }) {
      const film = program(scene, sceneShader(scene));
      const match = program('match', MATCH);
      const print = program('print', PRINT);
      if (!film || !match || !print) return false;
      if (w > canvas.width) canvas.width = w;
      if (h > canvas.height) canvas.height = h;
      const columns = Math.ceil(w / cellW);
      const rows = Math.ceil(h / cellH);
      const glyphs = atlas(cellW, cellH);
      const samples = sceneTarget(columns * 2, rows * 3);
      const cells = cellTarget(columns, rows);
      gl.enable(gl.SCISSOR_TEST);

      pass(film, samples.frame, columns * 2, rows * 3);
      gl.uniform2f(uniform(film, 'uRes'), columns * 2, rows * 3);
      gl.uniform1f(uniform(film, 'uAspect'), w / h);
      gl.uniform1f(uniform(film, 'uShift'), shift);
      gl.uniform1f(uniform(film, 'T'), time);
      draw();

      pass(match, cells.frame, columns, rows);
      if (!shapes) {
        shapes = measureGlyphs();
        gl.uniform3fv(uniform(match, 'uLeft'), shapes.left);
        gl.uniform3fv(uniform(match, 'uRight'), shapes.right);
      }
      bind(0, samples.texture);
      gl.uniform1i(uniform(match, 'uScene'), 0);
      draw();

      pass(print, null, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      bind(0, cells.texture);
      bind(1, glyphs);
      gl.uniform1i(uniform(print, 'uCells'), 0);
      gl.uniform1i(uniform(print, 'uAtlas'), 1);
      gl.uniform2i(uniform(print, 'uCell'), cellW, cellH);
      gl.uniform3fv(uniform(print, 'uLight'), palette.light);
      gl.uniform3fv(uniform(print, 'uDark'), palette.dark);
      gl.uniform3fv(uniform(print, 'uAccent'), palette.accent);
      draw();
      return true;
    },
  };
}
