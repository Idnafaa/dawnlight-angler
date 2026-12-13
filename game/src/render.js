// Dawnlight Angler — the painter. One 1280×720 canvas, everything drawn with paths and
// gradients: a lake that changes its light from dawn to lantern-night, a wooden dock, a
// small angler whose rod bends with the fight, and fish you can actually see on the line.
// render.js only reads the game state; main.js owns every decision.

import { SPECIES, BAITS, UPGRADES, RARITY_COLOUR, FESTIVAL_GOAL, fmtClock, ZONE_NAMES } from './data.js';

export const LAYOUT = {
  W: 1280, H: 720, horizon: 392, dockY: 482,
  anglerX: 300, handX: 332, handY: 426, rodLen: 215,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function mix(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}

// Sky and water colours keyed by hour; the day slides smoothly between them.
const LIGHT_KEYS = [
  { h: 6.0,  skyTop: '#3d4a7a', skyBot: '#f6b17a', waterTop: '#7a6a8f', waterBot: '#2e3a5c', sun: '#ffd9a0', hill: '#4a5578', tree: '#33415e' },
  { h: 8.0,  skyTop: '#5f9fd8', skyBot: '#cfe8f2', waterTop: '#5d9db8', waterBot: '#27566e', sun: '#fff3c4', hill: '#6d8f7a', tree: '#3f6b4f' },
  { h: 15.5, skyTop: '#4a90d9', skyBot: '#d8f0f7', waterTop: '#4f9dbd', waterBot: '#1f4f66', sun: '#fff8d6', hill: '#5d8a6b', tree: '#35634a' },
  { h: 18.2, skyTop: '#6a6bb0', skyBot: '#ffb36b', waterTop: '#7d7ba8', waterBot: '#33395e', sun: '#ffc98a', hill: '#565a7d', tree: '#3a4060' },
  { h: 19.4, skyTop: '#2c3358', skyBot: '#e87a5d', waterTop: '#4a4a75', waterBot: '#1d2340', sun: '#ff9e6b', hill: '#363c5c', tree: '#252b45' },
  { h: 20.0, skyTop: '#141a33', skyBot: '#3d4470', waterTop: '#2c3358', waterBot: '#12172b', sun: '#e8ecff', hill: '#232946', tree: '#171d33' },
];
function lightAt(clockMinutes) {
  const h = clockMinutes / 60;
  let a = LIGHT_KEYS[0], b = LIGHT_KEYS[LIGHT_KEYS.length - 1];
  for (let i = 0; i < LIGHT_KEYS.length - 1; i++)
    if (h >= LIGHT_KEYS[i].h && h <= LIGHT_KEYS[i + 1].h) { a = LIGHT_KEYS[i]; b = LIGHT_KEYS[i + 1]; break; }
  const t = a === b ? 0 : clamp((h - a.h) / (b.h - a.h), 0, 1);
  const out = {};
  for (const k of ['skyTop', 'skyBot', 'waterTop', 'waterBot', 'sun', 'hill', 'tree']) out[k] = mix(a[k], b[k], t);
  // The sun arcs east to west; after 19:30 it is the moon, small and pale.
  const dayT = clamp((h - 6) / 13.5, 0, 1);
  out.sunX = lerp(210, 1080, dayT);
  out.sunY = 350 - Math.sin(dayT * Math.PI) * 235;
  out.sunR = h > 19.5 ? 26 : 40;
  out.night = clamp((h - 18.8) / 1.1, 0, 1);
  return out;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill = 'rgba(16,22,38,0.88)') {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}
function text(ctx, str, x, y, { size = 20, colour = '#fff', align = 'left', weight = 700, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
  ctx.restore();
}
function coinIcon(ctx, x, y, r = 11) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd54f'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#b8860b'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.58, 0, Math.PI * 2);
  ctx.strokeStyle = '#d9a41f'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'c', x, y + 1, { size: r * 1.15, colour: '#8a6408', align: 'center' });
  ctx.restore();
}

// Where the rod tip sits right now: raised while charging, bent double in a fight.
export function rodTip(G) {
  let angle = -0.62;                                   // resting, tip over the water
  if (G.mode === 'charging') angle = -0.62 - G.power * 0.0055;
  else if (G.mode === 'flying') angle = -0.28;
  else if (G.mode === 'waiting') angle = -0.5 + Math.sin(G.t * 1.6) * 0.02;
  else if (G.mode === 'fight') angle = -0.55 - (G.fight ? G.fight.tension / 100 : 0) * 0.5;
  else if (G.mode === 'caught') angle = -1.05;
  return {
    x: LAYOUT.handX + Math.cos(angle) * LAYOUT.rodLen,
    y: LAYOUT.handY + Math.sin(angle) * LAYOUT.rodLen,
    angle,
  };
}

