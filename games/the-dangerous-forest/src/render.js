// Canvas 2D renderer (V-1, W-5; browser only): everything is drawn with code, no image files. A side view: the sky (day, dusk,
// night with sun, moon and stars), the forest and the camp on the floor line, the mine underneath. World units are tiles:
// x to the right, y down, the forest floor at y = 0 and mine row r filling y = r .. r + 1 (a surface height h is y = -h).
// Tile pictures are painted once into small canvases (atlas) and blitted; the fog is one screen-sized canvas that is
// darkened and then cut open around the lantern (MI-6). Sizes are whole device pixels so tiles never show seams (DPR-crisp).
import { CFG, TILE } from './config.js';
import { hash2 } from './kit/rng.js';
import { clockPos } from './cycle.js';
import { drawPos, lanternRadius } from './mine.js';
import { eyesIn } from './zombies.js';
import { layerAt } from './world.js';

const TAU = Math.PI * 2;
const CAMP = CFG.world.camp;
const WORLD_W = CFG.world.w, WORLD_H = CFG.world.h;
const VIEW_COLS = 18, VIEW_ROWS = 12;            // the camera shows about this many tiles (the tile size follows the window)
const FLOOR_AT = 0.7;                            // the forest floor sits this far down the screen on the surface
const REST_X = 54.3, STONE_R = 1.25;             // where the big stone waits, and its radius (DN-3)

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const rgba = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const rnd = (a, b = 0, c = 0) => hash2(a, b, c);

// ---- the sky: top colour, horizon colour, tint laid over the forest (r, g, b, alpha), how many stars show
const SKY = {
  dawn: { top: [96, 120, 190], hor: [255, 178, 128], tint: [120, 70, 70, 0.1], stars: 0.15 },
  day: { top: [84, 168, 232], hor: [196, 232, 255], tint: [0, 0, 0, 0], stars: 0 },
  dusk: { top: [66, 48, 112], hor: [255, 118, 62], tint: [70, 24, 48, 0.22], stars: 0.25 },
  night: { top: [6, 9, 26], hor: [26, 36, 78], tint: [6, 12, 48, 0.4], stars: 1 },
};
function skyAt(c) {
  const { day, dusk, night } = c.len, t = c.t;
  const keys = [[0, SKY.dawn], [day * 0.08, SKY.day], [day - dusk, SKY.day], [day, SKY.dusk], [day + night * 0.14, SKY.night], [day + night * 0.84, SKY.night], [day + night, SKY.dawn]];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0] || i === keys.length - 1) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i];
      const k = clamp((t - t0) / Math.max(1e-6, t1 - t0), 0, 1);
      return { top: mix(a.top, b.top, k), hor: mix(a.hor, b.hor, k), tint: mix(a.tint, b.tint, k), stars: lerp(a.stars, b.stars, k) };
    }
  }
  return SKY.day;
}

// ---- tile palettes
const ROCK = [
  { base: '#70492b', dark: '#563520', light: '#8d6038' },      // soil
  { base: '#858c96', dark: '#666d77', light: '#a6adb7' },      // stone
  { base: '#4f5b70', dark: '#3a4558', light: '#6b7a94' },      // slate
  { base: '#2f303c', dark: '#1d1e28', light: '#46435c' },      // basalt
];
const CAVE = ['#2c1f15', '#23272d', '#1b212b', '#14151d'];     // the dark behind an open tile, per layer
const GEM = {
  [TILE.AMETHYST]: { c: '#b36cff', l: '#e2c2ff', d: '#6f2fb8' }, [TILE.TOPAZ]: { c: '#ffa63c', l: '#ffe0a0', d: '#c26a10' },
  [TILE.EMERALD]: { c: '#3fd47a', l: '#bfffd6', d: '#14864a' }, [TILE.SAPPHIRE]: { c: '#4a8cff', l: '#bdd8ff', d: '#1d49b8' },
  [TILE.RUBY]: { c: '#ff4d5e', l: '#ffc2c8', d: '#a8142a' }, [TILE.DIAMOND]: { c: '#e8fbff', l: '#ffffff', d: '#8ed6ea' },
};
const CHIP = { [TILE.SOIL]: '#7a5233', [TILE.STONE]: '#8f969f', [TILE.SLATE]: '#5a6780', [TILE.BASALT]: '#3b3c4a', [TILE.IRON]: '#b5643a', [TILE.DOOR]: '#d4af37' };
for (const [k, g] of Object.entries(GEM)) CHIP[k] = g.c;

// A tiny stream of numbers for one picture: the same seed paints the same picture.
const stream = (seed) => { let i = 0; return () => rnd(i++, 0x71, seed); };

// ---- painting tiles (in tile units: the canvas is scaled so that 1 = one tile)
function paintRock(g, layer, r) {
  const p = ROCK[layer];
  g.fillStyle = p.base; g.fillRect(0, 0, 1, 1);
  if (layer === 0) { // soil: crumbs, pebbles and a root
    for (let i = 0; i < 12; i++) { g.fillStyle = r() < 0.5 ? p.dark : p.light; g.beginPath(); g.arc(r(), r(), 0.025 + r() * 0.045, 0, TAU); g.fill(); }
    g.strokeStyle = '#4a3320'; g.lineWidth = 0.03; g.beginPath(); const y0 = 0.2 + r() * 0.6; g.moveTo(0, y0); g.quadraticCurveTo(0.4, y0 + (r() - 0.5) * 0.4, 1, y0 + (r() - 0.5) * 0.3); g.stroke();
    if (r() < 0.5) { g.fillStyle = '#9a9a92'; g.beginPath(); g.ellipse(0.2 + r() * 0.6, 0.2 + r() * 0.6, 0.09, 0.06, 0, 0, TAU); g.fill(); }
  } else if (layer === 1) { // stone: speckles and a crack
    for (let i = 0; i < 16; i++) { g.fillStyle = r() < 0.5 ? p.dark : p.light; g.fillRect(r() * 0.95, r() * 0.95, 0.05 + r() * 0.07, 0.04 + r() * 0.05); }
    g.strokeStyle = '#5a6068'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(r(), 0); g.lineTo(r(), 0.4); g.lineTo(r(), 0.7); g.lineTo(r(), 1); g.stroke();
  } else if (layer === 2) { // slate: thin layers
    for (let i = 0; i < 5; i++) { const y = (i + r() * 0.6) / 5; g.fillStyle = i % 2 ? p.dark : p.light; g.globalAlpha = 0.55; g.fillRect(0, y, 1, 0.06 + r() * 0.06); }
    g.globalAlpha = 1; g.strokeStyle = '#2f394a'; g.lineWidth = 0.02; g.beginPath(); g.moveTo(0, r()); g.lineTo(1, r()); g.stroke();
  } else { // basalt: dark columns with cracks and a purple sheen
    for (let i = 0; i < 4; i++) { g.fillStyle = r() < 0.5 ? p.dark : '#272833'; g.fillRect(i * 0.25, 0, 0.23, 1); }
    g.strokeStyle = p.light; g.globalAlpha = 0.5; g.lineWidth = 0.025; g.beginPath(); g.moveTo(r() * 0.5, 0); g.lineTo(0.3 + r() * 0.4, 0.5); g.lineTo(r(), 1); g.stroke(); g.globalAlpha = 1;
    for (let i = 0; i < 6; i++) { g.fillStyle = '#5a4a8a'; g.globalAlpha = 0.5; g.fillRect(r() * 0.95, r() * 0.95, 0.04, 0.04); g.globalAlpha = 1; }
  }
  // a little bevel so neighbouring tiles read as blocks
  g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, 0, 1, 0.045); g.fillRect(0, 0, 0.045, 1);
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0.955, 1, 0.045); g.fillRect(0.955, 0, 0.045, 1);
}

