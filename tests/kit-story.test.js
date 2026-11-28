import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  STORY_STRINGS, STORY_KEYS, STORY_FACTS_KEY, BUILTIN_FACTS, withStoryStrings, parseWhen, whenHolds, resolveFacts, formatFact,
  storyText, storyPages, storyMove, skyAt, sunAt, darkAt, storyProblems,
} from '../kit/story.js';
import { stringProblems, createI18n } from '../kit/lang.js';
import { createStorage } from '../kit/storage.js';
import { collect, ROOT } from '../tools/build-registry.mjs';

const memBackend = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };

const T = (en, sv) => ({ en, sv });
const STORY = {
  version: 1,
  prefix: 'g.',
  facts: { wins: 0, best: 0 },
  pages: [
    { kicker: T('Monday', 'Måndag'), text: T('One', 'Ett'), sky: [6, 9], anim: 'sunrise', scene: 'story/a.svg',
      layers: [{ emoji: '🧑', at: [100, 200], anim: 'bob', say: T('Hi', 'Hej') }, { img: 'story/b.svg', at: [200, 200], anim: 'walk', to: [300, 200] }] },
    { text: T('Two: {wins} wins', 'Två: {wins} vinster'), when: 'wins >= 1', layers: [{ note: T('List', 'Lista'), at: [200, 100], when: 'best > 500' }] },
    { text: T('Three', 'Tre'), color: '#112233' },
    { text: T('Best {best}', 'Bäst {best}') },
  ],
};

// ---------------------------------------------------------------- kit/story.js

test("the dialog's own words exist in English and Swedish, and a part's own keys win", () => {
  assert.deepEqual(stringProblems(STORY_STRINGS), []);
  assert.ok(STORY_KEYS.includes('storyOpen') && STORY_KEYS.includes('storyPlay'));
  const s = withStoryStrings({ en: { storyNext: 'Onward' }, sv: {}, de: {} });
  assert.equal(s.en.storyNext, 'Onward');
  assert.equal(s.sv.storyNext, 'Nästa');
  assert.equal(s.de.storyBack, 'Back'); // a language the kit lacks gets English
  assert.equal(STORY_FACTS_KEY, 'story');
});

test('parseWhen reads facts, !facts and comparisons joined with &&, and refuses anything else', () => {
  assert.deepEqual(parseWhen('wins >= 2 && !played'), [{ not: false, name: 'wins', op: '>=', value: 2 }, { not: true, name: 'played', op: null, value: undefined }]);
  assert.deepEqual(parseWhen('lang == sv'), [{ not: false, name: 'lang', op: '==', value: 'sv' }]);
  assert.deepEqual(parseWhen('hour < 6.5'), [{ not: false, name: 'hour', op: '<', value: 6.5 }]);
  assert.equal(parseWhen('won == true')[0].value, true);
  for (const bad of ['', 'wins >', 'a || b', '!wins > 2', '2 < wins', 'wins = 2']) assert.throws(() => parseWhen(bad), Error, bad);
});

test('whenHolds: every clause must hold; no condition always holds, a broken one never does', () => {
  const f = { wins: 2, played: true, lang: 'sv', hour: 17 };
  assert.equal(whenHolds(undefined, f), true);
  assert.equal(whenHolds('wins >= 2 && played', f), true);
  assert.equal(whenHolds('wins > 2', f), false);
  assert.equal(whenHolds('!played', f), false);
  assert.equal(whenHolds('lang == sv && hour >= 16 && hour < 19', f), true);
  assert.equal(whenHolds('lang != sv', f), false);
  assert.equal(whenHolds('wins <=', f), false);
});

