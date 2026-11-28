// Pure: no DOM. A game's backstory (L-12, K-12, D-29): a short picture book that the launcher opens from the game's card.
// kit/storydom.js is the browser half (the dialog, the stage and its animations).
//
// A game keeps its story as data in games/<slug>/story.json, next to its game.json:
//   {
//     "version": 1,
//     "prefix": "gem-miner.",                    // the game's storage prefix: where it saves the facts below
//     "facts": { "wins": 0 },                    // facts the game saves for its story, with the value used before it has
//     "pages": [                                 //   saved any (`<prefix>story` = { "wins": 2 }, STORY_FACTS_KEY)
//       { "kicker": { "en": "Monday", "sv": "Måndag" }, "text": { "en": "…", "sv": "…" },
//         "sky": [6, 8.5], "anim": "sunrise", "scene": "story/town.svg",
//         "layers": [{ "emoji": "👷", "at": [120, 200], "size": 30, "anim": "bob", "say": { "en": "Morning!", "sv": "Morrn!" } }] },
//       { "when": "wins >= 1", "text": { "en": "You have found it {wins} times.", "sv": "…" } }
//     ]
//   }
//
// The stage is STORY_W x STORY_H units, x to the right and y down. A layer stands on its `at` point (the middle of its
// bottom edge) and is `size` units tall. A page shows a sky (`sky`: an hour, or [from, to] for sunrise / sunset), a
// `scene` image over it (or a plain `color`), then its layers in order. Every text is a string or { en, sv } and may name
// facts in braces: {wins}. A page or a layer with `when` shows only while its condition holds.

export const STORY_W = 400;
export const STORY_H = 260;
export const STORY_MIN_PAGES = 3;
export const STORY_MAX_PAGES = 9;
export const STORY_FACTS_KEY = 'story';

// Page animations, played by the whole stage; layer animations, played by one layer. kit/storydom.js has a style for each.
export const PAGE_ANIMS = ['sunrise', 'sunset', 'shake', 'zoom', 'travel'];
export const LAYER_ANIMS = ['bob', 'pop', 'peek', 'sway', 'sweep', 'pulse', 'twinkle', 'flicker', 'shake', 'spin', 'fall', 'walk', 'roll', 'fly', 'drift'];
export const MOVING_ANIMS = ['walk', 'roll', 'fly']; // need a `to` point

// Facts every story can use without the game saving anything: the local hour (0 to 23), how many times this player has
// opened this story before, whether the game has saved its story facts at least once, and the language.
export const BUILTIN_FACTS = ['hour', 'visits', 'played', 'lang'];

// The dialog's own words, the same for every story. A part merges them into its table with withStoryStrings(); its own
// keys win.
export const STORY_STRINGS = {
  en: {
    storyOpen: '📜 Backstory', storyLabel: 'Backstory', storyNext: 'Next', storyBack: 'Back', storyClose: 'Close',
    storyPlay: 'Play {title} →', storyStep: '{n} of {total}', storyError: 'Could not load the story. Try again when you are online.',
  },
  sv: {
    storyOpen: '📜 Förhistoria', storyLabel: 'Förhistoria', storyNext: 'Nästa', storyBack: 'Bakåt', storyClose: 'Stäng',
    storyPlay: 'Spela {title} →', storyStep: '{n} av {total}', storyError: 'Kunde inte ladda berättelsen. Försök igen när du är uppkopplad.',
  },
};
export const STORY_KEYS = Object.keys(STORY_STRINGS.en);

export function withStoryStrings(strings) {
  const out = {};
  for (const [lang, table] of Object.entries(strings)) out[lang] = { ...(STORY_STRINGS[lang] || STORY_STRINGS.en), ...table };
  return out;
}

// ---------------------------------------------------------------- conditions

const NAME_RE = /^[A-Za-z]\w*$/;
const CLAUSE_RE = /^(!?)\s*([A-Za-z]\w*)(?:\s*(==|!=|<=|>=|<|>)\s*(-?\d+(?:\.\d+)?|true|false|[A-Za-z]\w*))?$/;

