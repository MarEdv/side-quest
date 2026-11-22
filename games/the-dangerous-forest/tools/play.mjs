// Plays one whole game headlessly with a bot (bots.mjs) and returns the summary plus some stats (D10+). Used by tools/sim.mjs
// and tests/balance.test.js.
//   days        the day the game ended on (or maxDays when it did not end)
//   hurtByNight hit points lost on each night (index 1 = night 1), potions used, faints, kills per night
//   keyDay      the day the vault key was made (0 = never)
import { createGame, step } from '../src/game.js';
import { createBot } from './bots.mjs';

export function playGame(flags, seed, kind, { maxDays = 12, botOptions = {} } = {}) {
  const s = createGame(flags, seed);
  const bot = createBot(kind, seed, botOptions);
  const hurt = {}, potions = {}, kills = {}, faints = [], gearDay = {};
  let mark = 0, keyDay = 0, lockins = 0, guard = 60 * 60 * 40;
  const seen = (events) => {
    for (const e of events) {
      const n = s.night.n || s.cycle.day;
      if (e.type === 'hurt' && e.source !== 'fall') hurt[n] = (hurt[n] || 0) + e.amount;
      else if (e.type === 'potion') potions[n] = (potions[n] || 0) + 1;
      else if (e.type === 'kill') kills[n] = (kills[n] || 0) + 1;
      else if (e.type === 'faint') faints.push(n);
      else if (e.type === 'keyMade') keyDay = s.cycle.day;
      else if (e.type === 'lockin') lockins++;
      else if (e.type === 'craft') gearDay[e.id] = s.cycle.day;
    }
  };
  while (!s.ended && s.cycle.day <= maxDays && guard-- > 0) {
    const input = bot(s);
    seen(s.events.slice(mark)); // what the bot did at the smith's this step (make() adds events)
    step(s, input);
    seen(s.events);
    mark = s.events.length;
  }
  const summary = s.summary || null;
  return {
    won: s.endReason === 'won', endReason: s.endReason, days: s.cycle.day, score: s.ended ? s.summary.score : s.score, kills: s.stats.kills,
    gems: s.stats.gems, deepest: s.stats.deepest, gear: { ...s.gear }, keyDay, hurtByNight: hurt, potionsByNight: potions, killsByNight: kills,
    faints, lockins, gearDay, summary, ticks: s.tick, state: s,
  };
}
