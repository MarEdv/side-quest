// Browser: the page half of kit/story.js (L-12, K-12, D-29). One dialog that turns the pages of a game's backstory: a
// stage (sky, scene image, layers with their animations) above the page's text, "2 of 5" with dots, Back / Next, and on
// the last page a Play link into the game.
//
// Keys while it is open: → / PageDown next, ← / PageUp back, Home / End first / last, Esc closes, Tab stays inside.
// Like the guide (kit/guidedom.js), its keydown listener is added in the capture phase when the module loads and stops
// every key while the dialog is open, and the rest of the page is inert. A swipe on the stage turns the page.
//
// Looks: one card for every story, tinted by the page that uses it with --story-bg, --story-fg, --story-muted,
// --story-accent, --story-accent-fg and --story-line.
import { STORY_W, STORY_H, STORY_FACTS_KEY, resolveFacts, storyPages, storyText, storyMove, skyAt, sunAt, darkAt } from './story.js';
import { createStorage } from './storage.js';

let onKey = null; // the open dialog's key handler
window.addEventListener('keydown', (e) => { if (onKey) onKey(e); }, true);

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const pct = (v, of) => `${(v / of) * 100}%`;
const cqw = (v) => `${(v / STORY_W) * 100}cqw`;
const cqh = (v) => `${(v / STORY_H) * 100}cqh`;