// "wins >= 2 && !played" → [{ not, name, op, value }]; throws on anything else. Clauses are joined with && only.
export function parseWhen(expr) {
  if (typeof expr !== 'string' || !expr.trim()) throw new Error('a condition must be a non-empty string');
  return expr.split('&&').map((part) => {
    const m = CLAUSE_RE.exec(part.trim());
    if (!m) throw new Error(`cannot read "${part.trim()}" (write a fact, !fact, or fact <op> value)`);
    const [, not, name, op, raw] = m;
    if (not && op) throw new Error(`"${part.trim()}": use ! only with a fact alone`);
    let value = raw;
    if (raw !== undefined) value = raw === 'true' ? true : raw === 'false' ? false : /^-?\d/.test(raw) ? Number(raw) : raw;
    return { not: !!not, name, op: op || null, value };
  });
}

function holds({ not, name, op, value }, facts) {
  const v = facts[name];
  switch (op) {
    case null: return not ? !v : !!v;
    case '==': return v === value;
    case '!=': return v !== value;
    case '<': return v < value;
    case '<=': return v <= value;
    case '>': return v > value;
    default: return v >= value;
  }
}

// True when there is no condition or every clause holds. A condition that cannot be read never holds.
export function whenHolds(expr, facts) {
  if (expr === undefined || expr === null) return true;
  try { return parseWhen(expr).every((c) => holds(c, facts)); } catch { return false; }
}

// ---------------------------------------------------------------- facts and texts

// The facts a story is shown with: the story's declared facts (the game's saved value when it has the same type, else
// the default), plus the built-in ones. saved: what the game stored under STORY_FACTS_KEY, or null.
export function resolveFacts(story, { saved = null, visits = 0, hour = 12, lang = 'en' } = {}) {
  const facts = {};
  const record = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : null;
  for (const [name, def] of Object.entries(story?.facts || {})) {
    const v = record ? record[name] : undefined;
    facts[name] = typeof v === typeof def && (typeof v !== 'number' || Number.isFinite(v)) ? v : def;
  }
  return { ...facts, hour, visits, played: !!record, lang };
}

const LOCALES = { en: 'en-US', sv: 'sv-SE' };
export function formatFact(value, lang) {
  if (typeof value === 'number') return value.toLocaleString(LOCALES[lang] || lang);
  return String(value);
}

// A Text in one language (then English, then the first one given), with {fact} filled in. Unknown names stay as written.
export function storyText(text, lang, facts = {}) {
  let s = '';
  if (typeof text === 'string') s = text;
  else if (text && typeof text === 'object') s = text[lang] ?? text.en ?? Object.values(text)[0] ?? '';
  return s.replace(/\{(\w+)\}/g, (all, name) => (name in facts ? formatFact(facts[name], lang) : all));
}

// The pages this reader sees, with only the layers whose condition holds.
export function storyPages(story, facts) {
  return (story?.pages || []).filter((p) => whenHolds(p.when, facts))
    .map((p) => ({ ...p, layers: (p.layers || []).filter((l) => whenHolds(l.when, facts)) }));
}

// Where the book goes from page `index` of `total` on an action; -1 closes it (next on the last page, or close).
export function storyMove(index, total, action) {
  if (action === 'next') return index + 1 < total ? index + 1 : -1;
  if (action === 'back') return Math.max(0, index - 1);
  if (action === 'first') return 0;
  if (action === 'last') return Math.max(0, total - 1);
  if (action === 'close') return -1;
  return index;
}

// ---------------------------------------------------------------- the sky

// Sky colours (top, horizon) through the day; between two hours the colours are mixed.
const SKY = [[0, '#0d1129', '#1d2246'], [5, '#1b2147', '#3a3f6b'], [6.5, '#f0a07c', '#fde2bf'], [8, '#86bde9', '#dcedf6'],
  [12, '#4f9fe2', '#c4e4f7'], [16, '#5d9fd4', '#f2d8a4'], [18, '#e3835a', '#f6c070'], [19.3, '#3a3a72', '#a15f78'],
  [20.5, '#121734', '#2a2f57'], [24, '#0d1129', '#1d2246']];