// A fish, side-on: tapered body, wagging tail, dorsal fin, gill curve, bright eye.
// `dir` is +1 facing right, -1 facing left; `wag` swings the tail.
export function drawFish(ctx, x, y, size, sp, dir = -1, wag = 0, alpha = 1) {
  const L = 92 * size, H = 34 * size;
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = alpha;
  const tailSwing = Math.sin(wag) * H * 0.34;
  ctx.fillStyle = sp.fin;
  ctx.beginPath();                                     // tail fin
  ctx.moveTo(-L * 0.34, 0);
  ctx.lineTo(-L * 0.58, -H * 0.62 + tailSwing);
  ctx.lineTo(-L * 0.5, tailSwing * 0.4);
  ctx.lineTo(-L * 0.58, H * 0.62 + tailSwing);
  ctx.closePath(); ctx.fill();
  const grad = ctx.createLinearGradient(0, -H / 2, 0, H / 2);
  grad.addColorStop(0, sp.body); grad.addColorStop(0.62, sp.body); grad.addColorStop(1, sp.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();                                     // body
  ctx.moveTo(L * 0.5, 0);
  ctx.bezierCurveTo(L * 0.28, -H * 0.58, -L * 0.18, -H * 0.52, -L * 0.4, -H * 0.1);
  ctx.bezierCurveTo(-L * 0.44, 0, -L * 0.44, 0, -L * 0.4, H * 0.1);
  ctx.bezierCurveTo(-L * 0.18, H * 0.52, L * 0.28, H * 0.58, L * 0.5, 0);
  ctx.fill();
  ctx.fillStyle = sp.fin;
  ctx.beginPath();                                     // dorsal fin
  ctx.moveTo(L * 0.12, -H * 0.42);
  ctx.quadraticCurveTo(-L * 0.05, -H * 0.86, -L * 0.24, -H * 0.4);
  ctx.quadraticCurveTo(-L * 0.05, -H * 0.3, L * 0.12, -H * 0.42);
  ctx.fill();
  ctx.beginPath();                                     // pectoral fin
  ctx.moveTo(L * 0.16, H * 0.18);
  ctx.quadraticCurveTo(L * 0.02, H * 0.55, -L * 0.1, H * 0.34);
  ctx.quadraticCurveTo(L * 0.04, H * 0.12, L * 0.16, H * 0.18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = Math.max(1.4, size * 2);
  ctx.beginPath();                                     // gill curve
  ctx.arc(L * 0.2, 0, H * 0.34, -1.15, 1.15); ctx.stroke();
  if (sp.rarity === 'Legendary' || sp.rarity === 'Epic') {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(L * (0.02 - i * 0.16), 0, H * 0.36, -1.0, 1.0); ctx.stroke();
    }
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(L * 0.34, -H * 0.14, Math.max(2.6, size * 4.6), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#18202c';
  ctx.beginPath(); ctx.arc(L * 0.36, -H * 0.14, Math.max(1.5, size * 2.6), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawScenery(ctx, G, light) {
  const { W, horizon } = LAYOUT;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 6);
  sky.addColorStop(0, light.skyTop); sky.addColorStop(1, light.skyBot);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, horizon + 6);
  if (light.night > 0.25) {                            // early stars
    ctx.save(); ctx.globalAlpha = (light.night - 0.25) * 1.2;
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 70; i++) {
      const sx = (i * 173) % W, sy = (i * 97) % 300;
      ctx.fillRect(sx, sy, (i % 3) + 1, (i % 3) + 1);
    }
    ctx.restore();
  }
  // Sun (or moon) with a soft halo.
  const halo = ctx.createRadialGradient(light.sunX, light.sunY, 4, light.sunX, light.sunY, light.sunR * 4.2);
  halo.addColorStop(0, light.sun); halo.addColorStop(0.25, 'rgba(255,214,150,0.35)'); halo.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(light.sunX, light.sunY, light.sunR * 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = light.sun;
  ctx.beginPath(); ctx.arc(light.sunX, light.sunY, light.sunR, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds, grey-bellied when it rains.
  ctx.save();
  for (const c of G.clouds) {
    const cx = ((c.x + G.t * c.speed) % (W + 360)) - 180;
    ctx.fillStyle = G.weather.id === 'rain' ? 'rgba(90,100,120,0.85)' : 'rgba(255,255,255,0.82)';
    for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [8, -14, 24]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx * c.s, c.y + dy * c.s, r * c.s * 1.5, r * c.s * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  // Far hills and the pine shore.
  ctx.fillStyle = light.hill;
  ctx.beginPath(); ctx.moveTo(0, horizon);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, horizon - 66 - Math.sin(x * 0.006 + 1.4) * 42 - Math.sin(x * 0.017) * 14);
  ctx.lineTo(W, horizon); ctx.closePath(); ctx.fill();
  ctx.fillStyle = light.tree;
  ctx.beginPath(); ctx.moveTo(0, horizon + 2);
  for (let x = 0; x <= W; x += 26) ctx.lineTo(x, horizon - 16 - Math.abs(Math.sin(x * 0.11)) * 30);
  ctx.lineTo(W, horizon + 2); ctx.closePath(); ctx.fill();
  // The lake itself.
  const water = ctx.createLinearGradient(0, horizon, 0, LAYOUT.H);
  water.addColorStop(0, light.waterTop); water.addColorStop(1, light.waterBot);
  ctx.fillStyle = water; ctx.fillRect(0, horizon, W, LAYOUT.H - horizon);
  // Sun glitter path on the water.
  ctx.save();
  ctx.globalAlpha = 0.5 - light.night * 0.25;
  ctx.fillStyle = light.sun;
  for (let i = 0; i < 46; i++) {
    const yy = horizon + 10 + i * 7.2;
    const spread = 26 + i * 4.6;
    const xx = light.sunX + Math.sin(G.t * 2.1 + i * 1.7) * spread * 0.5 + ((i * 53) % 41) - 20;
    ctx.globalAlpha = (0.34 - i * 0.005) * (1 - light.night * 0.6);
    rr(ctx, xx - spread * 0.32, yy, spread * 0.64, 3, 2); ctx.fill();
  }
  ctx.restore();
  // Gentle wavelets.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const yy = horizon + 26 + ((i * 61) % 290);
    const xx = ((i * 197 + G.t * (14 + (i % 5) * 5)) % (W + 120)) - 60;
    const len = 26 + (i % 4) * 14;
    ctx.globalAlpha = 0.1 + (i % 5) * 0.045;
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.quadraticCurveTo(xx + len / 2, yy - 3.5, xx + len, yy); ctx.stroke();
  }
  ctx.restore();
  // Lily pads with one brave flower.
  for (const [lx, ly, lr] of [[520, 640, 30], [585, 664, 22], [1090, 668, 34], [1150, 638, 24], [430, 676, 20]]) {
    ctx.fillStyle = 'rgba(46,110,66,0.9)';
    ctx.beginPath(); ctx.ellipse(lx, ly + Math.sin(G.t * 1.3 + lx) * 2, lr, lr * 0.34, 0, 0.35, Math.PI * 2 - 0.35); ctx.lineTo(lx, ly); ctx.fill();
  }
  ctx.fillStyle = '#f7a8c4';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.ellipse(1090 + Math.cos(a) * 7, 660 + Math.sin(a) * 3.4, 7, 4, a, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffd54f';
  ctx.beginPath(); ctx.arc(1090, 660, 4, 0, Math.PI * 2); ctx.fill();
}

function drawDockAndAngler(ctx, G, light) {
  const { dockY, anglerX, handX, handY } = LAYOUT;
  // Reeds at the dock's foot.
  ctx.save();
  ctx.strokeStyle = 'rgba(52,105,70,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const rx = 356 + i * 13, sway = Math.sin(G.t * 1.4 + i) * (G.weather.id === 'windy' ? 9 : 4);
    ctx.beginPath(); ctx.moveTo(rx, dockY + 96);
    ctx.quadraticCurveTo(rx + sway * 0.4, dockY + 30, rx + sway, dockY - 26 - (i % 3) * 14); ctx.stroke();
    ctx.fillStyle = '#7a5a35';
    ctx.beginPath(); ctx.ellipse(rx + sway, dockY - 32 - (i % 3) * 14, 4.5, 11, sway * 0.02, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Dock: piles, planks, a lantern, a bucket, the tackle box.
  ctx.fillStyle = '#5d4630';
  for (const px of [36, 150, 264, 356]) ctx.fillRect(px, dockY + 8, 15, 120);
  ctx.fillStyle = '#8a6a48';
  rr(ctx, -6, dockY - 8, 408, 20, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(70,48,28,0.8)'; ctx.lineWidth = 2;
  for (let x = 22; x < 400; x += 34) { ctx.beginPath(); ctx.moveTo(x, dockY - 8); ctx.lineTo(x, dockY + 12); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(-6, dockY - 8, 408, 4);
  // Lantern post — glows harder as night comes.
  ctx.fillStyle = '#4c3826'; ctx.fillRect(52, dockY - 104, 8, 98);
  const glow = 0.25 + light.night * 0.75;
  const lg = ctx.createRadialGradient(56, dockY - 116, 2, 56, dockY - 116, 74);
  lg.addColorStop(0, `rgba(255,205,110,${0.75 * glow})`); lg.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(56, dockY - 116, 74, 0, Math.PI * 2); ctx.fill();
  rr(ctx, 44, dockY - 130, 24, 30, 5); ctx.fillStyle = '#3a2c1e'; ctx.fill();
  rr(ctx, 48, dockY - 126, 16, 22, 3); ctx.fillStyle = '#ffca7a'; ctx.fill();
  // Bucket and tackle box.
  ctx.fillStyle = '#7d8a99';
  ctx.beginPath(); ctx.moveTo(196, dockY - 34); ctx.lineTo(232, dockY - 34); ctx.lineTo(227, dockY - 8); ctx.lineTo(201, dockY - 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5a6572'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(214, dockY - 36, 17, Math.PI, 0); ctx.stroke();
  if (G.catchCount > 0) drawFish(ctx, 214, dockY - 38, 0.42, SPECIES[0], 1, G.t * 9);
  rr(ctx, 118, dockY - 32, 54, 24, 4); ctx.fillStyle = '#b0503c'; ctx.fill();
  rr(ctx, 118, dockY - 32, 54, 8, 4); ctx.fillStyle = '#8c3d2d'; ctx.fill();
  ctx.strokeStyle = '#5d2a1f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(145, dockY - 34, 12, Math.PI, 0); ctx.stroke();

  // The angler: boots, coat, scarf, wide hat, both hands on the rod.
  const bob = Math.sin(G.t * 2) * 1.6;
  const ax = anglerX, feet = dockY - 8;
  ctx.save();
  ctx.translate(0, bob);
  ctx.fillStyle = '#3c4a63';                            // legs + boots
  ctx.fillRect(ax - 15, feet - 46, 12, 40); ctx.fillRect(ax + 4, feet - 46, 12, 40);
  ctx.fillStyle = '#2c2118';
  rr(ctx, ax - 19, feet - 9, 20, 9, 3); ctx.fill(); rr(ctx, ax + 2, feet - 9, 20, 9, 3); ctx.fill();
  ctx.fillStyle = '#2e7d6b';                            // coat
  rr(ctx, ax - 21, feet - 104, 44, 62, 13); ctx.fill();
  ctx.fillStyle = '#256857'; rr(ctx, ax - 21, feet - 58, 44, 10, 4); ctx.fill();
  ctx.fillStyle = '#f2c49b';                            // head
  ctx.beginPath(); ctx.arc(ax + 2, feet - 122, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#18202c';                            // eye + smile
  ctx.beginPath(); ctx.arc(ax + 10, feet - 124, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ax + 9, feet - 116, 6, 0.25, 1.5); ctx.stroke();
  ctx.fillStyle = '#e8b93b';                            // festival hat
  ctx.beginPath(); ctx.ellipse(ax + 2, feet - 136, 30, 7, -0.06, 0, Math.PI * 2); ctx.fill();
  rr(ctx, ax - 15, feet - 158, 34, 24, 9); ctx.fill();
  ctx.fillStyle = '#b0503c'; rr(ctx, ax - 15, feet - 140, 34, 7, 3); ctx.fill();
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 8; ctx.lineCap = 'round';   // scarf tail
  ctx.beginPath(); ctx.moveTo(ax - 12, feet - 104);
  ctx.quadraticCurveTo(ax - 30, feet - 92 + Math.sin(G.t * 3) * 4, ax - 38, feet - 74 + Math.sin(G.t * 3 + 1) * 6); ctx.stroke();
  // Arms reaching to the rod grip.
  ctx.strokeStyle = '#2e7d6b'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(ax + 14, feet - 92); ctx.lineTo(handX - 6, handY + 4); ctx.stroke();
  ctx.strokeStyle = '#f2c49b'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(handX - 14, handY + 7); ctx.lineTo(handX + 2, handY + 1); ctx.stroke();
  ctx.restore();

  // Rod: a tapered curve from grip to tip, bending with tension.
  const tip = rodTip(G);
  const bend = G.mode === 'fight' && G.fight ? G.fight.tension / 100 : G.mode === 'charging' ? G.power / 220 : 0.08;
  const midX = (handX - 26 + tip.x) / 2, midY = (handY + 12 + tip.y) / 2 - bend * 26;
  ctx.save();
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(handX - 30, handY + 14); ctx.quadraticCurveTo(midX, midY, tip.x, tip.y); ctx.stroke();
  ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(handX - 30, handY + 12); ctx.quadraticCurveTo(midX, midY - 2, tip.x, tip.y); ctx.stroke();
  ctx.fillStyle = '#c9a227';                            // reel
  ctx.beginPath(); ctx.arc(handX - 4, handY + 16, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6d14';
  ctx.beginPath(); ctx.arc(handX - 4, handY + 16, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return tip;
}

function drawLineAndBobber(ctx, G, tip) {
  const b = G.bobber;
  if (!b.active) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(240,248,255,0.85)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  const sag = G.mode === 'waiting' ? 46 : G.mode === 'fight' ? 8 : 18;
  ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.max(tip.y, b.y) + sag, b.x, b.y);
  ctx.stroke();
  if (G.mode !== 'fight') {
    // Red-and-white bobber, dipping when something nibbles.
    const dip = G.mode === 'waiting' && G.biteState === 'nibble' ? 5 + Math.sin(G.t * 26) * 3 : Math.sin(G.t * 2.4 + b.x) * 2;
    ctx.translate(b.x, b.y + dip);
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(0, 0, 10, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = 'rgba(24,32,44,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, -22); ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath(); ctx.arc(0, -24, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (G.mode === 'waiting' && G.biteState === 'bite') {
    const bounce = Math.abs(Math.sin(G.t * 9)) * 12;
    text(ctx, '!', b.x, b.y - 74 - bounce, { size: 58, colour: '#ff3b30', align: 'center' });
    ctx.save();
    ctx.strokeStyle = 'rgba(255,59,48,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(b.x, b.y + 4, 34 + Math.sin(G.t * 9) * 7, 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

function drawHud(ctx, G) {
  panel(ctx, 14, 12, 1252, 58, 'rgba(13,19,34,0.82)');
  text(ctx, 'DAWNLIGHT ANGLER', 34, 33, { size: 22, colour: '#ffd98a' });
  text(ctx, `Festival day ${G.day}`, 34, 56, { size: 15, colour: '#9db8cc', weight: 600 });
  // Clock + phase + weather.
  text(ctx, fmtClock(G.clock), 330, 41, { size: 30, colour: '#fff', align: 'center' });
  text(ctx, `${G.phase.name} · ${G.weather.name}`, 470, 41, { size: 19, colour: '#bcd6ea' });
  // Festival goal progress.
  const gx = 640, gw = 250;
  text(ctx, 'Festival goal', gx, 28, { size: 15, colour: '#bcd6ea' });
  rr(ctx, gx, 40, gw, 16, 8); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  const frac = clamp(G.coinsToday / FESTIVAL_GOAL, 0, 1);
  if (frac > 0) { rr(ctx, gx, 40, gw * frac, 16, 8); ctx.fillStyle = frac >= 1 ? '#7fd08a' : '#ffd54f'; ctx.fill(); }
  text(ctx, `${G.coinsToday} / ${FESTIVAL_GOAL}`, gx + gw / 2, 48, { size: 15, colour: '#eaf6ff', align: 'center' });
  // Coins and catch count — the score, always on screen.
  coinIcon(ctx, 936, 41, 13);
  text(ctx, `${G.coins}`, 958, 41, { size: 27, colour: '#ffd54f' });
  drawFish(ctx, 1052, 41, 0.5, SPECIES[3], 1, G.t * 6);
  text(ctx, `× ${G.catchCount}`, 1092, 41, { size: 24, colour: '#fff' });
  text(ctx, G.muted ? 'M: sound off' : 'M: sound on', 1246, 41, { size: 16, colour: '#8fb3cc', align: 'right', weight: 600 });
  // Bottom hint bar.
  panel(ctx, 14, 672, 1252, 36, 'rgba(13,19,34,0.72)');
  const hints = {
    idle: 'Aim with mouse · HOLD to charge the cast, release in the white band',
    charging: 'Release in the white band for a perfect cast!',
    flying: 'Away it goes…',
    waiting: G.biteState === 'bite' ? 'NOW! Click or press Space to strike!' : 'Watch the bobber… strike only on the red !',
    fight: 'HOLD to reel · RELEASE to ease tension · avoid red and slack',
    caught: 'What a catch!',
  };
  text(ctx, hints[G.mode] || hints.idle, 640, 690, { size: 19, colour: '#e8f2fa', align: 'center', weight: 600 });
  text(ctx, 'B shop · J journal · P pause', 1246, 690, { size: 16, colour: '#8fb3cc', align: 'right', weight: 600 });
  // Bait readout, bottom-left above the hint bar.
  const bait = BAITS[G.baitIdx];
  panel(ctx, 14, 618, 300, 44, 'rgba(13,19,34,0.72)');
  text(ctx, `Bait [${G.baitIdx + 1}]: ${bait.name}`, 28, 640, { size: 18, colour: '#ffe9b8' });
  text(ctx, G.baitIdx === 0 ? '∞' : `× ${G.baitStock[G.baitIdx]}`, 300, 640, { size: 18, colour: '#fff', align: 'right' });
}

function drawMeters(ctx, G) {
  if (G.mode === 'charging') {
    const x = 440, y = 596, w = 400, h = 30;
    panel(ctx, x - 16, y - 40, w + 32, 92);
    text(ctx, 'CAST POWER', x + w / 2, y - 20, { size: 18, colour: '#ffd98a', align: 'center' });
    rr(ctx, x, y, w, h, 9); ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
    const [lo, hi] = G.perfectBand;
    rr(ctx, x + (lo / 100) * w, y, ((hi - lo) / 100) * w, h, 4); ctx.fillStyle = '#ffffff'; ctx.fill();
    text(ctx, 'PERFECT', x + ((lo + hi) / 200) * w, y + h / 2, { size: 13, colour: '#8a6408', align: 'center' });
    const fillW = (G.power / 100) * w;
    const inBand = G.power >= lo && G.power <= hi;
    if (fillW > 4) { rr(ctx, x, y, fillW, h, 9); ctx.fillStyle = inBand ? 'rgba(127,208,138,0.85)' : 'rgba(95,179,232,0.85)'; ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.fillRect(x + fillW - 2, y - 5, 4, h + 10);
  }
  if (G.mode === 'fight' && G.fight) {
    const f = G.fight;
    const x = 390, y = 578, w = 500;
    panel(ctx, x - 18, y - 52, w + 36, 122);
    text(ctx, `${f.species.name} on the line!`, x + w / 2, y - 32, { size: 21, colour: RARITY_COLOUR[f.species.rarity], align: 'center' });
    // Distance bar: fish silhouette swimming toward the dock marker.
    rr(ctx, x, y - 14, w, 14, 7); ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
    rr(ctx, x, y - 14, w * (1 - f.dist / 100), 14, 7); ctx.fillStyle = '#5fb3e8'; ctx.fill();
    drawFish(ctx, x + w * (f.dist / 100), y - 7, 0.42, f.species, -1, G.t * 14);
    text(ctx, 'DOCK', x + 2, y - 7, { size: 12, colour: '#dff2ff' });
    // Tension meter with danger zones at both ends.
    const ty = y + 16, th = 26;
    rr(ctx, x, ty, w, th, 8); ctx.fillStyle = '#3f9e57'; ctx.fill();
    rr(ctx, x, ty, w * 0.1, th, 8); ctx.fillStyle = '#e8b93b'; ctx.fill();            // slack zone
    rr(ctx, x + w * 0.82, ty, w * 0.18, th, 8); ctx.fillStyle = '#e4572e'; ctx.fill(); // red zone
    const tx = x + (f.tension / 100) * w;
    ctx.fillStyle = '#fff'; ctx.fillRect(tx - 3, ty - 6, 6, th + 12);
    ctx.strokeStyle = '#14202e'; ctx.lineWidth = 1.6; ctx.strokeRect(tx - 3, ty - 6, 6, th + 12);
    text(ctx, 'SLACK', x + w * 0.05, ty + th / 2, { size: 12, colour: '#5a4300', align: 'center' });
    text(ctx, 'LINE TENSION', x + w / 2, ty + th / 2, { size: 14, colour: '#fff', align: 'center' });
    text(ctx, 'SNAP!', x + w * 0.91, ty + th / 2, { size: 13, colour: '#fff', align: 'center' });
    if (f.breakTimer > 0.05) text(ctx, 'THE LINE IS ABOUT TO SNAP — RELEASE!', x + w / 2, ty + th + 18, { size: 18, colour: '#ff6b5e', align: 'center' });
    else if (f.slackTimer > 0.05) text(ctx, 'TOO SLACK — IT IS SHAKING FREE, HOLD!', x + w / 2, ty + th + 18, { size: 18, colour: '#ffd54f', align: 'center' });
    else if (f.surge > 0) text(ctx, 'It surges!', x + w / 2, ty + th + 18, { size: 17, colour: '#ffd98a', align: 'center' });
  }
}

function drawCatchCard(ctx, G) {
  if (!G.caughtCard) return;
  const c = G.caughtCard;
  const pop = clamp(c.t / 0.25, 0, 1);
  const w = 430 * (0.7 + 0.3 * pop), h = 190 * (0.7 + 0.3 * pop);
  const x = 640 - w / 2, y = 196 - h / 2;
  panel(ctx, x, y, w, h, 'rgba(16,26,44,0.94)');
  text(ctx, c.perfect ? 'PERFECT CAST CATCH!' : 'CAUGHT!', 640, y + 30, { size: 20, colour: '#ffd98a', align: 'center' });
  drawFish(ctx, 640, y + h * 0.52, c.species.size * 1.05, c.species, 1, G.t * 10);
  text(ctx, c.species.name, 640, y + h - 48, { size: 29, colour: RARITY_COLOUR[c.species.rarity], align: 'center' });
  coinIcon(ctx, 596, y + h - 18, 11);
  text(ctx, `+${c.price} coins · ${c.species.rarity}`, 614, y + h - 18, { size: 19, colour: '#ffd54f' });
}

function drawLog(ctx, G, x, y, w, rows) {
  text(ctx, 'Catch log', x, y, { size: 19, colour: '#ffd98a' });
  if (G.log.length === 0) {
    text(ctx, 'Nothing yet — the lake is waiting.', x, y + 30, { size: 16, colour: '#9db8cc', weight: 600 });
    return;
  }
  G.log.slice(0, rows).forEach((entry, i) => {
    const yy = y + 32 + i * 34;
    drawFish(ctx, x + 30, yy, 0.46, entry.species, 1, i * 2);
    text(ctx, entry.species.name, x + 70, yy, { size: 16, colour: RARITY_COLOUR[entry.species.rarity] });
    coinIcon(ctx, x + w - 58, yy, 9);
    text(ctx, `${entry.price}`, x + w - 42, yy, { size: 17, colour: '#ffd54f' });
  });
}

// Shop rows are laid out here and hit-tested in main.js from the same numbers.
export const SHOP_LAYOUT = { x: 150, y: 96, w: 980, h: 548, rowX: 178, rowW: 596, rowH: 52, firstRowY: 176, rowGap: 58 };
export function shopRows(G) {
  const rows = [];
  BAITS.forEach((bait, i) => {
    if (i === 0) return;
    rows.push({ kind: 'bait', index: i, label: `${bait.name} ×5`, price: bait.price,
      detail: `${bait.blurb}  (have ${G.baitStock[i]})` });
  });
  UPGRADES.forEach((up, i) => {
    const tier = G.upgrades[i];
    rows.push({ kind: 'upgrade', index: i,
      label: tier >= 2 ? `${up.name}: ${up.tiers[2]} — best` : `${up.name}: ${up.tiers[tier]} → ${up.tiers[tier + 1]}`,
      price: tier >= 2 ? null : up.prices[tier + 1], detail: up.blurb });
  });
  return rows;
}

function drawShop(ctx, G) {
  const S = SHOP_LAYOUT;
  ctx.fillStyle = 'rgba(8,12,22,0.55)'; ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  panel(ctx, S.x, S.y, S.w, S.h, 'rgba(15,22,40,0.96)');
  text(ctx, 'Tackle Shop', S.x + 28, S.y + 40, { size: 34, colour: '#ffd98a' });
  coinIcon(ctx, S.x + S.w - 150, S.y + 40, 13);
  text(ctx, `${G.coins} coins`, S.x + S.w - 128, S.y + 40, { size: 24, colour: '#ffd54f' });
  text(ctx, 'Click a row to buy · keys 1–4 switch bait · B or Esc to close', S.x + 28, S.y + 74, { size: 17, colour: '#9db8cc', weight: 600 });
  shopRows(G).forEach((row, i) => {
    const y = S.firstRowY + i * S.rowGap;
    const afford = row.price !== null && G.coins >= row.price;
    rr(ctx, S.rowX, y, S.rowW, S.rowH, 10);
    ctx.fillStyle = afford ? 'rgba(255,217,138,0.13)' : 'rgba(255,255,255,0.05)'; ctx.fill();
    ctx.strokeStyle = afford ? 'rgba(255,217,138,0.6)' : 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, row.label, S.rowX + 16, y + 19, { size: 20, colour: afford ? '#fff' : '#93a7ba' });
    text(ctx, row.detail, S.rowX + 16, y + 40, { size: 15, colour: '#9db8cc', weight: 600 });
    if (row.price !== null) {
      coinIcon(ctx, S.rowX + S.rowW - 74, y + S.rowH / 2, 11);
      text(ctx, `${row.price}`, S.rowX + S.rowW - 56, y + S.rowH / 2, { size: 21, colour: afford ? '#ffd54f' : '#7d8a99' });
    } else text(ctx, 'MAX', S.rowX + S.rowW - 18, y + S.rowH / 2, { size: 18, colour: '#7fd08a', align: 'right' });
  });
  // Right column: what the day has brought in so far.
  const lx = S.x + 656;
  ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(lx - 24, S.y + 96); ctx.lineTo(lx - 24, S.y + S.h - 28); ctx.stroke();
  drawLog(ctx, G, lx, S.y + 122, 296, 9);
  text(ctx, `Caught today: ${G.catchCount} fish · ${G.coinsToday} coins`, lx, S.y + S.h - 34, { size: 17, colour: '#ffe9b8' });
}

function drawJournal(ctx, G) {
  ctx.fillStyle = 'rgba(8,12,22,0.55)'; ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  panel(ctx, 110, 92, 1060, 556, 'rgba(15,22,40,0.96)');
  const found = SPECIES.filter((s) => G.journal[s.id] > 0).length;
  text(ctx, 'Angler’s Journal', 142, 134, { size: 34, colour: '#ffd98a' });
  text(ctx, `${found} of ${SPECIES.length} species · J or Esc to close`, 1138, 134, { size: 19, colour: '#9db8cc', align: 'right', weight: 600 });
  SPECIES.forEach((sp, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 142 + col * 262, y = 168 + row * 116;
    const seen = G.journal[sp.id] > 0;
    rr(ctx, x, y, 244, 102, 10);
    ctx.fillStyle = seen ? 'rgba(255,217,138,0.1)' : 'rgba(255,255,255,0.04)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.4; ctx.stroke();
    if (seen) drawFish(ctx, x + 62, y + 40, 0.72, sp, 1, i * 1.7);
    else drawFish(ctx, x + 62, y + 40, 0.72, { ...sp, body: '#2c3648', fin: '#232c3d', belly: '#2c3648' }, 1, 0, 0.9);
    text(ctx, seen ? sp.name : '???', x + 16, y + 78, { size: 18, colour: seen ? RARITY_COLOUR[sp.rarity] : '#5f7186' });
    text(ctx, seen ? `${sp.rarity} · ×${G.journal[sp.id]} · ${sp.price}c` : `${sp.rarity} · ${ZONE_NAMES[sp.zone]}`,
      x + 228, y + 78, { size: 14, colour: '#9db8cc', align: 'right', weight: 600 });
  });
}

function drawTitle(ctx, G) {
  ctx.fillStyle = 'rgba(8,12,22,0.42)'; ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  panel(ctx, 290, 128, 700, 452, 'rgba(15,22,40,0.93)');
  text(ctx, 'Dawnlight Angler', 640, 192, { size: 54, colour: '#ffd98a', align: 'center' });
  text(ctx, 'One lake. One festival day. 400 coins of fish before the lanterns light.', 640, 234,
    { size: 20, colour: '#cfe4f2', align: 'center', weight: 600 });
  drawFish(ctx, 520, 300, 1.15, SPECIES[8], 1, G.t * 7);
  drawFish(ctx, 730, 308, 0.95, SPECIES[13], -1, G.t * 7 + 2);
  const lines = [
    'Aim with the mouse — shallows, middle water, or the deep drop-off.',
    'HOLD mouse / Space to charge, release in the white band: perfect cast.',
    'Wait for the red ! then strike fast. Too early scares the fish.',
    'Hold to reel, release to ease tension. Red snaps, slack shakes free.',
    'B tackle shop · J journal · P pause · M mute · 1–4 switch bait',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 372 + i * 34, { size: 20, colour: '#e8f2fa', align: 'center', weight: 600 }));
  const pulse = 0.75 + Math.sin(G.t * 4) * 0.25;
  text(ctx, 'Click or press Space to cast your first line', 640, 552, { size: 23, colour: '#7fd08a', align: 'center', alpha: pulse });
}

function drawDayEnd(ctx, G) {
  ctx.fillStyle = 'rgba(8,12,22,0.6)'; ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  panel(ctx, 330, 150, 620, 420, 'rgba(15,22,40,0.95)');
  text(ctx, G.won ? 'Festival Champion!' : 'The Lanterns Light', 640, 214,
    { size: 44, colour: G.won ? '#ffd54f' : '#cfe4f2', align: 'center' });
  text(ctx, G.won
    ? `You landed ${G.coinsToday} coins of fish — the festival table groans happily.`
    : `You landed ${G.coinsToday} of ${FESTIVAL_GOAL} coins. The lake keeps its secrets… today.`,
    640, 262, { size: 20, colour: '#e8f2fa', align: 'center', weight: 600 });
  text(ctx, `${G.catchCount} fish caught · ${G.coins} coins in your purse`, 640, 306,
    { size: 21, colour: '#ffe9b8', align: 'center' });
  if (G.log[0]) {
    text(ctx, 'Finest catch of the day', 640, 356, { size: 17, colour: '#9db8cc', align: 'center', weight: 600 });
    drawFish(ctx, 640, 404, 1.0, G.bestCatch.species, 1, G.t * 8);
    text(ctx, `${G.bestCatch.species.name} — ${G.bestCatch.price} coins`, 640, 452,
      { size: 22, colour: RARITY_COLOUR[G.bestCatch.species.rarity], align: 'center' });
  }
  text(ctx, 'Press Enter for a new day (gear and journal carry over)', 640, 522,
    { size: 21, colour: '#7fd08a', align: 'center' });
}

export function draw(ctx, G) {
  const light = lightAt(G.clock);
  drawScenery(ctx, G, light);
  // Shadowy fish cruising under the surface — the lake is alive before you cast.
  for (const f of G.ambient) {
    const sp = SPECIES[f.species];
    drawFish(ctx, f.x, f.y + Math.sin(G.t * 2 + f.phase) * 3, sp.size * 0.85, sp, f.dir, G.t * 7 + f.phase, 0.4);
  }
  // Aim marker: where your eye is on the water, labelled by depth zone.
  if (G.mode === 'idle' && G.overlay === 'none') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(G.aimX, G.aimY, 30 + Math.sin(G.t * 4) * 4, 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(G.aimX - 42, G.aimY); ctx.lineTo(G.aimX - 18, G.aimY);
    ctx.moveTo(G.aimX + 18, G.aimY); ctx.lineTo(G.aimX + 42, G.aimY); ctx.stroke();
    ctx.restore();
    text(ctx, ZONE_NAMES[G.aimZone], G.aimX, G.aimY - 30, { size: 17, colour: '#fff', align: 'center' });
  }
  // Ripples and splash droplets.
  ctx.save();
  for (const r of G.ripples) {
    ctx.globalAlpha = clamp(1 - r.age / r.life, 0, 1) * 0.75;
    ctx.strokeStyle = '#eaf6ff'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, 8 + r.age * 62, 3 + r.age * 17, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(234,246,255,0.95)';
  for (const d of G.droplets) {
    ctx.globalAlpha = clamp(1 - d.age / d.life, 0, 1);
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  const tip = drawDockAndAngler(ctx, G, light);
  drawLineAndBobber(ctx, G, tip);
  // The fighting fish, breaking the surface as it nears the dock.
  if (G.mode === 'fight' && G.fight) {
    const f = G.fight;
    const leap = f.leap > 0 ? Math.sin((1 - f.leap / 0.55) * Math.PI) * 46 : 0;
    drawFish(ctx, f.x, f.y - leap, f.species.size, f.species, f.dir, G.t * 16);
    if (f.surge > 0) text(ctx, 'SURGE!', f.x, f.y - 64 - leap, { size: 20, colour: '#ffd54f', align: 'center' });
  }
  if (G.mode === 'caught' && G.caughtFish) {
    // The prize arcs out of the water toward the dock bucket.
    const c = G.caughtFish;
    drawFish(ctx, c.x, c.y, c.species.size, c.species, -1, G.t * 18);
  }
  // Weather on top of the world.
  if (G.weather.id === 'rain') {
    ctx.save();
    ctx.strokeStyle = 'rgba(190,220,245,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 130; i++) {
      const rx = ((i * 167 + G.t * 260) % (LAYOUT.W + 80)) - 40;
      const ry = ((i * 113 + G.t * 620) % LAYOUT.H);
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 22); ctx.stroke();
    }
    ctx.restore();
  } else if (G.weather.id === 'windy') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const wx = ((i * 311 + G.t * 330) % (LAYOUT.W + 240)) - 120;
      const wy = 120 + i * 44 + Math.sin(G.t * 3 + i) * 8;
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 46, wy - 9, wx + 96, wy); ctx.stroke();
    }
    ctx.restore();
  }
  drawHud(ctx, G);
  drawMeters(ctx, G);
  drawCatchCard(ctx, G);
  if (G.toast && G.toast.t > 0) {
    const a = clamp(G.toast.t / 0.4, 0, 1);
    panel(ctx, 640 - 300, 96, 600, 46, `rgba(13,19,34,${0.88 * a})`);
    text(ctx, G.toast.msg, 640, 119, { size: 20, colour: '#ffe9b8', align: 'center', alpha: a });
  }
  if (G.overlay === 'title') drawTitle(ctx, G);
  else if (G.overlay === 'shop') drawShop(ctx, G);
  else if (G.overlay === 'journal') drawJournal(ctx, G);
  else if (G.overlay === 'dayend') drawDayEnd(ctx, G);
  else if (G.overlay === 'pause') {
    ctx.fillStyle = 'rgba(8,12,22,0.55)'; ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
    panel(ctx, 440, 262, 400, 196, 'rgba(15,22,40,0.95)');
    text(ctx, 'Paused', 640, 322, { size: 40, colour: '#ffd98a', align: 'center' });
    text(ctx, 'The lake waits. Press P to keep fishing.', 640, 378, { size: 19, colour: '#e8f2fa', align: 'center', weight: 600 });
    text(ctx, `Day ${G.day} · ${fmtClock(G.clock)} · ${G.catchCount} fish · ${G.coins} coins`, 640, 418,
      { size: 18, colour: '#9db8cc', align: 'center', weight: 600 });
  }
}
