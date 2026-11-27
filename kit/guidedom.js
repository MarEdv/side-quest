// Browser: the page half of kit/guide.js (K-11, T-6, D-27). One dialog that steps through a game's guide cards: an
// icon, a title, a short text, "2 of 5" with dots, and Skip / Back / Next (Got it on the last card).
//
// Keys while it is open: → / PageDown next, ← / PageUp back, Home / End first / last, Esc closes, Tab stays inside,
// Enter / Space press the focused button. No key reaches the game meanwhile: this module's keydown listener is added
// when the module loads, in the capture phase, so it runs before every listener a game adds later and stops the event.
// The rest of the page is made inert while the dialog is open, so pointers and focus cannot reach it either.
//
// Looks: the same card in every game. A game may tint it in its style.css with
//   --guide-accent (Next button, dots, focus ring), --guide-accent-fg, --guide-bg, --guide-fg, --guide-line.
import { guideSeen, markGuideSeen, stepTexts, guideMove } from './guide.js';

let onKey = null; // the open dialog's key handler
window.addEventListener('keydown', (e) => { if (onKey) onKey(e); }, true);

const CSS = `
.kit-guide{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;box-sizing:border-box;
  padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));
  background:rgba(4,6,10,.66);color:var(--guide-fg,#f4f1e8);font:inherit;line-height:1.4;-webkit-tap-highlight-color:transparent}
.kit-guide[hidden]{display:none}
.kit-guide-card{position:relative;box-sizing:border-box;width:min(440px,100%);max-height:100%;overflow:auto;text-align:center;
  padding:18px 18px 16px;border-radius:16px;background:var(--guide-bg,#1d2230);border:1px solid var(--guide-line,rgba(255,255,255,.16));
  box-shadow:0 18px 50px rgba(0,0,0,.5)}
.kit-guide-head{display:flex;justify-content:space-between;align-items:center;margin:0 0 4px;font-size:.8rem;opacity:.75}
.kit-guide-icon{font-size:52px;line-height:1.15;margin:2px 0 8px}
.kit-guide-title{margin:0 0 8px;font-size:1.3rem;line-height:1.25}
.kit-guide-text{margin:0 0 14px;font-size:1rem;min-height:4.2em}
.kit-guide-dots{display:flex;justify-content:center;gap:7px;margin:0 0 14px}
.kit-guide-dots i{width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.25}
.kit-guide-dots i.on{opacity:1;background:var(--guide-accent,#ffd166)}
.kit-guide-btns{display:flex;gap:8px}
.kit-guide-btns button{flex:1 1 0;min-width:0;min-height:44px;padding:8px 10px;border-radius:10px;font:inherit;font-size:1rem;font-weight:600;cursor:pointer;
  color:inherit;background:transparent;border:1px solid var(--guide-line,rgba(255,255,255,.24))}
.kit-guide-btns button:disabled{opacity:.35;cursor:default}
.kit-guide-btns .kit-guide-next{flex-grow:1.4;background:var(--guide-accent,#ffd166);color:var(--guide-accent-fg,#1b1b1b);border-color:transparent}
.kit-guide-btns .kit-guide-gone{visibility:hidden}
.kit-guide button:focus-visible{outline:3px solid var(--guide-accent,#ffd166);outline-offset:2px}
@media (max-height:460px){.kit-guide-card{padding:12px 16px}.kit-guide-icon{font-size:34px;margin:0 0 4px}
  .kit-guide-title{font-size:1.1rem;margin-bottom:4px}.kit-guide-text{min-height:0;margin-bottom:10px}.kit-guide-dots{margin-bottom:10px}}
@media (prefers-reduced-motion:no-preference){.kit-guide-card{animation:kit-guide-in .18s ease-out}}
@keyframes kit-guide-in{from{opacity:0;transform:translateY(10px) scale(.98)}}
`;

