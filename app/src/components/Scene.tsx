/* A turntable seen from above, on a table: the plinth with its platter and tonearm, the record on it,
   the album sleeve leaning against its left side, and the next album waiting flat on the right.

   Heights are measured from the record, which lies at 0: the plinth's top is at TOP, the table at TABLE.
   One key light casts real shadows, so every object stands on something.

   The record is built the way a real one is: a lathed disc with a raised rim, a physically based black vinyl
   whose grooves scatter light across themselves (anisotropic reflection, so the light falls in two opposite
   wedges and stays put while the record turns), groove and track-gap detail baked once on the GPU, a printed
   label drawn for each song, and a small studio of soft lights that takes the album's colour.

   Cost control: the canvas draws only while something is moving (frameloop="demand"; each part asks for the
   next frame itself while it still has somewhere to go), at most about 60 times a second whatever the display,
   as sharp as the display up to a pixel budget, a step less sharp each time frames run long, and only a few cover textures in memory. */
import * as THREE from 'three';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore, cn, type Track } from '../store';
import { albumName, cover, credits, endScratch, headline, livePos, prev, next, nextIndex, scratch, seconds, toggle, total } from '../player';
import { stageBox, stageHover } from '../bridge';

const TAU = Math.PI * 2;
const R = 1.42;                                   // record radius, in scene units
const RECORD: [number, number] = [0, -0.13];      // record centre: on the page's centre line, where the title is; this puts the plinth in the middle of its box
const SLEEVE = 2.7;                               // sleeve edge
const THICK = 0.09;                               // and how thick its card is
const SPIN = TAU / 1.8;                           // 33⅓ turns a minute, in radians a second
const FRAME = { w: 9.25, h: 4.18 };                 // the box the whole arrangement is composed in: the title has its own room under it
const TOP = -0.2;                                 // the plinth's top face
const PLINTH = { x: 0.27, y: 0.165, w: 4.1, h: 3.67, d: 0.42 };   // its middle, measured from the record's, and its size
const TABLE = TOP - PLINTH.d;                     // what everything stands on
const PIXELS = 3.0e6;                             // balanced GPU pixel budget: razor sharp without choking integrated GPUs on HiDPI displays
const STEPS = [1, 0.84, 0.7, 0.58];               // of that density, one step down each time this machine cannot hold 55 frames a second
const quality = { step: 0, refresh: 16.7 };       // how far down it has had to go, for the rest of the visit · the display's own frame time, ms

/** How many canvas pixels to a CSS pixel: as dense as the display up to 1.5, within the pixel budget, less the steps this machine has had to take. */
function density() {
  const full = Math.min(devicePixelRatio, 1.5, Math.sqrt(PIXELS / (innerWidth * innerHeight)));
  return Math.max(Math.min(1, devicePixelRatio), full * STEPS[quality.step]);
}
const damp = THREE.MathUtils.damp;
const lerp = THREE.MathUtils.lerp;
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let still = motionPreference.matches;
const IDLE = 2500;                                // ms without the pointer moving before the view drifts back to its own

const rig = { px: 0, py: 0 };                     // how far the pointer has pulled the view, -1…1
const FLY = 0.9;                                  // seconds the turntable takes between the main page's corner and the stage
const flight = { t: 1, way: 0 };                  // how far along that move it is, 0…1 · which way it is going: -1 to the stage, 1 back to the corner

/** Slow off the mark and long in the settling, the way a thing with weight is carried from one place and set down in another
    (the curve of cubic-bezier(0.62, 0.02, 0.18, 1), found by Newton's method). */
function glide(t: number) {
  const X1 = 0.62, Y1 = 0.02, X2 = 0.18, Y2 = 1;
  let u = t;
  for (let k = 0; k < 6; k++) {
    const x = 3 * (1 - u) * (1 - u) * u * X1 + 3 * (1 - u) * u * u * X2 + u * u * u - t;
    const slope = 3 * (1 - u) * (1 - u) * X1 + 6 * (1 - u) * u * (X2 - X1) + 3 * u * u * (1 - X2);
    if (Math.abs(slope) < 1e-5) break;
    u = Math.min(1, Math.max(0, u - x / slope));
  }
  return 3 * (1 - u) * (1 - u) * u * Y1 + 3 * (1 - u) * u * u * Y2 + u * u * u;
}
const deckNow = { changing: false, armClear: true, inner: 0.45 };   // the record is being changed · the arm is off the record · where this record's music ends, of its radius
const tmpColor = new THREE.Color();
const tmpVec = new THREE.Vector3();

/* ───────── VSync-aligned frame pacing (zero setTimeout 15.6ms Windows timer stutter) ───────── */
const pace = { last: 0, raf: 0 };
/** Keep 60–90Hz displays locked synchronously to every VSync, and step ultra-high-refresh displays (120–240Hz)
    cleanly on rAF VSync boundaries (never setTimeout) so frame pacing stays silky with zero micro-stutter. */
function wake(invalidate: () => void) {
  if (document.hidden || !useStore.getState().sceneOn) return;
  if (quality.refresh >= 10.5) {
    invalidate();
    return;
  }
  if (pace.raf) return;
  const gate = Math.max(0, 12 - quality.refresh);   // invalidate() renders on the *next* VSync (+refresh), so trigger one VSync earlier
  const tick = (now: number) => {
    pace.raf = 0;
    if (document.hidden || !useStore.getState().sceneOn) return;
    if (now - pace.last >= gate) invalidate();
    else pace.raf = requestAnimationFrame(tick);
  };
  pace.raf = requestAnimationFrame(tick);
}

/* ───────── album covers as textures (a few kept, the rest released) ───────── */
const loader = new THREE.TextureLoader();
const textures = new Map<string, { tex: THREE.Texture; users: number }>();
const KEEP = 12;

function release() {
  for (const [url, e] of textures) {
    if (textures.size <= KEEP) return;
    if (e.users === 0) { e.tex.dispose(); textures.delete(url); }
  }
}

function useCover(url: string) {
  const invalidate = useThree(s => s.invalidate);
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url) { setTex(null); return; }
    let alive = true;
    let held: { tex: THREE.Texture; users: number } | undefined;
    const hold = (e: { tex: THREE.Texture; users: number }) => { held = e; e.users += 1; setTex(e.tex); invalidate(); };
    const hit = textures.get(url);
    if (hit) hold(hit);
    else {
      loader.load(url, t => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        const e = textures.get(url) ?? { tex: t, users: 0 };
        textures.set(url, e);
        if (alive) hold(e);
        release();
      });
    }
    return () => { alive = false; if (held) held.users -= 1; };
  }, [url, invalidate]);
  return tex;
}

/* ───────── vinyl surface, baked on the GPU: once at the start, and again for each record while it is edge-on in the change ─────────
   mode 0: normal map (the grooves, the wide spirals between tracks, the lead-out and the locked groove it ends in, a slight warp)
   mode 1: roughness (smooth run-out and gaps, rougher where the music is; loud passages cut wider grooves)
   mode 2: the direction the grooves spread light in (outward from the centre) and how strongly */
const BAKE = /* glsl */ `
  uniform int uMode;
  uniform float uGap[6];
  uniform float uGaps;
  uniform float uInner;
  uniform float uSeed;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
  float band(float r, float c, float w) { return 1.0 - smoothstep(w * 0.5, w, abs(r - c)); }
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);
    vec2 dir = r > 0.001 ? p / r : vec2(1.0, 0.0);
    float music = smoothstep(uInner - 0.012, uInner, r) * (1.0 - smoothstep(0.94, 0.95, r));
    float gap = 0.0;
    for (int k = 0; k < 6; k++) gap += step(float(k) + 0.5, uGaps) * band(r, uGap[k], 0.0065);
    gap = clamp(gap, 0.0, 1.0);
    float groove = music * (1.0 - gap);
    float loud = noise(r * 54.0 + uSeed) * 0.55 + noise(r * 16.0 + 7.0 + uSeed * 0.37) * 0.45;
    // the glossy dead wax between the last groove and the label: a few crisp lead-out turns running into a locked inner groove
    float dead = smoothstep(0.392, 0.402, r) * (1.0 - smoothstep(uInner - 0.022, uInner - 0.006, r));
    float lock = band(r, 0.395, 0.004);
    float leadIn = band(r, 0.954, 0.009);
    if (uMode == 0) {
      float slope = sin(r * 1780.0) * 0.24 * groove * (0.48 + 0.52 * loud);
      slope += sin(r * 460.0) * 0.09 * gap * music;
      slope += sin(r * 340.0) * 0.08 * leadIn;
      slope += sin(r * 6.2832 / 0.0115 - a) * 0.115 * dead;
      slope += sin((r - 0.395) * 960.0) * 0.16 * lock;
      vec2 warp = 0.013 * vec2(sin(a * 2.0 + 0.7 + uSeed), cos(a * 3.0 - 1.1 + uSeed * 0.6)) * smoothstep(0.3, 1.0, r);
      gl_FragColor = vec4(normalize(vec3(-slope * dir + warp, 1.0)) * 0.5 + 0.5, 1.0);
    } else if (uMode == 1) {
      // High-contrast audiophile pressing: mirror-smooth track gaps & dead wax vs micro-textured modulated music bands
      float baseRough = mix(0.065, 0.26 + 0.21 * loud, groove) + (hash(floor(r * 580.0) + uSeed) - 0.5) * 0.055 * groove;
      float smoothGap = mix(baseRough, 0.075, gap * 0.85);
      gl_FragColor = vec4(0.0, smoothGap + 0.06 * lock, 0.0, 1.0);
    } else {
      gl_FragColor = vec4(dir * 0.5 + 0.5, mix(0.08, 1.0, max(groove, 0.62 * dead)), 1.0);
    }
  }
`;

/** How a record is cut: where the gaps between its tracks fall, where its music ends, and a number of its own for the rest.
    A minute of music is a band, more or less, so a long song's record is ringed more often than a short one's and is cut
    closer to its label; no two songs' are alike, and one song's is always the same. */
function cutOf(t: Track) {
  let h = 2166136261;
  for (let k = 0; k < t.id.length; k++) h = Math.imul(h ^ t.id.charCodeAt(k), 16777619);
  const dice = () => { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
  const secs = seconds(t.len) || 210;
  const inner = lerp(0.47, 0.415, Math.min(1, Math.max(0, (secs - 120) / 300)));
  const n = Math.min(6, Math.max(1, Math.round(secs / 60) - 1));
  const parts = Array.from({ length: n + 1 }, () => 0.6 + dice() * 0.8);
  const all = parts.reduce((x, y) => x + y, 0);
  const gaps: number[] = [];
  let at = 0.935;
  for (let k = 0; k < n; k++) { at -= (parts[k] / all) * (0.935 - inner); gaps.push(at); }
  return { gaps, inner, seed: dice() * 60 };
}

/** The three maps of the vinyl, and the means of cutting them again for another record. */
function vinylBaker(gl: THREE.WebGLRenderer) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uMode: { value: 0 }, uGap: { value: [0, 0, 0, 0, 0, 0] }, uGaps: { value: 0 }, uInner: { value: 0.42 }, uSeed: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: BAKE,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const targets = [2048, 1024, 1024].map(size => {
    const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    target.texture.anisotropy = 8;
    return target;
  });
  const cut = (t: Track) => {
    const c = cutOf(t);
    const u = material.uniforms;
    u.uGap.value = [0, 1, 2, 3, 4, 5].map(k => c.gaps[k] ?? 0);
    u.uGaps.value = c.gaps.length;
    u.uInner.value = c.inner;
    u.uSeed.value = c.seed;
    const before = gl.getRenderTarget();
    targets.forEach((target, mode) => {
      u.uMode.value = mode;
      gl.setRenderTarget(target);
      gl.render(scene, camera);
    });
    gl.setRenderTarget(before);
    deckNow.inner = c.inner;                               // the arm stops where this record's music does
  };
  const dispose = () => { targets.forEach(t => t.dispose()); material.dispose(); quad.geometry.dispose(); };
  return { normal: targets[0].texture, rough: targets[1].texture, aniso: targets[2].texture, cut, dispose };
}

