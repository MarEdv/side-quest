// Keyboard + touch input (K-1, K-2, K-3; browser only). read() returns one input object for a fixed step:
//   { left, right, up, down, attack, jump, recallHeld, attackPressed, jumpPressed, interactPressed, ladderPressed, potionPressed }
// The held parts reflect the keys and fingers now; the edges stay set until read() hands them out once, so a quick tap is
// never lost and never counted twice (latched for exactly one step). The caller calls read() once per frame that runs a
// step and passes `held(inp)` to any further steps of that frame. While isBlocked() is true (a menu is open) nothing is
// recorded, so no input leaks into the game.
const KEYS = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  attack: ['Space', 'KeyJ'], recall: ['KeyR'],
};
const PRESS = { KeyE: 'interactPressed', KeyL: 'ladderPressed', KeyQ: 'potionPressed' };
const ALL_KEYS = new Set([...Object.values(KEYS).flat(), ...Object.keys(PRESS)]);
const EDGES = ['attackPressed', 'jumpPressed', 'interactPressed', 'ladderPressed', 'potionPressed'];

// Touch controls show on coarse-pointer devices (auto), always (on) or never (off).
export const touchActive = (mode, hasTouch) => (mode === 'on' ? true : mode === 'off' ? false : !!hasTouch);

// The same step without the edges: for the 2nd.. steps of a frame.
export const held = (i) => ({ left: i.left, right: i.right, up: i.up, down: i.down, attack: i.attack, jump: i.jump, recallHeld: i.recallHeld });

export function createInput({ touchMode = 'auto', isBlocked = () => false, onPause = () => {}, onUseKey = () => {} } = {}) {
  const keys = new Set();
  const pad = new Map();          // pointerId -> { left, right, up, down } (the D-pad is read from where the finger is)
  const fingers = new Map();      // pointerId -> button name ('attack', 'jump', 'recall', 'smith', 'ladder', 'potion')
  const edge = Object.fromEntries(EDGES.map((k) => [k, false]));
  let hasTouch = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0;
  const listeners = new Set();
  const notify = () => listeners.forEach((f) => f(touchActive(touchMode, hasTouch)));
  const touchEl = document.getElementById('touch');
  const dpad = document.getElementById('dpad');
  const padBtns = Object.fromEntries([...dpad.querySelectorAll('button')].map((b) => [b.dataset.d, b]));
  const btns = {
    attack: document.getElementById('attackBtn'), jump: document.getElementById('jumpBtn'), recall: document.getElementById('recallBtn'),
    smith: document.getElementById('smithBtn'), ladder: document.getElementById('ladderBtn'), potion: document.getElementById('potionBtn'),
  };
  const EDGE_OF = { attack: 'attackPressed', jump: 'jumpPressed', smith: 'interactPressed', ladder: 'ladderPressed', potion: 'potionPressed' };

  const anyKey = (codes) => codes.some((c) => keys.has(c));
  const padHas = (d) => [...pad.values()].some((v) => v[d]);
  const fingerHas = (name) => [...fingers.values()].includes(name);
  const paint = () => {
    for (const d of Object.keys(padBtns)) padBtns[d].classList.toggle('on', padHas(d));
    for (const [name, b] of Object.entries(btns)) b.classList.toggle('on', fingerHas(name));
  };
  const clearAll = () => { keys.clear(); pad.clear(); fingers.clear(); paint(); };

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const c = e.code;
    if (c === 'KeyP' || c === 'Escape') { if (!e.repeat) { e.preventDefault(); onPause(); } return; }
    if (isBlocked()) {
      // A key still held from play (Space while fighting) auto-repeats into the menu that just opened: it must not press
      // the focused button (Play again on the end screen) when it is let go (D17).
      if (e.repeat && (c === 'Space' || c === 'Enter' || c === 'NumpadEnter')) { e.preventDefault(); return; }
      if (c === 'KeyE' && !e.repeat) onUseKey();
      return;
    } // E closes the smith's panel; menus keep their own keys
    if (!ALL_KEYS.has(c)) return;
    e.preventDefault();
    if (!e.repeat) {
      if (PRESS[c]) edge[PRESS[c]] = true;
      else if (KEYS.attack.includes(c)) edge.attackPressed = true;
    }
    keys.add(c);
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); });
  // Keys and fingers released while the page was in the background never send their up event.
  window.addEventListener('blur', clearAll);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') clearAll(); });

  const begin = (e) => { if (!hasTouch && e.pointerType !== 'mouse') { hasTouch = true; notify(); } };
  const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } };

  // D-pad: the finger's offset from the pad's middle gives the directions (both axes at once, so diagonals work and
  // sliding from one arrow to another needs no new touch).
  const dirs = (e) => {
    const r = dpad.getBoundingClientRect(), dead = r.width * 0.12;
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    return { left: dx < -dead, right: dx > dead, up: dy < -dead, down: dy > dead };
  };
  dpad.addEventListener('pointerdown', (e) => {
    if (isBlocked()) return;
    e.preventDefault(); begin(e); capture(dpad, e);
    pad.set(e.pointerId, dirs(e)); paint();
  });
  dpad.addEventListener('pointermove', (e) => { if (pad.has(e.pointerId)) { e.preventDefault(); pad.set(e.pointerId, dirs(e)); paint(); } });
  const padUp = (e) => { if (pad.delete(e.pointerId)) paint(); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) dpad.addEventListener(t, padUp);

  // Buttons: a finger holds one while it is down on it; a press also sets the edge for that button.
  for (const [name, btn] of Object.entries(btns)) {
    btn.addEventListener('pointerdown', (e) => {
      if (isBlocked()) return;
      e.preventDefault(); begin(e); capture(btn, e);
      if (EDGE_OF[name]) edge[EDGE_OF[name]] = true;
      fingers.set(e.pointerId, name); paint();
    });
    const up = (e) => { if (fingers.delete(e.pointerId)) paint(); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, up);
  }

  // No page scroll / zoom / selection while playing (iOS Safari ignores touch-action in places).
  const block = (e) => { if (!(e.target && e.target.closest && e.target.closest('.screen'))) e.preventDefault(); };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', block, { passive: false });
  document.addEventListener('contextmenu', (e) => { if (touchActive(touchMode, hasTouch)) e.preventDefault(); });
  document.addEventListener('touchstart', () => { if (!hasTouch) { hasTouch = true; notify(); } }, { passive: true });

  return {
    read() {
      const dir = (d) => anyKey(KEYS[d]) || padHas(d);
      const out = {
        left: dir('left'), right: dir('right'), up: dir('up') || fingerHas('jump'), down: dir('down'),
        attack: anyKey(KEYS.attack) || fingerHas('attack'), jump: fingerHas('jump'), recallHeld: anyKey(KEYS.recall) || fingerHas('recall'),
        ...edge,
      };
      if (out.left && out.right) out.left = out.right = false;
      if (out.up && out.down) out.up = out.down = false;
      for (const k of EDGES) edge[k] = false;
      return out;
    },
    // Drop everything held and pending (a menu opened, the game started).
    reset() { clearAll(); for (const k of EDGES) edge[k] = false; },
    touchActive: () => touchActive(touchMode, hasTouch),
    onTouchChange(f) { listeners.add(f); },
    showTouch(v) { touchEl.hidden = !v; document.body.classList.toggle('touch', !!v); },
    // Which context buttons show: { smith, ladder, potion, recall } booleans.
    setContext(c) { for (const k of ['smith', 'ladder', 'potion', 'recall']) if (btns[k].hidden === !!c[k]) btns[k].hidden = !c[k]; },
  };
}
