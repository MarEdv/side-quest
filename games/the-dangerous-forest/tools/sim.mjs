// Balance simulation (V-7): plays whole games headlessly with the bots in bots.mjs and prints, per bot and flag set, how
// many won, the day they ended on, the score, kills, the hit points lost per night and the faints.
// Usage: node tools/sim.mjs [--seeds 10] [--bots idle,sloppy,good] [--difficulty easy,normal,hard] [--cycle normal]
//                           [--max-days 12] [--death soft] [--nightfall lockin] [--climb walls] [--json]
// Columns: won = wins / games, day = mean day of the win (games that won), key = mean day the vault key was made,
// score = mean, kills, hurt n1..n5 = mean hit points lost on nights 1..5 (potions drunk in brackets are in `pots`), faint =
// mean faints per game, lock = mean nights spent shut in the mine.
import { BOT_KINDS } from './bots.mjs';
import { playGame } from './play.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : d; };
const list = (v) => String(v).split(',');
const seeds = Number(opt('seeds', 10));
const bots = list(opt('bots', BOT_KINDS.join(',')));
const diffs = list(opt('difficulty', 'easy,normal,hard'));
const maxDays = Number(opt('max-days', 12));
const base = { cycle: opt('cycle', 'normal'), death: opt('death', 'soft'), nightfall: opt('nightfall', 'lockin'), climb: opt('climb', 'walls') };

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');
const rows = [];
for (const difficulty of diffs) for (const kind of bots) {
  const runs = [];
  for (let seed = 1; seed <= seeds; seed++) { const { state, ...r } = playGame({ ...base, difficulty }, seed, kind, { maxDays }); runs.push(r); }
  const wins = runs.filter((r) => r.won);
  rows.push({
    difficulty, bot: kind, won: wins.length, games: runs.length, day: mean(wins.map((r) => r.days)), key: mean(runs.filter((r) => r.keyDay).map((r) => r.keyDay)),
    score: mean(runs.map((r) => r.score)), kills: mean(runs.map((r) => r.kills)),
    hurt: [1, 2, 3, 4, 5].map((n) => mean(runs.map((r) => r.hurtByNight[n] || 0))),
    pots: mean(runs.map((r) => Object.values(r.potionsByNight).reduce((a, b) => a + b, 0))),
    faint: mean(runs.map((r) => r.faints.length)), lock: mean(runs.map((r) => r.lockins)),
    days: runs.map((r) => (r.won ? r.days : 0)).join(','),
  });
}

if (args.includes('--json')) console.log(JSON.stringify(rows, null, 1));
else {
  console.log(`seeds 1..${seeds}, flags ${JSON.stringify(base)}, up to day ${maxDays}`);
  console.log('diff    bot     won    day   key   score  kills   hurt n1..n5                 pots  faint  lock  win days');
  for (const r of rows) {
    console.log([r.difficulty.padEnd(7), r.bot.padEnd(7), `${r.won}/${r.games}`.padStart(5), f(r.day).padStart(5), f(r.key).padStart(5), f(r.score, 0).padStart(7), f(r.kills, 0).padStart(6),
      r.hurt.map((n) => f(n, 0).padStart(5)).join(' ').padStart(26), f(r.pots).padStart(6), f(r.faint).padStart(6), f(r.lock).padStart(5), '  ' + r.days].join(' '));
  }
}
