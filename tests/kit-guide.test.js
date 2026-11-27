import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GUIDE_STRINGS, GUIDE_KEYS, withGuideStrings, guideSeen, markGuideSeen, stepTexts, guideMove, guideProblems,
} from '../kit/guide.js';
import { stringProblems, createI18n } from '../kit/lang.js';
import { createStorage } from '../kit/storage.js';

const memBackend = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };

const GUIDE = { version: 1, steps: [{ icon: '🚆', key: 'gA' }, { icon: '🎫', key: 'gB', touch: true }, { icon: '⭐', key: 'gC' }] };
const STRINGS = withGuideStrings({
  en: { gATitle: 'A', gAText: 'a', gBTitle: 'B', gBText: 'b keys', gBTouch: 'b touch', gCTitle: 'C', gCText: 'c', guideDone: 'Start the trip' },
  sv: { gATitle: 'Å', gAText: 'å', gBTitle: 'Ä', gBText: 'ä tangenter', gBTouch: 'ä pek', gCTitle: 'Ö', gCText: 'ö', guideDone: 'Starta resan' },
});

// ---------------------------------------------------------------- kit/guide.js

test("the dialog's own words exist in English and Swedish, with the same placeholders", () => {
  assert.deepEqual(stringProblems(GUIDE_STRINGS), []);
  assert.deepEqual(Object.keys(GUIDE_STRINGS), ['en', 'sv']);
  assert.ok(GUIDE_KEYS.includes('guideOpen') && GUIDE_KEYS.includes('guideStep'));
});

test("withGuideStrings adds the dialog's words to every language; the game's own keys win", () => {
  assert.equal(STRINGS.en.guideNext, 'Next');
  assert.equal(STRINGS.sv.guideNext, 'Nästa');
  assert.equal(STRINGS.en.guideDone, 'Start the trip');
  assert.equal(STRINGS.sv.guideDone, 'Starta resan');
  assert.equal(withGuideStrings({ de: {} }).de.guideNext, 'Next'); // a language the kit lacks gets English
  assert.deepEqual(stringProblems(STRINGS), []);
});

test('the seen version is stored, and a newer guide shows again', () => {
  const st = createStorage(memBackend(), 'g.');
  assert.equal(guideSeen(st, GUIDE), false);
  markGuideSeen(st, GUIDE);
  assert.equal(st.get('guide'), 1);
  assert.equal(guideSeen(st, GUIDE), true);
  assert.equal(guideSeen(st, { ...GUIDE, version: 2 }), false);
  st.set('guide', 'yes');
  assert.equal(guideSeen(st, GUIDE), false); // anything but a number is "not seen"
  markGuideSeen(st, GUIDE, 'tour');
  assert.equal(st.get('tour'), 1);
  assert.equal(guideSeen(null, GUIDE), false);
  assert.doesNotThrow(() => markGuideSeen(null, GUIDE));
});

test('stepTexts picks the Touch text only on touch screens, for steps that have one', () => {
  const { t, setLang } = createI18n(STRINGS);
  assert.deepEqual(stepTexts(GUIDE.steps[1], t), { icon: '🎫', title: 'B', text: 'b keys' });
  assert.deepEqual(stepTexts(GUIDE.steps[1], t, { touch: true }), { icon: '🎫', title: 'B', text: 'b touch' });
  assert.equal(stepTexts(GUIDE.steps[0], t, { touch: true }).text, 'a');
  setLang('sv');
  assert.equal(stepTexts(GUIDE.steps[1], t, { touch: true }).text, 'ä pek');
});

test('guideMove steps forward and back, and closes after the last step or on skip', () => {
  assert.equal(guideMove(0, 3, 'next'), 1);
  assert.equal(guideMove(2, 3, 'next'), -1);
  assert.equal(guideMove(0, 3, 'back'), 0);
  assert.equal(guideMove(2, 3, 'back'), 1);
  assert.equal(guideMove(1, 3, 'first'), 0);
  assert.equal(guideMove(0, 3, 'last'), 2);
  assert.equal(guideMove(1, 3, 'skip'), -1);
  assert.equal(guideMove(1, 3, 'close'), -1);
  assert.equal(guideMove(1, 3, 'jump'), 1);
});

test('guideProblems accepts a complete guide', () => {
  assert.deepEqual(guideProblems(GUIDE, STRINGS), []);
});

