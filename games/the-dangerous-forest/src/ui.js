// DOM overlays (browser only): the title, smith, pause and end screens, the in-game HUD (chips, clock, health, toasts) and the
// debug line. Everything dynamic is built from t() in the current language and rebuilt on every language switch.
import { CFG, LAYERS } from './config.js';
import { t, clock } from './i18n.js';
import { phaseInfo, clockPos } from './cycle.js';
import { doorDir, recipeList } from './smith.js';
import { layerAt } from './world.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['title', 'smith', 'pause', 'end'];

// What each item looks like in a chip: a coloured gem, or an emoji.
const GEM_COLOUR = { amethyst: '#b36cff', topaz: '#ffa63c', emerald: '#3fd47a', sapphire: '#4a8cff', ruby: '#ff4d5e', diamond: '#e8fbff', iron: '#b5643a' };
const EMOJI = { wood: '🪵', stone: '🪨', teeth: '🦷', heart: '💖', mushroom: '🍄' };
const itemIcon = (k) => (GEM_COLOUR[k] ? `<span class="gem" style="background:${GEM_COLOUR[k]}"></span>` : EMOJI[k] || '');

export function createUI(h) {
  const el = {
    day: $('hudDay'), clock: $('hudClock'), clockDot: $('clockDot'), clockText: $('clockText'), track: document.querySelector('#hudClock .track'),
    health: $('hudHealth'), hpFill: $('hpFill'), hpText: $('hpText'), score: $('hudScore'), belt: $('hudBelt'),
    notice: $('notice'), toasts: $('toasts'), debug: $('debugLine'),
  };
  let current = null;
  const cache = new Map();
  // Writes only when the value changed (the HUD updates every frame).
  const set = (key, value, write) => { if (cache.get(key) !== value) { cache.set(key, value); write(value); } };

  // ---- screens
  function show(name) {
    current = name;
    for (const s of SCREENS) $(s).hidden = s !== name;
    const first = { title: $('continueBtn').hidden ? 'startBtn' : 'continueBtn', smith: 'smithCloseBtn', pause: 'resumeBtn', end: 'againBtn' }[name];
    if (first) $(first).focus({ preventScroll: true });
    if (name === 'smith') { // the list is longer than the panel: show the first recipe that can be made now (D17)
      const list = $('recipeList'), ready = list.querySelector('li.ready');
      list.scrollTop = ready ? Math.max(0, ready.offsetTop - list.offsetTop - 6) : 0;
    }
  }
  function hide() { current = null; for (const s of SCREENS) $(s).hidden = true; document.activeElement?.blur?.(); }

  $('startBtn').addEventListener('click', () => h.start());
  $('continueBtn').addEventListener('click', () => h.continueGame());
  $('resumeBtn').addEventListener('click', () => h.resume());
  $('soundBtn').addEventListener('click', () => h.toggleSound());
  $('quitBtn').addEventListener('click', () => h.quit());
  $('againBtn').addEventListener('click', () => h.start());
  $('endTitleBtn').addEventListener('click', () => h.quit());
  $('smithCloseBtn').addEventListener('click', () => h.closeSmith());
  $('fastBtn').addEventListener('click', () => h.toggleFast());
  $('skipBtn').addEventListener('click', () => h.skipToDusk());
  // Pause also reacts on pointerdown (a finger on the D-pad must not block it); `click` stays for Enter / Space.
  $('pauseBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); h.pause(); });
  $('pauseBtn').addEventListener('click', () => h.pause());

  const scoreList = (list, me = 0) => {
    if (!list.length) return `<p class="small">${esc(t('noScores'))}</p>`;
    return `<ol class="scores">${list.map((e, i) => `<li${me === i + 1 ? ' class="me"' : ''}>${esc(t(e.won ? 'scoreRowWon' : 'scoreRow', {
      score: e.score, days: e.days, difficulty: t(`diff_${e.difficulty}`) }))}${e.date ? ` <span class="small">${esc(e.date)}</span>` : ''}</li>`).join('')}</ol>`;
  };

  function renderTitle({ scores, controls, flags, saveDay, saved = true }) {
    $('titleNote').textContent = t('notSaved'); $('titleNote').hidden = saved; // storage unavailable (S-4)
    $('bestScores').innerHTML = `<h3>${esc(t('bestScores'))}</h3>${scoreList(scores)}`;
    $('controlsHelp').textContent = controls;
    $('flagsLine').textContent = flags;
    $('flagsLine').hidden = !flags;
    $('continueBtn').hidden = !saveDay;
    if (saveDay) $('continueBtn').textContent = t('continue', { n: saveDay });
    $('startBtn').classList.toggle('secondary', !!saveDay);
  }
  function renderPause(soundOn) { $('soundBtn').textContent = t(soundOn ? 'soundOn' : 'soundOff'); }

  function renderEnd({ summary: s, rank, list, debug, saved = true }) {
    $('endTitle').textContent = t(s.won ? 'endWon' : 'endForest');
    $('endText').textContent = t(s.won ? 'endWonText' : 'endForestText');
    $('endScore').textContent = s.score;
    const stat = (label, value, cls = '') => `<div${cls ? ` class="${cls}"` : ''}>${esc(label)}<b>${esc(String(value))}</b></div>`;
    const b = s.best;
    const gear = [t(`pick_${b.pick}`), t(`weapon_${b.weapon}`), t(`armour_${b.armour}`), t(`lantern_${b.lantern}`), b.key ? t('keyOwned') : ''].filter(Boolean).join(' · ');
    $('endStats').innerHTML = [
      stat(t('endDays'), s.days), stat(t('endGems'), s.gems), stat(t('endZombies'), s.kills), stat(t('endDeepest'), t(`layer_${s.deepest}`)),
      s.won ? stat(t('endTreasure'), s.bonus ? `${s.treasure} + ${s.bonus}` : s.treasure, 'span2') : '', stat(t('endGear'), gear, 'span2'),
    ].join('');
    $('endRank').textContent = debug ? t('debugRun') : rank ? t('newBest', { rank }) : '';
    $('endNote').textContent = t('notSaved'); $('endNote').hidden = debug || saved; // storage unavailable: the rank lives in memory only
    $('endBest').innerHTML = debug ? '' : `<h3>${esc(t('bestScores'))}</h3>${scoreList(list, rank)}`;
  }

  // ---- the smith's panel (SM-1, SM-2): the chest and every recipe; the game is paused while it is open
  const costHtml = (cost, have) => Object.entries(cost).map(([k, n]) => `<span class="${have[k] >= n ? 'yes' : 'no'}">${n} ${esc(t(`item_${k}`))}</span>`).join(', ');
  function renderSmith(s, line, focusId = null) {
    const lineText = line ? t(line.key, line.dirKey ? { dir: t(line.dirKey) } : line.vars) : t('smithGreet');
    $('smithLine').textContent = lineText;
    const owned = CFG.items.filter((k) => s.chest[k] > 0);
    $('chestList').innerHTML = owned.length
      ? owned.map((k) => `<span class="chip" title="${esc(t(`item_${k}`))}">${itemIcon(k)} ${s.chest[k]} ${esc(t(`item_${k}`))}</span>`).join('')
      : '<span class="small">–</span>';
    $('recipeList').innerHTML = recipeList(s).map((r) => {
      const missing = Object.entries(r.missing).map(([k, n]) => `${n} ${t(`item_${k}`)}`).join(', ');
      const status = r.status === 'owned' ? t('statusOwned') : r.status === 'locked' ? t('statusLocked') : r.status === 'missing' ? t('statusMissing', { cost: missing }) : '';
      const cost = esc(t('recipeCost', { cost: '@@' })).replace('@@', costHtml(r.cost, s.chest));
      return `<li class="${r.status}"><span class="name">${esc(t(`recipe_${r.id}`))}</span><span class="desc">${esc(t(`recipeDesc_${r.id}`))}</span>`
        + `<span class="cost">${cost}</span><span class="status">${esc(status)}</span>`
        + `<button type="button" data-id="${r.id}" aria-disabled="${r.status === 'ready' ? 'false' : 'true'}">${esc(t('smithMake'))}</button></li>`;
    }).join('');
    if (focusId) { const b = $('recipeList').querySelector(`button[data-id="${focusId}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  $('recipeList').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.getAttribute('aria-disabled') === 'false') h.make(b.dataset.id);
  });
  // Arrow keys walk through the Make buttons and Close (they stay focusable when greyed out, so every recipe can be read).
  $('smith').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const list = [...$('smith').querySelectorAll('#recipeList button, #smithCloseBtn')];
    const i = list.indexOf(document.activeElement);
    const next = list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length];
    e.preventDefault(); next?.focus({ preventScroll: false });
  });

  // ---- HUD
  function hudVisible(v) { $('hud').hidden = !v; }
  function resetHud() { cache.clear(); el.toasts.innerHTML = ''; el.notice.textContent = ''; }

  // The clock bar's colours follow the length of the day: day, dusk, night.
  const trackBg = (len) => {
    const tot = len.day + len.night, d = (len.day - len.dusk) / tot * 100, n = len.day / tot * 100;
    return `linear-gradient(90deg, #7ec8f5 0%, #7ec8f5 ${d}%, #ff8a3c ${d + (n - d) * 0.5}%, #3b3470 ${n}%, #0c1030 ${n + 6}%, #0c1030 92%, #f0a070 100%)`;
  };

  function hud(s) {
    const p = s.player, c = s.cycle;
    set('day', c.day, (v) => { el.day.textContent = t('hudDay', { n: v }); });
    const info = phaseInfo(c);
    set('clockText', `${c.phase}|${clock(info.left)}`, () => { el.clockText.textContent = `${t(`phase_${c.phase}`)} ${clock(info.left)}`; el.clock.setAttribute('aria-label', t('hudClock')); });
    set('track', `${c.len.day}|${c.len.night}`, () => { el.track.style.background = trackBg(c.len); });
    const pos = Math.round(clockPos(c) * 1000) / 10;
    set('dot', `${pos}|${c.t < c.len.day}`, () => { el.clockDot.style.left = `${pos}%`; el.clockDot.textContent = c.t < c.len.day ? '☀️' : '🌙'; });
    const frac = Math.max(0, p.hp / p.maxHp);
    set('hp', `${Math.round(p.hp)}`, () => {
      el.hpFill.style.width = `${Math.round(frac * 100)}%`; el.hpText.textContent = `❤ ${Math.ceil(p.hp)}`;
      el.health.className = `chip ${frac < 0.3 ? 'low' : frac < 0.6 ? 'mid' : ''}`; el.health.setAttribute('aria-label', `${t('hudHealth')} ${Math.ceil(p.hp)}`);
    });
    set('score', s.score, (v) => { el.score.innerHTML = `⭐ <span class="lbl">${esc(t('hudScore'))}</span>${v}`; });

    // the belt: what you carry, what you own, where you are
    const chips = [];
    for (const k of CFG.items) if (s.pack[k] > 0) chips.push(`<span class="chip" title="${esc(t(`item_${k}`))}">${itemIcon(k)} ${s.pack[k]}</span>`);
    const g = s.gear;
    chips.push(`<span class="chip" title="${esc(t(`pick_${g.pick}`))}">⛏ ${g.pick}</span>`, `<span class="chip" title="${esc(t(`weapon_${CFG.weapons[g.weapon].id}`))}">⚔ ${g.weapon}</span>`,
      `<span class="chip" title="${esc(t(`armour_${g.armour}`))}">🛡 ${g.armour}</span>`, `<span class="chip" title="${esc(t(`lantern_${g.lantern}`))}">🏮 ${g.lantern}</span>`);
    if (g.key) chips.push(`<span class="chip hot" title="${esc(t('keyOwned'))}">🗝</span>`);
    chips.push(`<span class="chip" title="${esc(t('hudPotions', { n: p.potions }))}">🧪 ${p.potions}</span>`, `<span class="chip" title="${esc(t('hudLadders', { n: p.ladders }))}">🪜 ${p.ladders}</span>`);
    if (p.mode === 'mine') chips.push(`<span class="chip">${esc(t(`layer_${LAYERS[layerAt(p.y)]}`))} · ${esc(t('hudDepth', { n: p.y + 1 }))}</span>`);
    if (p.recall > 0) chips.push(`<span class="chip hot">${esc(t('hudRecall', { n: Math.max(1, Math.ceil(CFG.mine.recall - p.recall)) }))}</span>`);
    if (g.key) chips.push(`<span class="chip hot">🗝 ${esc(t('hudDoor', { dir: t(doorDir(s)) }))}</span>`);
    const html = chips.join('');
    set('belt', html, (v) => { el.belt.innerHTML = v; });
    set('notice', s.fast ? (s.fainted ? 'fainted' : 'fast') : '', (v) => { el.notice.textContent = v ? t(v === 'fainted' ? 'hudFainted' : 'hudFast') : ''; });
  }

  // kind: 'good' | 'bad' | 'info'. At most 3 toasts at once, each fades after ~2.4 s.
  function toast(msg, kind = 'info') {
    for (const o of el.toasts.children) if (o.textContent === msg && !o.classList.contains('out')) return; // the same message is not stacked
    const n = document.createElement('div');
    n.className = `toast ${kind}`; n.textContent = msg;
    el.toasts.appendChild(n);
    while (el.toasts.children.length > 3) el.toasts.firstChild.remove();
    setTimeout(() => n.classList.add('out'), 2200);
    setTimeout(() => n.remove(), 2700);
  }

  return {
    get current() { return current; },
    show, hide, renderTitle, renderPause, renderEnd, renderSmith, hudVisible, resetHud, hud, toast,
    setDebug(v) { el.debug.textContent = v; },
    showDebugButtons(v) { $('fastBtn').hidden = !v; $('skipBtn').hidden = !v; },
    markFast(on) { $('fastBtn').classList.toggle('on', on); },
  };
}

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