function paintGem(g, kind, r) {
  const c = GEM[kind];
  const crystal = (cx, cy, s) => {
    g.fillStyle = c.d; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.015;
    g.beginPath();
    if (kind === TILE.AMETHYST) { g.moveTo(cx, cy - s); g.lineTo(cx + s * 0.55, cy - s * 0.3); g.lineTo(cx + s * 0.55, cy + s * 0.7); g.lineTo(cx, cy + s); g.lineTo(cx - s * 0.55, cy + s * 0.7); g.lineTo(cx - s * 0.55, cy - s * 0.3); } // a hexagonal crystal
    else if (kind === TILE.TOPAZ) { g.moveTo(cx, cy - s); g.lineTo(cx + s * 0.8, cy); g.lineTo(cx, cy + s); g.lineTo(cx - s * 0.8, cy); } // a kite
    else if (kind === TILE.EMERALD) { g.moveTo(cx - s * 0.5, cy - s * 0.8); g.lineTo(cx + s * 0.5, cy - s * 0.8); g.lineTo(cx + s * 0.8, cy - s * 0.4); g.lineTo(cx + s * 0.8, cy + s * 0.4); g.lineTo(cx + s * 0.5, cy + s * 0.8); g.lineTo(cx - s * 0.5, cy + s * 0.8); g.lineTo(cx - s * 0.8, cy + s * 0.4); g.lineTo(cx - s * 0.8, cy - s * 0.4); } // emerald cut
    else if (kind === TILE.SAPPHIRE) g.ellipse(cx, cy, s * 0.75, s * 0.95, 0.3, 0, TAU);
    else if (kind === TILE.RUBY) { g.moveTo(cx - s * 0.8, cy - s * 0.3); g.lineTo(cx - s * 0.4, cy - s * 0.85); g.lineTo(cx + s * 0.4, cy - s * 0.85); g.lineTo(cx + s * 0.8, cy - s * 0.3); g.lineTo(cx, cy + s * 0.95); } // a cut gem
    else { g.moveTo(cx - s * 0.85, cy - s * 0.3); g.lineTo(cx - s * 0.45, cy - s * 0.8); g.lineTo(cx + s * 0.45, cy - s * 0.8); g.lineTo(cx + s * 0.85, cy - s * 0.3); g.lineTo(cx, cy + s * 0.95); } // a brilliant
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = c.c; g.beginPath(); g.moveTo(cx, cy - s * 0.7); g.lineTo(cx + s * 0.45, cy - s * 0.1); g.lineTo(cx, cy + s * 0.55); g.lineTo(cx - s * 0.45, cy - s * 0.1); g.closePath(); g.fill();
    g.fillStyle = c.l; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(cx - s * 0.25, cy - s * 0.45); g.lineTo(cx + s * 0.05, cy - s * 0.5); g.lineTo(cx - s * 0.1, cy - s * 0.05); g.closePath(); g.fill(); g.globalAlpha = 1;
  };
  g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(0.5, 0.52, 0.45, 0.42, 0, 0, TAU); g.fill(); // a hollow in the rock
  crystal(0.5 + (r() - 0.5) * 0.12, 0.5 + (r() - 0.5) * 0.1, kind === TILE.DIAMOND ? 0.36 : 0.33);
  if (kind !== TILE.DIAMOND && kind !== TILE.EMERALD) crystal(0.22 + r() * 0.1, 0.76 + r() * 0.06, 0.14);
}

function paintIron(g, r) {
  for (let i = 0; i < 7; i++) {
    const x = 0.15 + r() * 0.7, y = 0.15 + r() * 0.7, s = 0.09 + r() * 0.08;
    g.fillStyle = r() < 0.5 ? '#b5643a' : '#8c4a2a'; g.beginPath(); g.ellipse(x, y, s, s * 0.8, r() * 3, 0, TAU); g.fill();
    g.fillStyle = '#d9a37e'; g.fillRect(x - s * 0.4, y - s * 0.5, s * 0.5, s * 0.3);
  }
  for (let i = 0; i < 4; i++) { g.fillStyle = '#c9ced6'; g.fillRect(0.1 + r() * 0.8, 0.1 + r() * 0.8, 0.035, 0.035); }
}

function paintTile(g, kind, layer, r) {
  const rock = Math.min(layer, 3);
  switch (kind) {
    case TILE.AIR: {
      g.fillStyle = CAVE[rock]; g.fillRect(0, 0, 1, 1);
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(r(), r(), 0.05, 0.04); }
      break;
    }
    case TILE.SOIL: case TILE.STONE: case TILE.SLATE: case TILE.BASALT: paintRock(g, kind - 1, r); break;
    case TILE.IRON: paintRock(g, rock, r); paintIron(g, r); break;
    case TILE.BEDROCK: {
      g.fillStyle = '#17171c'; g.fillRect(0, 0, 1, 1);
      for (let i = 0; i < 4; i++) { g.fillStyle = '#26262e'; g.fillRect(r() * 0.6, i * 0.25 + 0.04, 0.3 + r() * 0.4, 0.07); }
      g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, 0, 1, 0.04);
      break;
    }
    case TILE.VAULT: {
      g.fillStyle = '#34304a'; g.fillRect(0, 0, 1, 1);
      g.strokeStyle = '#c9a227'; g.lineWidth = 0.035; g.strokeRect(0.02, 0.02, 0.96, 0.96);
      g.beginPath(); g.moveTo(0, 0.5); g.lineTo(1, 0.5); g.moveTo(0.5, 0); g.lineTo(0.5, 0.5); g.moveTo(0.25, 0.5); g.lineTo(0.25, 1); g.moveTo(0.75, 0.5); g.lineTo(0.75, 1); g.stroke();
      g.fillStyle = '#e6c75a'; for (const [x, y] of [[0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]]) { g.beginPath(); g.arc(x, y, 0.035, 0, TAU); g.fill(); }
      break;
    }
    case TILE.DOOR: {
      g.fillStyle = '#34304a'; g.fillRect(0, 0, 1, 1);
      g.fillStyle = '#596274'; g.fillRect(0.06, 0.06, 0.88, 0.88);
      g.strokeStyle = '#d4af37'; g.lineWidth = 0.05; g.strokeRect(0.08, 0.08, 0.84, 0.84);
      g.fillStyle = '#434b5b'; g.fillRect(0.2, 0.2, 0.6, 0.6);
      g.fillStyle = '#d4af37'; g.beginPath(); g.arc(0.5, 0.45, 0.09, 0, TAU); g.fill(); g.fillRect(0.47, 0.45, 0.06, 0.22);
      g.fillStyle = '#e6c75a'; for (const [x, y] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) { g.beginPath(); g.arc(x, y, 0.03, 0, TAU); g.fill(); }
      break;
    }
    case TILE.LADDER: {
      g.fillStyle = CAVE[rock]; g.fillRect(0, 0, 1, 1);
      g.fillStyle = '#8a5a2b'; g.fillRect(0.2, 0, 0.09, 1); g.fillRect(0.71, 0, 0.09, 1);
      g.fillStyle = '#b07b3e'; for (let i = 0; i < 4; i++) g.fillRect(0.2, 0.08 + i * 0.25, 0.6, 0.07);
      break;
    }
    case TILE.PRIZE: {
      g.fillStyle = '#3b2a12'; g.fillRect(0, 0, 1, 1);
      for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(255,215,100,.12)'; g.fillRect(r(), r(), 0.05, 0.04); }
      break;
    }
    default: if (GEM[kind]) { paintRock(g, rock, r); paintGem(g, kind, r); } else { g.fillStyle = '#f0f'; g.fillRect(0, 0, 1, 1); }
  }
}

