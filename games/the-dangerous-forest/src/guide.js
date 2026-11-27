// The first-run guide (T-6, D18): the cards src/kit/guidedom.js shows the first time the game opens and again from the
// Guide button on the title and pause screens. Pure data; the texts are <key>Title / <key>Text (and <key>Touch on a touch
// screen) in src/i18n.js. Raise `version` when the game's concepts change, so every player sees the guide once more.
export const GUIDE = {
  version: 1,
  steps: [
    { icon: '⛏️', key: 'guideMine', touch: true },
    { icon: '💎', key: 'guideGather' },
    { icon: '🔨', key: 'guideSmith', touch: true },
    { icon: '🌙', key: 'guideNight', touch: true },
    { icon: '🧟', key: 'guideFight', touch: true },
    { icon: '🏆', key: 'guidePrize' },
  ],
};