test('resolveFacts: saved values of the right type, defaults otherwise, and the built-in facts', () => {
  assert.deepEqual(resolveFacts(STORY, { saved: null, visits: 0, hour: 9, lang: 'en' }), { wins: 0, best: 0, hour: 9, visits: 0, played: false, lang: 'en' });
  assert.deepEqual(resolveFacts(STORY, { saved: { wins: 3, best: 'lots', extra: 1 }, visits: 2, hour: 21, lang: 'sv' }),
    { wins: 3, best: 0, hour: 21, visits: 2, played: true, lang: 'sv' });
  assert.deepEqual(resolveFacts(STORY, { saved: { wins: NaN } }).wins, 0);
  assert.equal(resolveFacts(STORY, { saved: [1, 2] }).played, false);
  assert.deepEqual(resolveFacts({ pages: [] }), { hour: 12, visits: 0, played: false, lang: 'en' });
  assert.deepEqual([...BUILTIN_FACTS].sort(), ['hour', 'lang', 'played', 'visits']);
});

test('storyText picks the language (then English), fills in facts and formats numbers per language', () => {
  assert.equal(storyText(T('Best {best}', 'Bäst {best}'), 'en', { best: 1840 }), 'Best 1,840');
  assert.equal(storyText(T('Best {best}', 'Bäst {best}'), 'sv', { best: 1840 }), 'Bäst 1 840');
  assert.equal(storyText({ en: 'Only English' }, 'sv'), 'Only English');
  assert.equal(storyText('Same in all {x}', 'sv', {}), 'Same in all {x}'); // an unknown name stays as written
  assert.equal(storyText(undefined, 'en'), '');
  assert.equal(formatFact(true, 'en'), 'true');
});

test('storyPages keeps the pages and layers whose condition holds', () => {
  const first = storyPages(STORY, resolveFacts(STORY));
  assert.deepEqual(first.map((p) => p.text.en), ['One', 'Three', 'Best {best}']);
  const back = storyPages(STORY, resolveFacts(STORY, { saved: { wins: 1, best: 100 } }));
  assert.equal(back.length, 4);
  assert.equal(back[1].layers.length, 0); // its note wants best > 500
  assert.equal(storyPages(STORY, resolveFacts(STORY, { saved: { wins: 1, best: 900 } }))[1].layers.length, 1);
  assert.equal(STORY.pages[1].layers.length, 1, 'the story itself is not changed');
});

test('storyMove steps forward and back and closes after the last page or on close', () => {
  assert.equal(storyMove(0, 3, 'next'), 1);
  assert.equal(storyMove(2, 3, 'next'), -1);
  assert.equal(storyMove(0, 3, 'back'), 0);
  assert.equal(storyMove(2, 3, 'first'), 0);
  assert.equal(storyMove(0, 3, 'last'), 2);
  assert.equal(storyMove(1, 3, 'close'), -1);
  assert.equal(storyMove(1, 3, 'stay'), 1);
});

