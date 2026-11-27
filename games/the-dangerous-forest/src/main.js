// Browser glue: the fixed-step loop, screens and wiring of the pure game (src/game.js) to the canvas, input, audio and the DOM
// overlays. Saves at every dawn and on quitting (S-2); debug games are neither saved nor recorded (S-4). Flags: docs/FLAGS.md.
import { parseFlags } from './flags.js';
import { randomSeed } from './kit/rng.js';
import { setupLang } from './kit/langdom.js';
import { setupGuide } from './kit/guidedom.js';
import { GUIDE } from './guide.js';
import { createGame, step } from './game.js';
import { CFG } from './config.js';
import { createStorage } from './storage.js';
import { recordRun, loadScores } from './scores.js';
import { serialize, restore, SAVE_KEY } from './save.js';
import { make as makeItem } from './smith.js';
import { inCamp, nearSmith } from './surface.js';
import { createRenderer } from './render.js';
import { createInput, held } from './input.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { i18n, t, backHref } from './i18n.js';

const flags = parseFlags(location.search);
let backend = null;
try { backend = window.localStorage; } catch { /* blocked storage: play in memory */ }
const storage = createStorage(backend);
const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const audio = createAudio({ enabled: flags.sound });
const DT = CFG.dt;
document.body.classList.toggle('debug', flags.debug);

let state = null;
let preview = null;         // a still camp behind the title screen
let phase = 'title';        // title | play | pause | smith | ending | end
let soundOn = flags.sound;
let acc = 0, speed = 1, endTimer = 0, lastRank = 0, digT = 0, smithLine = null;

const input = createInput({
  touchMode: flags.touch, isBlocked: () => phase !== 'play',
  onPause: () => (phase === 'play' ? pause() : phase === 'pause' ? resume() : phase === 'smith' ? closeSmith() : null),
  onUseKey: () => { if (phase === 'smith') closeSmith(); },
});

const ui = createUI({
  start, continueGame, pause, resume, quit, toggleSound, closeSmith, make,
  toggleFast() { speed = speed === 1 ? 4 : 1; ui.markFast(speed !== 1); },
  skipToDusk,
});

// Language: ?lang= from the launcher, else the saved choice, else the browser's (kit/langdom.js).
const setBackLink = () => { document.getElementById('backLink').href = backHref(); };
const lang = setupLang(i18n, {
  storage, key: 'lang',
  onChange() {
    setBackLink(); ui.resetHud();
    if (phase === 'title') showTitle(); else if (phase === 'pause') ui.renderPause(soundOn); else if (phase === 'end') showEnd(); else if (phase === 'smith') ui.renderSmith(state, smithLine);
  },
});
lang.bindSwitch(document.getElementById('langSwitch'));
lang.apply();
setBackLink();

// The guide (T-6, D18): opens by itself the first time the game is opened, and from the Guide buttons on the title and
// pause screens. While it is open no key or tap reaches the game (src/kit/guidedom.js).
const guide = setupGuide({ guide: GUIDE, t, storage, isTouch: () => input.touchActive() });
guide.bindButton(document.getElementById('guideBtn'));
guide.bindButton(document.getElementById('pauseGuideBtn'));

const flagsText = () => {
  const bits = [];
  if (flags.cycle !== 'normal') bits.push(t('flagShort'));
  if (flags.nightfall === 'pullout') bits.push(t('flagPullout'));
  if (flags.climb === 'ladders') bits.push(t('flagLadders'));
  if (flags.death === 'hard') bits.push(t('flagHard'));
  if (!flags.fog) bits.push(t('flagNoFog'));
  if (flags.difficulty !== 'normal') bits.push(t('flagDifficulty', { difficulty: t(`diff_${flags.difficulty}`) }));
  if (flags.seed !== null) bits.push(t('flagSeed', { n: flags.seed }));
  if (flags.debug) bits.push(t('flagDebug'));
  return bits.length ? t('flags', { list: bits.join(' · ') }) : '';
};

// ---------- saving (S-2): a bad or missing save is simply not offered
const savedGame = () => {
  if (flags.debug) return null;
  const data = storage.get(SAVE_KEY, null);
  return data ? restore(data, flags) : null;
};
function save() { if (!flags.debug && state && !state.ended) storage.set(SAVE_KEY, serialize(state)); }

// ---------- screens
function showTitle() {
  phase = 'title'; state = null;
  ui.hudVisible(false); input.showTouch(false); ui.showDebugButtons(false);
  if (!preview) { preview = createGame(flags, flags.seed ?? 7); preview.cycle.t = 40; }
  const sg = savedGame();
  ui.renderTitle({ scores: loadScores(storage), controls: t(input.touchActive() ? 'controlsTouch' : 'controlsKeys'), flags: flagsText(), saveDay: sg ? sg.cycle.day : 0, saved: flags.debug || storage.persistent });
  ui.show('title');
}

