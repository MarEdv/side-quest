// Launcher: reads games.json and renders one card per game. Browser glue only; the rules live in registry.js.
import { sortGames, filterGames, CATEGORIES } from './registry.js';
import { installKind, detectIOS, detectStandalone } from './installmodel.js';
import { createStorage } from '../kit/storage.js';
import { setupLang } from '../kit/langdom.js';
import { setupStory } from '../kit/storydom.js';
import { i18n, t, getLang, tagLabel, localizeGame, gameHref } from './i18n.js';

const list = document.getElementById('games');
const status = document.getElementById('status');
const filterGroup = document.getElementById('filter');
let games = null;
let statusKey = 'loading';

// Reading window.localStorage can itself throw (blocked storage): the language then just isn't remembered.
let backend = null;
try { backend = window.localStorage; } catch { /* not remembered */ }
const storage = createStorage(backend, 'launcher.');

// Category filter (L-11, D-26): All, Side Quest or By request, remembered like the language.
const savedFilter = storage.get('filter');
let filter = CATEGORIES.includes(savedFilter) ? savedFilter : 'all';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function card(game) {
  const art = el('div', { className: 'art' });
  if (game.thumbnail) art.append(el('img', { src: game.thumbnail, alt: '', loading: 'lazy' }));
  else art.append(el('span', { ariaHidden: 'true', textContent: game.icon || '🎮' }));
  const { title, description } = localizeGame(game);
  const tags = el('ul', { className: 'tags' }, ...game.tags.map((tag) => el('li', { textContent: tagLabel(tag) })));
  const body = el('div', { className: 'body' },
    el('h2', { textContent: title }),
    el('p', { textContent: description }),
    tags,
    el('span', { className: 'play', textContent: t('play') }));
  const item = el('li', {}, el('a', { className: 'card', href: gameHref(game) }, art, body));
  if (game.story) {
    const button = el('button', { type: 'button', className: 'story', textContent: t('storyOpen') });
    button.addEventListener('click', () => openStory(game));
    item.append(button);
  }
  return item;
}

// Backstories (L-12, D-29): the Backstory button on a card, or ?story=<slug> in the address, opens the game's story in
// the kit's dialog over the cards. Visits are counted under the launcher's prefix; the facts a game saved for its story
// are read from the game's own prefix.
const story = setupStory({ t, lang: getLang, storage, backend, onClose: forgetStoryParam });

function openStory(game) {
  story.show({ slug: game.slug, title: localizeGame(game).title, url: game.story, href: gameHref(game) });
}

function forgetStoryParam() {
  const url = new URL(location.href);
  if (!url.searchParams.has('story')) return;
  url.searchParams.delete('story');
  history.replaceState(history.state, '', url);
}

function setStatus(key) {
  statusKey = key;
  status.textContent = key ? t(key) : '';
}

// EN / SV switch (L-9, K-6): kit/langdom.js picks the language (?lang=, the saved choice, the browser), writes the
// data-i18n texts and runs the switch; what it cannot know is the status line and the cards. The choice is passed on
// to the games via the card links.
const lang = setupLang(i18n, { storage, key: 'lang', onChange: renderLang });

function renderLang() {
  if (games) renderGames(); else setStatus(statusKey);
}

function renderGames() {
  const shown = filterGames(games, filter);
  list.replaceChildren(...shown.map(card));
  setStatus(!games.length ? 'empty' : shown.length ? '' : 'emptyFilter');
}

function renderFilter() {
  for (const button of filterGroup.querySelectorAll('[data-filter]')) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
}

filterGroup.addEventListener('click', (e) => {
  const next = e.target?.closest?.('[data-filter]')?.dataset.filter;
  if (!next || next === filter) return;
  filter = next;
  storage.set('filter', filter);
  renderFilter();
  if (games) renderGames();
});
renderFilter();

async function main() {
  try {
    const res = await fetch('games.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    games = sortGames(await res.json());
    renderGames();
    const asked = new URLSearchParams(location.search).get('story');
    const game = asked && games.find((g) => g.slug === asked && g.story);
    if (game) openStory(game); else forgetStoryParam();
  } catch {
    setStatus('error');
  }
}

// Install as an app (L-7, D-6): a native prompt where the browser offers one, Share > Add to Home Screen steps on iOS.
function setupInstall() {
  const button = document.getElementById('install');
  const ios = document.getElementById('ios-install');
  let deferred = null;
  let installed = false;
  const isIOS = detectIOS({ userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints || 0 });
  const isStandalone = () => detectStandalone({
    navStandalone: navigator.standalone === true,
    standaloneMQ: matchMedia('(display-mode: standalone)').matches,
    fullscreenMQ: matchMedia('(display-mode: fullscreen)').matches,
    touchHardware: (navigator.maxTouchPoints || 0) > 0 || matchMedia('(pointer: coarse)').matches,
    referrer: document.referrer,
  });
  const kind = () => installKind({ isStandalone: isStandalone(), installed, hasDeferredPrompt: !!deferred, isIOS });
  const refresh = () => {
    button.hidden = kind() === 'none';
    if (button.hidden) ios.hidden = true;
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // prompt from our own button instead of the browser's mini-infobar
    deferred = e;
    refresh();
  });
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; refresh(); });
  button.addEventListener('click', async () => {
    if (kind() === 'native') {
      const prompt = deferred;
      deferred = null; // each event can prompt once
      try {
        await prompt.prompt();
        if ((await prompt.userChoice).outcome === 'accepted') installed = true;
      } catch { /* the browser refused to show it: treat as dismissed */ }
      refresh();
    } else if (kind() === 'ios-instructions') {
      ios.hidden = false;
      document.getElementById('ios-install-close').focus();
    }
  });
  document.getElementById('ios-install-close').addEventListener('click', () => { ios.hidden = true; button.focus(); });
  refresh();
}

// The site's service worker (L-10, D-25): the launcher and every game open offline once it has installed. Relative URL,
// so its scope is the site root (on Pages: /side-quest/). Registered after load so its precache never slows the first page.
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const reg = () => navigator.serviceWorker.register('sw.js').catch(() => { /* the launcher works without it, online */ });
  if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg, { once: true });
}

lang.bindSwitch(document.getElementById('lang'));
lang.apply();
setupInstall();
registerServiceWorker();

main();
