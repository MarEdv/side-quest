// The first-run guide (T-6, D-42): the cards src/kit/guidedom.js shows the first time the game opens and again from the
// Guide button on the main menu and the pause screen. Pure data; the texts are <key>Title / <key>Text (and <key>Touch on
// a touch screen) in src/i18n.js. Raise `version` when the game's concepts change, so every player sees it once more.
export const GUIDE = {
  version: 1,
  steps: [
    { icon: '🌻', key: 'guideGoal' },
    { icon: '🚶', key: 'guideMove', touch: true },
    { icon: '👀', key: 'guideWife' },
    { icon: '🛒', key: 'guideQuests' },
    { icon: '💞', key: 'guideHarmony' },
    { icon: '🏆', key: 'guideLevels' },
  ],
};

// The walking card follows the touch scheme (a control setting, so it can change while the page is open: main.js passes
// a function that calls this on every open).
export function guideFor(flags) {
  if (flags.touchScheme !== 'tap') return GUIDE;
  return { ...GUIDE, steps: GUIDE.steps.map((s) => (s.key === 'guideMove' ? { ...s, key: 'guideMoveTap' } : s)) };
}