// guide: the game's { version, steps } (src/guide.js), or a function that returns it (read on every open, for a guide
// that follows settings the player can change while the page is open). t: the game's t(). storage: its kit/storage.js
// object (the seen version is kept under `key`), or null. isTouch(): true when the game shows its touch controls (steps
// with `touch` then use their Touch text). onClose(how) runs after every close, how = 'done' (the last Next) or 'skip'.
// Returns { open, show(opts), showFirstTime(opts), bindButton(element) }.
export function setupGuide({ guide, t, storage = null, key = 'guide', isTouch = () => false, onClose = () => {}, doc = document }) {
  const current = () => (typeof guide === 'function' ? guide() : guide);
  let root = null, el = null, index = 0, first = false, opener = null, then = null, shown = null;
  const madeInert = [];

  function build() {
    if (!doc.getElementById('kit-guide-style')) {
      const style = doc.createElement('style');
      style.id = 'kit-guide-style'; style.textContent = CSS;
      doc.head.appendChild(style);
    }
    const make = (tag, cls, parent) => { const n = doc.createElement(tag); if (cls) n.className = cls; parent?.appendChild(n); return n; };
    root = make('div', 'kit-guide');
    root.hidden = true;
    const card = make('div', 'kit-guide-card', root);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'kit-guide-title'); card.setAttribute('aria-describedby', 'kit-guide-text');
    const head = make('div', 'kit-guide-head', card);
    el = { card, label: make('span', '', head), count: make('span', '', head) };
    const live = make('div', '', card);
    live.setAttribute('aria-live', 'polite');
    el.icon = make('div', 'kit-guide-icon', live); el.icon.setAttribute('aria-hidden', 'true');
    el.title = make('h2', 'kit-guide-title', live); el.title.id = 'kit-guide-title';
    el.text = make('p', 'kit-guide-text', live); el.text.id = 'kit-guide-text';
    el.dots = make('div', 'kit-guide-dots', card); el.dots.setAttribute('aria-hidden', 'true');
    const btns = make('div', 'kit-guide-btns', card);
    for (const [name, action] of [['skip', 'skip'], ['back', 'back'], ['next', 'next']]) {
      const b = make('button', `kit-guide-${name}`, btns);
      b.type = 'button';
      b.addEventListener('click', () => go(action));
      el[name] = b;
    }
    doc.body.appendChild(root);
  }

  function render() {
    const steps = shown.steps, last = index === steps.length - 1;
    const s = stepTexts(steps[index], t, { touch: isTouch() });
    el.label.textContent = t('guideLabel');
    el.count.textContent = t('guideStep', { n: index + 1, total: steps.length });
    el.icon.textContent = s.icon;
    el.title.textContent = s.title;
    el.text.textContent = s.text;
    el.dots.replaceChildren(...steps.map((_, i) => { const d = doc.createElement('i'); if (i === index) d.className = 'on'; return d; }));
    el.skip.textContent = t(first ? 'guideSkip' : 'guideClose');
    el.skip.classList.toggle('kit-guide-gone', last);
    el.back.textContent = t('guideBack');
    el.next.textContent = t(last ? 'guideDone' : 'guideNext');
    const focused = doc.activeElement;
    el.back.disabled = index === 0;
    // A button that just went away (Back on the first card, Skip on the last) hands focus to Next.
    if (!root.contains(focused) || focused === doc.body || (focused === el.back && index === 0) || (focused === el.skip && last)) el.next.focus({ preventScroll: true });
  }

  function go(action) {
    if (!root || root.hidden) return;
    const to = guideMove(index, shown.steps.length, action);
    if (to < 0) close(action === 'next' ? 'done' : 'skip');
    else if (to !== index) { index = to; render(); }
  }

  const buttons = () => [el.skip, el.back, el.next].filter((b) => !b.disabled && !b.classList.contains('kit-guide-gone'));
  function keys(e) {
    e.stopImmediatePropagation();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key, total = shown.steps.length;
    if (k === 'Escape') { e.preventDefault(); go('skip'); }
    else if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); if (index < total - 1) go('next'); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); go('back'); }
    else if (k === 'Home' || k === 'End') { e.preventDefault(); go(k === 'Home' ? 'first' : 'last'); }
    else if (k === 'Tab') {
      e.preventDefault();
      const list = buttons(), i = list.indexOf(doc.activeElement);
      list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus();
    } else if (k === 'Enter' || k === ' ') {
      // A held key must not race through the cards; with focus lost (a click on the backdrop) Enter still means Next.
      if (e.repeat) e.preventDefault();
      else if (!root.contains(doc.activeElement)) { e.preventDefault(); go('next'); }
    }
  }

  function setInert(on) {
    if (on) {
      for (const n of doc.body.children) if (n !== root && !n.hasAttribute('inert')) { n.setAttribute('inert', ''); madeInert.push(n); }
    } else {
      for (const n of madeInert.splice(0)) n.removeAttribute('inert');
    }
  }

  // opts.first: the first-run wording (Skip rather than Close). opts.onClose(how): runs once, after this close.
  function show(opts = {}) {
    if (!root) build();
    if (!root.hidden) return;
    shown = current(); first = !!opts.first; then = opts.onClose || null; index = 0;
    opener = doc.activeElement;
    root.hidden = false;
    setInert(true);
    onKey = keys;
    render();
    el.next.focus({ preventScroll: true });
  }

  function close(how) {
    root.hidden = true;
    onKey = null;
    setInert(false);
    markGuideSeen(storage, shown, key);
    if (opener && opener !== doc.body && opener.isConnected && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
    opener = null;
    const once = then;
    then = null;
    once?.(how);
    onClose(how);
  }

  return {
    get open() { return !!root && !root.hidden; },
    show,
    // Opens the guide if this player has not seen this version of it yet. Returns true when it opened.
    showFirstTime(opts = {}) {
      if (guideSeen(storage, current(), key)) return false;
      show({ ...opts, first: true });
      return true;
    },
    // A click on element (the title or pause screen's Guide button) opens the guide.
    bindButton(element) { element.addEventListener('click', (e) => { e.preventDefault(); show(); }); },
  };
}