test('guideProblems names what is missing', () => {
  const p = (g, s = STRINGS) => guideProblems(g, s).join('\n');
  assert.match(p(null), /must be an object/);
  assert.match(p({ ...GUIDE, version: 0 }), /version/);
  assert.match(p({ ...GUIDE, version: 1.5 }), /version/);
  assert.match(p({ version: 1, steps: GUIDE.steps.slice(0, 2) }), /3 to 7 steps, not 2/);
  assert.match(p({ version: 1, steps: [...GUIDE.steps, ...'defgh'.split('').map((k) => ({ icon: 'x', key: `g${k}` }))] }), /not 8/);
  assert.match(p({ version: 1, steps: [GUIDE.steps[0], GUIDE.steps[0], GUIDE.steps[2]] }), /repeats the key gA/);
  assert.match(p({ version: 1, steps: [{ icon: 'x' }, ...GUIDE.steps.slice(1)] }), /step 1 needs a key/);
  assert.match(p({ version: 1, steps: [{ icon: ' ', key: 'gA' }, ...GUIDE.steps.slice(1)] }), /step gA needs an icon/);
  const noTouch = { en: { ...STRINGS.en, gBTouch: '' }, sv: { ...STRINGS.sv } };
  assert.match(p(GUIDE, noTouch), /en\.gBTouch is missing/);
  const noSv = { en: STRINGS.en, sv: { ...STRINGS.sv, gCText: undefined } };
  assert.match(p(GUIDE, noSv), /sv\.gCText is missing/);
  const noKit = { en: { ...STRINGS.en, guideNext: undefined }, sv: STRINGS.sv };
  assert.match(p(GUIDE, noKit), /en\.guideNext is missing \(use withGuideStrings\)/);
});

// ---------------------------------------------------------------- kit/guidedom.js (with a stand-in for the page)

// Just enough of the DOM for the dialog: elements with children, attributes, classes, listeners and focus.
function fakePage() {
  const doc = { activeElement: null };
  class Node {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attrs = new Map(); this.listeners = {}; this.textContent = ''; this.hidden = false; this.disabled = false; this.parent = null; this.id = ''; this._cls = new Set(); }
    get className() { return [...this._cls].join(' '); }
    set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get classList() { const s = this._cls; return { contains: (c) => s.has(c), toggle: (c, on) => (on ? s.add(c) : s.delete(c)) }; }
    get isConnected() { let n = this; while (n.parent) n = n.parent; return n === doc.documentElement; }
    appendChild(c) { c.parent = this; this.children.push(c); return c; }
    replaceChildren(...kids) { this.children = []; for (const k of kids) this.appendChild(k); }
    contains(n) { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    click() { for (const fn of this.listeners.click || []) fn({ preventDefault() {} }); }
    focus() { let inert = false; for (let x = this; x; x = x.parent) if (x.hasAttribute('inert')) inert = true; if (!inert && !this.disabled) doc.activeElement = this; }
  }
  doc.documentElement = new Node('html');
  doc.head = doc.documentElement.appendChild(new Node('head'));
  doc.body = doc.documentElement.appendChild(new Node('body'));
  doc.createElement = (tag) => new Node(tag);
  doc.getElementById = (id) => { const walk = (n) => (n.id === id ? n : n.children.map(walk).find(Boolean)); return walk(doc.documentElement) || null; };
  doc.activeElement = doc.body;
  return doc;
}

// The module adds its key listener to window when it loads: give it a window that records listeners.
const winListeners = [];
globalThis.window = { addEventListener: (type, fn, capture) => winListeners.push({ type, fn, capture }) };
const { setupGuide } = await import('../kit/guidedom.js');
const press = (key, extra = {}) => {
  const e = { key, repeat: false, shiftKey: false, prevented: false, stopped: false, ...extra, preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; } };
  for (const l of winListeners) if (l.type === 'keydown') l.fn(e);
  return e;
};

function setup(opts = {}) {
  const doc = fakePage();
  const game = doc.body.appendChild(doc.createElement('div'));
  const start = game.appendChild(doc.createElement('button'));
  const already = doc.body.appendChild(doc.createElement('div'));
  already.setAttribute('inert', '');
  const storage = createStorage(memBackend(), 'g.');
  const { t } = createI18n(STRINGS);
  const closes = [];
  const guide = setupGuide({ guide: GUIDE, t, storage, doc, onClose: (how) => closes.push(how), ...opts });
  const root = () => doc.body.children.find((n) => n.className === 'kit-guide');
  const find = (cls) => { const walk = (n) => (n._cls.has(cls) ? n : n.children.map(walk).find(Boolean)); return walk(root()); };
  return { doc, game, start, already, storage, guide, closes, root, find };
}

test('the key listener is on window in the capture phase, added when the module loads', () => {
  assert.equal(winListeners.length, 1);
  assert.equal(winListeners[0].type, 'keydown');
  assert.equal(winListeners[0].capture, true);
});