function begin(s) {
  state = s;
  acc = 0; endTimer = 0; lastRank = 0; digT = 0; smithLine = null;
  phase = 'play';
  ui.hide(); ui.resetHud();
  ui.hudVisible(true); input.showTouch(input.touchActive()); ui.showDebugButtons(flags.debug); ui.markFast(speed !== 1);
  input.reset(); renderer.resize(); renderer.reset();
  audio.unlock();
  collect(state.events);
}
// A new game replaces an older save at once (D17): Continue would otherwise bring back a game the player left behind.
function start() { if (!flags.debug) storage.remove(SAVE_KEY); begin(createGame(flags, flags.seed ?? randomSeed())); }
function continueGame() { const sg = savedGame(); if (sg) begin(sg); else start(); }

// Debug only: jump to the moment just before dusk (the next step crosses into it).
function skipToDusk() { const c = state?.cycle; if (c && c.phase === 'day') c.t = Math.max(c.t, c.len.day - c.len.dusk - 0.02); }

function pause() {
  if (phase !== 'play') return;
  phase = 'pause'; input.reset();
  ui.renderPause(soundOn); ui.show('pause');
}
function resume() {
  if (phase !== 'pause') return;
  phase = 'play'; ui.hide(); input.reset(); acc = 0; audio.unlock();
}
function quit() { save(); ui.hide(); showTitle(); }
function toggleSound() { soundOn = !soundOn; audio.enabled = soundOn; if (soundOn) audio.unlock(); ui.renderPause(soundOn); }

// The smith's panel pauses the game (SM-1): the loop only steps while phase is 'play'.
function openSmith(line) {
  smithLine = line; phase = 'smith'; input.reset();
  ui.renderSmith(state, line); ui.show('smith');
}
function closeSmith() {
  if (phase !== 'smith') return;
  phase = 'play'; ui.hide(); input.reset(); acc = 0;
}
function make(id) {
  if (phase !== 'smith' || !makeItem(state, id)) return;
  collect(state.events);
  ui.renderSmith(state, smithLine, id);
}

function showEnd() {
  const s = state.summary;
  phase = 'end'; ui.hudVisible(false); input.showTouch(false); ui.showDebugButtons(false);
  ui.renderEnd({ summary: s, rank: lastRank, list: loadScores(storage), debug: flags.debug, saved: storage.persistent });
  ui.show('end');
}

// ---------- events -> sounds, toasts and effects (after every step)
function collect(events) {
  renderer.fx(events, state);
  for (const ev of events) {
    switch (ev.type) {
      case 'dusk': audio.play('bell'); ui.toast(t('toastDusk'), 'bad'); break;
      case 'night': ui.toast(t('toastNight'), 'bad'); break;
      case 'dawn': ui.toast(t('toastDawn', { n: ev.day }), 'good'); save(); break;
      case 'stone':
        if (ev.state === 'closing') { audio.play('roll'); ui.toast(t('toastStoneRolls'), 'info'); } else if (ev.state === 'opening') { audio.play('roll'); ui.toast(t('toastStoneOpen'), 'info'); }
        break;
      case 'stoneBlocked': ui.toast(t('toastStoneBlocked'), 'info'); break;
      case 'lockin': ui.toast(t('toastLockin'), 'info'); break;
      case 'pulled': ui.toast(t('toastPulled'), 'info'); break;
      case 'recall': ui.toast(t('toastRecall'), 'info'); break;
      case 'bank': ui.toast(t('toastBank'), 'good'); break;
      case 'smith': if (phase === 'play') openSmith(ev.line); break;
      case 'swing': audio.play('swing'); break;
      case 'chop': audio.play('chop'); break;
      case 'chopped': ui.toast(t('toastChop', { n: ev.n }), 'good'); break;
      case 'mushroom': audio.play('potion'); ui.toast(t('toastMushroom'), 'good'); break;
      case 'loot': audio.play('gem'); ui.toast(t('toastItem', { n: ev.n, item: t(`item_${ev.item}`) }), 'good'); break;
      case 'drop': audio.play('drop'); break;
      case 'hit': audio.play('hit'); break;
      case 'kill': audio.play('hit'); break;
      case 'stomp': ui.toast(t('toastStomp'), 'bad'); break;
      case 'hurt':
        audio.play('hurt');
        if (ev.source === 'fall') ui.toast(t('toastFall', { n: ev.amount }), 'bad');
        break;
      case 'dig': audio.play('dig'); if (ev.item) ui.toast(t('toastItem', { n: 1, item: t(`item_${ev.item}`) }), ev.item === 'stone' ? 'info' : 'good'); break;
      case 'gem': audio.play('gem'); break;
      case 'tooHard': ui.toast(t('toastTooHard', { tool: t(`pick_${ev.need}`) }), 'info'); break;
      case 'doorLocked': ui.toast(t('toastDoorLocked'), 'info'); break;
      case 'blocked': ui.toast(t('toastBlocked'), 'info'); break;
      case 'door': audio.play('gem'); ui.toast(t('toastDoorOpen'), 'good'); break;
      case 'ladder': ui.toast(t('toastLadder'), 'info'); break;
      case 'noLadders': ui.toast(t('toastNoLadders'), 'info'); break;
      case 'potion': audio.play('potion'); ui.toast(t('toastPotion'), 'good'); break;
      case 'noPotion': ui.toast(t('toastNoPotion'), 'info'); break;
      case 'craft': audio.play('craft'); ui.toast(t('toastCraft', { name: t(`recipe_${ev.id}`) }), 'good'); break;
      case 'keyMade': ui.toast(t('toastKeyMade'), 'good'); break;
      case 'faint': audio.play('faint'); ui.toast(t('toastFaint'), 'bad'); break;
      case 'win': audio.play('win'); ui.toast(t('toastWin'), 'good'); break;
      case 'end': {
        let rank = 0;
        try {
          rank = recordRun(storage, flags, { score: ev.summary.score, days: ev.summary.days, won: ev.summary.won, seed: ev.summary.seed, difficulty: ev.summary.difficulty, date: new Date().toISOString().slice(0, 10) });
          if (!flags.debug) storage.remove(SAVE_KEY); // a finished game is not kept (S-2)
        } catch { /* a failing store never breaks the end screen */ }
        lastRank = rank; phase = 'ending'; endTimer = ev.summary.won ? 2.6 : 1.8; input.reset();
        break;
      }
      default: break;
    }
  }
}

