// The first-run guide (T-6, D38): the cards src/kit/guidedom.js shows the first time the game opens and again from the
// Guide button on the title and pause screens. Pure data; the texts are <key>Title / <key>Text (and <key>Touch on a touch
// screen) in src/i18n.js. Raise `version` when the game's concepts change, so every player sees the guide once more.
export const GUIDE = {
  version: 1,
  steps: [
    { icon: '⛏️', key: 'guideDig', touch: true },
    { icon: '🪓', key: 'guideHatchet' },
    { icon: '🏪', key: 'guideShop', touch: true },
    { icon: '🧭', key: 'guideWay', touch: true },
    { icon: '💎', key: 'guideDream' },
  ],
};
