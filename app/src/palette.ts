import { KEY, drop, saved, save } from './store';

/** Colours for one album cover: `accent` for the title and controls, `glow` for the light in the room. */
export type Palette = { accent: string; glow: string };

// the reference's own amber, used for black-and-white covers
export const AMBER: Palette = { accent: '#f0c648', glow: '#8d6a2a' };

const cache: Record<string, Palette | null> = saved(KEY.tints, {});
for (const old of ['hangok.palette', 'hangok.palette2']) drop(old);   // colours measured before the cool hues were calmed

/* sRGB <-> OKLCH, so every cover gives a title of the same perceived brightness whatever its hue */
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklch(r8: number, g8: number, b8: number): [number, number, number] {
  const r = toLinear(r8 / 255), g = toLinear(g8 / 255), b = toLinear(b8 / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

function toHex(L: number, C: number, h: number) {
  const A = C * Math.cos(h), B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return '#' + rgb.map(c => Math.round(255 * Math.min(1, Math.max(0, toGamma(c)))).toString(16).padStart(2, '0')).join('');
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** How vivid a colour of this hue may be. At the brightness the title is set in, teal, cyan and sky blue
    (hues 160° to 260°) glare like a lit sign long before a red or an amber does: they are held calmer.
    The screen cannot show such a bright cyan with more chroma than about 0.093 anyway, so the limit has to
    lie well under that to be seen at all. */
function vivid(h: number) {
  const deg = ((h * 180) / Math.PI + 360) % 360;
  const edge = (a: number, b: number) => { const t = clamp((deg - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const cool = edge(140, 170) * (1 - edge(250, 280));     // eased in and out, so neighbouring hues do not jump
  return { accent: 0.15 - 0.084 * cool, glow: 0.4 - 0.315 * cool };   // elsewhere the room's light is as vivid as the cover
}

/** The strongest hue on the cover: pixels are sorted into 12 hue bins, weighted by how vivid they are. */
function measure(url: string): Promise<Palette | null | undefined> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(undefined);               // not loaded: decide nothing, try again next time
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, 32, 32);
      const d = g.getImageData(0, 0, 32, 32).data;
      const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
      let total = 0;
      for (let p = 0; p < d.length; p += 4) {
        const r = d[p], gr = d[p + 1], b = d[p + 2];
        const max = Math.max(r, gr, b), min = Math.min(r, gr, b);
        const sat = max ? (max - min) / max : 0;
        if (sat < 0.22 || max < 50) continue;
        const hue = max === r ? (gr - b) / (max - min) : max === gr ? 2 + (b - r) / (max - min) : 4 + (r - gr) / (max - min);
        const w = sat * sat * (max / 255);
        const bin = bins[Math.floor(((hue * 60 + 360) % 360) / 30) % 12];
        bin[0] += r * w; bin[1] += gr * w; bin[2] += b * w; bin[3] += w;
        total += w;
      }
      if (total < 10) { resolve(null); return; }           // a cover with no real colour in it
      const best = bins.reduce((a, b) => (b[3] > a[3] ? b : a));
      const [L, C, h] = toOklch(best[0] / best[3], best[1] / best[3], best[2] / best[3]);
      const most = vivid(h);
      resolve({ accent: toHex(0.87, Math.min(Math.max(C, 0.09), most.accent), h), glow: toHex(clamp(L, 0.42, 0.58), Math.min(Math.max(C, 0.1), most.glow), h) });
    };
    img.src = url;
  });
}

/** Cached per cover, so each cover is measured once. */
export async function paletteFor(coverId: string, url: string): Promise<Palette | undefined> {
  if (!coverId) return AMBER;
  if (coverId in cache) return cache[coverId] ?? AMBER;
  const found = await measure(url);
  if (found === undefined) return undefined;
  cache[coverId] = found;
  save(KEY.tints, cache);
  return found ?? AMBER;
}