// ---- a figure: the player, the smith and the zombies share one little skeleton (feet at the origin, 1 unit tall, facing +x).
// Angles are measured from "hanging down", positive swings forwards: 90 degrees is straight ahead, 180 straight up.
function figure(g, o) {
  const flash = o.flash, col = (c) => (flash ? '#ffd0d0' : c);
  const bw = o.bodyW ?? 0.3, hr = o.headR ?? 0.13, bob = o.bob ?? 0;
  const legs = o.legs ?? 0, wide = o.wide ?? 0;
  g.save();
  g.translate(0, bob);
  g.lineCap = 'round';
  const limb = (x, y, a, len, w, c) => { g.strokeStyle = col(c); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * len, y + Math.cos(a) * len); g.stroke(); return [x + Math.sin(a) * len, y + Math.cos(a) * len]; };
  // back leg and arm
  const hipY = -0.42;
  const lb = limb(-0.02, hipY, -legs - wide, 0.4, 0.1, o.pantsDark ?? o.pants); g.fillStyle = col('#2a2230'); g.beginPath(); g.ellipse(lb[0] + 0.03, lb[1] + 0.01, 0.07, 0.035, 0, 0, TAU); g.fill();
  limb(0, -0.72, o.armB ?? 0.3, 0.32, 0.085, o.sleeveDark ?? o.sleeve ?? o.shirt);
  // torso
  g.fillStyle = col(o.shirt); g.beginPath(); g.roundRect(-bw / 2, -0.76, bw, 0.38, 0.07); g.fill();
  if (o.apron) { g.fillStyle = col(o.apron); g.fillRect(-bw / 2 + 0.03, -0.64, bw - 0.06, 0.26); }
  if (o.belt) { g.fillStyle = col(o.belt); g.fillRect(-bw / 2, -0.43, bw, 0.05); }
  if (o.chest) { const gr = g.createRadialGradient(0.02, -0.6, 0, 0.02, -0.6, 0.16); gr.addColorStop(0, 'rgba(255,160,60,.95)'); gr.addColorStop(1, 'rgba(255,80,20,0)'); g.fillStyle = gr; g.fillRect(-0.2, -0.8, 0.4, 0.4); }
  if (o.pauldron) { g.fillStyle = col(o.pauldron); g.beginPath(); g.arc(0.02, -0.74, 0.085, Math.PI, TAU); g.fill(); }
  // front leg
  const lf = limb(0.03, hipY, legs + wide, 0.4, 0.1, o.pants); g.fillStyle = col('#2a2230'); g.beginPath(); g.ellipse(lf[0] + 0.03, lf[1] + 0.01, 0.07, 0.035, 0, 0, TAU); g.fill();
  // head
  g.fillStyle = col(o.skin); g.beginPath(); g.arc(0.01, -0.86, hr, 0, TAU); g.fill();
  if (o.beard) { g.fillStyle = col(o.beard); g.beginPath(); g.moveTo(-0.09, -0.84); g.quadraticCurveTo(0.0, -0.58, 0.14, -0.82); g.lineTo(0.12, -0.9); g.lineTo(-0.1, -0.9); g.closePath(); g.fill(); }
  if (o.hair) { g.fillStyle = col(o.hair); g.beginPath(); g.arc(0.0, -0.87, hr + 0.012, Math.PI * 0.95, Math.PI * 2.1); g.fill(); }
  if (o.helm) { g.fillStyle = col(o.helm); g.beginPath(); g.arc(0.005, -0.88, hr + 0.025, Math.PI, TAU); g.fill(); g.fillRect(-hr - 0.02, -0.89, hr * 2 + 0.05, 0.03); }
  if (o.cap) { g.fillStyle = col(o.cap); g.beginPath(); g.arc(0.005, -0.88, hr + 0.02, Math.PI, TAU); g.fill(); g.fillRect(-hr - 0.02, -0.89, hr * 2 + 0.07, 0.035); }
  // face
  const ex = 0.075, ey = -0.875;
  if (o.glowEyes) {
    g.fillStyle = '#fff6a0'; g.beginPath(); g.arc(ex - 0.045, ey, 0.032, 0, TAU); g.arc(ex + 0.025, ey, 0.032, 0, TAU); g.fill();
    g.fillStyle = '#222'; g.beginPath(); g.arc(ex - 0.035, ey, 0.014, 0, TAU); g.arc(ex + 0.035, ey, 0.014, 0, TAU); g.fill();
    g.strokeStyle = '#2d4a22'; g.lineWidth = 0.014; g.beginPath(); g.moveTo(ex - 0.04, ey + 0.065); g.lineTo(ex + 0.05, ey + 0.065); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(ex - 0.02, ey + 0.065, 0.018, 0.03); g.fillRect(ex + 0.015, ey + 0.065, 0.018, 0.03);
  } else {
    g.fillStyle = '#222'; g.beginPath(); g.arc(ex, ey, 0.016, 0, TAU); g.fill();
  }
  // front arm and what it holds
  const a = o.armF ?? 0.5, sh = [0.02, -0.72];
  const hand = limb(sh[0], sh[1], a, 0.32, 0.095, o.sleeve ?? o.shirt);
  g.fillStyle = col(o.skin); g.beginPath(); g.arc(hand[0], hand[1], 0.05, 0, TAU); g.fill();
  if (o.tool) { g.save(); g.translate(hand[0], hand[1]); g.rotate(-a); o.tool(g); g.restore(); }
  g.restore();
}

// What the player holds (in the hand's frame: it points along +y, the way the arm points).
const TOOLS = {
  pick(tier) {
    return (g) => {
      g.strokeStyle = '#7a4b24'; g.lineWidth = 0.05; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -0.1); g.lineTo(0, 0.5); g.stroke();
      g.fillStyle = ['#8b5a2b', '#a9afb8', '#d4dae4', '#5fe8ff'][tier]; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.012;
      g.beginPath(); g.moveTo(-0.24, 0.55); g.quadraticCurveTo(0, 0.38, 0.24, 0.55); g.lineTo(0.2, 0.6); g.quadraticCurveTo(0, 0.46, -0.2, 0.6); g.closePath(); g.fill(); g.stroke();
    };
  },
  weapon(tier) {
    return (g) => {
      if (tier === 0) return;
      g.lineCap = 'round';
      if (tier === 1) { g.fillStyle = '#7a4b24'; g.beginPath(); g.moveTo(-0.03, 0); g.lineTo(0.03, 0); g.lineTo(0.075, 0.48); g.quadraticCurveTo(0, 0.54, -0.075, 0.48); g.closePath(); g.fill(); return; }
      g.strokeStyle = '#4a2f18'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0, -0.08); g.lineTo(0, 0.1); g.stroke();
      g.fillStyle = tier === 2 ? '#9aa1ab' : '#d4af37'; g.fillRect(-0.1, 0.1, 0.2, 0.04);
      g.fillStyle = tier === 2 ? '#dfe5ee' : '#7be7ff'; g.beginPath(); g.moveTo(-0.045, 0.14); g.lineTo(0.045, 0.14); g.lineTo(0.03, 0.62); g.lineTo(0, 0.68); g.lineTo(-0.03, 0.62); g.closePath(); g.fill();
      g.fillStyle = tier === 2 ? '#fff' : '#d8f9ff'; g.fillRect(-0.012, 0.16, 0.024, 0.42);
    };
  },
  hammer: (g) => {
    g.strokeStyle = '#6b4220'; g.lineWidth = 0.05; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -0.05); g.lineTo(0, 0.38); g.stroke();
    g.fillStyle = '#3d424c'; g.fillRect(-0.12, 0.34, 0.24, 0.13);
  },
};

const SHIRT = ['#3f6fb8', '#8a5a2c', '#aab3c0', '#2fcfb2'];
const ZOMBIE = {
  walker: { h: 1.65, skin: '#78b552', shirt: '#5b4a7a', pants: '#3a3550', sleeve: '#5b4a7a', w: 0.3 },
  runner: { h: 1.5, skin: '#9ccc58', shirt: '#8a3b3b', pants: '#3f2f2f', sleeve: '#8a3b3b', w: 0.26 },
  brute: { h: 2.2, skin: '#4f8f3e', shirt: '#3d3d46', pants: '#2c2c34', sleeve: '#3d3d46', w: 0.42, headR: 0.15 },
};