/** The disc's cross-section, turned on a lathe: flat where the music is, a raised bead at the rim, a rounded edge. */
function recordGeometry() {
  // from the middle of the underside, out to the rim and back over the top: drawn in this order the surface faces outward,
  // which is what shading and shadows expect (drawn the other way the disc shadowed itself in a pattern of dots)
  const profile = [
    [0, -0.02], [0.37, -0.02], [0.385, -0.016], [0.955, -0.016], [0.975, -0.024], [0.992, -0.021], [1, -0.009],
    [1, 0.009], [0.992, 0.021], [0.975, 0.024], [0.955, 0.016], [0.385, 0.016], [0.37, 0.02], [0, 0.02],
  ].map(([r, h]) => new THREE.Vector2(r * R, h));
  const g = new THREE.LatheGeometry(profile, 160);
  g.rotateX(Math.PI / 2);                                  // the lathe's axis now points at the viewer
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let k = 0; k < pos.count; k++) uv.setXY(k, (pos.getX(k) / R) * 0.5 + 0.5, (pos.getY(k) / R) * 0.5 + 0.5);   // top-down, so the baked rings line up
  return g;
}

/** A shape turned on a lathe about the axis that points at the viewer, from points of [radius, height] going out along the
    underside, up the side and in over the top. Each corner is cut by a hair, so it catches the light as a line and the flat
    faces on either side of it stay flat. */
function turned(points: [number, number][], segments = 96) {
  const out: THREE.Vector2[] = [];
  points.forEach(([r, h], k) => {
    const prev = points[k - 1], next = points[k + 1];
    if (!prev || !next) { out.push(new THREE.Vector2(r, h)); return; }
    for (const [or, oh] of [prev, next]) {
      const len = Math.hypot(or - r, oh - h), cut = Math.min(0.0035, len * 0.3);
      out.push(new THREE.Vector2(r + ((or - r) / len) * cut, h + ((oh - h) / len) * cut));
    }
  });
  const g = new THREE.LatheGeometry(out, segments);
  g.rotateX(Math.PI / 2);
  return g;
}

/** A slab with rounded corners and a bevelled rim, its top face at height 0. Its flat faces are one group of triangles and its rim another, so each can have its own finish. */
function slabGeometry(w: number, h: number, d: number, corner: number, bevel = 0.03) {
  const x = -w / 2, y = -h / 2;
  const p = new THREE.Shape();
  p.moveTo(x + corner, y);
  p.lineTo(x + w - corner, y);
  p.quadraticCurveTo(x + w, y, x + w, y + corner);
  p.lineTo(x + w, y + h - corner);
  p.quadraticCurveTo(x + w, y + h, x + w - corner, y + h);
  p.lineTo(x + corner, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - corner);
  p.lineTo(x, y + corner);
  p.quadraticCurveTo(x, y, x + corner, y);
  const g = new THREE.ExtrudeGeometry(p, { depth: d - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 16 });
  g.translate(0, 0, -d + bevel);
  return g;
}

/* ───────── the printed label: the cover in the middle, the title and the artist set around it ───────── */
const labels = new Set<THREE.Texture>();

function arcText(g: CanvasRenderingContext2D, text: string, radius: number, bottom: boolean, size: number, font: (px: number) => string, sweep: number, spaced = 0.05) {
  const chars = [...text];
  let widths: number[] = [];
  let sum = 0;
  for (let pass = 0; pass < 2; pass++) {
    g.font = font(size);
    widths = chars.map(ch => g.measureText(ch).width + size * spaced);
    sum = widths.reduce((a, b) => a + b, 0);
    if (sum <= radius * sweep) break;
    if (pass) { chars.length = Math.max(1, Math.floor((chars.length * radius * sweep) / sum) - 1); chars.push('…'); widths = chars.map(ch => g.measureText(ch).width + size * spaced); sum = widths.reduce((a, b) => a + b, 0); break; }
    size = Math.max(size * 0.62, (size * radius * sweep) / sum);   // long titles are set smaller so they fit their arc; past a point they are cut instead
  }
  const way = bottom ? -1 : 1;                             // along the top the text runs clockwise, along the bottom the other way
  let at = (bottom ? Math.PI / 2 : -Math.PI / 2) - (way * sum) / radius / 2;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  chars.forEach((ch, k) => {
    const mid = at + (way * widths[k]) / radius / 2;
    g.save();
    g.translate(512 + Math.cos(mid) * radius, 512 + Math.sin(mid) * radius);
    g.rotate(mid + (way * Math.PI) / 2);
    g.fillText(ch, 0, 0);
    g.restore();
    at += (way * widths[k]) / radius;
  });
}

/** Printed the way a record's label is. From the middle outward: the spindle hole, the cover, a ring of small print (the album;
    the speed and the playing time), the step the press leaves in every label, and in the wide band outside it the title over the
    top and, under it, whose record this is, large enough to read from where the listener sits. */
async function drawLabel(t: Track, accent: string, glow: string) {
  const title = headline(t), { by, composer } = credits(t);
  const serif = (px: number) => `720 ${px}px Fraunces, "Noto Serif KR", "Noto Serif JP", serif`;   // the page's display face, at the weight the page sets it (index.css)
  const sans = (px: number) => `600 ${px}px "Pretendard JP Variable", "Malgun Gothic", sans-serif`;
  const fine = (px: number) => `600 ${px}px "IBM Plex Mono", "Pretendard JP Variable", "Malgun Gothic", monospace`;
  const above = (composer || albumName(t)).toUpperCase(), below = `33⅓ RPM  ·  ${t.len}`;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  const loaded = new Promise<boolean>(done => { image.onload = () => done(true); image.onerror = () => done(false); });
  image.src = cover(t, '1e02');
  const [hasCover] = await Promise.all([
    loaded,
    document.fonts.load(serif(80), title).catch(() => null), document.fonts.load(sans(60), by).catch(() => null), document.fonts.load(fine(26), above + below).catch(() => null),
  ]);

  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  const ring = (radius: number, width: number, style: string) => { g.strokeStyle = style; g.lineWidth = width; g.beginPath(); g.arc(512, 512, radius, 0, TAU); g.stroke(); };
  const paper = '#' + tmpColor.set(glow).multiplyScalar(0.3).getHexString();   // dark paper, so the title printed in the album's light colour stands out
  g.fillStyle = paper;
  g.beginPath(); g.arc(512, 512, 512, 0, TAU); g.fill();
  const sheen = g.createRadialGradient(380, 330, 40, 512, 512, 560);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = sheen;
  g.beginPath(); g.arc(512, 512, 512, 0, TAU); g.fill();

  if (hasCover) {
    g.save();
    g.beginPath(); g.arc(512, 512, 260, 0, TAU); g.clip();
    g.drawImage(image, 252, 252, 520, 520);
    g.restore();
  }
  // Subtle cotton-stock letterpress paper grain across the outer label band
  g.save();
  g.globalAlpha = 0.06;
  for (let k = 0; k < 1400; k++) {
    const ang = Math.random() * TAU;
    const rad = 264 + Math.random() * 244;
    g.fillStyle = k % 2 ? '#ffffff' : '#000000';
    g.fillRect(512 + Math.cos(ang) * rad, 512 + Math.sin(ang) * rad, 2, 2);
  }
  g.restore();

  // Inner metallic foil border around album medallion
  ring(263, 4.5, accent);
  ring(272, 1.4, 'rgba(255,255,255,0.22)');
  // Classic audiophile "deep-groove" pressing indentation step
  ring(342, 4.5, 'rgba(0,0,0,0.52)');
  ring(347, 2.2, 'rgba(255,255,255,0.24)');
  // Outer double hairline & precision micro-compass rim ticks (60 ticks)
  ring(487, 1.4, 'rgba(255,255,255,0.16)');
  ring(497, 3, accent);
  g.save();
  g.strokeStyle = accent;
  g.globalAlpha = 0.42;
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * TAU;
    const r0 = k % 5 === 0 ? 479 : 483;
    g.lineWidth = k % 5 === 0 ? 2 : 1;
    g.beginPath();
    g.moveTo(512 + Math.cos(a) * r0, 512 + Math.sin(a) * r0);
    g.lineTo(512 + Math.cos(a) * 490, 512 + Math.sin(a) * 490);
    g.stroke();
  }
  g.restore();

  // Authentic audiophile horizontal badges flanking the cover at 9 o'clock (SIDE A) and 3 o'clock (STEREO)
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = accent;
  g.fillStyle = accent;
  g.globalAlpha = 0.8;
  g.lineWidth = 2;
  g.strokeRect(58, 491, 96, 42);
  g.font = fine(21);
  g.fillText('SIDE A', 106, 512);
  g.strokeRect(870, 491, 96, 42);
  g.fillText('STEREO', 918, 512);
  g.globalAlpha = 0.48;
  g.font = fine(16);
  g.fillText('180G LP', 106, 550);
  g.fillText('HI-FI', 918, 550);
  g.restore();

  // the spindle hole, its rim worn pale by a few hundred records' worth of being put on
  const hole = g.createRadialGradient(512, 512, 34, 512, 512, 56);
  hole.addColorStop(0, 'rgba(0,0,0,0.82)');
  hole.addColorStop(0.45, 'rgba(0,0,0,0.34)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hole;
  g.beginPath(); g.arc(512, 512, 56, 0, TAU); g.fill();
  ring(38, 2.2, 'rgba(255,255,255,0.36)');

  g.fillStyle = accent;
  arcText(g, title, 418, false, 82, serif, 2.15);
  g.globalAlpha = 0.94;
  arcText(g, by, 422, true, 60, sans, 2.0);
  g.globalAlpha = 0.74;
  arcText(g, above, 305, false, 25, fine, 2.45, 0.14);
  arcText(g, below, 307, true, 25, fine, 2.05, 0.14);
  g.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function useLabel(t: Track) {
  const invalidate = useThree(s => s.invalidate);
  const accent = useStore(s => s.accent);
  const glow = useStore(s => s.glow);
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let alive = true;
    // the colours for a new song arrive a moment after the song does: wait for both to settle
    const wait = setTimeout(() => {
      drawLabel(t, accent, glow).then(made => {
        if (!alive) { made.dispose(); return; }
        labels.add(made);
        setTex(made);
        invalidate();
      });
    }, 140);
    return () => { alive = false; clearTimeout(wait); };
  }, [t, accent, glow, invalidate]);
  return tex;
}

/* ───────── the plinth, the platter the record lies on, and the buttons at its corner ───────── */
/** American Walnut wood grain diffuse texture (satin lacquer Tokyo Jazz Kissa plinth). */
function walnutTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const base = g.createLinearGradient(0, 0, 512, 0);
  base.addColorStop(0, '#3e2414');
  base.addColorStop(0.35, '#4f2f1a');
  base.addColorStop(0.7, '#382012');
  base.addColorStop(1, '#472a18');
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const wave = Math.sin(y * 0.045) * 14 + Math.sin(y * 0.13 + 1.2) * 5;
    const tone = 0.5 + 0.5 * Math.sin((y + wave) * 0.22);
    g.fillStyle = tone > 0.55
      ? `rgba(118, 72, 40, ${(tone - 0.5) * 0.42})`
      : `rgba(22, 11, 5, ${(0.55 - tone) * 0.52})`;
    g.fillRect(0, y, 512, 1.5);
  }
  for (let k = 0; k < 2400; k++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 18 + Math.random() * 90;
    const dark = Math.random() < 0.65;
    g.fillStyle = dark ? `rgba(18, 9, 4, ${0.14 + Math.random() * 0.24})` : `rgba(156, 102, 56, ${0.08 + Math.random() * 0.14})`;
    g.fillRect(x, y, w, 1);
    g.fillRect(x - 512, y, w, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.38, 0.38);
  tex.anisotropy = 8;
  return tex;
}

