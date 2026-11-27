// The first-run guide (T-6, D28): the cards src/kit/guidedom.js shows the first time the game opens and again from the
// Guide button on the title and pause screens. Pure data; the texts are <key>Title / <key>Text (and <key>Touch on a touch
// screen) in src/i18n.js. Raise `version` when the game's concepts change, so every player sees the guide once more.
export const GUIDE = {
  version: 1,
  steps: [
    { icon: '🕘', key: 'guideDay' },
    { icon: '🚶', key: 'guideMove', touch: true },
    { icon: '✅', key: 'guideTasks' },
    { icon: '😠', key: 'guideBoss' },
    { icon: '💩', key: 'guidePoo' },
    { icon: '😰', key: 'guideStress' },
  ],
};

// The moving and poo cards follow the controls and poo flags, as the title screen's rules do.
export function guideFor(flags) {
  const swap = { guideMove: flags.controls === 'tap' ? { key: 'guideMoveTap', touch: false } : null, guidePoo: flags.poo === 'choice' ? { key: 'guidePooChoice' } : null };
  return { ...GUIDE, steps: GUIDE.steps.map((s) => (swap[s.key] ? { ...s, ...swap[s.key] } : s)) };
}