// ---- the renderer
// The vault block and a tile round it (lit up once the prize room is found).
const inVault = (v, x, y) => x >= v.x0 - 1 && x <= v.x1 + 1 && y >= v.y0 - 1 && y <= v.roomY1 + 1;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas'), dctx = dark.getContext('2d');
  let W = 1, H = 1, dpr = 1, U = 32;
  const cam = { x: CAMP.x, y: 0, set: false };
  const atlas = new Map();
  const parts = [];
  let shake = 0, bellT = 0, lastNow = 0, winT = -1; // winT: seconds since the prize room was found (-1: not yet)

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
    W = Math.round(cw * dpr); H = Math.round(ch * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; dark.width = W; dark.height = H; }
    const u = Math.round(clamp(Math.min(cw / VIEW_COLS, ch / VIEW_ROWS), 26, 48) * dpr);
    if (u !== U) { U = u; atlas.clear(); }
    cam.set = false;
  }
  const reset = () => { cam.set = false; parts.length = 0; shake = 0; bellT = 0; winT = -1; };

  function tile(kind, layer, v, seed) {
    const key = `${kind}|${Math.min(layer, 4)}|${v}`;
    let c = atlas.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = U;
      const g = c.getContext('2d'); g.scale(U, U);
      paintTile(g, kind, layer, stream(kind * 131 + layer * 17 + v * 7 + seed));
      atlas.set(key, c);
    }
    return c;
  }

  // ---- camera: follows the player, limited to the world; on the surface the floor sits low so the sky and the trees show
  function aim(s, dt) {
    const p = s.player, viewW = W / U, viewH = H / U;
    let px, py;
    if (p.mode === 'mine') { const d = drawPos(p); px = d.x + 0.5; py = d.y + 0.5; } else { px = p.x; py = 0; }
    const floorCy = -(FLOOR_AT - 0.5) * viewH;       // camera centre that puts the floor FLOOR_AT down the screen
    const tx = viewW >= WORLD_W ? WORLD_W / 2 : clamp(px, viewW / 2, WORLD_W - viewW / 2);
    const target = clamp(p.mode === 'mine' ? py : floorCy, floorCy, Math.max(floorCy, WORLD_H - viewH / 2));
    if (!cam.set) { cam.x = tx; cam.y = target; cam.set = true; return; }
    const k = 1 - Math.exp(-9 * Math.min(dt, 0.1));
    cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, target, k);
  }

  // ---- particles
  const spawn = (n, f) => { for (let i = 0; i < n && parts.length < 240; i++) parts.push(f(i)); };
  function fx(events, s) {
    for (const ev of events) {
      switch (ev.type) {
        case 'kill': spawn(9, (i) => ({ kind: 'puff', x: ev.x + (Math.random() - 0.5) * 0.6, y: -0.5 - Math.random() * 0.8, vx: (Math.random() - 0.5) * 1.2, vy: -0.6 - Math.random() * 0.8, g: 0, life: 0.8, max: 0.8, r: 0.25 + Math.random() * 0.25, col: i % 3 ? [220, 235, 220] : [150, 190, 140] })); break;
        case 'hit': spawn(4, () => ({ kind: 'spark', x: ev.x, y: -0.9 - Math.random() * 0.4, vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 3, g: 12, life: 0.3, max: 0.3, r: 0.07, col: [255, 240, 150] })); break;
        case 'dig': spawn(6, () => ({ kind: 'chip', x: ev.x + 0.5, y: ev.y + 0.5, vx: (Math.random() - 0.5) * 4, vy: -2 - Math.random() * 2.5, g: 14, life: 0.55, max: 0.55, r: 0.07, col: CHIP[ev.kind] || '#888' })); break;
        case 'gem': spawn(10, () => ({ kind: 'spark', x: ev.x + 0.5, y: ev.y + 0.5, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, g: 0, life: 0.6, max: 0.6, r: 0.1, col: GEM[TILE[ev.item.toUpperCase()]]?.l ? hexRgb(GEM[TILE[ev.item.toUpperCase()]].c) : [255, 255, 255] })); break;
        case 'chop': { const tr = s.world.trees.find((t) => t.id === ev.id); if (tr) spawn(5, () => ({ kind: 'chip', x: tr.x, y: -0.9, vx: (Math.random() - 0.5) * 4, vy: -2 - Math.random() * 2, g: 14, life: 0.5, max: 0.5, r: 0.06, col: '#8a5a2c' })); break; }
        case 'land': if (ev.zombie) spawn(4, () => ({ kind: 'puff', x: ev.x + (Math.random() - 0.5) * 0.5, y: -0.1, vx: (Math.random() - 0.5) * 2, vy: -0.3, g: 0, life: 0.4, max: 0.4, r: 0.15, col: [150, 130, 100] })); break;
        case 'hurt': shake = 0.25; break;
        case 'dusk': bellT = 3; break;
        case 'win': winT = 0; spawn(40, () => ({ kind: 'spark', x: s.player.x + 0.5, y: s.player.y + 0.4, vx: (Math.random() - 0.5) * 8, vy: -2 - Math.random() * 6, g: 9, life: 1.4, max: 1.4, r: 0.1, col: [255, 215, 90] })); break;
        default:
      }
    }
  }
  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }

  // ---- pieces of the scene (all in world units; the context is already scaled)
  const sparkle = (g, x, y, s, a, col = '255,255,255') => {
    g.fillStyle = `rgba(${col},${a})`; g.beginPath();
    g.moveTo(x, y - s); g.lineTo(x + s * 0.18, y - s * 0.18); g.lineTo(x + s, y); g.lineTo(x + s * 0.18, y + s * 0.18);
    g.lineTo(x, y + s); g.lineTo(x - s * 0.18, y + s * 0.18); g.lineTo(x - s, y); g.lineTo(x - s * 0.18, y - s * 0.18); g.closePath(); g.fill();
  };
  const glow = (g, x, y, r, col, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };

  function farTrees(g, s, floorY, t) {
    if (floorY <= 0) return;
    const layers = [{ par: 0.25, col: '#25444a', sp: 1.5, hmin: 3, hmax: 6 }, { par: 0.5, col: '#1e3b2e', sp: 2.1, hmin: 3.5, hmax: 7 }];
    for (const L of layers) {
      const off = W / 2 - cam.x * L.par * U;
      const i0 = Math.floor((-off) / (U * L.sp)) - 1, i1 = Math.ceil((W - off) / (U * L.sp)) + 1;
      ctx.fillStyle = L.col;
      for (let i = i0; i <= i1; i++) {
        const x = off + (i + rnd(i, 1, 5) * 0.8) * L.sp * U, h = lerp(L.hmin, L.hmax, rnd(i, 2, 5)) * U, w = (0.9 + rnd(i, 3, 5) * 0.8) * U;
        ctx.beginPath(); ctx.moveTo(x - w, floorY + 2); ctx.lineTo(x - w * 0.35, floorY - h * 0.45); ctx.lineTo(x - w * 0.7, floorY - h * 0.45);
        ctx.lineTo(x, floorY - h); ctx.lineTo(x + w * 0.7, floorY - h * 0.45); ctx.lineTo(x + w * 0.35, floorY - h * 0.45); ctx.lineTo(x + w, floorY + 2); ctx.closePath(); ctx.fill();
      }
    }
    void t; void s;
  }

  function sky(s, floorY, t) {
    if (floorY <= 0) return;
    const c = skyAt(s.cycle), gr = ctx.createLinearGradient(0, 0, 0, floorY);
    gr.addColorStop(0, rgba(c.top)); gr.addColorStop(1, rgba(c.hor));
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, floorY);
    if (c.stars > 0.01) {
      for (let i = 0; i < 90; i++) {
        const x = rnd(i, 1, 77) * W, y = rnd(i, 2, 77) * floorY * 0.9, a = c.stars * (0.45 + 0.55 * Math.sin(t * 1.7 + i * 1.3)) * (1 - y / floorY * 0.6);
        ctx.fillStyle = `rgba(255,255,240,${Math.max(0, a)})`; const z = (1 + (i % 3 === 0)) * Math.max(1, dpr);
        ctx.fillRect(Math.round(x), Math.round(y), z, z);
      }
    }
    const { day, night } = s.cycle.len, ct = s.cycle.t, arc = Math.min(floorY * 0.78, H * 0.6);
    if (ct < day + 4) { // the sun
      const f = ct / day, x = W * (0.08 + 0.84 * f), y = floorY - Math.sin(Math.PI * f) * arc + 0.1 * U;
      ctx.save(); const gl = ctx.createRadialGradient(x, y, 0, x, y, U * 3); gl.addColorStop(0, 'rgba(255,230,150,.55)'); gl.addColorStop(1, 'rgba(255,230,150,0)'); ctx.fillStyle = gl; ctx.fillRect(x - U * 3, y - U * 3, U * 6, U * 6);
      ctx.fillStyle = f > 0.8 ? '#ff9a4a' : '#ffe27a'; ctx.beginPath(); ctx.arc(x, y, U * 0.8, 0, TAU); ctx.fill(); ctx.restore();
    }
    if (ct >= day - 4) { // the moon
      const f = clamp((ct - day) / night, 0, 1), x = W * (0.08 + 0.84 * f), y = floorY - Math.sin(Math.PI * f) * arc + 0.1 * U;
      ctx.save(); const gl = ctx.createRadialGradient(x, y, 0, x, y, U * 2.6); gl.addColorStop(0, 'rgba(190,210,255,.35)'); gl.addColorStop(1, 'rgba(190,210,255,0)'); ctx.fillStyle = gl; ctx.fillRect(x - U * 3, y - U * 3, U * 6, U * 6);
      ctx.fillStyle = '#e9eefc'; ctx.beginPath(); ctx.arc(x, y, U * 0.65, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(150,165,200,.45)'; for (const [dx, dy, r] of [[-0.2, -0.15, 0.17], [0.2, 0.15, 0.13], [0.05, -0.3, 0.09]]) { ctx.beginPath(); ctx.arc(x + dx * U, y + dy * U, r * U, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }

  function tree(g, tr, s, t) {
    const x = tr.x, h = tr.h;
    if (tr.chopped) {
      g.fillStyle = '#5b3d24'; g.beginPath(); g.moveTo(x - 0.28, 0); g.lineTo(x - 0.22, -0.45); g.lineTo(x + 0.22, -0.45); g.lineTo(x + 0.28, 0); g.closePath(); g.fill();
      g.fillStyle = '#c99a5b'; g.beginPath(); g.ellipse(x, -0.45, 0.22, 0.07, 0, 0, TAU); g.fill();
      g.strokeStyle = '#8c6a3a'; g.lineWidth = 0.02; g.beginPath(); g.ellipse(x, -0.45, 0.11, 0.035, 0, 0, TAU); g.stroke();
      return;
    }
    g.fillStyle = '#5b3d24'; g.beginPath(); g.moveTo(x - 0.3, 0); g.lineTo(x - 0.17, -h); g.lineTo(x + 0.17, -h); g.lineTo(x + 0.3, 0); g.closePath(); g.fill();
    g.strokeStyle = '#3f2a18'; g.lineWidth = 0.03; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x - 0.1 + i * 0.1, 0); g.lineTo(x - 0.06 + i * 0.06, -h * 0.9); g.stroke(); }
    for (let i = 0; i < tr.hits; i++) { g.fillStyle = '#e0b878'; g.beginPath(); g.moveTo(x - 0.24, -0.9 - i * 0.28); g.lineTo(x + 0.02, -0.82 - i * 0.28); g.lineTo(x - 0.24, -0.74 - i * 0.28); g.closePath(); g.fill(); }
    const sway = Math.sin(t * 0.8 + tr.id) * 0.03;
    const blob = (dx, dy, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x + dx + sway, -h + dy, r, 0, TAU); g.fill(); };
    blob(-0.85, 0.35, 0.95, '#1f5226'); blob(0.85, 0.35, 0.98, '#1f5226'); blob(0, -0.1, 1.35, '#27622e'); blob(0, -0.85, 0.95, '#2d7335');
    blob(-0.35, -0.35, 0.7, '#35863d'); blob(0.5, -0.7, 0.45, '#3a8f44');
  }

  function eyes(g, tr, n, a, t) {
    for (let k = 0; k < n && k < 3; k++) {
      const x = tr.x + (k - (Math.min(n, 3) - 1) / 2) * 0.75 + Math.sin(tr.id * 3 + k) * 0.1, y = -tr.h + 0.15 + (k % 2) * 0.35;
      const pulse = a * (0.75 + 0.25 * Math.sin(t * 5 + k * 2 + tr.id));
      glow(g, x, y, 0.9, '255,230,60', pulse * 0.6);
      g.fillStyle = `rgba(255,240,90,${pulse})`; g.beginPath(); g.ellipse(x - 0.16, y, 0.1, 0.14, 0, 0, TAU); g.ellipse(x + 0.16, y, 0.1, 0.14, 0, 0, TAU); g.fill();
      g.fillStyle = `rgba(40,10,0,${pulse})`; g.fillRect(x - 0.18, y - 0.05, 0.04, 0.11); g.fillRect(x + 0.14, y - 0.05, 0.04, 0.11);
    }
  }

  function mushroom(g, m) {
    g.fillStyle = '#efe6d2'; g.fillRect(m.x - 0.04, -0.2, 0.08, 0.2);
    g.fillStyle = '#d6403a'; g.beginPath(); g.ellipse(m.x, -0.2, 0.17, 0.12, 0, Math.PI, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(m.x - 0.06, -0.26, 0.025, 0, TAU); g.arc(m.x + 0.05, -0.24, 0.02, 0, TAU); g.fill();
  }

  // Where the smith is (PR-7, DN-3, D17): at his anvil, except that he walks over to the big stone and pushes it over the
  // entrance when night falls (from its right side), and pushes it away again at dawn (from its left side).
  function smithAt(s) {
    const c = s.cycle, D = c.len.day, T = D + c.len.night, st = s.stone, walk = 3;
    const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));
    const stoneX = lerp(REST_X, CAMP.entranceX + 0.5, ease(st.t)), gap = STONE_R + 0.35;
    const right = CAMP.entranceX + 0.5 + gap, left = CAMP.entranceX + 0.5 - gap, home = CAMP.smithX;
    const go = (from, to, k) => ({ x: lerp(from, to, Math.min(1, Math.max(0, k))), face: to >= from ? 1 : -1, walk: true });
    if (st.state === 'closing') return { x: stoneX + gap, face: -1, push: true };
    if (st.state === 'opening') return { x: stoneX - gap, face: 1, push: true };
    if (st.state === 'open' && c.phase === 'dusk' && c.t > D - walk) return go(home, REST_X + gap, (c.t - (D - walk)) / walk);
    if (st.state === 'closed' && c.t >= D && c.t < D + CFG.stone.roll + walk) return go(right, home, (c.t - D - CFG.stone.roll) / walk);
    if (st.state === 'closed' && c.t > T - walk) return go(home, left, (c.t - (T - walk)) / walk);
    if (st.state === 'open' && c.day > 1 && c.t < CFG.stone.roll + walk) return go(left, home, (c.t - CFG.stone.roll) / walk);
    return { x: home, face: 0 };
  }

  function camp(g, s, t) {
    // the hut: an open shed with a forge and an anvil
    g.fillStyle = '#241a12'; g.fillRect(43.6, -2.4, 3.9, 2.4);
    g.fillStyle = '#3b2c20'; g.fillRect(43.6, -2.4, 3.9, 0.3);
    // forge
    g.fillStyle = '#6a6470'; g.fillRect(44.0, -1.0, 1.3, 1.0); g.fillStyle = '#4e4955'; g.fillRect(44.0, -1.0, 1.3, 0.12);
    g.fillStyle = '#2a2024'; g.fillRect(44.25, -0.72, 0.8, 0.45);
    const fl = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3);
    g.fillStyle = `rgba(255,${Math.round(110 + 70 * fl)},20,1)`; g.fillRect(44.3, -0.55, 0.7, 0.26);
    g.fillStyle = '#ffd24a'; g.fillRect(44.45, -0.5, 0.25, 0.14);
    g.fillStyle = '#6a6470'; g.fillRect(44.45, -3.4, 0.5, 1.0); // chimney through the roof
    // anvil
    g.fillStyle = '#2f333b'; g.beginPath(); g.moveTo(46.75, 0); g.lineTo(47.35, 0); g.lineTo(47.25, -0.32); g.lineTo(47.55, -0.4); g.lineTo(47.55, -0.58); g.lineTo(46.55, -0.58); g.lineTo(46.45, -0.5); g.lineTo(46.8, -0.42); g.closePath(); g.fill();
    g.fillStyle = '#4a505b'; g.fillRect(46.5, -0.6, 1.05, 0.06);
    // posts and roof
    g.fillStyle = '#5b3d24'; g.fillRect(43.4, -2.5, 0.2, 2.5); g.fillRect(47.4, -2.5, 0.2, 2.5);
    g.fillStyle = '#7a3f26'; g.beginPath(); g.moveTo(42.9, -2.35); g.lineTo(45.5, -3.75); g.lineTo(48.1, -2.35); g.lineTo(48.1, -2.15); g.lineTo(42.9, -2.15); g.closePath(); g.fill();
    g.strokeStyle = '#5a2e1b'; g.lineWidth = 0.05; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(43.4 + i * 0.9, -2.25 - (1.4 - Math.abs(i * 0.9 - 2.1) * 0.54) * 0.0); g.lineTo(43.4 + i * 0.9, -2.15); g.stroke(); }
    // the bell on the right post
    const swing = bellT > 0 ? Math.sin(t * 14) * 0.5 * Math.min(1, bellT) : 0;
    g.save(); g.translate(47.9, -2.1); g.rotate(swing); g.fillStyle = '#d4af37'; g.beginPath(); g.moveTo(-0.14, 0.28); g.quadraticCurveTo(-0.12, 0, 0, -0.02); g.quadraticCurveTo(0.12, 0, 0.14, 0.28); g.closePath(); g.fill(); g.fillStyle = '#8c6d1b'; g.fillRect(-0.02, -0.1, 0.04, 0.1); g.restore();
    // chest next to the hut
    g.fillStyle = '#6b4220'; g.fillRect(42.0, -0.45, 0.8, 0.45); g.fillStyle = '#855428'; g.beginPath(); g.ellipse(42.4, -0.45, 0.4, 0.14, 0, Math.PI, TAU); g.fill();
    g.fillStyle = '#d4af37'; g.fillRect(42.0, -0.28, 0.8, 0.05); g.fillRect(42.34, -0.4, 0.12, 0.14);
    // the mine entrance: a timber frame around the shaft
    g.fillStyle = '#4a3220'; g.fillRect(49.78, -1.7, 0.2, 1.7); g.fillRect(51.02, -1.7, 0.2, 1.7); g.fillRect(49.6, -1.85, 1.8, 0.22);
    g.fillStyle = '#6b4a2e'; g.fillRect(49.6, -1.85, 1.8, 0.06);
    g.strokeStyle = '#2b3036'; g.lineWidth = 0.03; g.beginPath(); g.moveTo(50.5, -1.63); g.lineTo(50.5, -1.3); g.stroke();
    g.fillStyle = '#ffb43c'; g.beginPath(); g.roundRect(50.38, -1.32, 0.24, 0.26, 0.05); g.fill();
  }

  // The smith, drawn after the stone so he shows in front of it while he pushes it or walks past it.
  function smithFigure(g, s, t, night) {
    const smith = smithAt(s);
    const near = Math.abs(s.player.x - smith.x) < 5;
    const face = smith.face || (s.player.mode === 'surface' && s.player.x < smith.x ? -1 : 1);
    const swingA = night ? 0.5 : 1.7 + 0.95 * Math.sin(t * 4.5);
    const pose = smith.push ? { armF: 1.45, armB: 1.3, tool: null, legs: 0.35 + Math.sin(t * 6) * 0.15, lean: 0.22 }
      : smith.walk ? { armF: 0.3 + Math.sin(t * 9) * 0.4, armB: 0.3 - Math.sin(t * 9) * 0.4, tool: TOOLS.hammer, legs: Math.sin(t * 9) * 0.55, lean: 0 }
        : { armF: swingA, armB: 0.35, tool: TOOLS.hammer, legs: 0, lean: 0 };
    g.save(); g.translate(smith.x, 0); g.rotate(pose.lean * face); g.scale(1.55 * face, 1.55);
    figure(g, { skin: '#e0a878', beard: '#9a4a22', cap: '#6b2f1c', shirt: '#8a5a2c', apron: '#2f2f38', pants: '#3b3550', sleeve: '#8a5a2c', bodyW: 0.34, headR: 0.14, armF: pose.armF, armB: pose.armB, tool: pose.tool, legs: pose.legs, bob: near && !smith.walk ? Math.sin(t * 4.5) * 0.006 : 0 });
    g.restore();
  }

  function stone(g, s, t) {
    const st = s.stone, k = st.t < 0.5 ? 2 * st.t * st.t : 1 - 2 * (1 - st.t) * (1 - st.t); // eases in and out
    const cx = lerp(REST_X, CAMP.entranceX + 0.5, k), ang = -(REST_X - cx) / STONE_R;
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(cx, 0.03, STONE_R * 0.95, 0.14, 0, 0, TAU); g.fill();
    g.save(); g.translate(cx, -STONE_R + 0.04); g.rotate(ang);
    const gr = g.createRadialGradient(-0.4, -0.5, 0.1, 0, 0, STONE_R); gr.addColorStop(0, '#b7bcc4'); gr.addColorStop(0.7, '#7b828c'); gr.addColorStop(1, '#565c66');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, STONE_R, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(40,44,52,.7)'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(-0.9, -0.2); g.lineTo(-0.3, 0.1); g.lineTo(0.2, -0.4); g.lineTo(0.8, -0.1); g.moveTo(0.1, 0.9); g.lineTo(0.3, 0.3); g.lineTo(0.7, 0.55); g.stroke();
    g.fillStyle = 'rgba(70,110,60,.55)'; g.beginPath(); g.ellipse(-0.5, 0.6, 0.3, 0.16, 0.5, 0, TAU); g.ellipse(0.6, -0.7, 0.22, 0.12, -0.4, 0, TAU); g.fill();
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(0.4, 0.2, 0.2, 0, TAU); g.arc(-0.3, -0.6, 0.14, 0, TAU); g.fill();
    g.restore();
    void t;
  }

  function loot(g, l, t) {
    const y = -0.3 + Math.sin(t * 4 + l.x * 3) * 0.05;
    if (l.item === 'heart') {
      glow(g, l.x, y, 0.55, '255,90,90', 0.5);
      g.fillStyle = '#ff4d6a'; g.beginPath(); g.moveTo(l.x, y + 0.22); g.bezierCurveTo(l.x - 0.4, y - 0.05, l.x - 0.2, y - 0.3, l.x, y - 0.1); g.bezierCurveTo(l.x + 0.2, y - 0.3, l.x + 0.4, y - 0.05, l.x, y + 0.22); g.fill();
      g.fillStyle = '#ffd0d8'; g.beginPath(); g.arc(l.x - 0.1, y - 0.1, 0.04, 0, TAU); g.fill();
    } else {
      for (let i = 0; i < Math.min(l.n, 3); i++) {
        const x = l.x + (i - 0.5 * (Math.min(l.n, 3) - 1)) * 0.2;
        g.fillStyle = '#f4f0dc'; g.strokeStyle = '#9a9680'; g.lineWidth = 0.02;
        g.beginPath(); g.moveTo(x - 0.09, y - 0.12); g.lineTo(x + 0.09, y - 0.12); g.quadraticCurveTo(x + 0.08, y + 0.05, x, y + 0.16); g.quadraticCurveTo(x - 0.08, y + 0.05, x - 0.09, y - 0.12); g.fill(); g.stroke();
      }
    }
  }

  function zombie(g, z, s, t) {
    if (z.phase === 'eyes') return;
    const kind = ZOMBIE[z.kind], k = CFG.zombie.kinds[z.kind];
    let armF = 1.4 + Math.sin(t * 5 + z.id) * 0.08, armB = 1.25, legs = Math.sin(z.x * 4.5) * 0.5, wide = 0, bob = Math.abs(Math.sin(z.x * 4.5)) * -0.02;
    let face = z.face;
    if (z.phase === 'windup') { armF = lerp(1.4, 3.0, Math.min(1, z.t / k.windup)); armB = armF - 0.2; legs = 0; }
    else if (z.phase === 'recover') { armF = 0.7; armB = 0.5; legs = 0; }
    else if (z.phase === 'drop') { armF = 2.9; armB = 2.7; wide = 0.4; legs = 0; }
    else if (z.phase === 'climb') { armF = 3.0 + Math.sin(z.t * 8) * 0.2; armB = 3.0 - Math.sin(z.t * 8) * 0.2; legs = Math.sin(z.t * 8) * 0.5; bob = 0; }
    const white = z.hurtT > 0;
    g.save(); g.translate(z.x, -z.y); g.scale(face * kind.h, kind.h);
    figure(g, { skin: kind.skin, shirt: kind.shirt, pants: kind.pants, sleeve: kind.sleeve, bodyW: kind.w, headR: kind.headR, armF, armB, legs, wide, bob, flash: white, glowEyes: true, belt: '#2a2a30', chest: z.kind === 'brute' });
    g.restore();
    if (z.hp < z.maxHp) {
      const w = 0.8 * (kind.h / 1.65), y = -z.y - kind.h - 0.18;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(z.x - w / 2, y, w, 0.08); g.fillStyle = '#d9534f'; g.fillRect(z.x - w / 2, y, w * Math.max(0, z.hp / z.maxHp), 0.08);
    }
  }

  function player(g, s, t) {
    const p = s.player;
    let x, y, h, legs = 0, armF = 0.45, armB = 0.25, wide = 0, bob = 0, toolFn;
    const pick = TOOLS.pick(s.gear.pick), weapon = TOOLS.weapon(s.gear.weapon);
    if (p.mode === 'surface') {
      x = p.x; y = -p.y; h = 1.7;
      const moving = Math.abs(p.vx) > 0.1 && p.y <= 0;
      if (moving) { legs = Math.sin(t * 11) * 0.55; bob = -Math.abs(Math.sin(t * 11)) * 0.02; armB = 0.25 + Math.sin(t * 11) * 0.4; }
      if (p.y > 0.05) { wide = 0.25; armB = 2.2; }
      toolFn = weapon; armF = 0.55;
      if (p.swing > 0) { const k = 1 - p.swing / 0.2; armF = lerp(2.7, 1.2, k); armB = 0.6; }
    } else {
      const d = drawPos(p); x = d.x + 0.5; y = d.y + 1; h = 0.98;
      const mv = p.move;
      toolFn = pick; armF = 2.3;
      if (p.dig) { armF = lerp(2.7, 1.1, (Math.sin(t * 15) + 1) / 2); armB = 0.5; legs = 0; }
      else if (mv && mv.kind === 'walk') { legs = Math.sin(t * 14) * 0.6; armB = 0.25 + Math.sin(t * 14) * 0.5; }
      else if (mv && mv.kind === 'fall') { wide = 0.35; armF = 2.9; armB = 2.6; }
      else if (p.climbing || (mv && mv.kind === 'climb')) { const a = Math.sin((mv ? mv.t : t) * 14); armF = 2.9 + a * 0.2; armB = 2.9 - a * 0.2; legs = a * 0.5; toolFn = null; }
    }
    const blink = p.iframes > 0 && Math.floor(t * 18) % 2 === 0;
    g.save(); g.globalAlpha = blink ? 0.5 : 1; g.translate(x, y);
    if (s.fainted) { g.translate(-0.8 * p.face, -0.16); g.rotate(p.face * Math.PI / 2); armF = 0.2; armB = 0.1; legs = 0; wide = 0; bob = 0; toolFn = null; } // fainted: lying by the hut
    g.scale(p.face * h, h);
    figure(g, {
      skin: '#f2c9a1', hair: s.gear.armour >= 2 ? null : '#5a3a1e', helm: s.gear.armour === 2 ? '#8e97a4' : s.gear.armour === 3 ? '#2fcfb2' : null,
      shirt: SHIRT[s.gear.armour], pants: '#3b3550', sleeve: SHIRT[s.gear.armour], pauldron: s.gear.armour === 1 ? '#6b4a22' : s.gear.armour >= 2 ? (s.gear.armour === 3 ? '#7ff5dc' : '#d4dae4') : null,
      belt: '#5a3a1e', armF, armB, legs, wide, bob, tool: toolFn, flash: p.hurtT > 0,
    });
    g.restore();
    void s;
  }

  function prizeRoom(g, v, t) {
    const x0 = v.x0, w = v.x1 - v.x0 + 1, floor = v.roomY1 + 1;
    glow(g, x0 + w / 2, floor - 1.2, 6.5, '255,200,80', 0.28);
    const coin = (x, y, r) => { g.fillStyle = '#f2c230'; g.beginPath(); g.ellipse(x, y, r, r * 0.55, 0, 0, TAU); g.fill(); g.strokeStyle = '#b8860b'; g.lineWidth = 0.012; g.stroke(); };
    // heaps of gold coins along the floor: taller towards the walls
    for (let i = 0; i < w; i++) {
      const hh = 0.55 + rnd(i, 7, v.x0) * 0.5 + (Math.abs(i - (w - 1) / 2) > 3.5 ? 0.85 : 0.1);
      const cx = x0 + i + 0.5;
      const gr = g.createLinearGradient(0, floor - hh, 0, floor); gr.addColorStop(0, '#ffe36a'); gr.addColorStop(1, '#b8860b');
      g.fillStyle = gr; g.beginPath(); g.moveTo(cx - 0.85, floor); g.quadraticCurveTo(cx - 0.35, floor - hh * 1.2, cx, floor - hh); g.quadraticCurveTo(cx + 0.35, floor - hh * 1.2, cx + 0.85, floor); g.closePath(); g.fill();
      for (let j = 0; j < 14; j++) { const f = rnd(i, j, 12); coin(cx + (rnd(i, j, 11) - 0.5) * 1.2 * (1 - f * 0.8), floor - 0.05 - f * hh * 0.85, 0.07 + rnd(i, j, 13) * 0.03); }
    }
    // chests, a crown, goblets and loose gems on top
    const chest = (cx) => {
      g.fillStyle = '#7a4a22'; g.fillRect(cx - 0.4, floor - 0.5, 0.8, 0.5); g.fillStyle = '#d4af37'; g.fillRect(cx - 0.4, floor - 0.32, 0.8, 0.06); g.fillRect(cx - 0.06, floor - 0.42, 0.12, 0.16);
      g.fillStyle = '#9a6030'; g.beginPath(); g.ellipse(cx, floor - 0.5, 0.4, 0.2, 0, Math.PI, TAU); g.fill();
      g.fillStyle = '#ffd34a'; g.beginPath(); g.ellipse(cx, floor - 0.52, 0.34, 0.1, 0, 0, TAU); g.fill();
      g.fillStyle = '#e04a5a'; g.beginPath(); g.arc(cx - 0.1, floor - 0.58, 0.05, 0, TAU); g.fill(); g.fillStyle = '#4a8cff'; g.beginPath(); g.arc(cx + 0.12, floor - 0.56, 0.05, 0, TAU); g.fill();
    };
    const crown = (cx, cy) => {
      g.fillStyle = '#ffd34a'; g.beginPath(); g.moveTo(cx - 0.22, cy); g.lineTo(cx - 0.24, cy - 0.28); g.lineTo(cx - 0.1, cy - 0.14); g.lineTo(cx, cy - 0.32); g.lineTo(cx + 0.1, cy - 0.14); g.lineTo(cx + 0.24, cy - 0.28); g.lineTo(cx + 0.22, cy); g.closePath(); g.fill();
      g.fillStyle = '#e04a5a'; g.beginPath(); g.arc(cx, cy - 0.1, 0.04, 0, TAU); g.fill(); g.fillStyle = '#3fd47a'; g.beginPath(); g.arc(cx - 0.12, cy - 0.06, 0.03, 0, TAU); g.arc(cx + 0.12, cy - 0.06, 0.03, 0, TAU); g.fill();
    };
    const goblet = (cx, cy) => {
      g.fillStyle = '#e6c75a'; g.beginPath(); g.moveTo(cx - 0.12, cy - 0.3); g.lineTo(cx + 0.12, cy - 0.3); g.quadraticCurveTo(cx + 0.1, cy - 0.12, cx + 0.02, cy - 0.1); g.lineTo(cx + 0.02, cy - 0.04); g.lineTo(cx + 0.1, cy); g.lineTo(cx - 0.1, cy); g.lineTo(cx - 0.02, cy - 0.04); g.lineTo(cx - 0.02, cy - 0.1); g.quadraticCurveTo(cx - 0.1, cy - 0.12, cx - 0.12, cy - 0.3); g.fill();
    };
    chest(x0 + 2.6); chest(x0 + w - 3.2); crown(x0 + 5.1, floor - 0.62); crown(x0 + 7.0, floor - 0.55); goblet(x0 + 4.0, floor - 0.5); goblet(x0 + 8.4, floor - 0.48); goblet(x0 + 0.9, floor - 1.0); goblet(x0 + w - 1.0, floor - 1.0);
    const cols = ['179,108,255', '255,166,60', '63,212,122', '74,140,255', '255,77,94', '232,251,255'];
    for (let i = 0; i < 22; i++) {
      const gx = x0 + 0.3 + rnd(i, 1, 21) * (w - 0.6), gy = floor - 0.2 - rnd(i, 2, 21) * 0.9, a = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7);
      g.fillStyle = `rgba(${cols[i % 6]},.95)`; g.beginPath(); g.moveTo(gx, gy - 0.07); g.lineTo(gx + 0.06, gy); g.lineTo(gx, gy + 0.07); g.lineTo(gx - 0.06, gy); g.fill();
      if (a > 0.6) sparkle(g, gx, gy, 0.16 * a, a);
    }
  }

  function cracks(g, d) {
    const k = clamp(d.t / d.time, 0, 1), r = stream(d.x * 91 + d.y * 7);
    g.fillStyle = `rgba(0,0,0,${0.12 + 0.2 * k})`; g.fillRect(d.x, d.y, 1, 1);
    g.strokeStyle = 'rgba(20,12,8,.8)'; g.lineWidth = 0.035; g.lineCap = 'round';
    const n = 2 + Math.floor(k * 6);
    for (let i = 0; i < n; i++) {
      let x = d.x + 0.5, y = d.y + 0.5, a = r() * TAU;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 3; j++) { a += (r() - 0.5) * 1.2; x += Math.cos(a) * 0.17 * (0.5 + k); y += Math.sin(a) * 0.17 * (0.5 + k); g.lineTo(clamp(x, d.x, d.x + 1), clamp(y, d.y, d.y + 1)); }
      g.stroke();
    }
  }

  // ---- the frame
  function draw(s, { dt = 0, now = 0 } = {}) {
    const real = Math.min(0.1, Math.max(0, (now - lastNow) / 1000)); lastNow = now;
    const t = now / 1000;
    aim(s, real);
    if (shake > 0) shake = Math.max(0, shake - real);
    if (bellT > 0) bellT = Math.max(0, bellT - real);
    if (winT >= 0) winT += real;
    void dt;
    const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake * 18 * dpr) : 0, sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake * 18 * dpr) : 0;
    const ox = Math.round(W / 2 - cam.x * U) + sx, oy = Math.round(H / 2 - cam.y * U) + sy;
    const floorY = oy;
    const p = s.player, fog = s.flags.fog;
    const night = s.cycle.phase === 'night';

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    sky(s, floorY, t);
    farTrees(ctx, s, floorY, t);

    ctx.setTransform(U, 0, 0, U, ox, oy);
    const x0 = Math.max(0, Math.floor(-ox / U)), x1 = Math.min(WORLD_W - 1, Math.ceil((W - ox) / U));
    const y0 = Math.max(0, Math.floor(-oy / U)), y1 = Math.min(WORLD_H - 1, Math.ceil((H - oy) / U));
    const w = s.world, tiles = w.tiles, seen = w.seen;
    // the mine
    for (let y = y0; y <= y1; y++) {
      const layer = layerAt(y);
      for (let x = x0; x <= x1; x++) {
        const kind = tiles[y * WORLD_W + x];
        ctx.drawImage(tile(kind, layer, (rnd(x, y, s.seed) * 3) | 0, 0), x, y, 1, 1);
        if (kind >= TILE.AMETHYST && kind <= TILE.DIAMOND && (!fog || seen[y * WORLD_W + x])) {
          const a = Math.sin(t * 2.2 + rnd(x, y, 9) * 20);
          if (a > 0.55) sparkle(ctx, x + 0.3 + rnd(x, y, 3) * 0.4, y + 0.3 + rnd(x, y, 4) * 0.4, kind === TILE.DIAMOND ? 0.3 : 0.2, (a - 0.55) * 2.2);
        }
      }
    }
    if (w.vault.x1 >= x0 && w.vault.x0 <= x1 && w.vault.roomY1 >= y0 && w.vault.roomY0 <= y1) prizeRoom(ctx, w.vault, t);
    if (p.mode === 'mine' && p.dig) cracks(ctx, p.dig);

    // the fog: dim everything underground, cut a soft hole round the lantern, black out what was never seen (MI-6)
    const won = s.endReason === 'won' && winT >= 0;
    if (fog && y1 >= 0 && floorY < H) {
      dctx.setTransform(1, 0, 0, 1, 0, 0); dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, W, H);
      dctx.fillStyle = 'rgba(2,3,10,.8)'; dctx.fillRect(0, Math.max(0, floorY), W, H);
      if (p.mode === 'mine') {
        const d = drawPos(p), cx = ox + (d.x + 0.5) * U, cy = oy + (d.y + 0.5) * U, r = (lanternRadius(s) + 0.5) * (1 + 0.012 * Math.sin(t * 7)) * U;
        const gr = dctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.4, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.globalCompositeOperation = 'destination-out'; dctx.fillStyle = gr; dctx.fillRect(cx - r, cy - r, r * 2, r * 2); dctx.globalCompositeOperation = 'source-over';
      }
      // the prize room found: its glow pushes the dark back over about a second, so the whole hoard shows (PZ-1, D17)
      if (won) {
        const v = w.vault, cx = ox + ((v.x0 + v.x1 + 1) / 2) * U, cy = oy + ((v.roomY0 + v.roomY1 + 1) / 2) * U, r = Math.min(1, winT / 1.2) * 9 * U;
        if (r > 1) {
          const gr = dctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.7, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          dctx.globalCompositeOperation = 'destination-out'; dctx.fillStyle = gr; dctx.fillRect(cx - r, cy - r, r * 2, r * 2); dctx.globalCompositeOperation = 'source-over';
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dark, 0, 0);
      ctx.setTransform(U, 0, 0, U, ox, oy); ctx.fillStyle = '#000';
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!seen[y * WORLD_W + x] && !(x === CAMP.entranceX && y < CFG.world.shaftRows) && !(won && inVault(w.vault, x, y))) ctx.fillRect(x - 0.01, y - 0.01, 1.02, 1.02);
      }
    }

    // the forest floor and what grows on it
    if (floorY < H) {
      ctx.fillStyle = '#3f8d3c';
      for (const [a, b] of [[0, CAMP.entranceX], [CAMP.entranceX + 1, WORLD_W]]) ctx.fillRect(a, -0.02, b - a, 0.26);
      ctx.fillStyle = '#58b04c'; ctx.fillRect(0, -0.02, CAMP.entranceX, 0.06); ctx.fillRect(CAMP.entranceX + 1, -0.02, WORLD_W - CAMP.entranceX - 1, 0.06);
      ctx.fillStyle = '#2e6f30';
      for (let i = Math.floor(x0 * 2); i < x1 * 2; i++) { const gx = i / 2 + rnd(i, 5, 3) * 0.3; if (gx > CAMP.entranceX - 0.3 && gx < CAMP.entranceX + 1.3) continue; const hh = 0.12 + rnd(i, 6, 3) * 0.18; ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx + 0.05, -hh); ctx.lineTo(gx + 0.1, 0); ctx.fill(); }
      // thick forest at both ends of the world: the way is closed
      for (let k = 0; k < 4; k++) for (const ex of [-0.2 + k * 0.7, WORLD_W + 0.2 - k * 0.7]) { ctx.fillStyle = k % 2 ? '#1c4724' : '#17391f'; ctx.fillRect(ex - 0.25, -9 + k, 0.5, 9 - k); ctx.beginPath(); ctx.arc(ex, -9 + k, 1.2, 0, TAU); ctx.fill(); }
      for (const tr of w.trees) if (tr.x > x0 - 3 && tr.x < x1 + 3) tree(ctx, tr, s, t);
      for (const m of w.mushrooms) if (m.present && m.x > x0 - 1 && m.x < x1 + 1) mushroom(ctx, m);
      camp(ctx, s, t);
      stone(ctx, s, t);
      smithFigure(ctx, s, t, night);

      // the evening: a tint over everything above the ground
      const c = skyAt(s.cycle);
      if (c.tint[3] > 0.005) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = rgba(c.tint, c.tint[3]); ctx.fillRect(0, 0, W, Math.min(H, floorY + 0.25 * U)); ctx.setTransform(U, 0, 0, U, ox, oy); }

      // glowing things on top of the tint: the forge, the lantern, the eyes in the treetops
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(ctx, 44.65, -0.45, 2.4, '255,140,40', 0.38 + 0.12 * Math.sin(t * 9));
      glow(ctx, 50.5, -1.5, 1.5, '255,190,90', night || s.cycle.phase === 'dusk' ? 0.26 : 0.1);
      ctx.restore();
      if (s.cycle.phase !== 'day') {
        const a = s.cycle.phase === 'dusk' ? 0.4 + 0.5 * ((s.cycle.t - (s.cycle.len.day - s.cycle.len.dusk)) / s.cycle.len.dusk) : 1;
        for (const tr of w.trees) { if (tr.x < x0 - 3 || tr.x > x1 + 3) continue; const n = eyesIn(s, tr.id); if (n > 0) eyes(ctx, tr, n, a, t); }
      }
    }

    // loot, zombies, the player
    if (floorY < H) {
      for (const l of s.loot) loot(ctx, l, t);
      for (const z of s.zombies) zombie(ctx, z, s, t);
      if (night && p.mode === 'surface') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, p.x, -p.y - 0.9, 2.6, '255,200,120', 0.1); ctx.restore(); }
    }
    player(ctx, s, t);

    // particles
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.life -= real; if (q.life <= 0) { parts.splice(i, 1); continue; }
      q.vy += q.g * real; q.x += q.vx * real; q.y += q.vy * real;
      const a = q.life / q.max;
      if (q.kind === 'puff') { ctx.fillStyle = rgba(q.col, a * 0.75); ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (2 - a), 0, TAU); ctx.fill(); }
      else if (q.kind === 'chip') { ctx.fillStyle = q.col; ctx.globalAlpha = Math.min(1, a * 1.5); ctx.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2); ctx.globalAlpha = 1; }
      else sparkle(ctx, q.x, q.y, q.r * (0.5 + a), a, Array.isArray(q.col) ? q.col.join(',') : '255,255,255');
    }

    // the night passing fast (shut in or fainted): everything darkens
    if (s.fast) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(4,6,24,.55)'; ctx.fillRect(0, 0, W, H); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { resize, reset, draw, fx, get unit() { return U; } };
}