test('first run: the guide opens once, makes the page inert, and is remembered when closed', () => {
  const g = setup();
  g.start.focus();
  assert.equal(g.guide.showFirstTime(), true);
  assert.equal(g.guide.open, true);
  assert.ok(g.doc.getElementById('kit-guide-style'));
  assert.equal(g.game.hasAttribute('inert'), true);
  assert.equal(g.doc.activeElement, g.find('kit-guide-next'));
  assert.equal(g.find('kit-guide-title').textContent, 'A');
  assert.equal(g.find('kit-guide-skip').textContent, 'Skip');
  assert.equal(g.find('kit-guide-back').disabled, true);
  g.find('kit-guide-skip').click();
  assert.equal(g.guide.open, false);
  assert.deepEqual(g.closes, ['skip']);
  assert.equal(g.game.hasAttribute('inert'), false);
  assert.equal(g.already.hasAttribute('inert'), true); // inert it did not set stays
  assert.equal(g.doc.activeElement, g.start); // focus goes back where it was
  assert.equal(g.storage.get('guide'), 1);
  assert.equal(g.guide.showFirstTime(), false);
});

test('Next walks the cards; the last one says Done, hides Skip and closes as done', () => {
  const g = setup();
  let once = null;
  g.guide.show({ onClose: (how) => { once = how; } });
  assert.equal(g.find('kit-guide-skip').textContent, 'Close'); // opened on purpose: Close, not Skip
  assert.equal(g.find('kit-guide-head').children[1].textContent, '1 of 3');
  g.find('kit-guide-next').click();
  assert.equal(g.find('kit-guide-title').textContent, 'B');
  assert.equal(g.find('kit-guide-back').disabled, false);
  g.find('kit-guide-next').click();
  assert.equal(g.find('kit-guide-next').textContent, 'Start the trip');
  assert.equal(g.find('kit-guide-skip').classList.contains('kit-guide-gone'), true);
  assert.equal(g.find('kit-guide-dots').children.filter((d) => d.className === 'on').length, 1);
  g.find('kit-guide-back').click();
  assert.equal(g.find('kit-guide-title').textContent, 'B');
  g.find('kit-guide-next').click(); g.find('kit-guide-next').click();
  assert.equal(g.guide.open, false);
  assert.equal(once, 'done');
  assert.deepEqual(g.closes, ['done']);
});

test('keys: arrows step, Esc closes, Tab stays inside, and nothing reaches the game', () => {
  const g = setup();
  g.guide.show();
  let e = press('ArrowRight');
  assert.ok(e.stopped && e.prevented);
  assert.equal(g.find('kit-guide-title').textContent, 'B');
  press('End');
  assert.equal(g.find('kit-guide-title').textContent, 'C');
  press('ArrowRight'); // no further than the last card: only its button closes the guide
  assert.equal(g.guide.open, true);
  press('Home'); press('ArrowLeft');
  assert.equal(g.find('kit-guide-title').textContent, 'A');
  e = press('Tab');
  assert.ok(e.prevented);
  assert.equal(g.doc.activeElement, g.find('kit-guide-skip')); // Back is disabled on the first card: Next → Skip
  e = press('p');
  assert.ok(e.stopped && !e.prevented); // the game's pause key is swallowed
  e = press(' ', { repeat: true });
  assert.ok(e.prevented); // a held key does not race through the cards
  press('Escape');
  assert.equal(g.guide.open, false);
  assert.deepEqual(g.closes, ['skip']);
  e = press('p');
  assert.equal(e.stopped, false); // closed: keys go to the game again
});

test('touch screens get the Touch text', () => {
  const g = setup({ isTouch: () => true });
  g.guide.show();
  press('ArrowRight');
  assert.equal(g.find('kit-guide-text').textContent, 'b touch');
  press('Escape');
});

test('bindButton opens the guide on a click; a second show while open does nothing', () => {
  const g = setup();
  const btn = g.game.appendChild(g.doc.createElement('button'));
  g.guide.bindButton(btn);
  btn.focus(); btn.click();
  assert.equal(g.guide.open, true);
  press('ArrowRight');
  g.guide.show();
  assert.equal(g.find('kit-guide-title').textContent, 'B');
  press('Escape');
  assert.equal(g.doc.activeElement, btn);
});

test('a guide given as a function is read again on every open', () => {
  let touchScheme = 'joystick';
  const g = setup({ guide: () => (touchScheme === 'tap' ? { ...GUIDE, steps: [{ icon: '👆', key: 'gC' }, ...GUIDE.steps.slice(1)] } : GUIDE) });
  g.guide.show();
  assert.equal(g.find('kit-guide-title').textContent, 'A');
  press('Escape');
  touchScheme = 'tap';
  g.guide.show();
  assert.equal(g.find('kit-guide-title').textContent, 'C');
  assert.equal(g.find('kit-guide-icon').textContent, '👆');
  press('Escape');
  assert.equal(g.storage.get('guide'), 1);
});