const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function skyAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < SKY.length; i++) {
    if (h <= SKY[i][0]) { const a = SKY[i - 1], b = SKY[i], t = (h - a[0]) / (b[0] - a[0]); return [mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
  }
  return [SKY[0][1], SKY[0][2]];
}

// The sun in stage units: it rises bottom left at 06:00 and sets bottom right at 19:00 (below y = 200, behind the land).
export function sunAt(hour) {
  const p = clamp((hour - 6) / 13, 0, 1);
  return { x: 20 + p * (STORY_W - 40), y: 200 - Math.sin(Math.PI * p) * 170 };
}

// How dark the night is, 0 (day) to 1 (night): stars, the moon and lit windows follow it.
export const darkAt = (hour) => Math.max(clamp((hour - 18.4) / 1.6, 0, 1), clamp((6.6 - hour) / 1.4, 0, 1));

// ---------------------------------------------------------------- checking a story (for npm test)

const TOP_KEYS = new Set(['version', 'prefix', 'facts', 'color', 'pages']);
const PAGE_KEYS = new Set(['kicker', 'text', 'when', 'sky', 'scene', 'color', 'anim', 'layers']);
const LAYER_KEYS = new Set(['img', 'emoji', 'note', 'at', 'size', 'anim', 'to', 'ms', 'delay', 'say', 'flip', 'when', 'width']);
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n) && n >= -100 && n <= 500);
const isHour = (h) => Number.isFinite(h) && h >= 0 && h <= 24;