test('the sky: day colours at noon, the sun high at midday and gone at night, dark only at night', () => {
  assert.deepEqual(skyAt(12), ['#4f9fe2', '#c4e4f7']);
  assert.deepEqual(skyAt(24), skyAt(0));
  assert.match(skyAt(18.7)[0], /^#[0-9a-f]{6}$/);
  assert.deepEqual(sunAt(12.5), { x: 200, y: 30 });
  assert.ok(sunAt(6).y > 199.9 && sunAt(19).y > 199.9);
  assert.equal(darkAt(12), 0);
  assert.equal(darkAt(23), 1);
  assert.equal(darkAt(2), 1);
  assert.ok(darkAt(19) > 0 && darkAt(19) < 1);
});

test('storyProblems accepts a complete story', () => {
  assert.deepEqual(storyProblems(STORY, { exists: () => true }), []);
});

test('storyProblems names what is wrong', () => {
  const p = (s, opts) => storyProblems(s, opts).join('\n');
  const page = (extra) => ({ ...STORY, pages: [{ text: 'a' }, { text: 'b' }, { text: 'c', ...extra }] });
  assert.match(p(null), /must be an object/);
  assert.match(p({ ...STORY, version: 0 }), /version/);
  assert.match(p({ ...STORY, colour: '#fff' }), /unknown key "colour"/);
  assert.match(p({ ...STORY, prefix: undefined }), /needs the game's prefix/);
  assert.match(p({ ...STORY, facts: { hour: 0 } }), /"hour" is built in/);
  assert.match(p({ ...STORY, facts: { wins: [] } }), /default must be/);
  assert.match(p({ ...STORY, pages: STORY.pages.slice(0, 2) }), /3 to 9 pages, not 2/);
  assert.match(p({ ...STORY, pages: STORY.pages.map((x) => ({ ...x, when: 'wins > 0' })) }), /at least two pages/);
  assert.match(p(page({ text: { en: 'only English' } })), /page 3\.text\.sv is missing/);
  assert.match(p(page({ text: T('{nope}', '{nope}') })), /unknown fact \{nope\}/);
  assert.match(p(page({ when: 'losses > 1' })), /unknown fact "losses"/);
  assert.match(p(page({ when: 'wins >' })), /page 3\.when: cannot read/);
  assert.match(p(page({ sky: 25 })), /sky must be an hour/);
  assert.match(p(page({ anim: 'sunrise', sky: 8 })), /sunrise needs "sky": \[from, to\]/);
  assert.match(p(page({ anim: 'travel' })), /travel moves the scene/);
  assert.match(p(page({ anim: 'explode' })), /anim "explode" is not one of/);
  assert.match(p(page({ scene: '../other-game/a.svg' })), /must be a path inside the game folder/);
  assert.match(p(page({ scene: 'https://example.com/a.svg' })), /must be a path inside the game folder/);
  assert.match(p(page({ scene: 'story/missing.svg' }), { exists: () => false }), /story\/missing\.svg not found/);
  assert.match(p(page({ color: 'red' })), /color must be #rrggbb/);
  const layer = (l) => page({ layers: [l] });
  assert.match(p(layer({ at: [1, 1] })), /exactly one of img, emoji or note/);
  assert.match(p(layer({ emoji: '🙂', img: 'a.svg', at: [1, 1] })), /exactly one of/);
  assert.match(p(layer({ emoji: '🙂' })), /at must be \[x, y\]/);
  assert.match(p(layer({ emoji: '🙂', at: [1, 1], anim: 'walk' })), /walk needs "to"/);
  assert.match(p(layer({ emoji: '🙂', at: [1, 1], to: [2, 2] })), /"to" is only for/);
  assert.match(p(layer({ emoji: '🙂', at: [1, 1], size: 0 })), /size must be/);
  assert.match(p(layer({ emoji: '🙂', at: [1, 1], delay: -1 })), /delay must be/);
  assert.match(p(layer({ emoji: '🙂', at: [1, 1], flip: 'yes' })), /flip must be/);
  assert.match(p(layer({ emoji: '🙂', at: [1, 1], say: { en: 'Hi' } })), /say\.sv is missing/);
  assert.match(p(layer({ emoji: '🙂', at: [1, 1], blink: true })), /unknown key "blink"/);
});

// ---------------------------------------------------------------- every game's story

const games = collect().games;

test('every listed game has a backstory, and games.json points at it', () => {
  for (const g of games) {
    assert.equal(g.story, `${g.path}story.json`, g.slug);
    assert.ok(existsSync(join(ROOT, g.story)), g.slug);
  }
});

for (const g of games) {
  test(`${g.slug}: its story is complete in English and Swedish, and its images exist`, () => {
    const story = JSON.parse(readFileSync(join(ROOT, g.story), 'utf8'));
    assert.deepEqual(storyProblems(story, { exists: (p) => existsSync(join(ROOT, g.path, p)) }), []);
    // A first-time reader (nothing saved) and a returning one both get a story.
    assert.ok(storyPages(story, resolveFacts(story)).length >= 3);
  });
}

// The facts a story reads are the facts its game saves, under the game's own prefix.
const SAVED = {
  'garden-day': async () => {
    const { createScores } = await import('../games/garden-day/src/scores.js');
    const { KEY_PREFIX } = await import('../games/garden-day/src/storage.js');
    return { prefix: KEY_PREFIX, facts: createScores(createStorage(null, 'x.')).storyFacts() };
  },
  'poo-sandwich': async () => {
    const { storyFacts } = await import('../games/poo-sandwich/src/best.js');
    const main = readFileSync(join(ROOT, 'games/poo-sandwich/src/main.js'), 'utf8');
    return { prefix: /createStorage\(backend, '([^']+)'\)/.exec(main)[1], facts: storyFacts(null, { score: 1, won: true }) };
  },
  'gem-miner': async () => {
    const { storyFacts } = await import('../games/gem-miner/src/scores.js');
    const { KEY_PREFIX } = await import('../games/gem-miner/src/storage.js');
    return { prefix: KEY_PREFIX, facts: storyFacts(null, {}) };
  },
};
for (const slug of ['train-attendant', 'the-driver', 'the-dangerous-forest']) {
  SAVED[slug] = async () => {
    const { storyFacts, STORY_KEY } = await import(`../games/${slug}/src/scores.js`);
    const { KEY_PREFIX } = await import(`../games/${slug}/src/storage.js`);
    assert.equal(STORY_KEY, STORY_FACTS_KEY);
    return { prefix: KEY_PREFIX, facts: storyFacts(null, null, { score: 1, stars: 1, days: 1, won: true }) };
  };
}

for (const g of games) {
  test(`${g.slug}: its story reads the facts the game saves, from the game's prefix`, async () => {
    const story = JSON.parse(readFileSync(join(ROOT, g.story), 'utf8'));
    assert.ok(SAVED[g.slug], `add ${g.slug} to SAVED`);
    const { prefix, facts } = await SAVED[g.slug]();
    assert.equal(story.prefix, prefix);
    assert.deepEqual(Object.keys(story.facts).sort(), Object.keys(facts).sort());
    for (const [k, v] of Object.entries(facts)) assert.equal(typeof story.facts[k], typeof v, `${g.slug}: ${k}`);
  });
}

// ---------------------------------------------------------------- kit/storydom.js (with a stand-in for the page)

// Just enough of the DOM for the dialog: elements with children, attributes, classes, styles, listeners and focus.
function fakePage() {
  const doc = { activeElement: null, baseURI: 'http://site.test/' };
  class Node {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.children = []; this.attrs = new Map(); this.listeners = {}; this.textContent = '';
      this.hidden = false; this.disabled = false; this.parent = null; this.id = ''; this._cls = new Set();
      this.style = { props: {}, setProperty(k, v) { this.props[k] = v; }, removeProperty(k) { delete this.props[k]; } };
    }
    get className() { return [...this._cls].join(' '); }
    set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get classList() { const s = this._cls; return { contains: (c) => s.has(c), add: (c) => s.add(c), remove: (c) => s.delete(c), toggle: (c, on) => (on ? s.add(c) : s.delete(c)) }; }
    get isConnected() { let n = this; while (n.parent) n = n.parent; return n === doc.documentElement; }
    appendChild(c) { c.parent = this; this.children.push(c); return c; }
    replaceChildren(...kids) { this.children = []; for (const k of kids) this.appendChild(k); }
    contains(n) { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    click() { for (const fn of this.listeners.click || []) fn({ preventDefault() {} }); }
    focus() { let inert = false; for (let x = this; x; x = x.parent) if (x.hasAttribute('inert')) inert = true; if (!inert && !this.disabled && !this.hidden) doc.activeElement = this; }
    all(cls) { const out = []; const walk = (n) => { if (n._cls.has(cls)) out.push(n); n.children.forEach(walk); }; walk(this); return out; }
  }
  doc.documentElement = new Node('html');
  doc.head = doc.documentElement.appendChild(new Node('head'));
  doc.body = doc.documentElement.appendChild(new Node('body'));
  doc.createElement = (tag) => new Node(tag);
  doc.getElementById = (id) => { const walk = (n) => (n.id === id ? n : n.children.map(walk).find(Boolean)); return walk(doc.documentElement) || null; };
  doc.activeElement = doc.body;
  return doc;
}

// The module adds its key listener to window when it loads. Reduced motion: the sky jumps to its end at once.
const winListeners = [];
globalThis.window = { addEventListener: (type, fn, capture) => winListeners.push({ type, fn, capture }), matchMedia: () => ({ matches: true }) };
globalThis.requestAnimationFrame = () => 0;
const { setupStory } = await import('../kit/storydom.js');
const press = (key) => {
  const e = { key, repeat: false, shiftKey: false, prevented: false, stopped: false, preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; } };
  for (const l of winListeners) if (l.type === 'keydown') l.fn(e);
  return e;
};

const STRINGS = withStoryStrings({ en: {}, sv: {} });
const GAME = { slug: 'g', title: 'The Game', url: 'games/g/story.json', href: 'games/g/?lang=en' };

function setup({ lang = 'en', saved = null, load = async () => STORY } = {}) {
  const doc = fakePage();
  const cards = doc.body.appendChild(doc.createElement('main'));
  const opener = cards.appendChild(doc.createElement('button'));
  const i18n = createI18n(STRINGS);
  i18n.setLang(lang);
  const backend = memBackend();
  if (saved) backend.setItem(`g.${STORY_FACTS_KEY}`, JSON.stringify(saved));
  const storage = createStorage(backend, 'launcher.');
  const closes = [];
  const story = setupStory({ t: i18n.t, lang: () => lang, storage, backend, doc, load, now: () => new Date(2026, 10, 28, 9), onClose: () => closes.push(1) });
  const root = () => doc.body.children.find((n) => n.className === 'kit-story');
  const one = (cls) => root().all(cls)[0];
  return { doc, cards, opener, storage, backend, story, closes, root, one };
}

test('the key listener is on window in the capture phase, added when the module loads', () => {
  assert.equal(winListeners.length, 1);
  assert.equal(winListeners[0].capture, true);
});

test('show opens the first page over an inert page, counts the visit, and Esc closes it back to the button', async () => {
  const s = setup();
  s.opener.focus();
  await s.story.show(GAME);
  assert.equal(s.story.open, true);
  assert.ok(s.doc.getElementById('kit-story-style'));
  assert.equal(s.cards.hasAttribute('inert'), true);
  assert.equal(s.one('kit-story-title').textContent, 'The Game');
  assert.equal(s.one('kit-story-count').textContent, '1 of 3');
  assert.equal(s.one('kit-story-kicker').textContent, 'Monday');
  assert.equal(s.one('kit-story-text').textContent, 'One');
  assert.equal(s.one('kit-story-back').disabled, true);
  assert.equal(s.doc.activeElement, s.one('kit-story-next'));
  assert.equal(s.storage.get('story.g'), 1);
  let e = press('p');
  assert.ok(e.stopped, 'no key reaches the page behind');
  e = press('Escape');
  assert.ok(e.prevented);
  assert.equal(s.story.open, false);
  assert.equal(s.cards.hasAttribute('inert'), false);
  assert.equal(s.doc.activeElement, s.opener);
  assert.deepEqual(s.closes, [1]);
  assert.equal(press('p').stopped, false, 'closed: keys go to the page again');
  await s.story.show(GAME);
  assert.equal(s.storage.get('story.g'), 2);
  s.one('kit-story-x').click();
  assert.equal(s.story.open, false);
});

test('the stage: sky, scene, layers with their animation classes, a speech bubble, images next to the story', async () => {
  const s = setup();
  await s.story.show(GAME);
  const stage = s.one('kit-story-stage');
  assert.ok(stage.classList.contains('kit-story-p-sunrise'));
  assert.equal(s.one('kit-story-sky').hidden, false);
  assert.match(s.one('kit-story-sky').style.background, /^linear-gradient\(#/);
  assert.equal(s.one('kit-story-scene').style.backgroundImage, 'url("http://site.test/games/g/story/a.svg")');
  const layers = s.root().all('kit-story-layer');
  assert.equal(layers.length, 2);
  assert.ok(layers[0].classList.contains('kit-story-a-bob'));
  assert.equal(layers[0].style.left, '25%');
  assert.equal(s.one('kit-story-emoji').textContent, '🧑');
  assert.equal(s.one('kit-story-say').textContent, 'Hi');
  assert.ok(layers[1].classList.contains('kit-story-a-walk'));
  assert.equal(layers[1].style.props['--dx'], '25cqw');
  assert.equal(layers[1].all('kit-story-body')[0].children[0].src, 'http://site.test/games/g/story/b.svg');
  press('Escape');
});

test('Next and the arrow keys turn the pages; the last page offers Play instead of Next', async () => {
  const s = setup();
  await s.story.show(GAME);
  s.one('kit-story-next').click();
  assert.equal(s.one('kit-story-text').textContent, 'Three');
  assert.equal(s.one('kit-story-sky').hidden, true); // no sky on this page: its colour instead
  assert.equal(s.one('kit-story-stage').style.background, '#112233');
  press('ArrowLeft');
  assert.equal(s.one('kit-story-text').textContent, 'One');
  press('End');
  assert.equal(s.one('kit-story-text').textContent, 'Best 0');
  assert.equal(s.one('kit-story-next').hidden, true);
  const play = s.one('kit-story-play');
  assert.equal(play.hidden, false);
  assert.equal(play.href, 'games/g/?lang=en');
  assert.equal(play.textContent, 'Play The Game →');
  assert.equal(s.doc.activeElement, play);
  press('ArrowRight'); // no further than the last page
  assert.equal(s.story.open, true);
  assert.equal(press('Tab').prevented, true);
  assert.equal(s.doc.activeElement, s.one('kit-story-x')); // Tab wraps round inside the dialog
  press('Home');
  assert.equal(s.one('kit-story-text').textContent, 'One');
  press('Escape');
});

test('saved facts add the pages and texts meant for returning players, in Swedish too', async () => {
  const s = setup({ lang: 'sv', saved: { wins: 3, best: 1840 } });
  await s.story.show(GAME);
  assert.equal(s.one('kit-story-count').textContent, '1 av 4');
  assert.equal(s.one('kit-story-kicker').textContent, 'Måndag');
  press('ArrowRight');
  assert.equal(s.one('kit-story-text').textContent, 'Två: 3 vinster');
  assert.equal(s.one('kit-story-note').textContent, 'Lista');
  press('End');
  assert.equal(s.one('kit-story-text').textContent, 'Bäst 1 840');
  assert.equal(s.one('kit-story-play').textContent, 'Spela The Game →');
  press('Escape');
});

test('a story that cannot be loaded shows a message and only Close', async () => {
  let tries = 0;
  const s = setup({ load: async () => { if (tries++ === 0) throw new Error('offline'); return STORY; } });
  await s.story.show(GAME);
  assert.equal(s.story.open, true);
  assert.equal(s.one('kit-story-error').hidden, false);
  assert.match(s.one('kit-story-error').textContent, /Could not load the story/);
  assert.equal(s.one('kit-story-stage').hidden, true);
  assert.equal(s.doc.activeElement, s.one('kit-story-x'));
  press('Tab');
  assert.equal(s.doc.activeElement, s.one('kit-story-x'));
  assert.equal(s.storage.get('story.g'), null, 'a failed open is not a visit');
  press('Escape');
  assert.equal(s.story.open, false);
  await s.story.show(GAME); // a later try can still work
  assert.equal(s.one('kit-story-error').hidden, true);
  press('Escape');
});
