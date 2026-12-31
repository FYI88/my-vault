// GLSL for the ASCII films. Each scene defines `vec2 scene(vec2 uv)` returning
// (light, accent), both 0..1: light 1 is bare paper, 0 is solid ink, and accent
// blends in the theme colour. uv.y spans -.5..0.5; T is seconds.
const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float T, uAspect, uShift;
out vec4 outColor;
const mat2 TURN = mat2(.8, .6, -.6, .8);

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0., a = .5;
  for (int i = 0; i < 5; i++) { sum += a * noise(p); p = TURN * p * 2.03; a *= .5; }
  return sum;
}
mat3 lookAt(vec3 from, vec3 to) {
  vec3 f = normalize(to - from), r = normalize(cross(vec3(0, 1, 0), f));
  return mat3(r, cross(f, r), f);
}
float stars(vec2 p, float size) {
  vec2 cell = floor(p * size), f = fract(p * size) - .5;
  float h = hash(cell);
  vec2 at = vec2(hash(cell + 7.1), hash(cell + 3.7)) * .6 - .3;
  return step(.86, h) * smoothstep(.20, .0, length(f - at)) * (.55 + .45 * sin(T * (1. + 3. * h) + h * 90.));
}
`;

const MAIN = `
void main() {
  vec2 uv = (gl_FragCoord.xy / uRes - .5) * vec2(uAspect, 1.);
  uv.x -= uShift;
  outColor = vec4(clamp(scene(uv), 0., 1.), 0., 1.);
}`;

// A low flight up a fjord between snowy ridges, toward a woodcut sun.
const summit = `
const vec3 SUN = normalize(vec3(.10, .17, 1.));
float river(float z) { return 1.7 * sin(z * .11) + .8 * sin(z * .053); }
float land(vec2 p, int octaves) {
  float sum = 0., a = .5, carry = 1.;
  vec2 q = p * .34;
  for (int i = 0; i < octaves; i++) {
    float n = 1. - abs(2. * noise(q) - 1.);
    n *= n;
    sum += a * n * carry;
    carry = clamp(n * 1.5, 0., 1.);
    q = TURN * q * 2.07;
    a *= .5;
  }
  float bank = smoothstep(.35, 3.9, abs(p.x - river(p.y)));
  return -.3 + bank * (.32 + sum * 4.1);
}
vec2 sky(vec3 d) {
  float light = .97 - .30 * smoothstep(.05, .75, d.y);
  vec2 p = d.xz / (d.y + .13);
  float cloud = smoothstep(.46, .80, fbm(p * .8 + vec2(T * .035, T * .02)));
  float under = fbm(p * 1.7 + vec2(T * .05, 0.) + 4.);
  light = mix(light, .52 + .5 * under, cloud * .8 * smoothstep(.0, .12, d.y));
  float near = dot(d, SUN);
  float disc = smoothstep(.9930, .9935, near);
  light = mix(light, .30 + .25 * smoothstep(.10, .24, d.y), disc * (1. - cloud * .55));
  return vec2(light, disc * (1. - cloud * .55) + .35 * smoothstep(.94, .99, near));
}
float rock(vec3 p, float t) {
  float e = .003 + .0013 * t;
  vec3 h;
  for (int i = 0; i < 3; i++) h[i] = land(p.xz + vec2(i == 1 ? e : 0., i == 2 ? e : 0.), 8);
  vec3 n = normalize(vec3(h.x - h.y, e, h.x - h.z));
  float lit = clamp(dot(n, normalize(vec3(.80, .42, -.30))), 0., 1.);
  float strata = .7 + .6 * noise(vec2((p.x + p.z) * 3., p.y * 24.));
  float light = (.10 + .62 * lit) * strata;
  float snow = smoothstep(.30, .85, p.y + .7 * noise(p.xz * 2.6) - .35) * smoothstep(.30, .56, n.y);
  light = mix(light, .22 + .95 * lit, snow);
  float trees = (1. - smoothstep(.18, .42, p.y)) * smoothstep(.4, .65, n.y);
  return mix(light, .04 + .30 * noise(p.xz * 40.), trees);
}
vec2 scene(vec2 uv) {
  float z = T * .62;
  vec3 o = vec3(river(z), .58 + .12 * sin(T * .21), z);
  vec3 to = vec3(river(z + 3.2), .74 + .06 * sin(T * .13), z + 3.2);
  float roll = .035 * sin(T * .19);
  uv = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * uv;
  vec3 d = lookAt(o, to) * normalize(vec3(uv, 1.05));

  float t = .06, lake = 0., fresnel = 0., glint = 0.;
  bool wet = false, hit = false;
  for (int i = 0; i < 135; i++) {
    vec3 p = o + d * t;
    if (!wet && p.y < 0.) {
      // Reached the water: ripple the normal and carry on along the reflection.
      wet = true;
      lake = -o.y / d.y;
      p = o + d * lake;
      float calm = 1. / (1. + lake * .45);
      vec2 q = p.xz * vec2(5., 11.);
      vec3 n = normalize(vec3((noise(q + T * .9) - .5) * .13 * calm, 1., (noise(q * 1.7 - T * 1.1) - .5) * .22 * calm));
      fresnel = pow(1. - max(dot(-d, n), 0.), 3.);
      glint = calm * smoothstep(.68, .84, noise(vec2(p.x * 7., p.z * 30.) + T * vec2(.3, 1.6)));
      d = reflect(d, n);
      d.y = abs(d.y);
      o = vec3(p.x, .004, p.z);
      t = .02;
      continue;
    }
    float gap = p.y - land(p.xz, 5);
    if (gap < .0016 * t) { hit = true; break; }
    t += gap * .46 + .0014 * t;
    if (t > (wet ? 18. : 34.) || (d.y > 0. && p.y > 4.4)) break;
  }
  vec2 color = sky(vec3(d.x, max(d.y, .015), d.z));
  if (hit) color = mix(vec2(rock(o + d * t, t), 0.), vec2(.95, 0.), 1. - exp(-t * t * .0026));
  if (wet) {
    color.x = mix(.12, color.x * .86, .30 + .70 * fresnel) + .34 * glint;
    color = mix(color, vec2(.95, 0.), 1. - exp(-lake * lake * .0025));
  }
  return color;
}`;

// Heavy swell under a low sun, with a working lighthouse.
const tide = `
const vec3 SUN = normalize(vec3(-.16, .20, 1.));
float swell(vec2 p, int waves) {
  float sum = 0., total = 0., a = 1., f = .46, speed = 1.05, turn = .4;
  for (int i = 0; i < waves; i++) {
    vec2 dir = vec2(sin(turn), cos(turn));
    float x = dot(dir, p) * f + T * speed;
    float wave = exp(sin(x) - 1.);
    p -= dir * wave * cos(x) * a * .42;
    sum += wave * a;
    total += a;
    a *= .80; f *= 1.21; speed *= 1.07; turn += 2.399;
  }
  return sum / total;
}
vec2 sky(vec3 d) {
  vec2 p = d.xz / (d.y + .16);
  float a = fbm(p * .75 + vec2(T * .05, T * .03));
  float b = fbm(p * 1.5 + a * 1.6 - vec2(T * .06, 0.));
  float cloud = smoothstep(.34, .72, b);
  float light = mix(.96, .30 + .62 * a, cloud * smoothstep(-.02, .16, d.y));
  float near = dot(d, SUN);
  float disc = smoothstep(.9915, .9920, near) * (1. - .7 * cloud);
  return vec2(mix(light, .30, disc), disc + .3 * smoothstep(.95, .99, near));
}
vec2 scene(vec2 uv) {
  const float DEEP = 2.3;
  vec3 o = vec3(T * .25, 1.55 + .20 * sin(T * .55), T * .7);
  float roll = .045 * sin(T * .43);
  vec2 s = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * uv;
  vec3 d = normalize(vec3(s.x, s.y + .015 * sin(T * .55), 1.05));
  vec2 color = sky(vec3(d.x, max(d.y, .005), d.z));

  // Lighthouse: tower, gallery, turning beam. Drawn at the horizon, so waves hide its foot.
  vec2 q = s - vec2(.40, .01);
  float phase = T * .8;
  float side = cos(phase);
  vec2 b = q - vec2(0., .235);
  float along = b.x * sign(side);
  float beam = smoothstep(0., .02, along) * abs(side) * exp(-pow(abs(b.y) / (.008 + along * .10), 2.)) * exp(-along * 1.2);
  float flare = exp(-length(b) * 26.) + pow(max(0., sin(phase)), 14.) * exp(-length(b) * 6.);
  color = mix(color, vec2(1., .55), clamp(beam * 1.1 + flare, 0., 1.));
  float width = .030 - q.y * .055;
  if (q.y < .205 && abs(q.x) < width) color = vec2((mod(q.y, .082) < .041 ? .10 : .62) + .30 * (q.x / width), 0.);
  if (abs(q.y - .210) < .007 && abs(q.x) < .031) color = vec2(.03, 0.);
  if (q.y > .217 && q.y < .250 && abs(q.x) < .015) color = vec2(abs(q.x) > .011 ? .05 : .55, 1.);
  if (q.y > .250 && abs(q.x) < .021 - (q.y - .250) * .7) color = vec2(.03, 0.);
  float cliff = .035 + .05 * noise(vec2(q.x * 16., 2.)) - q.x * q.x * 3.2;
  if (q.y < cliff && q.y > -.06) color = vec2(.05 + .30 * noise(q * vec2(60., 90.)), 0.);

  if (d.y < 0.) {
    float t = o.y / -d.y * .3, far = (o.y + DEEP) / -d.y;
    bool hit = false;
    for (int i = 0; i < 56; i++) {
      vec3 p = o + d * t;
      float gap = p.y - (swell(p.xz, 9) - 1.) * DEEP;
      if (gap < .003 * t) { hit = true; break; }
      t += gap * .75;
      if (t > min(far, 90.)) break;
    }
    if (hit || far < 90.) {
      t = min(t, far);
      vec3 p = o + d * t;
      float e = .012 + .004 * t;
      float h = swell(p.xz, 20);
      vec3 n = normalize(vec3(h - swell(p.xz + vec2(e, 0), 20), e / DEEP, h - swell(p.xz + vec2(0, e), 20)));
      n = normalize(mix(n, vec3(0, 1, 0), min(.85, t * .012)));
      vec3 r = reflect(d, n);
      r.y = abs(r.y);
      float fresnel = .04 + .96 * pow(1. - max(dot(-d, n), 0.), 4.);
      vec2 mirror = sky(r);
      // Faces turned toward us are dark glass; backs catch the sky.
      float body = .03 + .34 * smoothstep(.30, .80, h);
      float light = mix(body, mirror.x * .95, smoothstep(.02, .75, fresnel));
      light *= .62 + .55 * smoothstep(-.35, .35, n.z);
      float foam = smoothstep(.52, .70, h + .34 * (fbm(p.xz * 3.2 + T * .2) - .5)) * smoothstep(.30, .60, fbm(p.xz * 7. - T * .15));
      light = mix(light, 1., foam);
      float glitter = pow(max(dot(r, SUN), 0.), 90.);
      light = mix(light, .62, 1. - exp(-t * t * .0006));
      return vec2(mix(light, .42, clamp(glitter * 1.6, 0., 1.)), clamp(glitter * 2.2, 0., 1.));
    }
  }
  return color;
}`;

// A spiral galaxy turning in space, with parallax stars and the odd meteor.
const constellation = `
vec2 scene(vec2 uv) {
  float tilt = 1.02 + .16 * sin(T * .11);
  float spin = .5 + .22 * sin(T * .07);
  vec2 s = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * uv;
  vec3 o = vec3(0., 0., -3.3 + .2 * sin(T * .09)), d = normalize(vec3(s, 1.35));
  float c = cos(tilt), k = sin(tilt);
  o.yz = vec2(c * o.y - k * o.z, k * o.y + c * o.z);
  d.yz = vec2(c * d.y - k * d.z, k * d.y + c * d.z);

  float glow = 0., accent = 0.;
  // A few slices through the disc give the arms real thickness and parallax.
  for (int i = 0; i < 7; i++) {
    float level = (float(i) - 3.) * .022;
    float t = (level - o.y) / d.y;
    if (t < 0.) continue;
    vec2 p = (o + d * t).xz;
    float r = length(p);
    if (r > 1.9) continue;
    float a = atan(p.y, p.x);
    float turn = T * .16;
    vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
    float cloud = fbm(q * 7. + 3.);
    // Wind the arms with radius; clouds fray their edges.
    float wind = 2. * a - 7.5 * log(r + .12) - turn * 2. + (cloud - .5) * 2.6;
    float arm = .5 + .5 * cos(wind);
    float lane = smoothstep(.55, .95, .5 + .5 * cos(wind + 1.05)) * smoothstep(.12, .4, r);
    float knots = smoothstep(.66, .86, noise(q * 34. + float(i)));
    float disc = exp(-r * 1.15) * smoothstep(1.75, .9, r);
    float gas = disc * (.03 + 1.25 * pow(arm, 3.5)) * (.35 + 1.3 * smoothstep(.3, .7, fbm(q * 17.))) * (1. - .85 * lane);
    float thin = exp(-abs(level) * 16.);
    glow += (gas * .38 + knots * disc * arm * .7) * thin;
    accent += knots * arm * disc * .55 * thin;
  }
  float core = exp(-length(uv * vec2(1., 1.25)) * 13.);
  glow += core * 1.5;
  accent += core * .7;

  vec2 drift = vec2(T * .004, T * .0015);
  float field = stars(uv + drift, 13.) + .75 * stars(uv + drift * 2. + 5., 26.) + .5 * stars(uv + drift * 3. + 9., 48.);
  float mist = smoothstep(.45, .85, fbm(uv * 2.1 + drift * 5. + 11.)) * .20;
  float every = floor(T / 6.), age = fract(T / 6.) * 6.;
  vec2 from = vec2(hash(vec2(every, 1.)) * .9 - .2, .30 + .18 * hash(vec2(every, 2.)));
  vec2 dir = normalize(vec2(-1., -.42));
  vec2 m = uv - from - dir * age * .75;
  float tail = dot(m, -dir);
  float meteor = step(age, 1.4) * smoothstep(.007, .001, abs(m.x * dir.y - m.y * dir.x)) * smoothstep(.0, .01, tail) * smoothstep(.28, .0, tail);
  float ink = 1. - exp(-1.35 * (glow + field * .9 + mist + meteor));
  return vec2(1. - ink, accent * .9 + meteor * .8);
}`;

// A banded giant with shadowed rings and a passing moon.
const orbit = `
const vec3 LIGHT = normalize(vec3(-.55, .42, -.78));
float ball(vec3 o, vec3 d, vec3 c, float r) {
  vec3 p = o - c;
  float b = dot(p, d), h = b * b - dot(p, p) + r * r;
  return h < 0. ? -1. : -b - sqrt(h);
}
float grain(float r, float a) {
  float bands = .55 + .45 * sin(r * 41.) * sin(r * 97. + 1.);
  bands *= .72 + .28 * noise(vec2(r * 130., 3.));
  bands *= 1. - .92 * smoothstep(.035, .015, abs(r - 1.94));
  float rocks = .72 + .5 * noise(vec2(r * 70., a * 26. - T * 5. / r));
  return bands * rocks * smoothstep(1.34, 1.42, r) * smoothstep(2.42, 2.34, r);
}
vec2 scene(vec2 uv) {
  float swing = .30 * sin(T * .10);
  vec3 o = vec3(5.0 * sin(swing), .55 + .35 * sin(T * .13), -5.0 * cos(swing));
  vec3 d = lookAt(o, vec3(0.)) * normalize(vec3(uv, 1.42));
  vec3 up = normalize(vec3(.30, 1., -.22)), east = normalize(cross(up, vec3(0, 0, 1))), north = cross(east, up);

  float field = stars(uv + T * .003, 15.) + .8 * stars(uv + T * .005 + 4., 31.);
  float mist = smoothstep(.42, .85, fbm(uv * 1.9 + vec2(T * .02, 7.)));
  vec2 color = vec2(1. - .85 * field - .26 * mist, 0.);
  float depth = 1e3;

  float t = ball(o, d, vec3(0.), 1.);
  if (t > 0.) {
    vec3 p = o + d * t;
    float lat = dot(p, up), lon = atan(dot(p, north), dot(p, east));
    // Wrap-free longitude: noise is sampled on the turning sphere itself.
    float a = lon + T * (.16 + .05 * cos(lat * 9.));
    vec2 q = vec2(cos(a), sin(a)) * sqrt(max(0., 1. - lat * lat)) * 2.4;
    float churn = fbm(q * 1.7 + vec2(lat * 7., -lat * 5.));
    float band = sin(lat * 19. + churn * 4.2) * .5 + .5;
    float fine = fbm(vec2(lat * 34. + churn * 5., q.x * 1.3));
    vec2 eye = vec2(mod(a - 1.2 + 3.14159, 6.28318) - 3.14159, (lat + .30) * 2.1);
    float storm = smoothstep(.42, .20, length(eye));
    float swirl = .5 + .5 * sin(length(eye) * 46. - atan(eye.y, eye.x) * 2. - T * 1.5);
    float tone = mix(.42 + .50 * band, .35 + .5 * swirl, storm) * (.72 + .5 * fine);
    float lit = dot(p, LIGHT);
    float day = smoothstep(-.10, .75, lit);
    float s = dot(-p, up) / dot(LIGHT, up);
    if (s > 0.) { vec3 at = p + LIGHT * s; day *= 1. - .78 * grain(length(at), 0.); }
    float rim = pow(1. - max(dot(-d, p), 0.), 3.);
    color = vec2(.03 + tone * day * .88 + rim * .25 * day, storm * .95 * day + rim * .35 * day);
    depth = t;
  }

  float orbitAt = T * .28;
  vec3 moon = 2.95 * (cos(orbitAt) * east + sin(orbitAt) * north) + up * .12;
  float m = ball(o, d, moon, .19);
  if (m > 0. && m < depth) {
    vec3 n = (o + d * m - moon) / .19;
    float pits = fbm(n.xy * 5. + n.z * 3.);
    color = vec2(.04 + smoothstep(-.05, .8, dot(n, LIGHT)) * (.5 + .7 * pits), 0.);
    depth = m;
  }

  float ring = -dot(o, up) / dot(d, up);
  if (ring > 0. && ring < depth) {
    vec3 p = o + d * ring;
    float r = length(p);
    float amount = grain(r, atan(dot(p, north), dot(p, east)));
    float shade = ball(p, LIGHT, vec3(0.), 1.) > 0. ? .04 : .50;
    color = mix(color, vec2(shade, shade > .1 ? .38 : 0.), clamp(amount * 1.15, 0., .96));
  }
  return color;
}`;

// Gliding down an avenue of a very large city as the sun sets behind it.
const metropolis = `
const vec3 SUN = normalize(vec3(.05, .13, 1.));
float tall(vec2 c) {
  if (c.x == 0. || mod(c.y, 9.) == 4.) return 0.;
  float h = hash(c * 1.7 + 3.);
  float centre = exp(-abs(c.x) * .10) * (.42 + .58 * smoothstep(0., 5., abs(c.x)));
  return .3 + (.5 + 4.2 * h * h * h + 1.1 * h) * centre * (.6 + .6 * noise(c * .23));
}
vec2 sky(vec3 d) {
  float cloud = smoothstep(.42, .78, fbm(d.xz / (d.y + .2) * vec2(.55, 1.2) + T * .025));
  float light = .97 - .16 * smoothstep(.0, .6, d.y) - .36 * cloud * smoothstep(.02, .2, d.y);
  float near = dot(d, SUN);
  float disc = smoothstep(.9890, .9896, near);
  // The lower half of the disc is cut into bars.
  disc *= max(step(SUN.y, d.y), step(.35, fract((d.y - SUN.y) * 34. + T * .12)));
  return vec2(mix(light, .34, disc), disc + .3 * smoothstep(.92, .98, near));
}
vec2 scene(vec2 uv) {
  vec3 o = vec3(.5 + .16 * sin(T * .23), 2.35 + .55 * sin(T * .11), T * .95);
  float yaw = .10 * sin(T * .17), roll = .05 * sin(T * .23 + 1.);
  uv = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * uv;
  vec3 d = normalize(vec3(uv.x, uv.y - .10 - .05 * sin(T * .11), 1.05));
  d.xz = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw)) * d.xz;
  d += vec3(equal(d, vec3(0.))) * 1e-5;

  vec2 color = sky(vec3(d.x, max(d.y, .0), d.z));
  vec2 cell = floor(o.xz), dir = sign(d.xz), inv = abs(1. / d.xz);
  vec2 next = (dir * (cell - o.xz) + dir * .5 + .5) * inv;
  float ground = d.y < 0. ? -o.y / d.y : 1e3, hit = 1e3;
  vec3 n = vec3(0.);
  vec2 at = cell;
  for (int i = 0; i < 74; i++) {
    float h = tall(cell);
    if (h > 0.) {
      // Two stacked boxes per plot: a tower with a stepped crown.
      for (int k = 0; k < 2; k++) {
        float half_ = k == 0 ? .40 : .24;
        float top = k == 0 ? h : h * 1.22;
        vec3 c = vec3(cell.x + .5, top * .5, cell.y + .5), size = vec3(half_, top * .5, half_);
        vec3 m = 1. / d, a = m * (o - c), b = abs(m) * size, lo = -a - b, hi = -a + b;
        float tn = max(max(lo.x, lo.y), lo.z), tf = min(min(hi.x, hi.y), hi.z);
        if (tn < tf && tn > 0. && tn < hit) {
          hit = tn; at = cell;
          n = -sign(d) * step(lo.yzx, lo.xyz) * step(lo.zxy, lo.xyz);
        }
      }
      if (hit < 1e2) break;
    }
    if (min(next.x, next.y) > min(ground, 60.)) break;
    if (next.x < next.y) { next.x += inv.x; cell.x += dir.x; }
    else { next.y += inv.y; cell.y += dir.y; }
  }

  float t = min(hit, ground);
  if (t > 60.) return color;
  vec3 p = o + d * t;
  vec2 surface;
  if (ground < hit) {
    float lane = p.x - .5;
    float road = smoothstep(.44, .42, abs(lane));
    surface = vec2(mix(.62, .20 + .06 * noise(p.xz * 40.), road), 0.);
    if (abs(lane) < .012 && fract(p.z * 3.) < .5) surface.x = .9;
    for (int k = 0; k < 4; k++) {
      float go = k < 2 ? 1. : -1.;
      float x = go * (k % 2 == 0 ? .12 : .29);
      float z = p.z * 1.6 - go * T * (2.6 + .5 * float(k % 2));
      float car = step(.38, hash(vec2(floor(z), float(k))));
      float body = car * smoothstep(.075, .05, abs(lane - x)) * smoothstep(.26, .18, abs(fract(z) - .5));
      surface = mix(surface, vec2(go > 0. ? .35 : .98, go > 0. ? 1. : .1), body);
    }
  } else if (n.y > .5) {
    surface = vec2(.60 + .2 * noise(p.xz * 12.), 0.);
  } else {
    float side = abs(n.x) > .5 ? p.z : p.x;
    vec2 grid = vec2(side * 15., p.y * 17.), id = floor(grid), f = fract(grid);
    float seed = hash(at + 11.);
    float pane = step(.22, f.x) * step(f.x, .80) * step(.28, f.y) * step(f.y, seed > .5 ? .98 : .76);
    float flick = hash(id + at * 31. + floor(T * .18 + hash(id) * 9.));
    bool flank = abs(n.x) > .5;
    float wall = flank ? .07 + .10 * seed : .50 + .20 * seed;
    wall *= .55 + .55 * smoothstep(0., 2.6, p.y);
    float detail = exp(-t * .16);
    float glass = flank ? (flick > .70 ? .80 : .02) : (flick > .70 ? .16 : wall - .16);
    surface = vec2(mix(wall, glass, pane * detail), flank ? pane * step(.93, flick) * detail : 0.);
  }
  float haze = 1. - exp(-t * t * .0042);
  float warm = .22 * smoothstep(.85, .98, dot(d, SUN)) * haze;
  return vec2(mix(surface.x, .94, haze), mix(surface.y, warm, haze));
}`;

const sources = { summit, tide, constellation, orbit, metropolis };
export const ASCII_SCENES = Object.keys(sources);
export const sceneShader = (name) => COMMON + sources[name] + MAIN;