/** Soft circular warm listening-bar tabletop surface that feathers into the room edges. */
function tablePoolTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(256, 256, 20, 256, 256, 252);
  grad.addColorStop(0, 'rgba(68, 46, 30, 0.72)');
  grad.addColorStop(0.5, 'rgba(34, 24, 17, 0.46)');
  grad.addColorStop(0.82, 'rgba(18, 13, 10, 0.16)');
  grad.addColorStop(1, 'rgba(12, 9, 7, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  g.globalCompositeOperation = 'source-atop';
  for (let k = 0; k < 1200; k++) {
    const x = Math.random() * 512, y = Math.random() * 512, w = 30 + Math.random() * 140;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255, 224, 180, 0.045)' : 'rgba(0, 0, 0, 0.09)';
    g.fillRect(x, y, w, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Soft glowing circular dust mote sprite for Cinema Aura 3D atmosphere. */
function dustSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 250, 240, 0.95)');
  grad.addColorStop(0.35, 'rgba(255, 242, 220, 0.45)');
  grad.addColorStop(1, 'rgba(255, 242, 220, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Translucent etched dead-wax run-out matrix engraving & hairline spiral catchlight for the spinning 180g LP. */
let deadWaxTex: THREE.Texture | null = null;
function deadWaxTexture() {
  if (deadWaxTex) return deadWaxTex;
  const N = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const cx = N / 2, cy = N / 2;
  // Crisp hairline locked groove + lead-out spiral sheen
  g.strokeStyle = 'rgba(255, 248, 232, 0.24)';
  g.lineWidth = 1.4;
  g.beginPath(); g.arc(cx, cy, 434, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255, 248, 232, 0.14)';
  g.lineWidth = 1.1;
  g.beginPath();
  for (let s = 0; s <= 360; s++) {
    const t = s / 360;
    const a = t * TAU * 2.5;
    const r = 492 - t * 56;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (s === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  // Hand-etched audiophile matrix codes around the dead-wax mirror ring
  const stamp = (text: string, startA: number) => {
    g.save();
    g.font = 'italic 500 19px "IBM Plex Mono", monospace';
    g.fillStyle = 'rgba(245, 240, 228, 0.28)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let a = startA;
    for (const ch of text) {
      g.save();
      g.translate(cx + Math.cos(a) * 462, cy + Math.sin(a) * 462);
      g.rotate(a + Math.PI / 2);
      g.fillText(ch, 0, 0);
      g.restore();
      a += 0.032;
    }
    g.restore();
  };
  stamp('HG-001-A  180G  MASTERDISK', -0.9);
  stamp('33⅓ RPM  STEREO  PRESSING', 2.25);

  deadWaxTex = new THREE.CanvasTexture(c);
  deadWaxTex.colorSpace = THREE.SRGBColorSpace;
  deadWaxTex.anisotropy = 8;
  return deadWaxTex;
}

/** Brushed metal, as a map of roughness: fine streaks running the length of the plate. */
function brushed() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(0 120 0)';                            // roughness is read from the green channel
  g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 3000; k++) {
    g.fillStyle = `rgb(0 ${Math.round(60 + Math.random() * 130)} 0 / ${0.2 + Math.random() * 0.4})`;
    // each stroke is drawn again a tile to the left: the plinth is wider than one tile, and strokes cut off at the tile's edge
    // showed as a line down the metal once the picture was sharp enough to see it
    const x = Math.random() * 512, y = Math.floor(Math.random() * 512), w = 100 + Math.random() * 400, h = Math.random() < 0.8 ? 1 : 2;
    g.fillRect(x, y, w, h);
    g.fillRect(x - 512, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.45, 1.5);
  tex.anisotropy = 8;
  return tex;
}

const START: [number, number] = [-1.36, -1.33];              // the start button, measured from the record's middle

const PLATE = 0.095;                              // the metal plate on top of the plinth, over a body set back under it

// A single transparent silkscreen layer. Coordinates match the deck in scene units.
function deckPrint(light: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = Math.round(canvas.width * PLINTH.h / PLINTH.w);
  const g = canvas.getContext('2d')!;
  const px = canvas.width / PLINTH.w;
  g.scale(px, px);
  g.translate(PLINTH.w/2-PLINTH.x, PLINTH.h/2+PLINTH.y);
  g.fillStyle = g.strokeStyle = light ? '#2d2924' : '#e2d6c0';
  g.textAlign = 'center';
  const mark = (x:number,y:number,size:number,text:string) => {
    g.font = '600 '+size+'px Arial, sans-serif';
    g.fillText(text,x,-y);
  };
  g.globalAlpha=.86;
  mark(1.8,-1.27,.098,'H A N G O K');
  mark(1.8,-1.36,.046,'S T E R E O    /    3 3  ⅓');
  g.fillRect(1.48,1.40,.64,.005);
  mark(-1.36,-1.11,.048,'START   /   STOP');
  // Graduated anti-skate scale around the tonearm bearing.
  for (let i=0;i<=30;i++) {
    const angle = -Math.PI*.9 + i/30 * Math.PI*1.44;
    const x=Math.cos(angle),y=Math.sin(angle),r=i%5===0?.374:.347;
    g.lineWidth=i%5===0?.009:.005;
    g.beginPath();
    g.moveTo(PIVOT[0]+x*.313,-PIVOT[1]+y*.313);
    g.lineTo(PIVOT[0]+x*r,-PIVOT[1]+y*r);
    g.stroke();
  }
  for (const [y,d] of [[.94,-1],[.71,1]]) {
    const x = -1.602;
    g.beginPath();
    g.moveTo(x+.037*d,y); g.lineTo(x-.022*d,y-.035); g.lineTo(x-.022*d,y+.035);
    g.closePath(); g.fill(); g.fillRect(x+.037*d,y-.035,.009*d,.07);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

function Plinth() {
  const look = useStore(s => s.look);
  const invalidate = useThree(s => s.invalidate);
  const mats = useMemo(() => {
    const brushTex = brushed();
    const walTex = walnutTexture();
    return {
      brushTex,
      walTex,
      // 01 JAZZ KISSA: Figured American Walnut Satin Lacquer + Champagne Satin Brass
      kissaPlate: new THREE.MeshPhysicalMaterial({ color: '#c4ac98', map: walTex, metalness: 0.05, roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.46 }),
      graphite: new THREE.MeshStandardMaterial({ color: '#2b2a2c', metalness: 0.68, roughness: .96, roughnessMap:brushTex, envMapIntensity:.4 }),
      kissaCut: new THREE.MeshStandardMaterial({ color: '#c1a479', metalness: 0.85, roughness: 0.38, envMapIntensity: .88 }),
      kissaBody: new THREE.MeshStandardMaterial({ color: '#1b110a', metalness: 0.12, roughness: 0.65 }),
      kissaPlatter: new THREE.MeshStandardMaterial({ color: '#afa598', metalness: 0.9, roughness: 0.3, envMapIntensity: .85 }),
      kissaButton: new THREE.MeshStandardMaterial({ color: '#b6ac9d', metalness: 0.89, roughness: 0.4 }),

      // 02 SWISS GALLERY (Dieter Rams Braun SK 4): Satin Brushed Silver Aluminum + Warm Light Oak + Matte Charcoal
      swissPlate: new THREE.MeshPhysicalMaterial({ color: '#e6e3dc', metalness: 0.56, roughness: 0.58, roughnessMap: brushTex, clearcoat: 0.14, clearcoatRoughness: 0.4, envMapIntensity: 0.85 }),
      swissCut: new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.92, roughness: 0.2, envMapIntensity: 1.1 }),
      swissBody: new THREE.MeshStandardMaterial({ color: '#c7b293', metalness: 0.02, roughness: 0.68 }),
      swissPlatter: new THREE.MeshStandardMaterial({ color: '#262523', metalness: 0.55, roughness: 0.45 }),
      swissButton: new THREE.MeshStandardMaterial({ color: '#33312e', metalness: 0.45, roughness: 0.42 }),

      // 03 CINEMA AURA: Stealth Obsidian Titanium + Smoked Gunmetal + Luminous Platter Underglow
      cinemaPlate: new THREE.MeshPhysicalMaterial({ color: '#181b24', metalness: 0.88, roughness: 0.82, roughnessMap: brushTex, clearcoat: 0.32, clearcoatRoughness: 0.35, envMapIntensity: 0.85 }),
      cinemaCut: new THREE.MeshStandardMaterial({ color: '#7884a0', metalness: 1, roughness: 0.24, envMapIntensity: 1.2 }),
      cinemaBody: new THREE.MeshStandardMaterial({ color: '#090b10', metalness: 0.45, roughness: 0.65 }),
      cinemaPlatter: new THREE.MeshStandardMaterial({ color: '#2b303f', metalness: 0.95, roughness: 0.3 }),
      cinemaButton: new THREE.MeshStandardMaterial({ color: '#586078', metalness: 0.95, roughness: 0.3 }),

      chrome: new THREE.MeshStandardMaterial({ color: '#ece9e2', metalness: 1, roughness: 0.12 }),
      dark: new THREE.MeshStandardMaterial({ color: '#0e0d0c', metalness: 0.6, roughness: 0.5 }),
      strobeDot: new THREE.MeshStandardMaterial({ color: '#f7dfaa', metalness: 1, roughness: 0.16 }),
    };
  }, []);
  useEffect(() => () => {
    mats.brushTex.dispose();
    mats.walTex.dispose();
    for (const mat of Object.values(mats)) if (mat instanceof THREE.Material) mat.dispose();
  }, [mats]);
  useEffect(() => { invalidate(); }, [look, invalidate]);

  const plate = look === 'kissa' ? mats.kissaPlate : look === 'swiss' ? mats.swissPlate : mats.cinemaPlate;
  const cut = look === 'kissa' ? mats.kissaCut : look === 'swiss' ? mats.swissCut : mats.cinemaCut;
  const body = look === 'kissa' ? mats.kissaBody : look === 'swiss' ? mats.swissBody : mats.cinemaBody;
  const platterMat = look === 'kissa' ? mats.kissaPlatter : look === 'swiss' ? mats.swissPlatter : mats.cinemaPlatter;
  const btnMat = look === 'kissa' ? mats.kissaButton : look === 'swiss' ? mats.swissButton : mats.cinemaButton;

  const lettering = useMemo(() => deckPrint(look === 'swiss'), [look]);
  useEffect(() => () => lettering.dispose(), [lettering]);
  const tall = -0.027 - TOP;                               // the platter stops just under the record
  const shapes = useMemo(() => ({
    top: slabGeometry(PLINTH.w, PLINTH.h, PLATE, 0.125, 0.016),
    inlay: slabGeometry(PLINTH.w - .24, PLINTH.h - .24, .012, .045, .005),
    recess: slabGeometry(PLINTH.w - .19, PLINTH.h - .19, .009, .058, .003),
    under: slabGeometry(PLINTH.w - 0.1, PLINTH.h - 0.1, PLINTH.d - PLATE, 0.16, 0.02),
    // the platter, machined in two steps: a wider foot, and the rim the record lies within
    platter: turned([[R * 1.06, 0], [R * 1.06, tall * 0.44], [R * 1.05, tall * 0.5], [R * 1.04, tall * 0.5], [R * 1.04, tall - 0.014], [R * 1.028, tall], [0, tall]], 128),
    // the start button: its face dished for the fingertip
    button: turned([[0.128, 0], [0.128, 0.036], [0.119, 0.047], [0.106, 0.047], [0.082, 0.04], [0.04, 0.0335], [0, 0.0325]], 48),
  }), [tall]);
  const strobeGeo = useMemo(() => new THREE.SphereGeometry(0.009, 5, 4), []);
  useEffect(() => () => strobeGeo.dispose(), [strobeGeo]);
  const ring = useRef<THREE.MeshBasicMaterial>(null!);
  const speed = useRef<THREE.MeshBasicMaterial>(null!);
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const strobeMesh = useRef<THREE.InstancedMesh>(null);
  const up = Math.PI / 2;
  const point = (on: boolean) => { document.body.style.cursor = on ? 'pointer' : ''; };

  useLayoutEffect(() => {
    const inst = strobeMesh.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    for (let idx = 0; idx < 156; idx++) {
      const a = (idx / 156) * TAU;
      dummy.position.set(Math.cos(a) * R * 1.054, Math.sin(a) * R * 1.054, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }, [look]);

  useFrame((s, dt) => {                                    // the ring round the start button burns in the album's colour while a song is on; the lamp of the speed it turns at, always
    const st = useStore.getState();
    const d = Math.min(dt, 0.05);
    const k = 1 - Math.exp(-8 * d);
    const activeCol = st.look === 'cinema' ? st.accent : '#b32610';
    const idleCol = st.look === 'swiss' ? '#b8b2a7' : '#2b2622';
    ring.current.color.lerp(tmpColor.set(st.intent ? activeCol : idleCol), k);
    speed.current.color.lerp(tmpColor.set(activeCol).multiplyScalar(st.intent ? 0.95 : 0.58), k);
    if (halo.current) {
      halo.current.color.lerp(tmpColor.set(st.accent), k);
      halo.current.opacity = damp(halo.current.opacity, st.intent ? 0.62 : 0.28, 5, d);
    }
    if (strobeMesh.current && st.intent && !still) {
      strobeMesh.current.rotation.z -= SPIN * d;
    }
    tmpColor.set(st.intent ? activeCol : idleCol);
    if (Math.abs(ring.current.color.r - tmpColor.r) + Math.abs(ring.current.color.g - tmpColor.g) + Math.abs(ring.current.color.b - tmpColor.b) > 0.01) wake(s.invalidate);
  });

  return (
    <>
      <mesh geometry={shapes.top} material={look === 'kissa' ? plate : [plate,cut]} position={[PLINTH.x, PLINTH.y, TOP]} />
      {look === 'kissa' && <>
        <mesh geometry={shapes.recess} material={mats.dark} position={[PLINTH.x, PLINTH.y, TOP+.006]} />
        <mesh geometry={shapes.inlay} material={[mats.graphite,cut]} position={[PLINTH.x, PLINTH.y, TOP+.015]} />
      </>}
      <mesh position={[PLINTH.x, PLINTH.y, TOP+.017]} renderOrder={1}>
        <planeGeometry args={[PLINTH.w, PLINTH.h]} />
        <meshBasicMaterial map={lettering} transparent depthWrite={false} toneMapped={false}/>
      </mesh>
      <mesh geometry={shapes.under} material={body} position={[PLINTH.x, PLINTH.y, TOP - PLATE]} />
      <mesh geometry={shapes.platter} material={platterMat} position-z={TOP} />
      {/* 01 KISSA: Machined brass strobe dots around the platter bevel (single InstancedMesh draw call) */}
      {look === 'kissa' && (
        <instancedMesh ref={strobeMesh} args={[strobeGeo, mats.strobeDot, 156]} position-z={TOP + tall * 0.53} castShadow={false} receiveShadow={false} />
      )}
      {/* 03 CINEMA: Luminous album-color underglow ring halo around the platter foot */}
      {look === 'cinema' && (
        <mesh position-z={TOP + 0.006}>
          <ringGeometry args={[R * 1.05, R * 1.15, 96]} />
          <meshBasicMaterial ref={halo} color="#f0c648" transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {/* Matte anti-static rubber slipmat micro-lip peeking cleanly around the machined platter */}
      <mesh rotation-x={up} position-z={TOP + tall - 0.008} material={mats.dark}><cylinderGeometry args={[R * 1.012, R * 1.016, 0.012, 96]} /></mesh>
      {/* Precision audiophile stepped spindle stabilizer collar + tapered polished steel center pin */}
      <mesh rotation-x={up} position-z={0.025} material={look === 'kissa' ? mats.kissaCut : mats.chrome}><cylinderGeometry args={[0.068, 0.076, 0.014, 48]} /></mesh>
      <mesh rotation-x={up} position-z={0.036} material={mats.dark}><cylinderGeometry args={[0.048, 0.056, 0.014, 36]} /></mesh>
      <mesh rotation-x={up} position-z={0.056} material={mats.chrome}><cylinderGeometry args={[0.028, 0.034, 0.065, 32]} /></mesh>
      <mesh position-z={0.09} scale={[1, 1, 0.65]} material={mats.chrome}><sphereGeometry args={[0.028, 24, 16]} /></mesh>
      {/* start and stop, in a ring that is lit while a song is on; beside it the two speeds, and the lamp of the one in use */}
      <group position={[START[0], START[1], TOP]}>
        <mesh rotation-x={up} position-z={0.01} material={mats.dark}><cylinderGeometry args={[0.158, 0.168, 0.02, 48]} /></mesh>
        <mesh position-z={0.0212}><ringGeometry args={[0.136, 0.149, 64]} /><meshBasicMaterial ref={ring} color="#2b2622" toneMapped={false} /></mesh>
        <mesh
          geometry={shapes.button}
          position-z={0.02}
          material={btnMat}
          onClick={e => { e.stopPropagation(); toggle(); }}
          onPointerOver={() => point(true)}
          onPointerOut={() => point(false)}
        />
        {[prev, () => next()].map((action,i) => (
          <mesh key={i} rotation-x={up} position={[-.097,.39 + i*.23,.038]} material={btnMat}
            onClick={e => { e.stopPropagation(); action(); }}
            onPointerOver={() => point(true)} onPointerOut={() => point(false)}>
            <cylinderGeometry args={[.077,.084,.041,36]} />
          </mesh>
        ))}
        <mesh position={[.21,-.095,.018]}><circleGeometry args={[.019,20]}/><meshBasicMaterial ref={speed} color="#2b2622" toneMapped={false}/></mesh>
      </group>
      {/* Authentic audiophile stylus target-light turret at front-right corner of platter */}
      <group position={[1.86, -.91, TOP]}>
        <mesh rotation-x={up} position-z={0.035} material={mats.dark}><cylinderGeometry args={[0.068, 0.078, 0.07, 24]} /></mesh>
        <mesh rotation-x={up} position-z={0.075} material={btnMat}><cylinderGeometry args={[0.052, 0.064, 0.022, 24]} /></mesh>
        <mesh position={[-0.03, 0.03, 0.062]}><sphereGeometry args={[0.018, 12, 10]} /><meshBasicMaterial color={look === 'swiss' ? '#e84d1c' : '#ffe2a0'} toneMapped={false} /></mesh>
      </group>
    </>
  );
}

/* ───────── the record ───────── */
function Record() {
  const t = useStore(s => s.queue[s.i]);
  const { camera, gl, invalidate } = useThree();
  const label = useLabel(t);
  const flip = useRef<THREE.Group>(null!);
  const spin = useRef<THREE.Group>(null!);
  const m = useRef({ flip: 0, flipTo: 0, rise: 0, angle: 0, speed: 0, shown: null as THREE.Texture | null, song: '', held: false });

  const geometry = useMemo(recordGeometry, []);
  const baker = useMemo(() => {
    const made = vinylBaker(gl);
    const st = useStore.getState();
    made.cut(st.queue[st.i]);
    return made;
  }, [gl]);
  useEffect(() => () => baker.dispose(), [baker]);
  const vinyl = useMemo(() => {
    const maps = baker;
    const disc = new THREE.MeshPhysicalMaterial({
      color: '#090a0e', metalness: 0.05, roughness: 0.72, roughnessMap: maps.rough, envMapIntensity: 0.22,
      normalMap: maps.normal, normalScale: new THREE.Vector2(1.18, 1.18),
      anisotropy: 0.94, anisotropyMap: maps.aniso,
      clearcoat: 0.12, clearcoatRoughness: 0.34,
      ior: 1.48, iridescence: 0.18, iridescenceIOR: 1.75, iridescenceThicknessMinimum: 190, iridescenceThicknessMaximum: 620,
    });
    // Compress only hot reflections. The gloss stays directional without
    // blowing out the runout or losing the alternating bands of grooves.
    disc.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float peak = max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
        float rings = length(vRoughnessMapUv - .5) * 2.;
        // Fade bands below the sampling limit on small screens.
        float density = fwidth(rings);
        float groove = sin(rings * 815.) * .11 * (1.-smoothstep(.002,.005,density))
          + sin(rings * 395.) * .07 * (1.-smoothstep(.005,.010,density));
        outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight,vec3(.25,.6,.15))),.30);
        outgoingLight *= (1. + groove * smoothstep(.40,.47,rings)) / (1. + 2.25 * peak);
        #include <opaque_fragment>`);
    };
    return disc;
  }, [baker]);
  const waxMap = useMemo(deadWaxTexture, []);
  // matt paper that takes little of the room's light: under the lamps a glossier, whiter one lifted the dark paper to the colour of its own print (measured: the title was unreadable)
  const paper = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a3128', roughness: 0.9, metalness: 0, envMapIntensity: 0.3 }), []);

  // a new song: once its label is printed, the record is lifted off the platter, turned over and set down again
  useEffect(() => {
    if (!label) return;
    const r = m.current;
    if (r.shown && r.song !== t.id && !still && Math.abs(r.flipTo - r.flip) < 0.5) r.flipTo += TAU * useStore.getState().dir;
    r.song = t.id;
    invalidate();
  }, [label, t.id, invalidate]);

  useFrame((s, dt) => {
    const d = Math.min(dt, 0.05);
    const st = useStore.getState();
    const r = m.current;

    const left = Math.abs(r.flipTo - r.flip);
    deckNow.changing = left > 0.02;                        // tells the arm to swing clear
    if (!deckNow.changing || deckNow.armClear || r.rise > 0.01) {
      r.rise = damp(r.rise, left > 0.3 ? 1.55 : 0, 7, d);  // high enough for the whole disc to turn over above the platter
      const free = Math.min(1, r.rise / 1.1);              // it turns only once it is clear, and finishes the turn as it comes down
      r.flip = damp(r.flip, r.flipTo, left > 0.3 ? 5 * free * free : 5, d);
    }
    flip.current.rotation.y = r.flip;
    flip.current.position.z = r.rise;
    // the label changes while the record is edge-on
    if (label && r.shown !== label && (!r.shown || left < 0.04 || Math.abs(Math.cos(r.flip)) < 0.3)) {
      paper.map = label;
      paper.color.setScalar(0.45);
      paper.needsUpdate = true;
      if (r.shown) baker.cut(t);                             // and so do its grooves: another record comes down than went up
      r.shown = label;
      for (const old of labels) if (old !== label) { old.dispose(); labels.delete(old); }
    }

    if (!r.held) {                                         // the platter has weight: it takes a moment to get going and to stop
      r.speed = damp(r.speed, st.intent && !still ? SPIN : 0, 2.2, d);
      r.angle -= r.speed * d;
    }
    spin.current.rotation.z = r.angle;

    if (left > 0.002 || r.rise > 0.002 || Math.abs(r.speed) > 0.002 || r.held || r.shown !== label) wake(s.invalidate);
  });

  // turning the record by hand moves through the song; a plain click plays or pauses
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const rect = gl.domElement.getBoundingClientRect();
    const c = flip.current.getWorldPosition(tmpVec).project(camera);
    const cx = rect.left + ((c.x + 1) / 2) * rect.width;
    const cy = rect.top + ((1 - c.y) / 2) * rect.height;
    let last = Math.atan2(e.nativeEvent.clientY - cy, e.nativeEvent.clientX - cx);
    let acc = 0;
    let begun = false;
    const r = m.current;
    r.held = true;
    document.body.style.cursor = 'grabbing';
    const move = (ev: PointerEvent) => {
      const a = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      let step = a - last;
      if (step > Math.PI) step -= TAU; else if (step < -Math.PI) step += TAU;
      last = a;
      acc += step;
      r.angle -= step;                                     // on screen, clockwise is forward
      if (begun || Math.abs(acc) > 0.06) { scratch((acc / TAU) * 12000, !begun); begun = true; }
      wake(invalidate);
    };
    const up = (event: Event) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup',up);
      removeEventListener('pointercancel',up);
      removeEventListener('blur',up);
      r.held = false;
      document.body.style.cursor = '';
      if (begun) endScratch(event.type === 'pointerup');
      else if (event.type === 'pointerup') toggle();
      invalidate();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up, { once: true });
    addEventListener('pointercancel',up,{ once:true });
    addEventListener('blur',up,{ once:true });
  };

  return (
    <group ref={flip}>
      <group ref={spin}>
        <mesh
          geometry={geometry}
          material={vinyl}
          onPointerDown={onDown}
          onPointerOver={() => { if (!m.current.held) document.body.style.cursor = 'grab'; }}
          onPointerOut={() => { if (!m.current.held) document.body.style.cursor = ''; }}
        />
        <mesh position-z={0.0215} material={paper}><circleGeometry args={[R * 0.345, 96]} /></mesh>
        <mesh position-z={-0.0215} rotation-y={Math.PI} material={paper}><circleGeometry args={[R * 0.345, 96]} /></mesh>
        {/* Etched dead-wax matrix run-out markings & lead-out specular catchlight spinning with the vinyl */}
        <mesh position-z={0.0176} renderOrder={1}>
          <planeGeometry args={[R * 0.88, R * 0.88]} />
          <meshBasicMaterial map={waxMap} transparent opacity={0.85} depthWrite={false} toneMapped={false} />
        </mesh>
        {/* 180g machined bevel outer rim specular glint catching studio light */}
        <mesh position-z={0.0215} renderOrder={1}>
          <ringGeometry args={[R * 0.986, R * 0.999, 128]} />
          <meshBasicMaterial color="#fff6e0" transparent opacity={0.14} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/* ───────── the tonearm: swings in when the music starts, lowers onto the record, and its place there is the place in the song ───────── */
const PIVOT: [number, number] = [R * 1.13, R * 0.99];
const ARM = R * 1.31;
const TO_CENTRE = Math.atan2(-PIVOT[1], -PIVOT[0]);
const PIVOT_D = Math.hypot(PIVOT[0], PIVOT[1]);
const armAt = (radius: number) => Math.acos((PIVOT_D ** 2 + ARM ** 2 - radius ** 2) / (2 * PIVOT_D * ARM));
const ARM_OUT = armAt(R * 0.93), ARM_REST = armAt(R * 1.2), ARM_CLEAR = armAt(R * 1.08);
const REST = TO_CENTRE + ARM_REST;
const ARM_H = 0.2 - TOP;                                  // the arm's height above the plinth: where the needle just reaches the record

function Tonearm() {
  const look = useStore(s => s.look);
  const arm = useRef<THREE.Group>(null!);
  const stylusGlow = useRef<THREE.MeshBasicMaterial>(null!);
  const glowTex = useMemo(dustSprite, []);
  useEffect(() => () => glowTex.dispose(), [glowTex]);
  const m = useRef({ angle: REST, lift: 0.07 });
  const mats = useMemo(() => ({
    steel: new THREE.MeshStandardMaterial({ color: '#d8d4cc', metalness: 1, roughness: 0.2 }),
    brass: new THREE.MeshStandardMaterial({ color: '#e2bc72', metalness: 0.94, roughness: 0.24 }),
    blackArm: new THREE.MeshStandardMaterial({ color: '#22211f', metalness: 0.65, roughness: 0.34 }),
    dark: new THREE.MeshStandardMaterial({ color: '#131211', metalness: 0.85, roughness: 0.36 }),
    weight: new THREE.MeshStandardMaterial({ color: '#8d8a84', metalness: 1, roughness: 0.3 }),
    body: new THREE.MeshStandardMaterial({ color: '#f0c648', metalness: 0.2, roughness: 0.45 }),
  }), []);
  const tubeMat = look === 'swiss' ? mats.blackArm : mats.steel;
  const collarMat = look === 'kissa' ? mats.brass : mats.steel;
  const weightMat = mats.weight;
  // the headshell: narrow where it meets the tube, wider over the cartridge, rounded at the front
  const shell = useMemo(() => {
    const p = new THREE.Shape();
    p.moveTo(0, -0.026);
    p.lineTo(0.13, -0.066);
    p.lineTo(0.33, -0.066);
    p.quadraticCurveTo(0.352, -0.066, 0.352, -0.044);
    p.lineTo(0.352, 0.044);
    p.quadraticCurveTo(0.352, 0.066, 0.33, 0.066);
    p.lineTo(0.13, 0.066);
    p.lineTo(0, 0.026);
    p.closePath();
    return new THREE.ExtrudeGeometry(p, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
  }, []);
  // the collar the pivot stands in: turned and polished, with a shoulder, where a flat ring used to lie
  const collar = useMemo(() => turned([[0.166, 0], [0.216, 0], [0.216, 0.03], [0.206, 0.042], [0.178, 0.042], [0.166, 0.034], [0.166, 0]], 64), []);
  const up = Math.PI / 2;                                  // a cylinder lies along Y: this stands it toward the viewer, or lays it along the arm

  useFrame((s, dt) => {
    const d = Math.min(dt, 0.05);
    const st = useStore.getState();
    const r = m.current;
    const all = total();
    const f = all ? Math.min(1, (st.scrub ?? livePos()) / all) : 0;
    const on = st.intent && !deckNow.changing;             // while the record is being changed the arm waits on its rest
    const target = TO_CENTRE + (on ? lerp(ARM_OUT, armAt(R * deckNow.inner), f) : ARM_REST);
    r.angle = damp(r.angle, target, 3.2, d);
    const liftTo = on && Math.abs(r.angle - target) < 0.03 ? 0 : 0.07;   // the needle comes down only once the arm is over its groove
    r.lift = damp(r.lift, liftTo, 7, d);
    deckNow.armClear = r.angle - TO_CENTRE > ARM_CLEAR;
    arm.current.rotation.z = r.angle;
    arm.current.position.z = ARM_H + r.lift;
    mats.body.color.lerp(tmpColor.set(st.look === 'cinema' ? st.accent : '#b32610'), 1 - Math.exp(-3 * d));
    // Authentic stylus target groove glow: softly illuminates the vinyl track right beneath the needle tip while playing
    const needleDown = !still && on && r.lift < 0.025;
    const pulse = needleDown ? 0.52 + 0.16 * Math.sin(s.clock.elapsedTime * 5.2) : 0;
    stylusGlow.current.opacity = damp(stylusGlow.current.opacity, pulse, 8, d);
    stylusGlow.current.color.lerp(tmpColor.set(st.look === 'swiss' ? '#ff6a33' : st.accent), 1 - Math.exp(-5 * d));
    if (Math.abs(r.angle - target) > 0.0005 || Math.abs(r.lift - liftTo) > 0.0005 || stylusGlow.current.opacity > 0.01) wake(s.invalidate);
  });

  return (
    <group position={[PIVOT[0], PIVOT[1], TOP]}>
      {/* base plate, trim ring, pivot tower */}
      <mesh rotation-x={up} position-z={0.025} material={mats.dark}><cylinderGeometry args={[0.27, 0.29, 0.05, 64]} /></mesh>
      <mesh geometry={collar} position-z={0.05} material={collarMat} />
      <mesh rotation-x={up} position-z={ARM_H / 2} material={mats.dark}><cylinderGeometry args={[0.105, 0.115, ARM_H - 0.06, 48]} /></mesh>
      {/* the post the arm lies on when nothing plays */}
      <group position={[Math.cos(REST) * ARM * 0.62, Math.sin(REST) * ARM * 0.62, 0]} rotation-z={REST}>
        <mesh rotation-x={up} position-z={(ARM_H + 0.02) / 2} material={mats.dark}><cylinderGeometry args={[0.045, 0.055, ARM_H + 0.02, 32]} /></mesh>
        <mesh position-z={ARM_H + 0.03} material={mats.dark}><boxGeometry args={[0.07, 0.13, 0.03]} /></mesh>
      </group>
      <group ref={arm}>
        {/* bearing: a steel drum with a dark cap */}
        <mesh rotation-x={up} material={collarMat}><cylinderGeometry args={[0.078, 0.086, 0.1, 48]} /></mesh>
        <mesh rotation-x={up} position-z={0.058} material={mats.dark}><cylinderGeometry args={[0.04, 0.04, 0.02, 32]} /></mesh>
        {/* the tube, thinner toward the headshell; the stub behind the pivot and the counterweight on it */}
        <mesh position-x={ARM / 2} rotation-z={up} material={tubeMat}><cylinderGeometry args={[0.036, 0.025, ARM, 24]} /></mesh>
        <mesh position-x={-0.17} rotation-z={up} material={tubeMat}><cylinderGeometry args={[0.014, 0.014, 0.24, 16]} /></mesh>
        <mesh position-x={-0.35} rotation-z={up} material={weightMat}><cylinderGeometry args={[0.118, 0.118, 0.27, 48]} /></mesh>
        <mesh position-x={-0.35} rotation-z={up} material={mats.dark}><cylinderGeometry args={[0.121, 0.121, 0.05, 48]} /></mesh>
        {/* Tracking-force calibrated dial accent ring on counterweight */}
        <mesh position-x={-0.255} rotation-z={up} material={collarMat}><cylinderGeometry args={[0.122, 0.122, 0.016, 48]} /></mesh>
        {/* headshell with its two screws, gold terminal pins, colored cartridge body, finger lift, cantilever & diamond needle */}
        <group position-x={ARM - 0.03} rotation-z={0.38} scale={1.3}>
          <mesh geometry={shell} material={mats.dark} position-z={-0.009} />
          <mesh rotation-x={up} position={[0.19, 0.034, 0.016]} material={collarMat}><cylinderGeometry args={[0.012, 0.012, 0.012, 16]} /></mesh>
          <mesh rotation-x={up} position={[0.19, -0.034, 0.016]} material={collarMat}><cylinderGeometry args={[0.012, 0.012, 0.012, 16]} /></mesh>
          <mesh position={[0.29, 0, -0.05]} material={mats.body}><boxGeometry args={[0.2, 0.108, 0.075]} /></mesh>
          {/* Twin gold-plated cartridge mounting pins */}
          <mesh position={[0.175, 0.028, -0.042]} rotation-z={up} material={mats.brass}><cylinderGeometry args={[0.006, 0.006, 0.05, 8]} /></mesh>
          <mesh position={[0.175, -0.028, -0.042]} rotation-z={up} material={mats.brass}><cylinderGeometry args={[0.006, 0.006, 0.05, 8]} /></mesh>
          <mesh position={[0.3, 0.115, 0.004]} rotation-z={-0.45} material={collarMat}><cylinderGeometry args={[0.007, 0.007, 0.15, 8]} /></mesh>
          <mesh position={[0.333, 0.183, 0.004]} material={collarMat}><sphereGeometry args={[0.013, 12, 8]} /></mesh>
          {/* Fine cantilever tube & diamond stylus tip */}
          <mesh position={[0.325, 0, -0.088]} rotation={[0, 0.45, up]} material={mats.brass}><cylinderGeometry args={[0.004, 0.006, 0.045, 8]} /></mesh>
          <mesh position={[0.34, 0, -0.098]} rotation-x={-up} material={mats.steel}><coneGeometry args={[0.011, 0.028, 8]} /></mesh>
          {/* Warm stylus target groove contact micro-glow riding the spinning groove */}
          <mesh position={[0.34, 0, -0.105]} renderOrder={3}>
            <planeGeometry args={[0.34, 0.34]} />
            <meshBasicMaterial ref={stylusGlow} map={glowTex} color="#ffd588" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* ───────── sleeves: the album on stage leans against the plinth's left side, the next one lies small on the right ───────── */
type Role = 'cur' | 'next' | 'gone';
const POSE: Record<Exclude<Role, 'gone'>, { p: [number, number, number]; ry: number; rz: number; s: number; dim: number }> = {
  cur: { p: [-2.99, RECORD[1] - 0.1, TABLE + 0.265], ry: -0.16, rz: .024, s: .94, dim: 1 },     // left edge on the table, right edge on the plinth
  next: { p: [3.24, RECORD[1] + 0.12, TABLE + 0.035], ry: 0, rz: -0.07, s: 0.46, dim: 0.8 },
};

/** The words under the sleeve that waits: that it is next, what it is, and whose. */
async function drawCaption(t: Track, shuffled: boolean, light: boolean) {
  const sans = (weight: number, px: number) => `${weight} ${px}px "Pretendard JP Variable", "Malgun Gothic", sans-serif`;
  const kicker = shuffled ? '다음 곡 · 섞어 듣기' : '다음 곡';
  const title = headline(t), by = credits(t).by;
  await Promise.all([document.fonts.load(sans(600, 100), title + kicker), document.fonts.load(sans(500, 88), by)]).catch(() => null);
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 420;
  const g = c.getContext('2d')!;
  const write = (text: string, font: string, color: string, y: number) => {
    g.font = font;
    g.fillStyle = color;
    let s = text;
    while (s.length > 1 && g.measureText(s === text ? s : s + '…').width > 1520) s = s.slice(0, -1).trimEnd();   // no gap left before the dots
    g.fillText(s === text ? s : s + '…', 6, y);
  };
  write(kicker, sans(600, 80), light ? 'rgba(22, 21, 19, 0.52)' : 'rgba(244, 239, 228, 0.6)', 92);
  write(title, sans(600, 100), light ? '#161513' : '#f4efe4', 222);
  write(by, sans(500, 88), light ? 'rgba(22, 21, 19, 0.56)' : 'rgba(244, 239, 228, 0.6)', 340);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ───────── paper ─────────
   A sleeve's printed front is lit like everything else on the table, so a white cover is paper in a dim room and not a lamp.
   Three things keep the picture true all the same: it gives off a little of its own light (the print stays readable where the
   key light falls thin), colours are not passed through the scene's film curve (they would grey), and only the brightest,
   least coloured parts are eased under a ceiling: white settles at paper white while a strong red or yellow keeps its strength. */
const PRINT = { lit: 0.074, own: 0.68 };            // how much of the cover's colour answers the lights · how much it shows regardless

/** One sheet of wear for every sleeve. Green: how matt the print is (paper fibre, duller where it has been rubbed).
    Blue: where the ink has gone pale, along the ring the record presses into the card from inside, and at the edges. */
let wornSheet: THREE.Texture | null = null;
function worn() {
  if (wornSheet) return wornSheet;
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  const noise = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / (N - 1) - 0.5, v = y / (N - 1) - 0.5;
    const r = Math.hypot(u, v), a = Math.atan2(v, u);
    const fibre = noise(Math.floor(x / 3), y) * 0.6 + noise(x, y) * 0.4;                    // short strokes along the grain
    const broken = 0.45 + 0.55 * Math.max(0, Math.sin(a * 3 + 1.3) * 0.5 + Math.sin(a * 7 - 0.4) * 0.3 + Math.sin(a * 17) * 0.2 + 0.35);   // a ring is never worn evenly all the way round
    const ring = Math.exp(-(((r - 0.452) / 0.011) ** 2)) * broken * (0.55 + 0.45 * fibre);
    const edge = Math.max(0, 1 - (0.5 - Math.max(Math.abs(u), Math.abs(v))) / 0.012) ** 2 * (0.5 + 0.5 * fibre);
    const k = (y * N + x) * 4;
    img.data[k] = 0;
    img.data[k + 1] = Math.round(255 * Math.min(1, 0.58 + 0.08 * (fibre - 0.5) + 0.16 * ring + 0.1 * edge));
    img.data[k + 2] = Math.round(255 * Math.min(1, 0.5 * ring + 0.7 * edge));
    img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  wornSheet = new THREE.CanvasTexture(c);
  wornSheet.anisotropy = 8;
  return wornSheet;
}

function printed() {
  // a third of the shine card would have: at full strength the lights' reflections lie over the picture like a veil and its blacks go grey
  const mat = new THREE.MeshPhysicalMaterial({ color: '#000000', emissive: '#000000', roughness: 1, roughnessMap: worn(), metalness: 0, specularIntensity: 0.11, envMapIntensity: 0.5, transparent: true, toneMapped: false });
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        float scuff = texture2D( roughnessMap, vRoughnessMapUv ).b;
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * vec3( 0.84, 0.82, 0.78 ), scuff * 0.04 );`)
      .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
        {
          float hi = max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) ), lo = min( gl_FragColor.r, min( gl_FragColor.g, gl_FragColor.b ) );
          float top = mix( 0.7, 0.97, hi > 0.0001 ? ( hi - lo ) / hi : 0.0 ), knee = top - 0.24;
          float soft = hi <= knee ? hi : knee + ( top - knee ) * ( 1.0 - exp( - ( hi - knee ) / ( top - knee ) ) );
          gl_FragColor.rgb *= soft / max( hi, 0.0001 );
        }`);
  };
  mat.customProgramCacheKey = () => 'printed';
  return mat;
}

/** A soft dark patch for where one thing touches another: darkest along `core` (a box inside the patch, as fractions of it), gone at the patch's edge. */
function shade(w: number, h: number, core: [number, number, number, number]) {
  const c = document.createElement('canvas');
  c.width = Math.max(32, Math.round(64 * Math.min(4, w / h)));
  c.height = Math.max(32, Math.round(64 * Math.min(4, h / w)));
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  const [x0, y0, x1, y1] = core;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const u = (x + 0.5) / c.width, v = 1 - (y + 0.5) / c.height;
    const dx = u < x0 ? (x0 - u) / x0 : u > x1 ? (u - x1) / (1 - x1) : 0, dy = v < y0 ? (y0 - v) / y0 : v > y1 ? (v - y1) / (1 - y1) : 0;
    const far = Math.min(1, Math.hypot(dx, dy));
    img.data[(y * c.width + x) * 4 + 3] = Math.round(255 * (1 - far) ** 2.2);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

const rest = { cur: 0, next: 0 };                 // how settled in its place each sleeve says it is, 0…1, frame by frame: the shade under it is as dark as that

/** Where things touch: under the plinth's rim, along the plinth's edge the sleeve leans on, and under the sleeve that waits.
    The key light's own shadows fall to one side; these stay put, close under each thing, and are what makes it stand rather than float. */
function Contacts() {
  const look = useStore(s => s.look);
  const lean = useRef<THREE.MeshBasicMaterial>(null!);
  const wait = useRef<THREE.MeshBasicMaterial>(null!);
  const M = 0.55;                                 // how far the plinth's shade reaches past its rim
  const maps = useMemo(() => ({
    plinth: shade(PLINTH.w + M * 2, PLINTH.h + M * 2, [M / (PLINTH.w + M * 2), M / (PLINTH.h + M * 2), 1 - M / (PLINTH.w + M * 2), 1 - M / (PLINTH.h + M * 2)]),
    lean: shade(0.62, SLEEVE, [0, 0.06, 0.4, 0.94]),
    wait: shade(1, 1, [0.2, 0.2, 0.8, 0.8]),
  }), []);
  useEffect(() => () => { Object.values(maps).forEach(m => m.dispose()); }, [maps]);
  const strength = look === 'swiss' ? 0.26 : 0.62;
  const sleeveStrength = look === 'swiss' ? 0.24 : 0.5;
  useFrame((s, dt) => {
    // what the sleeves said since the last frame is used up here: a sleeve that has gone says nothing, and its shade goes with it
    const d = Math.min(dt, 0.05);
    const a = lean.current, b = wait.current;
    a.opacity = damp(a.opacity, sleeveStrength * rest.cur, 12, d);
    b.opacity = damp(b.opacity, sleeveStrength * rest.next, 12, d);
    if (Math.abs(a.opacity - sleeveStrength * rest.cur) + Math.abs(b.opacity - sleeveStrength * rest.next) > 0.004) wake(s.invalidate);
    rest.cur = rest.next = 0;
  });
  const N = POSE.next, C = POSE.cur, wide = SLEEVE * N.s * 1.5;
  return (
    <>
      <mesh position={[RECORD[0] + PLINTH.x, RECORD[1] + PLINTH.y, TABLE + 0.004]} renderOrder={-2}>
        <planeGeometry args={[PLINTH.w + M * 2, PLINTH.h + M * 2]} />
        <meshBasicMaterial map={maps.plinth} color="#000000" transparent opacity={strength} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[C.p[0] + (SLEEVE * C.s / 2) * Math.cos(C.ry) - 0.03 + 0.31, C.p[1], TOP + 0.004]} renderOrder={-1}>
        <planeGeometry args={[0.62, SLEEVE]} />
        <meshBasicMaterial ref={lean} map={maps.lean} color="#000000" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[N.p[0] + 0.03, N.p[1] - 0.04, TABLE + 0.005]} rotation-z={N.rz} renderOrder={-1}>
        <planeGeometry args={[wide, wide]} />
        <meshBasicMaterial ref={wait} map={maps.wait} color="#000000" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

function Sleeve({ track, role, shuffled, light }: { track: Track; role: Role; shuffled: boolean; light: boolean }) {
  const invalidate = useThree(s => s.invalidate);
  const tex = useCover(cover(track, 'b273'));
  const [cap, setCap] = useState<THREE.Texture | null>(null);
  const words = useRef<THREE.MeshBasicMaterial>(null);
  const lines = useRef<THREE.Mesh>(null);
  const waiting = role === 'next';
  useEffect(() => {
    if (!waiting) return;
    let alive = true;
    drawCaption(track, shuffled, light).then(made => {
      if (alive) {
        setCap(prev => { prev?.dispose(); return made; });
        invalidate();
      } else {
        made.dispose();
      }
    });
    return () => { alive = false; };
  }, [waiting, track, shuffled, light, invalidate]);
  useEffect(() => () => { cap?.dispose(); }, [cap]);

  const g = useRef<THREE.Group>(null!);
  const card = useRef<THREE.MeshStandardMaterial>(null!);
  const face = useMemo(printed, []);
  const m = useRef({ o: 0, dim: role === 'next' ? 0.8 : 1, cap: 0, over: false, exit: null as THREE.Vector3 | null });
  useEffect(() => () => { face.roughnessMap?.dispose(); face.dispose(); }, [face]);
  // the cover arrives after the sleeve does: the same picture is what the lights fall on and what the print gives off itself
  useEffect(() => { face.map = face.emissiveMap = tex; face.needsUpdate = true; invalidate(); }, [face, tex, invalidate]);

  // comes down onto the table from just above its place
  useLayoutEffect(() => {
    const P = POSE[role === 'gone' ? 'cur' : role];
    g.current.position.set(P.p[0] + (role === 'next' ? 1.4 : -0.7), P.p[1], P.p[2] + 0.5);
    g.current.rotation.set(0, P.ry, P.rz);
    g.current.scale.setScalar(P.s * 0.86);
  }, []);                                                  // eslint-disable-line react-hooks/exhaustive-deps

  // leaves by sliding further out on the side it was on
  useEffect(() => {
    const G = g.current;
    m.current.exit = role === 'gone' ? new THREE.Vector3(G.position.x + (G.position.x < 0 ? -1.8 : 1.5), G.position.y, G.position.z + 0.2) : null;
  }, [role]);

  useFrame((s, dt) => {
    const d = Math.min(dt, 0.05);
    const G = g.current, r = m.current;
    const P = POSE[role === 'gone' ? 'cur' : role];
    const to = r.exit ?? tmpVec.set(P.p[0], P.p[1], P.p[2]);
    const k = 6.5;
    const size = P.s * (waiting && r.over ? 1.07 : 1);       // the waiting sleeve comes forward under the pointer
    const high = to.z + Math.min(1.3, Math.abs(G.position.x - to.x) * 0.5);   // on a long move it is carried over the turntable, and comes down where it lands
    const capTo = waiting ? 1 : 0;
    r.cap = damp(r.cap, capTo, capTo ? 6 : 25, d);          // "next" is gone the moment it is no longer next: the words do not ride along as the sleeve crosses over
    if (words.current) words.current.opacity = r.o * r.cap;
    if (lines.current) lines.current.rotation.z = -G.rotation.z;   // the sleeve lies askew, the words about it do not
    const held = waiting && flight.t < 0.55;                // while the turntable is being carried to the stage, the sleeve that waits is not out yet
    if (!held) G.position.set(damp(G.position.x, to.x, k, d), damp(G.position.y, to.y, k, d), damp(G.position.z, high, k * 1.5, d));
    if (role !== 'gone') {
      G.rotation.y = damp(G.rotation.y, P.ry, k, d);
      G.rotation.z = damp(G.rotation.z, P.rz, k, d);
      G.scale.setScalar(damp(G.scale.x, size, k, d));
    }
    const visible = role !== 'gone' && tex && !held ? 1 : 0;
    r.o = damp(r.o, visible, role === 'gone' ? 16 : 5, d);
    if (role !== 'gone') r.dim = damp(r.dim, P.dim, k, d);
    card.current.opacity = face.opacity = r.o;
    face.color.setScalar(PRINT.lit * r.dim);
    face.emissive.setScalar(PRINT.own * r.dim);
    G.visible = r.o > 0.004;
    // how settled it is where it belongs: the shade under it deepens as it lands
    if (role !== 'gone') rest[role] = Math.max(rest[role], r.o * Math.max(0, 1 - (Math.abs(G.position.x - P.p[0]) + Math.abs(G.position.z - P.p[2])) * 2.5));
    const moving = Math.abs(G.position.x - to.x) + Math.abs(G.position.y - to.y) + Math.abs(G.position.z - high) + Math.abs(r.o - visible) + Math.abs(r.cap - capTo)
      + (role === 'gone' ? 0 : Math.abs(G.rotation.y - P.ry) + Math.abs(G.rotation.z - P.rz) + Math.abs(G.scale.x - size) + Math.abs(r.dim - P.dim));
    if (moving > 0.002 || held) wake(s.invalidate);
  });

  const point = (on: boolean) => {
    if (role === 'gone') return;
    stageHover.overDeck = on;
    document.body.style.cursor = on ? 'pointer' : '';
    m.current.over = on;
    invalidate();
  };

  return (
    <group
      ref={g}
      onClick={e => { e.stopPropagation(); if (role === 'next') next(); else if (role === 'cur') toggle(); }}
      onPointerOver={() => point(true)}
      onPointerOut={() => point(false)}
    >
      {/* card thick enough to show an edge that the canvas can draw as a line, not as a row of dots */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[SLEEVE, SLEEVE, THICK]} />
        <meshStandardMaterial ref={card} color="#cfc8ba" roughness={0.85} transparent />
      </mesh>
      <mesh position-z={THICK / 2 + 0.0015} material={face} receiveShadow>
        <planeGeometry args={[SLEEVE - 0.004, SLEEVE - 0.004]} />
      </mesh>
      {cap && (
        <mesh ref={lines} position={[SLEEVE * 0.25, -SLEEVE / 2 - 0.62, 0.02]} renderOrder={2}>
          <planeGeometry args={[SLEEVE * 1.5, (SLEEVE * 1.5 * 420) / 1536]} />
          <meshBasicMaterial ref={words} map={cap} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function Sleeves() {
  const cur = useStore(s => s.queue[s.i]);
  const shuffle = useStore(s => s.shuffle);
  const light = useStore(s => s.look === 'swiss');
  const width = useThree(s => s.size.width);
  // the sleeve that waits is left out on the main page and on narrow portrait phones so the turntable stays large and crisp
  const nxt = useStore(s => {
    if (s.view === 'home' || width < 680) return null;
    const k = nextIndex(s);
    return k === null ? null : s.queue[k];
  });
  const [items, setItems] = useState<{ key: string; track: Track; role: Role }[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    setItems(before => {
      const out = before.map(it => ({ ...it, role: (it.track.id === cur.id ? 'cur' : nxt && it.track.id === nxt.id ? 'next' : 'gone') as Role }));
      for (const [track, role] of [[cur, 'cur'], [nxt, 'next']] as const) {
        if (track && !out.some(it => it.role === role)) out.push({ key: `${track.id}:${seq.current++}`, track, role });
      }
      return out;
    });
    const tidy = setTimeout(() => setItems(before => before.filter(it => it.role !== 'gone')), 900);
    return () => clearTimeout(tidy);
  }, [cur, nxt]);

  if (width < 680) return null;
  return <>{items.map(it => <Sleeve key={it.key} track={it.track} role={it.role} shuffled={shuffle} light={light} />)}</>;
}

/* ───────── Audio-reactive expanding harmonic sound-ripple rings around the spinning LP platter ───────── */
function PlatterAura() {
  const look = useStore(s => s.look);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const phase = useRef(0);
  const strength = useRef(0);

  useFrame((s, dt) => {
    const st = useStore.getState();
    const d = Math.min(dt, 0.05);
    const active = st.intent && !still;
    strength.current = damp(strength.current, active ? 1 : 0, active ? 4 : 6, d);
    if (active) phase.current = (phase.current + d * 0.34) % 1;

    const maxOp = st.look === 'swiss' ? 0.28 : st.look === 'cinema' ? 0.42 : 0.32;
    const col = st.look === 'swiss' ? '#d94612' : st.accent;
    for (let k = 0; k < 3; k++) {
      const mesh = rings.current[k];
      const mat = mats.current[k];
      if (!mesh || !mat) continue;
      const p = (phase.current + k / 3) % 1;
      const sc = 1 + p * 0.36;
      mesh.scale.setScalar(sc);
      const env = Math.sin(p * Math.PI) ** 1.4;
      mat.opacity = env * maxOp * strength.current;
      mat.color.set(col);
    }
    if (active || strength.current > 0.005) wake(s.invalidate);
  });

  const blend = look === 'swiss' ? THREE.NormalBlending : THREE.AdditiveBlending;
  return (
    <group position={[RECORD[0], RECORD[1], TOP + 0.015]}>
      {[0, 1, 2].map(k => (
        <mesh key={k} ref={el => { rings.current[k] = el; }} renderOrder={1}>
          <ringGeometry args={[R * 1.075, R * 1.092, 96]} />
          <meshBasicMaterial
            ref={el => { mats.current[k] = el; }}
            color="#f0c648"
            transparent
            opacity={0}
            blending={blend}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ───────── 03 CINEMA & 01 KISSA: Lightweight 3D floating ambient dust motes ───────── */
const DUST_WHITE = new THREE.Color('#ffffff');

function DustMotes() {
  const look = useStore(s => s.look);
  const pts = useRef<THREE.Points>(null);
  const mat = useRef<THREE.PointsMaterial>(null);
  const sprite = useMemo(dustSprite, []);
  const geo = useMemo(() => {
    const N = 64;
    const pos = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) {
      pos[k * 3] = (Math.random() - 0.5) * 9.5;
      pos[k * 3 + 1] = (Math.random() - 0.5) * 4.8;
      pos[k * 3 + 2] = 0.2 + Math.random() * 2.4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  useEffect(() => () => { sprite.dispose(); geo.dispose(); }, [sprite, geo]);

  useFrame((s, dt) => {
    if (!pts.current || !mat.current) return;
    const st = useStore.getState();
    const d = Math.min(dt, 0.05);
    const targetCol = st.look === 'kissa' ? '#ffd99e' : st.accent;
    mat.current.color.lerp(tmpColor.set(targetCol).lerp(DUST_WHITE, 0.4), 1 - Math.exp(-4 * d));
    if (st.intent && !still) {
      pts.current.rotation.z += d * (st.look === 'kissa' ? 0.018 : 0.032);
      pts.current.position.y = Math.sin(s.clock.elapsedTime * 0.35) * 0.14;
      wake(s.invalidate);
    }
  });

  return (
    <points ref={pts} geometry={geo}>
      <pointsMaterial ref={mat} map={sprite} size={look === 'kissa' ? 0.1 : 0.14} transparent opacity={look === 'kissa' ? 0.3 : 0.48} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </points>
  );
}

/* ───────── Listening room table pool surface (grounds the turntable physically) ───────── */
function TableSurface() {
  return null;
}

/* ───────── light ───────── */
/** A small photo studio to be reflected: a soft box up left, a tall strip on the right, and the album's own colour from below. */
function studio(glow: string) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#030303');
  const panel = (color: THREE.ColorRepresentation, power: number, w: number, h: number, at: [number, number, number]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide, toneMapped: false }),
    );
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  panel('#fff4e2', 14, 6, 3, [-5, 6, 7]);
  panel('#e4ecff', 9, 1.4, 9, [8, 1, 4]);
  panel(glow, 8, 7, 3.5, [1.5, -6, 5]);
  panel('#ffffff', 2, 5, 5, [0, 0, -9]);
  return scene;
}

function Lights() {
  const { gl, scene, invalidate } = useThree();
  const glow = useStore(s => s.glow);
  const look = useStore(s => s.look);
  const sceneOn = useStore(s => s.sceneOn);
  const key = useRef<THREE.DirectionalLight>(null!);
  const aim = useRef<THREE.Object3D>(null!);
  const rim = useRef<THREE.PointLight>(null!);

  useEffect(() => { key.current.target = aim.current; }, []);    // the light points at the middle of the arrangement, wherever that is on the page

  useEffect(() => {
    if (!sceneOn) return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = studio(look === 'swiss' ? '#d8d2c7' : glow);
    const env = pmrem.fromScene(room, .035);
    scene.environment = env.texture;
    pmrem.dispose();
    room.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    invalidate();
    return () => { scene.environment = null; env.dispose(); };
  }, [gl, scene, glow, look, sceneOn, invalidate]);

  useFrame(() => {
    // the key light circles the record as the pointer moves, so the wedge of light swings across the grooves and the shadows turn with it;
    // it stays low to the side, because a light near the viewer's own line of sight washes the whole record grey
    const turn = 2.22 - rig.px * 0.9 + rig.py * 0.35;
    key.current.position.set(Math.cos(turn) * 7, Math.sin(turn) * 7, 5.2);
    scene.environmentRotation.set(rig.py * 0.22, rig.px * 0.6, 0);
    rim.current.color.lerp(tmpColor.set(useStore.getState().look === 'swiss' ? '#fff7eb' : useStore.getState().glow), 0.08);
  });

  const amb = look === 'swiss' ? 0.68 : look === 'kissa' ? 0.18 : 0.09;
  const keyInt = look === 'swiss' ? 7.8 : look === 'kissa' ? 6.8 : 7.6;
  const keyCol = look === 'swiss' ? '#fffdf8' : look === 'kissa' ? '#ffedd2' : '#edf2ff';
  const rimInt = look === 'swiss' ? 22 : look === 'cinema' ? 54 : 24;

  return (
    <>
      <ambientLight intensity={amb} />
      <directionalLight ref={key} intensity={keyInt} color={keyCol} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 5, -5, 0.5, 30]} />
      </directionalLight>
      <object3D ref={aim} />
      <pointLight ref={rim} position={[5.4, 1.6, 3]} intensity={rimInt} decay={2} />
      {/* a weak fill from the lower left, so the near corner of the plinth and the sleeve's lower edge are not lost in the dark */}
      <pointLight position={[-5.6, -3.8, 3.4]} intensity={look === 'swiss' ? 32 : 22} decay={2} color={look === 'kissa' ? '#ffdfa8' : '#e6ebff'} />
    </>
  );
}

/* ───────── the arrangement and the pointer ───────── */
function World({ onShown, onSlow }: { onShown: () => void; onSlow: () => void }) {
  const { invalidate, size, viewport, scene } = useThree();
  const look = useStore(s => s.look);
  const world = useRef<THREE.Group>(null!);
  const deck = useRef<THREE.Group>(null);
  useEffect(() => { (window as any).__hangokScene = { scene, invalidate, THREE, quality, density, slow: onSlow }; }, [scene, invalidate, onSlow]);
  const tilt = useRef<THREE.Group>(null!);
  const ptr = useRef({ x: 0, y: 0, at: 0, timer: 0 });
  const m = useRef({ frames: 0, ms: 0, slow: 0, settle: 1, placed: false, shown: false, fly: false, fx: 0, fy: 0, fs: 1, tiltX: -0.2 });

  // solid structural meshes on the turntable throw and take shadows (skip instanced dots & additive/basic glow meshes for speed)
  useLayoutEffect(() => {
    deck.current!.traverse(o => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh)) {
        const isBasic = !Array.isArray(o.material) && o.material instanceof THREE.MeshBasicMaterial;
        o.castShadow = !isBasic;
        o.receiveShadow = !isBasic;
      }
    });
  }, []);

  // how often this display shows a new picture: thirty bare frames, the quicker third of them taken as its pace
  useEffect(() => {
    const gaps: number[] = [];
    let last = 0, id = 0;
    const tick = (now: number) => {
      if (last) gaps.push(now - last);
      last = now;
      if (gaps.length < 30) id = requestAnimationFrame(tick);
      else quality.refresh = gaps.sort((a, b) => a - b)[9];
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const P = ptr.current;
    const move = (e: PointerEvent) => {
      if (still || !useStore.getState().sceneOn || e.pointerType === "touch") return;
      P.x = (e.clientX / innerWidth) * 2 - 1;
      P.y = 1 - (e.clientY / innerHeight) * 2;
      P.at = performance.now();
      clearTimeout(P.timer);
      P.timer = window.setTimeout(() => wake(invalidate), IDLE + 40);   // nothing else may be moving by then: the view still has to drift home
      wake(invalidate);
    };
    addEventListener('pointermove', move, { passive: true });
    const off = useStore.subscribe((now, before) => {
      // asked over to the other page while it is in sight: it will fly there, not jump
      if (now.view !== before.view && before.sceneOn && !still) m.current.fly = true;
      wake(invalidate);
    });
    const resume = () => { still = motionPreference.matches; wake(invalidate); };
    motionPreference.addEventListener('change',resume);
    document.addEventListener('visibilitychange', resume);
    stageBox.changed = resume;
    return () => { motionPreference.removeEventListener('change',resume); document.removeEventListener('visibilitychange',resume); removeEventListener('pointermove', move); clearTimeout(P.timer); off(); stageBox.changed = () => {}; };
  }, [invalidate]);

  useFrame(() => { pace.last = performance.now(); }, -1);   // runs before every other part's frame work

  useFrame((s, dt) => {
    (window as any).__hangokFrames = ((window as any).__hangokFrames || 0) + 1;   // diagnostic: how many frames have been drawn
    const d = Math.min(dt, 0.05);
    const G = world.current, P = m.current;

    // put the arrangement in the middle of the stage, sized to fit it
    const unit = viewport.height / size.height;            // scene units per pixel
    const b = stageBox;
    const st = useStore.getState();
    const phoneStage = st.view === 'play' && size.width < 680;
    const compact = st.view === 'home' || phoneStage;       // no waiting sleeve on home or narrow phones: frame sleeve + plinth generously
    const frameW = phoneStage ? 4.68 : compact ? 7.22 : FRAME.w;
    const ts = b.w ? Math.min(1.15, (b.w * unit) / frameW, (b.h * unit) / FRAME.h) : 0.7;
    const tx = (b.w ? (b.x + b.w / 2 - size.width / 2) * unit : 0) + (compact ? (phoneStage ? -PLINTH.x : 0.88) * ts : 0);
    // On tall portrait phones, nudge the turntable slightly closer to the title below so there is no empty black gap
    const spareY = phoneStage && b.h ? Math.max(0, b.h * unit - FRAME.h * ts) : 0;
    const ty = (b.h ? -(b.y + b.h / 2 - size.height / 2) * unit : 0) - spareY * 0.12;
    if (!P.placed && b.w) { G.position.set(tx, ty, 0); G.scale.setScalar(ts); P.placed = true; }
    if (P.placed && !P.shown) { P.shown = true; onShown(); }   // the first frame with everything in its place: the canvas may fade in
    // between the main page's corner and the stage it is the same turntable, carried: it leaves where it stands, comes a little
    // toward the viewer on the way, and is set down where the other page wants it (wherever that turns out to be: the page may still be settling)
    if (P.fly && P.placed) { P.fly = false; flight.t = 0; flight.way = st.view === 'home' ? 1 : -1; P.fx = G.position.x; P.fy = G.position.y; P.fs = Math.max(0.01, G.scale.x); }
    let lift = 0;
    if (flight.t < 1) {
      flight.t = Math.min(1, flight.t + d / FLY);
      const e = glide(flight.t);
      lift = Math.sin(Math.PI * e);
      G.position.x = lerp(P.fx, tx, e);
      G.position.y = lerp(P.fy, ty, e);
      G.scale.setScalar(P.fs * (ts / P.fs) ** e * (1 + 0.045 * lift));   // sizes are crossed in equal ratios, as an approach is seen
    } else {
      G.position.x = damp(G.position.x, tx, 10, d);
      G.position.y = damp(G.position.y, ty, 10, d);
      G.scale.setScalar(damp(G.scale.x, ts, 10, d));
    }

    // the table is seen from a little in front of it (or dramatic 3/4 lounge perspective), and the view leans toward the pointer;
    // left alone for a while, the view drifts back to where it started
    const idle = performance.now() - ptr.current.at > IDLE;
    const wantX = still || idle ? 0 : ptr.current.x, wantY = still || idle ? 0 : ptr.current.y;
    rig.px = damp(rig.px, wantX, idle ? 1.4 : 4, d);
    rig.py = damp(rig.py, wantY, idle ? 1.4 : 4, d);
    const loungeOn = st.view === 'play' && st.angle === 'lounge' && size.width >= 640;
    const targetTiltX = (loungeOn ? -0.53 : phoneStage ? -.25 : st.angle === 'top' ? -.025 : -.18) - rig.py * 0.06 + 0.05 * lift;
    P.tiltX = damp(P.tiltX, targetTiltX, 6.5, d);
    tilt.current.rotation.y = rig.px * (loungeOn ? 0.13 : 0.1) + flight.way * 0.07 * lift;
    tilt.current.rotation.x = P.tiltX;

    const moving = Math.abs(G.position.x - tx) + Math.abs(G.position.y - ty) + Math.abs(G.scale.x - ts) + Math.abs(rig.px - wantX) + Math.abs(rig.py - wantY) + Math.abs(P.tiltX - targetTiltX);
    if (moving > 0.0015 || flight.t < 1) wake(s.invalidate);

    // if this machine cannot hold 55 frames a second at this density, draw fewer pixels rather than drop frames: one step down
    // each time two seconds in a row fall short (measured only while a song plays, when frames come one after another;
    // on a display slower than 55 a second, short of that display's own pace)
    if (quality.step < STEPS.length - 1 && dt < 0.1 && st.playing) {
      P.frames += 1;
      P.ms += dt * 1000;
      if (P.frames === 60) {
        const mean = P.ms / 60;
        P.frames = 0;
        P.ms = 0;
        if (P.settle > 0) P.settle -= 1;                    // the second after a change of density is not that density's fault
        else if (mean > Math.max(18.2, quality.refresh * 1.09)) { if (++P.slow === 2) { P.slow = 0; P.settle = 1; onSlow(); } }
        else P.slow = 0;
      }
    }
  });

  return (
    <>
      <group ref={world}>
        <group ref={tilt}>
          {/* the table: soft walnut listening-bar tabletop in Kissa, museum paper shadow in Swiss, dark reflection in Cinema */}
          <mesh position-z={TABLE} receiveShadow>
            <planeGeometry args={[40, 24]} />
            <shadowMaterial transparent opacity={look === 'swiss' ? 0.22 : 0.5} />
          </mesh>
          <TableSurface />
          <Contacts />
          <Sleeves />
          {look === 'cinema' && <PlatterAura />}
          <group
            ref={deck}
            position={[RECORD[0], RECORD[1], 0]}
            onPointerOver={() => { stageHover.overDeck = true; }}
            onPointerOut={() => { stageHover.overDeck = false; }}
          >
            <Plinth />
            <Record />
            <Tonearm />
          </group>
          {look !== 'swiss' && <DustMotes />}
        </group>
        <Lights />
      </group>
    </>
  );
}

export default function Scene() {
  const [shown, setShown] = useState(false);
  const [dpr, setDpr] = useState(density);
  const on = useStore(s => s.sceneOn);
  const onStage = useStore(s => s.view === 'play');
  // the canvas is handed its density from here and nowhere else: one set from inside would be put back at the next render
  useEffect(() => {
    const fit = () => setDpr(density());
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);
  const slower = useRef(() => { if (quality.step < STEPS.length - 1) { quality.step += 1; setDpr(density()); } }).current;
  return (
    <div className={cn('fixed inset-0 z-10 transition-opacity ease-out', onStage && 'touch-none', shown ? 'duration-500' : 'duration-1000', shown && on ? 'opacity-100' : 'invisible pointer-events-none opacity-0')}>
      <Canvas
        frameloop="demand"
        shadows
        dpr={dpr}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ fov: 24, position: [0, 0, 10.79], near: 0.1, far: 60 }}
      >
        <World onShown={() => setShown(true)} onSlow={slower} />
      </Canvas>
    </div>
  );
}
