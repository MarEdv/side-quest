// Pure: no DOM. The first-run guide every game has (K-11, T-6, D-27): a few cards that introduce the game's vital
// concepts, shown the first time the game is opened and again whenever the player asks for it. kit/guidedom.js is the
// browser half (the dialog, its keys and the Guide buttons).
//
// A game describes its guide as data, in its own src/guide.js:
//   export const GUIDE = { version: 1, steps: [{ icon: '🚆', key: 'guideTrain' }, { icon: '🎫', key: 'guideHelp', touch: true }] };
// and keeps the texts in its own table: `<key>Title` and `<key>Text` per step, plus `<key>Touch` (used instead of the
// Text on a touch screen) when the step says `touch: true`. Raising `version` shows the guide once more to players who
// have seen an older one (do it when the game's concepts change).

// The dialog's own words, the same in every game. A game merges them into its table with withGuideStrings(); its own
// keys win (a game rarely needs that).
export const GUIDE_STRINGS = {
  en: {
    guideOpen: '📖 Guide', guideLabel: 'Guide', guideNext: 'Next', guideBack: 'Back', guideSkip: 'Skip',
    guideClose: 'Close', guideDone: 'Got it', guideStep: '{n} of {total}',
  },
  sv: {
    guideOpen: '📖 Guide', guideLabel: 'Guide', guideNext: 'Nästa', guideBack: 'Bakåt', guideSkip: 'Hoppa över',
    guideClose: 'Stäng', guideDone: 'Uppfattat', guideStep: '{n} av {total}',
  },
};
export const GUIDE_KEYS = Object.keys(GUIDE_STRINGS.en);

// { en: {...}, sv: {...} } with the guide's words added to every language (English for a language the kit lacks).
export function withGuideStrings(strings) {
  const out = {};
  for (const [lang, table] of Object.entries(strings)) out[lang] = { ...(GUIDE_STRINGS[lang] || GUIDE_STRINGS.en), ...table };
  return out;
}

// The stored value is the version of the guide the player has seen (a number). Anything else means "not seen".
export const guideSeen = (storage, guide, key = 'guide') => {
  const v = storage ? storage.get(key) : null;
  return typeof v === 'number' && v >= guide.version;
};
export const markGuideSeen = (storage, guide, key = 'guide') => { storage?.set(key, guide.version); };

// One step's texts in the current language: { icon, title, text }.
export function stepTexts(step, t, { touch = false } = {}) {
  return { icon: step.icon, title: t(`${step.key}Title`), text: t(`${step.key}${touch && step.touch ? 'Touch' : 'Text'}`) };
}

// Where the guide goes from step `index` of `total` on an action: the new index, or -1 when it closes.
// next on the last step and close / skip anywhere close it; back on the first step stays there.
export function guideMove(index, total, action) {
  if (action === 'next') return index + 1 < total ? index + 1 : -1;
  if (action === 'back') return Math.max(0, index - 1);
  if (action === 'first') return 0;
  if (action === 'last') return Math.max(0, total - 1);
  if (action === 'close' || action === 'skip') return -1;
  return index;
}

export const GUIDE_MIN_STEPS = 3;
export const GUIDE_MAX_STEPS = 7;

// What is wrong with a game's guide and its texts (empty list = fine), for the game's tests/guide.test.js: a whole
// version of at least 1, 3 to 7 steps with an icon and a unique key, a non-empty Title and Text (and Touch where the
// step asks for one) in every language, and the dialog's own words in every language (the game used withGuideStrings).
export function guideProblems(guide, strings) {
  const problems = [];
  if (!guide || typeof guide !== 'object') return ['the guide must be an object { version, steps }'];
  if (!Number.isInteger(guide.version) || guide.version < 1) problems.push('version must be a whole number from 1');
  const steps = Array.isArray(guide.steps) ? guide.steps : [];
  if (steps.length < GUIDE_MIN_STEPS || steps.length > GUIDE_MAX_STEPS) {
    problems.push(`a guide has ${GUIDE_MIN_STEPS} to ${GUIDE_MAX_STEPS} steps, not ${steps.length}`);
  }
  const seen = new Set();
  steps.forEach((step, i) => {
    if (typeof step?.key !== 'string' || !/^[A-Za-z]\w*$/.test(step.key)) { problems.push(`step ${i + 1} needs a key`); return; }
    if (seen.has(step.key)) problems.push(`step ${i + 1} repeats the key ${step.key}`);
    seen.add(step.key);
    if (typeof step.icon !== 'string' || !step.icon.trim()) problems.push(`step ${step.key} needs an icon`);
    const suffixes = ['Title', 'Text', ...(step.touch ? ['Touch'] : [])];
    for (const [lang, table] of Object.entries(strings)) {
      for (const s of suffixes) {
        const text = table[step.key + s];
        if (typeof text !== 'string' || !text.trim()) problems.push(`${lang}.${step.key}${s} is missing`);
      }
    }
  });
  for (const [lang, table] of Object.entries(strings)) {
    for (const key of GUIDE_KEYS) if (typeof table[key] !== 'string' || !table[key].trim()) problems.push(`${lang}.${key} is missing (use withGuideStrings)`);
  }
  return problems;
}