// ---------- the loop
let last = performance.now(), fpsFrames = 0, fpsT = 0, fps = 0, lastToastTop = 0;
const belt = document.getElementById('hudLeft');
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; // a long gap (tab switch, breakpoint) is cut
  let simDt = 0;
  if (phase === 'play') {
    acc += real * speed;
    const max = 5 * speed;
    let n = 0, inp = null;
    while (acc >= DT && n < max && phase === 'play') {
      inp = inp === null ? input.read() : held(inp);
      step(state, inp);
      collect(state.events);
      acc -= DT; n++; simDt += DT;
    }
    if (acc > DT) acc = DT; // never let a backlog build up
    // a quiet tick while a tile is being dug
    digT -= real;
    if (state.player.dig && digT <= 0) { audio.play('dig'); digT = 0.22; }
    // touch buttons that only make sense now
    const p = state.player;
    input.setContext({
      smith: nearSmith(p), ladder: p.mode === 'mine' && p.ladders > 0, potion: p.potions > 0 && p.hp < p.maxHp,
      recall: (p.mode === 'mine' || !inCamp(p)) && state.cycle.phase !== 'night',
    });
  } else if (phase === 'ending') {
    endTimer -= real;
    if (endTimer <= 0) showEnd();
  }
  const s = state || (phase === 'title' ? preview : null);
  if (s) {
    renderer.draw(s, { dt: simDt, now });
    if (state && !document.getElementById('hud').hidden) {
      ui.hud(state);
      const tt = Math.round(belt.getBoundingClientRect().bottom) + 8; // toasts hang under the belt
      if (tt !== lastToastTop) { lastToastTop = tt; document.documentElement.style.setProperty('--toast-t', `${tt}px`); }
    }
  }
  if (flags.debug) {
    fpsFrames++; fpsT += real;
    if (fpsT >= 0.5) { fps = Math.round(fpsFrames / fpsT); fpsFrames = 0; fpsT = 0; }
    ui.setDebug(`${fps} fps · seed ${state ? state.seed : flags.seed ?? '-'} · ${speed}× · day ${state ? state.cycle.day : '-'} ${state ? state.cycle.phase : ''} ${state ? state.cycle.t.toFixed(0) : 0}s`);
  }
}

// K-3: the game never runs unseen: losing focus or hiding the page pauses it (the smith's panel already pauses).
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pause(); });
window.addEventListener('resize', () => renderer.resize());
input.onTouchChange((on) => { if (phase === 'play') input.showTouch(on); if (phase === 'title') showTitle(); });

if (flags.debug) {
  window.__game = {
    get state() { return state; }, get phase() { return phase; }, flags,
    setSpeed(n) { speed = n; ui.markFast(n !== 1); },
    // Advances the game without rendering: for tests (n fixed steps with the given input).
    steps(n, inp = {}) { for (let i = 0; i < n && state && !state.ended && phase === 'play'; i++) { step(state, i ? held(inp) : inp); collect(state.events); } },
    skipToDusk,
  };
}

renderer.resize();
showTitle();
guide.showFirstTime();
requestAnimationFrame(frame);
