// The first-run guide (T-6, D22): the cards src/kit/guidedom.js shows the first time the game opens and again from the
// Guide button on the title and pause screens. Pure data; the texts are <key>Title / <key>Text (and <key>Touch on a touch
// screen) in src/i18n.js. Raise `version` when the game's concepts change, so every player sees the guide once more.
export const GUIDE = {
  version: 1,
  steps: [
    { icon: '🚗', key: 'guideGoal' },
    { icon: '🛞', key: 'guideSteer', touch: true },
    { icon: '🦶', key: 'guidePedals', touch: true },
    { icon: '💨', key: 'guideNear' },
    { icon: '💥', key: 'guideCrash' },
  ],
};

// The steering and pedal cards follow the steer and pedals flags, as How to play does.
export function guideFor(flags) {
  const swap = { guideSteer: flags.steer === 'lanes' ? 'guideSteerLanes' : null, guidePedals: flags.pedals === 'manual' ? 'guidePedalsManual' : null };
  return { ...GUIDE, steps: GUIDE.steps.map((s) => (swap[s.key] ? { ...s, key: swap[s.key] } : s)) };
}
