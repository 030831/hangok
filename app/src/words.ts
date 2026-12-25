/* How a song's names are set in type. Spotify writes a title as one line with everything in it
   ("Enemy (with JID) - from the series Arcane League of Legends"); a page sets the title itself large
   and what was hung on it small. The data is never changed: these only decide what is shown. */
import type { Track } from './store';

/** Printer's marks for names as they come typed: curly apostrophes and quotation marks. */
export function nice(text: string) {
  return text
    .replace(/"([^"]*)"/g, '“$1”')
    .replace(/(^|[\s(\[])'([^']+)'(?=$|[\s)\].,!?])/g, '$1‘$2’')   // a quoted word; a lone mark is an apostrophe ('Til, Can't)
    .replace(/['`´]/g, '’');
}

/* words that arrive shouted, and read better set as words: (ORIGINAL VER.) → Original Ver. */
const SHOUTED = new Set(['ORIGINAL', 'VER', 'VERSION', 'SOLO', 'REMASTERED', 'REMASTER', 'REMIX', 'INST', 'INSTRUMENTAL', 'LIVE', 'ACOUSTIC', 'EDIT', 'MIX', 'RADIO', 'DEMO', 'BONUS', 'TRACK', 'PIANO']);

/** One note that hung on a title, tidied: "FEAT.진실" → "Feat. 진실", "from the series…" → "From the series…". */
function note(raw: string) {
  let s = raw
    .replace(/^부제\s*[:：]\s*/, '')
    .replace(/^prod\.?\s*(?:&|and)\s*feat\.?\s*/i, 'Prod. & Feat. ')
    .replace(/^(?:featuring|feat|ft)\b\.?\s*/i, 'Feat. ')
    .replace(/^prod(?:uced)?\b\.?\s*(?:by\s+)?/i, 'Prod. ')
    .replace(/^with\s+/i, 'With ');
  if (/^(?:Prod\. & )?(?:Feat|Prod)\. /.test(s)) s = s.replace(/\bOF\b/g, 'of');
  s = s.replace(/[A-Z]{3,}/g, w => (SHOUTED.has(w) ? w[0] + w.slice(1).toLowerCase() : w)).replace(/\s[-–—]\s/g, ' – ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const OPEN = '([（', CLOSE = ')]）';
const dash = (text: string, k: number) => /[-–—]/.test(text[k]) && /\s/.test(text[k - 1] ?? '') && /\s/.test(text[k + 1] ?? '');

/** The title itself, and the notes that hung on it: what stood in brackets after it, or after a dash. */
function split(text: string): { main: string; sub: string } {
  let cut = -1;
  for (let k = 1; k < text.length && cut < 0; k++) {
    if ((OPEN.includes(text[k]) && /\s/.test(text[k - 1])) || dash(text, k)) cut = k;      // "f(x)" and "X-COOL!" are left whole
  }
  let main = (cut < 0 ? text : text.slice(0, cut)).trim();
  const notes: string[] = [];
  const guest = main.match(/^(.+?)\s+((?:featuring|feat\.|ft\.)\s+.+)$/i);                   // a guest named without brackets
  if (guest) { main = guest[1]; notes.push(guest[2]); }
  if (cut >= 0 && main) {
    const rest = text.slice(OPEN.includes(text[cut]) ? cut : cut + 1);                       // past the dash; a bracket is read below
    let held = '', depth = 0;
    const push = () => { if (held.trim()) notes.push(held.trim()); held = ''; };
    for (let k = 0; k < rest.length; k++) {
      const ch = rest[k];
      if (OPEN.includes(ch) && depth++ === 0) push();
      else if (CLOSE.includes(ch) && depth > 0 && --depth === 0) push();
      else if (depth === 0 && dash(rest, k)) push();
      else held += ch;
    }
    push();
  }
  return main ? { main, sub: notes.map(note).join(' · ') } : { main: text, sub: '' };
}

const set = new Map<string, { main: string; sub: string }>();
function titled(t: Track) {
  const key = `${t.alt ?? ''}\n${t.title}`;
  let hit = set.get(key);
  // a piano piece goes by its Korean name; its catalogue name is the small print
  if (!hit) set.set(key, (hit = t.alt ? { main: t.alt, sub: nice(t.title).replace(/\s-\s/g, ' – ') } : split(nice(t.title))));
  return hit;
}

/** The title, as it is set large. */
export const headline = (t: Track) => titled(t).main;
/** What hung on the title, for the small line: a guest, a version, where the song is from. Often nothing. */
export const subline = (t: Track) => titled(t).sub;
export const albumName = (t: Track) => nice(t.album);

/** Who to name under the title. For the piano pieces Spotify lists the composer first: the players are named,
    the composer is set apart. A long cast is cut short. */
export function credits(t: Track) {
  const few = (names: string[]) => nice(names.length > 3 ? `${names.slice(0, 2).join(', ')} 외 ${names.length - 2}명` : names.join(', '));
  const [first, ...rest] = t.artists;
  return t.group === 'keys' && rest.length ? { by: few(rest), composer: nice(first) } : { by: few(t.artists), composer: '' };
}
/** One line naming who made it: for a piano piece the players, then the composer. */
export const byline = (t: Track) => { const c = credits(t); return c.composer ? `${c.by} · ${c.composer}` : c.by; };