const CSS = `
.kit-story{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;box-sizing:border-box;
  padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));
  background:rgba(4,6,10,.7);color:var(--story-fg,#eef0f3);font:inherit;line-height:1.45;-webkit-tap-highlight-color:transparent}
.kit-story[hidden]{display:none}
.kit-story-card{box-sizing:border-box;width:min(600px,100%);max-height:100%;overflow:auto;display:grid;grid-template-areas:"head" "stage" "page" "nav";
  border-radius:16px;background:var(--story-bg,#1e2127);border:1px solid var(--story-line,rgba(255,255,255,.14));box-shadow:0 18px 50px rgba(0,0,0,.5)}
.kit-story-head{grid-area:head;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 16px}
.kit-story-title{flex:1;min-width:0;margin:0;font-size:1rem;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kit-story-count{font-size:.8rem;color:var(--story-muted,#a3a9b4);font-variant-numeric:tabular-nums}
.kit-story-x{flex:none;width:44px;height:44px;border:0;border-radius:10px;background:transparent;color:inherit;font-size:1.3rem;line-height:1;cursor:pointer}
.kit-story-stage{grid-area:stage;position:relative;aspect-ratio:${STORY_W}/${STORY_H};max-width:100%;container-type:size;overflow:hidden;
  user-select:none;-webkit-user-select:none;touch-action:pan-y;background:#20232a}
.kit-story-world{position:absolute;inset:0}
.kit-story-sky,.kit-story-scene,.kit-story-night{position:absolute;inset:0}
.kit-story-scene{background-size:100% 100%;background-repeat:repeat-x}
.kit-story-night{background:#0a0f2c;pointer-events:none}
.kit-story-sun,.kit-story-moon{position:absolute;border-radius:50%;transform:translate(-50%,-50%)}
.kit-story-sun{width:7.5cqw;height:7.5cqw;background:#ffd866;box-shadow:0 0 0 2.5cqw rgba(255,216,102,.22)}
.kit-story-moon{left:84%;top:17%;width:4.5cqw;height:4.5cqw;background:#f3f0e1;box-shadow:0 0 0 1.5cqw rgba(243,240,225,.18)}
.kit-story-stars{position:absolute;left:0;top:0;width:.6cqw;height:.6cqw;border-radius:50%;background:#fff;
  box-shadow:7cqw 8cqh #fff,17cqw 18cqh #fff,30cqw 6cqh #fff,42cqw 15cqh #fff,54cqw 5cqh #fff,65cqw 13cqh #fff,75cqw 7cqh #fff,
  90cqw 23cqh #fff,96cqw 10cqh #fff,37cqw 25cqh #fff,60cqw 27cqh #fff,24cqw 30cqh #fff}
.kit-story-layer{position:absolute;transform:translate(-50%,-100%)}
.kit-story-body{transform-origin:50% 100%}
.kit-story-body img{display:block;height:calc(var(--s) / ${STORY_H} * 100cqh);width:auto;max-width:none}
.kit-story-emoji{display:block;font-size:calc(var(--s) / ${STORY_H} * 100cqh);line-height:1;
  font-family:"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif}
.kit-story-flip>*{transform:scaleX(-1)}
.kit-story-note{box-sizing:border-box;width:calc(var(--w) / ${STORY_W} * 100cqw);padding:2.4cqh 3cqw;border-radius:3px;white-space:pre-line;
  background:#fffdf4 repeating-linear-gradient(transparent 0 6.6cqh,#d8e3f0 6.6cqh calc(6.6cqh + 1px));color:#2a2a3a;
  font:600 5.2cqh/1.27 "Bradley Hand","Segoe Print","Chalkboard SE","Comic Sans MS",cursive;box-shadow:0 1.5cqh 4cqh rgba(0,0,0,.3);transform:rotate(-3deg)}
.kit-story-say{position:absolute;bottom:calc(100% + 2.4cqh);left:50%;transform:translateX(calc(-50% + var(--shift,0px)));width:max-content;max-width:52cqw;
  padding:1.6cqh 2.4cqw;border-radius:2.4cqw;background:#fff;color:#1d1f24;font:600 max(11px,4.8cqh)/1.3 ui-rounded,system-ui,sans-serif;
  box-shadow:0 .8cqh 2.4cqh rgba(0,0,0,.25)}
.kit-story-say::after{content:"";position:absolute;top:100%;left:calc(50% - var(--shift,0px));transform:translateX(-50%);border:1.6cqh solid transparent;border-top-color:#fff;border-bottom:0}
.kit-story-page{grid-area:page;padding:14px 18px 6px;min-height:6.6em}
.kit-story-kicker{margin:0 0 4px;font-size:.75rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--story-muted,#a3a9b4)}
.kit-story-text{margin:0;font-size:1.08rem;line-height:1.5}
.kit-story-nav{grid-area:nav;display:flex;align-items:center;gap:10px;padding:8px 14px 14px}
.kit-story-dots{flex:1;display:flex;justify-content:center;flex-wrap:wrap;gap:7px}
.kit-story-dots i{width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.25}
.kit-story-dots i.on{opacity:1;background:var(--story-accent,#f2b544)}
.kit-story-nav button,.kit-story-play{box-sizing:border-box;min-height:44px;padding:0 16px;border-radius:999px;font:inherit;font-size:.95rem;font-weight:700;
  cursor:pointer;color:inherit;background:transparent;border:1px solid var(--story-line,rgba(255,255,255,.24));display:inline-flex;align-items:center;text-decoration:none}
.kit-story-nav button:disabled{opacity:.35;cursor:default}
.kit-story-nav .kit-story-next,.kit-story-play{background:var(--story-accent,#f2b544);color:var(--story-accent-fg,#14161a);border-color:transparent}
.kit-story [hidden]{display:none}
.kit-story button:focus-visible,.kit-story a:focus-visible{outline:3px solid var(--story-accent,#f2b544);outline-offset:2px}
.kit-story-error{margin:0;padding:28px 18px;text-align:center}
@media (max-height:520px) and (min-aspect-ratio:4/3){
  .kit-story-card{width:auto;max-width:100%;grid-template-columns:auto minmax(200px,320px);grid-template-rows:auto 1fr auto;grid-template-areas:"stage head" "stage page" "stage nav"}
  .kit-story-stage{--h:min(calc(100dvh - 26px - env(safe-area-inset-top) - env(safe-area-inset-bottom)),360px);
    --w:min(calc(var(--h) * ${STORY_W} / ${STORY_H}),calc(100vw - 250px - env(safe-area-inset-left) - env(safe-area-inset-right)));
    width:var(--w);height:calc(var(--w) * ${STORY_H} / ${STORY_W});aspect-ratio:auto}
  .kit-story-page{padding:4px 14px;min-height:0;overflow:auto}
  .kit-story-text{font-size:1rem}
  .kit-story-nav{padding:6px 10px 10px;justify-content:space-between}
  .kit-story-title{white-space:normal}
  .kit-story-dots{display:none}
}
@media (prefers-reduced-motion:no-preference){.kit-story-card{animation:kit-story-in .2s ease-out}.kit-story-page.kit-story-turn{animation:kit-story-turn .35s ease-out}}
@keyframes kit-story-in{from{opacity:0;transform:translateY(10px) scale(.98)}}
@keyframes kit-story-turn{from{opacity:0;transform:translateX(12px)}}

.kit-story-p-shake .kit-story-world{animation:kit-story-quake .6s .8s ease-in-out}
.kit-story-p-zoom .kit-story-world{animation:kit-story-zoom 9s ease-out both}
.kit-story-p-travel .kit-story-scene{animation:kit-story-travel 6s linear infinite}
@keyframes kit-story-quake{20%,60%{transform:translate(-1.5cqw,.6cqh)}40%,80%{transform:translate(1.5cqw,-.6cqh)}}
@keyframes kit-story-zoom{to{transform:scale(1.1)}}
@keyframes kit-story-travel{to{background-position-x:-100cqw}}

.kit-story-a-bob>.kit-story-body{animation:kit-story-bob 1.4s ease-in-out infinite alternate}
.kit-story-a-pop>.kit-story-body{animation:kit-story-pop .55s cubic-bezier(.2,1.6,.4,1) var(--delay,0s) both}
.kit-story-a-peek>.kit-story-body{animation:kit-story-peek 2.2s ease-in-out var(--delay,0s) infinite}
.kit-story-a-sway>.kit-story-body{animation:kit-story-sway 2.4s ease-in-out infinite alternate}
.kit-story-a-sweep>.kit-story-body{transform-origin:0% 50%;animation:kit-story-sweep 2.6s ease-in-out var(--delay,0s) infinite alternate}
.kit-story-a-pulse>.kit-story-body{transform-origin:50% 50%;animation:kit-story-pulse 1.2s ease-in-out infinite alternate}
.kit-story-a-twinkle>.kit-story-body{transform-origin:50% 50%;animation:kit-story-twinkle 1.6s ease-in-out var(--delay,0s) infinite alternate}
.kit-story-a-flicker>.kit-story-body{animation:kit-story-flicker 3s linear var(--delay,0s) infinite}
.kit-story-a-shake>.kit-story-body{animation:kit-story-jitter 2s linear var(--delay,0s) infinite}
.kit-story-a-spin>.kit-story-body{transform-origin:50% 50%;animation:kit-story-spin var(--ms,2s) linear infinite}
.kit-story-a-fall{animation:kit-story-fall var(--ms,900ms) cubic-bezier(.5,0,.75,1) var(--delay,0s) both}
.kit-story-a-fall>.kit-story-body{animation:kit-story-land .5s ease-out calc(var(--delay,0s) + var(--ms,900ms)) both}
.kit-story-a-walk{animation:kit-story-move var(--ms,2s) ease-in-out var(--delay,0s) both}
.kit-story-a-walk>.kit-story-body{animation:kit-story-step .3s ease-in-out var(--delay,0s) var(--steps,6) alternate}
.kit-story-a-roll{animation:kit-story-move var(--ms,2s) ease-out var(--delay,0s) both}
.kit-story-a-roll>.kit-story-body{transform-origin:50% 50%;animation:kit-story-spin var(--ms,2s) ease-out var(--delay,0s) both}
.kit-story-a-fly{animation:kit-story-arc var(--ms,1.2s) linear var(--delay,0s) both}
.kit-story-a-fly>.kit-story-body{transform-origin:50% 50%;animation:kit-story-spin var(--ms,1.2s) linear var(--delay,0s) both}
.kit-story-a-drift{animation:kit-story-drift var(--ms,24s) linear calc(var(--delay,0s) * -1) infinite}
@keyframes kit-story-bob{to{transform:translateY(-1.2cqh)}}
@keyframes kit-story-pop{from{transform:scale(0)}}
@keyframes kit-story-peek{0%,55%,100%{transform:translateY(2cqh)}65%,88%{transform:translateY(-1cqh)}}
@keyframes kit-story-sway{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@keyframes kit-story-sweep{from{transform:rotate(-20deg)}to{transform:rotate(20deg)}}
@keyframes kit-story-pulse{to{transform:scale(1.08)}}
@keyframes kit-story-twinkle{from{opacity:.35;transform:scale(.85)}to{opacity:1;transform:scale(1.1)}}
@keyframes kit-story-flicker{0%,18%,22%,62%,64%,100%{opacity:1}20%,63%{opacity:.45}}
@keyframes kit-story-jitter{0%,4%,8%,12%{transform:translateX(-.8cqw)}2%,6%,10%{transform:translateX(.8cqw)}14%,100%{transform:none}}
@keyframes kit-story-spin{to{transform:rotate(1turn)}}
@keyframes kit-story-fall{from{translate:0 var(--fall)}}
@keyframes kit-story-land{0%{transform:scale(1.15,.8)}100%{transform:none}}
@keyframes kit-story-move{from{translate:0 0}to{translate:var(--dx) var(--dy)}}
@keyframes kit-story-step{to{transform:translateY(-1.4cqh)}}
@keyframes kit-story-arc{from{translate:0 0}50%{translate:calc(var(--dx) / 2) calc(var(--dy) / 2 - 18cqh)}to{translate:var(--dx) var(--dy)}}
@keyframes kit-story-drift{from{translate:var(--from) 0}to{translate:var(--to) 0}}
@media (prefers-reduced-motion:reduce){
  .kit-story *{animation:none!important}
  .kit-story-a-walk,.kit-story-a-roll,.kit-story-a-fly{translate:var(--dx) var(--dy)}
}
`;

