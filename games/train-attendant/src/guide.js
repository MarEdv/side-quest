// The first-run guide (T-6, D41): the cards src/kit/guidedom.js shows the first time the game opens and again from the
// Guide button on the title and pause screens. Pure data; the texts are <key>Title / <key>Text (and <key>Touch on a touch
// screen) in src/i18n.js. Raise `version` when the game's concepts change, so every player sees the guide once more.
export const GUIDE = {
  version: 1,
  steps: [
    { icon: '🚆', key: 'guideGoal' },
    { icon: '🚶', key: 'guideWalk', touch: true },
    { icon: '💬', key: 'guideNeeds' },
    { icon: '😠', key: 'guideStress' },
    { icon: '📻', key: 'guideRadio', touch: true },
  ],
};
