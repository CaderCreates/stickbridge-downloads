// Draws the same moving glass edge as the StickBridge app (PrismRenderer in LaunchTheme.swift).
// Without WebGL 2 or JavaScript, the plain CSS outline in store.css stays in place.
(() => {
  'use strict';
  const REACH = 40, CYCLE = 6;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  if (matchMedia('(prefers-contrast: more)').matches) return;

  // The app's seven colors, blended by perceived color in 24 steps each.
  const hues = [0xff2d8e, 0xa63dff, 0x3a72ff, 0x12e6ff, 0x24ff92, 0xffd02e, 0xff7a36, 0xff2d8e];
  const mul = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  const P3_TO_SRGB = [[1.2249401, -0.2249404, 0], [-0.0420569, 1.0420571, 0], [-0.0196376, -0.0786361, 1.0982735]];
  const TO_LMS = [[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]];
  const TO_LAB = [[.2104542553, .793617785, -.0040720468], [1.9779984951, -2.428592205, .4505937099], [.0259040371, .7827717662, -.808675766]];
  const FROM_LAB = [[1, .3963377774, .2158037573], [1, -.1055613458, -.0638541728], [1, -.0894841775, -1.291485548]];
  const FROM_LMS = [[4.0767416621, -3.3077115913, .2309699292], [-1.2684380046, 2.6097574011, -.3413193965], [-.0041960863, -.7034186147, 1.7076147010]];
  const labs = hues.map(h => {
    const p3 = [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return mul(TO_LAB, mul(TO_LMS, mul(P3_TO_SRGB, p3)).map(Math.cbrt));
  });
  const palette = new Float32Array(168 * 3);
  for (let i = 0; i < 168; i++) {
    const a = labs[i / 24 | 0], b = labs[(i / 24 | 0) + 1], t = i % 24 / 24;
    palette.set(mul(FROM_LMS, mul(FROM_LAB, a.map((v, j) => v + (b[j] - v) * t)).map(v => v ** 3)), i * 3);
  }

  const VERTEX = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;
  const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size; uniform float scale, time, phase, radius, width, glow; uniform bool wide; uniform vec3 colors[168];
out vec4 result;
const float PI = 3.14159265;
float sat(float v){ return clamp(v, 0., 1.); }
float max3(vec3 v){ return max(v.r, max(v.g, v.b)); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sd(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float fall(float lo, float hi, float v){ return 1. - smoothstep(lo, hi, v); }
// Distance along the outline, 0..1, clockwise from the middle of the right side.
float along(vec2 p, vec2 b, float r){
  float x = b.x - r, y = b.y - r, k = r * PI / 2., total = 4.*(x+y) + 4.*k, s;
  float ox = abs(p.x) - x, oy = abs(p.y) - y;
  if (ox > 0. && oy > 0.) {
    vec2 c = vec2(p.x > 0. ? x : -x, p.y > 0. ? y : -y), d = p - c;
    if (p.x > 0. && p.y > 0.) s = y + atan(d.y, d.x)*r;
    else if (p.y > 0.) s = y + k + 2.*x + atan(-d.x, d.y)*r;
    else if (p.x < 0.) s = y + 2.*k + 2.*x + 2.*y + atan(-d.y, -d.x)*r;
    else s = y + 3.*k + 4.*x + 2.*y + atan(d.x, -d.y)*r;
  } else if (ox > oy) s = p.x > 0. ? (p.y >= 0. ? p.y : total + p.y) : y + 2.*k + 2.*x + (y - p.y);
  else s = p.y > 0. ? y + k + (x - p.x) : y + 3.*k + 2.*x + 2.*y + (p.x + x);
  return s / max(total, 1e-3);
}
vec3 pal(float t){ t = fract(t) * 168.; int i = int(t); return mix(colors[i % 168], colors[(i + 1) % 168], fract(t)); }
vec3 encode(vec3 v){ return mix(v * 12.92, 1.055 * pow(max(v, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, v)); }
void main(){
  vec2 at = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y), p = at / scale, c = size / 2., b = max(vec2(1), c - ${REACH}.);
  float r = min(radius, min(b.x, b.y)), w = width, aa = .7 / scale;
  float d = sd(p-c, b, r), s = along(p-c, b, r);
  vec3 hue = pal(s - phase);
  vec2 e = vec2(.5, 0);
  vec2 n2 = normalize(vec2(sd(p-c+e.xy,b,r) - sd(p-c-e.xy,b,r), sd(p-c+e.yx,b,r) - sd(p-c-e.yx,b,r)) + 1e-5);
  float k = sat(-d/w), tilt = cos(k*PI);
  vec3 N = normalize(vec3(n2*tilt*1.5, .75));
  float bend = tilt*.085;
  vec3 split = vec3(pal(s-phase+bend-.035).r, pal(s-phase+bend).g, pal(s-phase+bend+.035).b);
  float fres = pow(1. - N.z, 1.6);
  vec3 L1 = normalize(vec3(-.45, -.8, .55)), L2 = normalize(vec3(cos(time*.5), sin(time*.5), .6));
  float sp = pow(sat(dot(N, normalize(L1 + vec3(0,0,1)))), 42.)*.85 + pow(sat(dot(N, normalize(L2 + vec3(0,0,1)))), 60.)*.7;
  vec3 glass = split*(.07 + 1.25*fres) + hue*.30*exp(-pow(abs((k-.5)*3.2), 2.)) + sp*(.35 + .65*split);
  float inside = fall(-aa, aa, d), body = inside*fall(w-aa, w+aa, -d);
  float ds = max(sd(p-c-vec2(0, 3), b, r), 0.);
  vec3 spill = hue*glow*(.34*exp(-ds/5.) + .17*exp(-ds/15.) + .05*exp(-ds/34.))*(1. - inside)
    * smoothstep(0., 18., min(min(p.x, p.y), min(size.x - p.x, size.y - p.y)));
  float rest = inside*(1. - body), deep = exp(min(d + w, 0.)/5.);
  vec3 lines = inside*(fall(.2, .9, abs(d + .7))*(.16 + .3*split) + fall(.2, .8, abs(d + w))*(.06 + .22*split));
  vec3 light = lines + spill + rest*hue*.03*exp(min(d + w, 0.)/8.), col = glass*body + light;
  float a = sat(body + rest*.4*deep + (1. - body)*max3(light));
  float m = max3(col);
  if (m > .75) { float n = .75 + .25*(1. - exp(-(m - .75)/.4)); col = mix(col/m, vec3(1), sat((m - 1.)*.35))*n; }
  col += (hash(at + fract(time)) - .5)*.0018*sqrt(max(m, 0.));
  col = max(col, 0.) / max(a, 1e-4);
  if (wide) col = mat3(.8224621, .0331941, .0170827, .177538, .9668058, .0723974, 0, 0, .9105199) * col;
  result = vec4(encode(clamp(col, 0., 1.)) * a, a);
}`;

  function attach(host) {
    const canvas = document.createElement('canvas');
    canvas.className = 'edge';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('StickBridge edge: using the simple outline.'); return null; }
    gl.useProgram(program);
    const at = name => gl.getUniformLocation(program, name), button = host.classList.contains('prism-button');
    let wide = false;
    if ('drawingBufferColorSpace' in gl && matchMedia('(color-gamut: p3)').matches) {
      gl.drawingBufferColorSpace = 'display-p3'; wide = gl.drawingBufferColorSpace === 'display-p3';
    }
    gl.uniform3fv(at('colors'), palette);
    gl.uniform1i(at('wide'), wide ? 1 : 0);
    gl.uniform1f(at('radius'), button ? 9 : 14);
    gl.uniform1f(at('width'), button ? 2.5 : 3);
    gl.uniform1f(at('glow'), button ? .8 : 1);
    const size = at('size'), scale = at('scale'), time = at('time'), phase = at('phase');
    const edge = {
      host, visible: true, lost: false, stale: true,
      resize() {
        const box = host.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
        const w = box.width + REACH * 2, h = box.height + REACH * 2;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(size, w, h); gl.uniform1f(scale, canvas.height / h);
        edge.stale = true; // Draw once even when off screen, so it is never blank.
      },
      draw(now) {
        gl.uniform1f(time, now % (4 * Math.PI)); gl.uniform1f(phase, now / CYCLE % 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        edge.stale = false;
      }
    };
    canvas.addEventListener('webglcontextlost', () => { edge.lost = true; canvas.remove(); host.classList.remove('live'); });
    host.append(canvas); host.classList.add('live');
    edge.resize();
    return edge;
  }

  const edges = [...document.querySelectorAll('.prism')].map(attach).filter(Boolean);
  if (!edges.length) return;
  const find = host => edges.find(edge => edge.host === host);
  let waiting = 0;
  const frame = ms => {
    waiting = 0;
    const now = still.matches ? 0 : ms / 1000, shown = edges.filter(edge => edge.visible && !edge.lost);
    edges.forEach(edge => { if (!edge.lost && (edge.visible || edge.stale)) edge.draw(now); });
    if (!still.matches && shown.length) wake();
  };
  const wake = () => { waiting ||= requestAnimationFrame(frame); };
  const sizes = new ResizeObserver(list => { list.forEach(item => find(item.target).resize()); wake(); });
  const views = new IntersectionObserver(list => { list.forEach(item => { find(item.target).visible = item.isIntersecting; }); wake(); }, { rootMargin: '60px' });
  edges.forEach(edge => { sizes.observe(edge.host); views.observe(edge.host); });
  still.addEventListener('change', wake);
  wake();
})();