// t: the page's t() (its table includes STORY_STRINGS, see withStoryStrings). lang(): the current language. storage: a
// kit/storage.js object where the dialog counts each story's visits (`story.<slug>`), or null. backend: the browser's
// localStorage (or null), to read the facts a game saved under its own prefix. load(url): the story's JSON (fetch by
// default). onClose() runs after every close.
// Returns { open, show(game), close() }; game = { slug, title, url (of story.json), href (the Play link) }.
export function setupStory({ t, lang, storage = null, backend = null, doc = document, load = defaultLoad, now = () => new Date(), onClose = () => {} }) {
  let root = null, el = null, game = null, story = null, base = '', pages = [], facts = {}, index = 0, opener = null, busy = false, tween = 0;
  const madeInert = [];

  function make(tag, cls, parent) { const n = doc.createElement(tag); if (cls) n.className = cls; parent?.appendChild(n); return n; }

  function build() {
    if (!doc.getElementById('kit-story-style')) {
      const style = make('style');
      style.id = 'kit-story-style'; style.textContent = CSS;
      doc.head.appendChild(style);
    }
    root = make('div', 'kit-story');
    root.hidden = true;
    const card = make('div', 'kit-story-card', root);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'kit-story-title'); card.setAttribute('aria-describedby', 'kit-story-text');
    const head = make('div', 'kit-story-head', card);
    el = { card };
    el.title = make('h2', 'kit-story-title', head); el.title.id = 'kit-story-title';
    el.count = make('span', 'kit-story-count', head);
    el.x = make('button', 'kit-story-x', head); el.x.type = 'button'; el.x.textContent = '✕';
    el.x.addEventListener('click', () => close());
    el.stage = make('div', 'kit-story-stage', card); el.stage.setAttribute('aria-hidden', 'true');
    el.page = make('div', 'kit-story-page', card); el.page.setAttribute('aria-live', 'polite');
    el.kicker = make('p', 'kit-story-kicker', el.page);
    el.text = make('p', 'kit-story-text', el.page); el.text.id = 'kit-story-text';
    el.error = make('p', 'kit-story-error', card);
    const nav = make('div', 'kit-story-nav', card);
    el.nav = nav;
    el.back = make('button', 'kit-story-back', nav); el.back.type = 'button';
    el.dots = make('div', 'kit-story-dots', nav); el.dots.setAttribute('aria-hidden', 'true');
    el.next = make('button', 'kit-story-next', nav); el.next.type = 'button';
    el.play = make('a', 'kit-story-play', nav);
    el.back.addEventListener('click', () => go('back'));
    el.next.addEventListener('click', () => go('next'));
    let downX = null;
    el.stage.addEventListener('pointerdown', (e) => { downX = e.clientX; });
    el.stage.addEventListener('pointercancel', () => { downX = null; });
    el.stage.addEventListener('pointerup', (e) => {
      if (downX === null) return;
      const dx = e.clientX - downX;
      downX = null;
      if (Math.abs(dx) > 40) go(dx < 0 ? (index < pages.length - 1 ? 'next' : 'stay') : 'back');
    });
    doc.body.appendChild(root);
  }

  // ---- the stage

  function setSky(hour) {
    const [top, bottom] = skyAt(hour);
    el.sky.style.background = `linear-gradient(${top}, ${bottom})`;
    const sun = sunAt(hour), dark = darkAt(hour);
    el.sun.style.left = pct(sun.x, STORY_W); el.sun.style.top = pct(sun.y, STORY_H);
    el.sun.style.opacity = String(1 - dark);
    el.moon.style.opacity = el.stars.style.opacity = String(dark);
    el.night.style.opacity = String(dark * 0.45);
  }

  function animateSky(from, to, ms) {
    const id = ++tween;
    if (reduced()) { setSky(to); return; }
    const start = performance.now();
    const step = (time) => {
      if (id !== tween) return;
      const p = Math.min(1, (time - start) / ms), e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      setSky(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function layerEl(l) {
    const [x, y] = l.at;
    const outer = make('div', 'kit-story-layer');
    const s = outer.style;
    s.left = pct(x, STORY_W); s.top = pct(y, STORY_H);
    s.setProperty('--s', String(l.size ?? 32));
    if (l.anim) outer.classList.add(`kit-story-a-${l.anim}`);
    if (l.ms) s.setProperty('--ms', `${l.ms}ms`);
    if (l.delay) s.setProperty('--delay', `${l.delay}s`);
    if (l.to) {
      s.setProperty('--dx', cqw(l.to[0] - x)); s.setProperty('--dy', cqh(l.to[1] - y));
      s.setProperty('--steps', String(2 * Math.max(1, Math.round((l.ms ?? 2000) / 600))));
    }
    if (l.anim === 'fall') s.setProperty('--fall', cqh(-(y + 40)));
    if (l.anim === 'drift') { s.setProperty('--from', cqw(-(x + 60))); s.setProperty('--to', cqw(STORY_W + 60 - x)); }
    const body = make('div', 'kit-story-body', outer);
    if (l.flip) body.classList.add('kit-story-flip');
    if (l.img) { const img = make('img', '', body); img.alt = ''; img.src = new URL(l.img, base).href; img.draggable = false; }
    else if (l.emoji) make('span', 'kit-story-emoji', body).textContent = l.emoji;
    else {
      const note = make('div', 'kit-story-note', body);
      note.style.setProperty('--w', String(l.width ?? 150));
      note.textContent = storyText(l.note, lang(), facts);
    }
    if (l.say) make('div', 'kit-story-say', outer).textContent = storyText(l.say, lang(), facts);
    return outer;
  }

  // A speech bubble that would stick out of the stage is moved sideways (its tail keeps pointing at the speaker).
  function fitBubbles() {
    const box = el.stage.getBoundingClientRect();
    for (const b of el.stage.querySelectorAll('.kit-story-say')) {
      b.style.removeProperty('--shift');
      const r = b.getBoundingClientRect(), pad = 4;
      const shift = r.left < box.left + pad ? box.left + pad - r.left : r.right > box.right - pad ? box.right - pad - r.right : 0;
      if (shift) b.style.setProperty('--shift', `${Math.round(shift)}px`);
    }
  }

  function renderStage(p) {
    tween++;
    const world = make('div', 'kit-story-world');
    el.stage.className = 'kit-story-stage' + (p.anim ? ` kit-story-p-${p.anim}` : '');
    el.stage.style.background = p.color || story.color || '';
    el.sky = make('div', 'kit-story-sky', world);
    el.stars = make('div', 'kit-story-stars', world);
    el.moon = make('div', 'kit-story-moon', world);
    el.sun = make('div', 'kit-story-sun', world);
    const hasSky = p.sky !== undefined;
    for (const n of [el.sky, el.stars, el.moon, el.sun]) n.hidden = !hasSky;
    if (p.scene) make('div', 'kit-story-scene', world).style.backgroundImage = `url("${new URL(p.scene, base).href}")`;
    el.night = make('div', 'kit-story-night', world);
    el.night.style.opacity = '0';
    for (const l of p.layers) world.appendChild(layerEl(l));
    el.stage.replaceChildren(world);
    if (hasSky) {
      const [from, to] = Array.isArray(p.sky) ? p.sky : [p.sky, p.sky];
      setSky(from);
      if (from !== to) animateSky(from, to, p.anim === 'sunset' ? 3600 : 3000);
    }
    requestAnimationFrame(fitBubbles);
  }

  // ---- pages

  function render(turn) {
    const p = pages[index], last = index === pages.length - 1, L = lang();
    renderStage(p);
    el.kicker.hidden = p.kicker === undefined;
    el.kicker.textContent = p.kicker === undefined ? '' : storyText(p.kicker, L, facts);
    el.text.textContent = storyText(p.text, L, facts);
    el.count.textContent = t('storyStep', { n: index + 1, total: pages.length });
    el.dots.replaceChildren(...pages.map((_, i) => { const d = make('i'); if (i === index) d.className = 'on'; return d; }));
    el.back.textContent = t('storyBack');
    el.next.textContent = t('storyNext');
    el.play.textContent = t('storyPlay', { title: game.title });
    const focused = doc.activeElement;
    el.back.disabled = index === 0;
    el.next.hidden = last;
    el.play.hidden = !last;
    if (turn) { el.page.classList.remove('kit-story-turn'); void el.page.offsetWidth; el.page.classList.add('kit-story-turn'); }
    // A control that just went away (Back on the first page, Next on the last) hands focus on.
    if (!root.contains(focused) || (focused === el.back && index === 0) || (focused === el.next && last)) (last ? el.play : el.next).focus({ preventScroll: true });
  }

  function go(action) {
    if (!root || root.hidden || !pages.length) return;
    const to = storyMove(index, pages.length, action);
    if (to < 0) { if (action === 'close') close(); return; }
    if (to !== index) { index = to; render(true); }
  }

  const controls = () => (el.nav.hidden ? [el.x] : [el.x, el.back, el.next, el.play].filter((b) => !b.hidden && !b.disabled));
  function keys(e) {
    e.stopImmediatePropagation();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); close(); }
    else if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); if (index < pages.length - 1) go('next'); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); go('back'); }
    else if (k === 'Home' || k === 'End') { e.preventDefault(); go(k === 'Home' ? 'first' : 'last'); }
    else if (k === 'Tab') {
      e.preventDefault();
      const list = controls(), i = list.indexOf(doc.activeElement);
      list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus();
    } else if ((k === 'Enter' || k === ' ') && e.repeat) e.preventDefault(); // a held key does not race through the pages
  }

  function setInert(on) {
    if (on) {
      for (const n of doc.body.children) if (n !== root && !n.hasAttribute('inert')) { n.setAttribute('inert', ''); madeInert.push(n); }
    } else {
      for (const n of madeInert.splice(0)) n.removeAttribute('inert');
    }
  }

  function readSaved(prefix) {
    if (!prefix || !backend) return null;
    return createStorage(backend, prefix).get(STORY_FACTS_KEY);
  }

  // Opens a game's story: loads it, works out the facts, shows the first page. A failed load shows a message instead.
  async function show(g) {
    if (busy || (root && !root.hidden)) return;
    busy = true;
    if (!root) build();
    game = g;
    opener = doc.activeElement;
    let failed = false;
    try {
      story = await load(g.url);
      base = new URL('.', new URL(g.url, doc.baseURI)).href;
      const key = `story.${g.slug}`, seen = storage?.get(key);
      const visits = Number.isInteger(seen) && seen > 0 ? seen : 0;
      facts = resolveFacts(story, { saved: readSaved(story.prefix), visits, hour: now().getHours(), lang: lang() });
      pages = storyPages(story, facts);
      if (!pages.length) throw new Error('no pages');
      storage?.set(key, visits + 1);
    } catch {
      failed = true;
      pages = [];
    }
    busy = false;
    index = 0;
    el.title.textContent = g.title;
    el.play.href = g.href;
    el.error.textContent = t('storyError');
    el.error.hidden = !failed;
    for (const n of [el.stage, el.page, el.nav, el.count]) n.hidden = failed;
    el.x.setAttribute('aria-label', t('storyClose'));
    el.x.title = t('storyClose');
    root.hidden = false;
    setInert(true);
    onKey = keys;
    if (failed) el.x.focus({ preventScroll: true });
    else render(false);
  }

  function close() {
    if (!root || root.hidden) return;
    tween++;
    root.hidden = true;
    el.stage.replaceChildren();
    onKey = null;
    setInert(false);
    if (opener && opener !== doc.body && opener.isConnected && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
    opener = null;
    onClose();
  }

  return {
    get open() { return !!root && !root.hidden; },
    show,
    close,
  };
}

async function defaultLoad(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