// What is wrong with a story (empty list = fine). langs: the languages every text needs. exists(path): whether an image
// path (relative to the game folder) is there; leave it out to skip that check.
export function storyProblems(story, { langs = ['en', 'sv'], exists = null } = {}) {
  const problems = [];
  if (!story || typeof story !== 'object' || Array.isArray(story)) return ['the story must be an object { version, pages }'];
  for (const k of Object.keys(story)) if (!TOP_KEYS.has(k)) problems.push(`unknown key "${k}"`);
  if (!Number.isInteger(story.version) || story.version < 1) problems.push('version must be a whole number from 1');
  if (story.prefix !== undefined && (typeof story.prefix !== 'string' || !story.prefix)) problems.push('prefix must be the game\'s storage prefix');
  if (story.color !== undefined && !COLOR_RE.test(story.color)) problems.push('color must be #rrggbb');
  const facts = story.facts ?? {};
  if (typeof facts !== 'object' || Array.isArray(facts)) problems.push('facts must map names to default values');
  else {
    if (Object.keys(facts).length && !story.prefix) problems.push('a story with facts needs the game\'s prefix (where it saves them)');
    for (const [name, def] of Object.entries(facts)) {
      if (!NAME_RE.test(name)) problems.push(`fact "${name}": names are letters, digits and _`);
      else if (BUILTIN_FACTS.includes(name)) problems.push(`fact "${name}" is built in: pick another name`);
      if (!['number', 'boolean', 'string'].includes(typeof def)) problems.push(`fact "${name}": the default must be a number, true / false or a string`);
    }
  }
  const known = new Set([...BUILTIN_FACTS, ...Object.keys(typeof facts === 'object' && facts ? facts : {})]);

  const checkText = (text, where, required = true) => {
    if (text === undefined) { if (required) problems.push(`${where} is missing`); return; }
    const versions = typeof text === 'string' ? [text] : text && typeof text === 'object' && !Array.isArray(text) ? langs.map((l) => text[l]) : null;
    if (!versions) { problems.push(`${where} must be a string or { ${langs.join(', ')} }`); return; }
    langs.forEach((l, i) => {
      const s = versions[typeof text === 'string' ? 0 : i];
      if (typeof s !== 'string' || !s.trim()) problems.push(`${where}.${l} is missing`);
      else for (const [, name] of s.matchAll(/\{(\w+)\}/g)) if (!known.has(name)) problems.push(`${where}.${l} names an unknown fact {${name}}`);
    });
  };
  const checkWhen = (expr, where) => {
    if (expr === undefined) return;
    try {
      for (const c of parseWhen(expr)) if (!known.has(c.name)) problems.push(`${where}.when names an unknown fact "${c.name}"`);
    } catch (e) { problems.push(`${where}.when: ${e.message}`); }
  };
  const checkPath = (path, where) => {
    if (typeof path !== 'string' || !path || /^(\/|[a-z]+:)|(^|\/)\.\.(\/|$)/i.test(path)) { problems.push(`${where} must be a path inside the game folder`); return; }
    if (exists && !exists(path)) problems.push(`${where} ${path} not found`);
  };

  const pages = Array.isArray(story.pages) ? story.pages : [];
  if (!Array.isArray(story.pages)) problems.push('pages must be a list');
  if (pages.length < STORY_MIN_PAGES || pages.length > STORY_MAX_PAGES) problems.push(`a story has ${STORY_MIN_PAGES} to ${STORY_MAX_PAGES} pages, not ${pages.length}`);
  if (pages.length && pages.filter((p) => p?.when === undefined).length < 2) problems.push('at least two pages must show to every reader (no when)');
  pages.forEach((page, i) => {
    const at = `page ${i + 1}`;
    if (!page || typeof page !== 'object' || Array.isArray(page)) { problems.push(`${at} must be an object`); return; }
    for (const k of Object.keys(page)) if (!PAGE_KEYS.has(k)) problems.push(`${at}: unknown key "${k}"`);
    checkText(page.text, `${at}.text`);
    checkText(page.kicker, `${at}.kicker`, false);
    checkWhen(page.when, at);
    const sky = page.sky;
    if (sky !== undefined && !isHour(sky) && !(Array.isArray(sky) && sky.length === 2 && sky.every(isHour))) problems.push(`${at}.sky must be an hour (0 to 24) or [from, to]`);
    if (page.anim !== undefined && !PAGE_ANIMS.includes(page.anim)) problems.push(`${at}.anim "${page.anim}" is not one of ${PAGE_ANIMS.join(', ')}`);
    if ((page.anim === 'sunrise' || page.anim === 'sunset') && !Array.isArray(sky)) problems.push(`${at}: ${page.anim} needs "sky": [from, to]`);
    if (page.anim === 'travel' && page.scene === undefined) problems.push(`${at}: travel moves the scene, so it needs one`);
    if (page.scene !== undefined) checkPath(page.scene, `${at}.scene`);
    if (page.color !== undefined && !COLOR_RE.test(page.color)) problems.push(`${at}.color must be #rrggbb`);
    if (page.layers !== undefined && !Array.isArray(page.layers)) problems.push(`${at}.layers must be a list`);
    (Array.isArray(page.layers) ? page.layers : []).forEach((layer, j) => {
      const lat = `${at} layer ${j + 1}`;
      if (!layer || typeof layer !== 'object' || Array.isArray(layer)) { problems.push(`${lat} must be an object`); return; }
      for (const k of Object.keys(layer)) if (!LAYER_KEYS.has(k)) problems.push(`${lat}: unknown key "${k}"`);
      const kinds = ['img', 'emoji', 'note'].filter((k) => layer[k] !== undefined);
      if (kinds.length !== 1) problems.push(`${lat} needs exactly one of img, emoji or note`);
      if (layer.img !== undefined) checkPath(layer.img, `${lat}.img`);
      if (layer.emoji !== undefined && (typeof layer.emoji !== 'string' || !layer.emoji.trim())) problems.push(`${lat}.emoji must be an emoji`);
      if (layer.note !== undefined) checkText(layer.note, `${lat}.note`);
      if (!isPoint(layer.at)) problems.push(`${lat}.at must be [x, y] on the stage`);
      if (layer.size !== undefined && !(Number.isFinite(layer.size) && layer.size > 0 && layer.size <= STORY_H)) problems.push(`${lat}.size must be 1 to ${STORY_H}`);
      if (layer.width !== undefined && !(Number.isFinite(layer.width) && layer.width > 0 && layer.width <= STORY_W)) problems.push(`${lat}.width must be 1 to ${STORY_W}`);
      if (layer.anim !== undefined && !LAYER_ANIMS.includes(layer.anim)) problems.push(`${lat}.anim "${layer.anim}" is not one of ${LAYER_ANIMS.join(', ')}`);
      if (MOVING_ANIMS.includes(layer.anim) && !isPoint(layer.to)) problems.push(`${lat}: ${layer.anim} needs "to": [x, y]`);
      if (layer.to !== undefined && !MOVING_ANIMS.includes(layer.anim)) problems.push(`${lat}: "to" is only for ${MOVING_ANIMS.join(' and ')}`);
      if (layer.ms !== undefined && !(Number.isFinite(layer.ms) && layer.ms > 0 && layer.ms <= 120000)) problems.push(`${lat}.ms must be 1 to 120000`);
      if (layer.delay !== undefined && !(Number.isFinite(layer.delay) && layer.delay >= 0 && layer.delay <= 60)) problems.push(`${lat}.delay must be 0 to 60 seconds`);
      if (layer.flip !== undefined && typeof layer.flip !== 'boolean') problems.push(`${lat}.flip must be true or false`);
      checkText(layer.say, `${lat}.say`, false);
      checkWhen(layer.when, lat);
    });
  });
  return problems;
}
