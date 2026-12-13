// Dawnlight Angler — the simulation. One lake, one festival day (06:00–20:00), a
// 400-coin goal, fourteen species, weather that will not sit still, and a tackle shop
// that happily takes your winnings. Aim, charge the cast, wait for the red !, then
// hold-and-release your way through the fight without snapping the line or letting
// it go slack. All state lives in G; render.js paints it, audio.js sings it.

import { SPECIES, BAITS, UPGRADES, WEATHERS, DAY_START, DAY_END, FESTIVAL_GOAL,
         CLOCK_RATE, phaseAt, zoneOfX, fmtClock, ZONE_NAMES } from './data.js';
import { draw, rodTip, LAYOUT, SHOP_LAYOUT, shopRows } from './render.js';
import { sound } from './audio.js';

const canvas = document.getElementById('lake');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

// A tiny seeded RNG so screenshot poses (?shot=…&seed=…) are reproducible; ordinary
// play seeds from the clock and never repeats a day.
let rngState = (Number(params.get('seed')) || (Date.now() % 2147483647)) >>> 0 || 1;
const rand = () => {
  rngState ^= rngState << 13; rngState ^= rngState >>> 17; rngState ^= rngState << 5;
  return ((rngState >>> 0) % 100000) / 100000;
};
const randRange = (a, b) => a + rand() * (b - a);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FAST_BITE = params.has('fast');   // test hook: bites arrive almost at once

const G = {
  t: 0, day: 1, clock: DAY_START + 25, phase: phaseAt(DAY_START + 25),
  weather: WEATHERS[0], weatherTimer: 85,
  mode: 'idle', overlay: 'title', frozen: false,
  aimX: 820, aimY: 560, aimZone: 1,
  power: 0, powerDir: 1, perfectBand: [66, 82], perfectCast: false,
  bobber: { active: false, x: 0, y: 0 },
  flight: null, biteState: 'none', biteTimer: 0, nibbleTimer: 0, hooked: null,
  fight: null, caughtFish: null, caughtCard: null, caughtTimer: 0,
  coins: 40, coinsToday: 0, catchCount: 0, won: false, goalCelebrated: false,
  baitIdx: 0, baitStock: [Infinity, 0, 0, 0], upgrades: [0, 0, 0],
  journal: Object.fromEntries(SPECIES.map((s) => [s.id, 0])),
  log: [], bestCatch: null, toast: null, muted: false,
  ripples: [], droplets: [],
  clouds: Array.from({ length: 6 }, (_, i) => ({
    x: randRange(0, 1280), y: 52 + i * 34 + randRange(-12, 12),
    s: randRange(0.8, 1.5), speed: randRange(4, 11),
  })),
  ambient: Array.from({ length: 7 }, () => ({
    x: randRange(430, 1220), y: randRange(470, 660),
    dir: rand() < 0.5 ? -1 : 1, speed: randRange(14, 34),
    species: Math.floor(rand() * 8), phase: randRange(0, 6.28),
  })),
};

function toast(msg, seconds = 2.6) { G.toast = { msg, t: seconds }; }
function ripple(x, y, life = 1.1) { G.ripples.push({ x, y, age: 0, life }); }
function splash(x, y, count = 16, power = 1) {
  for (let i = 0; i < count; i++)
    G.droplets.push({
      x, y, r: randRange(1.6, 3.6),
      vx: randRange(-70, 70) * power, vy: randRange(-190, -60) * power,
      age: 0, life: randRange(0.4, 0.8),
    });
  ripple(x, y, 1.3);
}
function rodBand() {
  return [[66, 82], [62, 85], [57, 88]][G.upgrades[0]];
}

// ---- input -----------------------------------------------------------------
let holding = false;
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * LAYOUT.W,
    y: (event.clientY - rect.top) / rect.height * LAYOUT.H,
  };
}
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPos(e);
  G.aimX = clamp(p.x, 450, 1210);
  G.aimY = clamp(p.y, 468, 664);
  G.aimZone = zoneOfX(G.aimX);
});
canvas.addEventListener('pointerdown', (e) => {
  sound.wake();
  const p = canvasPos(e);
  if (G.overlay === 'shop') { shopClick(p); return; }
  pressDown();
});
window.addEventListener('pointerup', () => pressUp());
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  sound.wake();
  const key = e.key.toLowerCase();
  if (key === ' ' || key === 'spacebar') { e.preventDefault(); pressDown(); }
  else if (key === 'b') toggleOverlay('shop');
  else if (key === 'j') toggleOverlay('journal');
  else if (key === 'p') toggleOverlay('pause');
  else if (key === 'm') { G.muted = sound.toggleMute(); toast(G.muted ? 'Sound off' : 'Sound on', 1.4); }
  else if (key === 'escape') { if (G.overlay !== 'title' && G.overlay !== 'dayend') G.overlay = 'none'; }
  else if (key >= '1' && key <= '4') selectBait(Number(key) - 1);
  else if (key === 'enter' && G.overlay === 'dayend') newDay();
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') { e.preventDefault(); pressUp(); }
});

function toggleOverlay(name) {
  if (G.overlay === 'title' || G.overlay === 'dayend') return;
  G.overlay = G.overlay === name ? 'none' : name;
  if (G.overlay !== 'none') holding = false;
}
function selectBait(i) {
  if (i > 0 && G.baitStock[i] <= 0) { toast(`No ${BAITS[i].name} left — visit the tackle shop (B)`); sound.denied(); return; }
  G.baitIdx = i;
  toast(`Bait: ${BAITS[i].name}${i === 0 ? '' : ` ×${G.baitStock[i]}`}`, 1.6);
}

function pressDown() {
  if (G.overlay === 'title') { G.overlay = 'none'; toast('Dawn on the lake. Aim, then hold to charge your cast.'); return; }
  if (G.overlay !== 'none') return;
  holding = true;
  if (G.mode === 'idle') {
    if (G.baitIdx > 0 && G.baitStock[G.baitIdx] <= 0) { G.baitIdx = 0; toast('Out of that bait — bread crumb it is.'); }
    G.mode = 'charging'; G.power = 0; G.powerDir = 1; G.perfectBand = rodBand();
  } else if (G.mode === 'waiting') {
    strike();
  }
}
function pressUp() {
  if (!holding) return;
  holding = false;
  if (G.mode === 'charging' && G.overlay === 'none') releaseCast();
}

function releaseCast() {
  const [lo, hi] = G.perfectBand;
  G.perfectCast = G.power >= lo && G.power <= hi;
  if (G.baitIdx > 0) G.baitStock[G.baitIdx]--;
  const reach = 640 + G.upgrades[0] * 45;
  const landX = clamp(468 + (G.power / 100) * reach, 470, 1195);
  const landY = clamp(G.aimY + randRange(-14, 14), 466, 668);
  const tip = rodTip(G);
  G.flight = { t: 0, dur: 0.78, x0: tip.x, y0: tip.y, x1: landX, y1: landY };
  G.bobber.active = true; G.bobber.x = tip.x; G.bobber.y = tip.y;
  G.mode = 'flying';
  sound.cast();
  if (G.perfectCast) toast('Perfect cast! The rare ones take notice…', 2);
}

function strike() {
  if (G.biteState === 'bite' && G.hooked) {
    const sp = G.hooked;
    G.mode = 'fight'; G.biteState = 'none';
    const dist = clamp((G.bobber.x - 370) / 8.2, 42, 100);
    G.fight = {
      species: sp, dist, startDist: dist, tension: 40,
      x: G.bobber.x, y: G.bobber.y + 16, baseY: clamp(G.bobber.y + 16, 480, 664),
      dir: -1, surge: 0, surgeTimer: randRange(1.4, 2.6),
      breakTimer: 0, slackTimer: 0, leap: 0, leapTimer: randRange(1.5, 3), clickTimer: 0,
    };
    sound.strike(); splash(G.bobber.x, G.bobber.y, 20, 1.1);
    toast(`${sp.name} on the line! Hold to reel, release to ease off.`, 2.4);
  } else {
    // Struck at shadows: whatever was nosing the bait is gone.
    G.mode = 'idle'; G.bobber.active = false; G.biteState = 'none'; G.hooked = null;
    sound.splash(); toast('Too soon — you scared it off. Wait for the red !', 2.4);
  }
}

// ---- the lake's decisions ----------------------------------------------------
function chooseSpecies() {
  const zone = zoneOfX(G.bobber.x);
  const bait = BAITS[G.baitIdx];
  const rareBoost = bait.rare * G.weather.rare * G.phase.rare * (G.perfectCast ? 2.3 : 1);
  let total = 0;
  const weights = SPECIES.map((sp) => {
    const zoneFit = sp.zone === zone ? 6 : Math.abs(sp.zone - zone) === 1 ? 1.1 : 0.22;
    let w = sp.weight * zoneFit;
    if (sp.rarity !== 'Common' && sp.rarity !== 'Uncommon') w *= rareBoost;
    else if (sp.rarity === 'Uncommon') w *= Math.sqrt(rareBoost);
    if (sp.rarity === 'Legendary') w *= (G.perfectCast ? 3 : 1) * (G.baitIdx >= 2 ? 2.2 : 1);
    total += w;
    return w;
  });
  let roll = rand() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}

function scheduleBite() {
  const bait = BAITS[G.baitIdx];
  const pace = bait.speed * G.phase.bite * G.weather.bite;
  G.biteTimer = (FAST_BITE ? randRange(0.25, 0.5) : randRange(2.6, 6.8)) / pace;
  G.nibbleTimer = G.biteTimer * randRange(0.35, 0.6);
  G.biteState = 'none';
}

function updateWaiting(dt) {
  if (G.biteState === 'bite') {
    G.biteTimer -= dt;
    if (G.biteTimer <= 0) {
      G.mode = 'idle'; G.bobber.active = false; G.biteState = 'none'; G.hooked = null;
      toast('It spat the hook and vanished. Strike faster on the !', 2.4);
    }
    return;
  }
  G.biteTimer -= dt;
  G.nibbleTimer -= dt;
  if (G.nibbleTimer <= 0 && G.biteTimer > 0.5) {
    G.biteState = 'nibble';
    G.nibbleTimer = randRange(0.7, 1.5);
    ripple(G.bobber.x, G.bobber.y, 0.8);
    sound.nibble();
    setTimeout(() => { if (G.biteState === 'nibble') G.biteState = 'none'; }, 420);
  }
  if (G.biteTimer <= 0) {
    G.hooked = chooseSpecies();
    G.biteState = 'bite';
    G.biteTimer = G.hooked.rarity === 'Legendary' || G.hooked.rarity === 'Epic' ? 0.95 : 0.85;
    splash(G.bobber.x, G.bobber.y, 12, 0.8);
    sound.bite();
  }
}

function endFight(message, soundFn) {
  G.mode = 'idle'; G.fight = null; G.bobber.active = false; G.hooked = null;
  if (message) toast(message, 2.8);
  if (soundFn) soundFn();
}

function updateFight(dt) {
  const f = G.fight, sp = f.species;
  // Behaviour: each temperament surges on its own rhythm.
  f.surgeTimer -= dt;
  if (f.surge > 0) f.surge -= dt;
  else if (f.surgeTimer <= 0) {
    const table = {
      calm:     { dur: 0.5, next: [3.2, 5.0], force: 0.55 },
      dasher:   { dur: 0.85, next: [2.0, 3.6], force: 1.15 },
      stubborn: { dur: 1.7, next: [3.4, 5.2], force: 0.95 },
      zigzag:   { dur: 0.45, next: [1.1, 2.0], force: 1.0 },
    }[sp.behaviour];
    f.surge = table.dur; f.surgeForce = table.force;
    f.surgeTimer = randRange(table.next[0], table.next[1]);
    if (sp.behaviour === 'zigzag') f.dir = f.dir === -1 ? 1 : -1;
    splash(f.x, f.y - 8, 10, 0.9);
  }
  const surging = f.surge > 0;
  if (holding) {
    const reelRate = (7.5 + G.upgrades[1] * 2.4 + (1 - sp.strength) * 3.5) * (surging ? 0.32 : 1);
    f.dist -= reelRate * dt;
    f.tension += (15 + sp.strength * 17 + (surging ? 27 * (f.surgeForce || 1) : 0)) * dt;
    f.clickTimer -= dt;
    if (f.clickTimer <= 0) { f.clickTimer = 0.09; sound.reelClick(); }
  } else {
    f.tension -= 32 * dt;
    f.dist += (surging ? 6.2 * (f.surgeForce || 1) : 1.7) * sp.strength * dt;
  }
  f.dist = clamp(f.dist, 0, 104);
  f.tension = clamp(f.tension, 0, 100);
  f.x = 384 + f.dist * 7.55;
  f.y = f.baseY + Math.sin(G.t * 5.2) * 7;
  G.bobber.x = f.x; G.bobber.y = f.y - 12;
  if (rand() < dt * 6) ripple(f.x, f.y - 6, 0.9);
  f.leapTimer -= dt;
  if (f.leap > 0) f.leap -= dt;
  else if (f.leapTimer <= 0 && f.dist < 58) {
    f.leap = 0.55; f.leapTimer = randRange(1.6, 3.2);
    splash(f.x, f.y - 4, 14, 1);
    sound.splash();
  }
  // The two ways to lose a fish.
  if (f.tension > 90) f.breakTimer += dt; else f.breakTimer = Math.max(0, f.breakTimer - dt * 2);
  if (f.tension < 10) f.slackTimer += dt; else f.slackTimer = Math.max(0, f.slackTimer - dt * 2);
  if (f.breakTimer > 0.9 + G.upgrades[2] * 0.55) {
    splash(f.x, f.y, 18, 1.1);
    endFight(`Snap! The ${sp.name} took your line with it. Release before the red pins.`, () => sound.snap());
    return;
  }
  if (f.slackTimer > 2.6) {
    splash(f.x, f.y, 14, 1);
    endFight(`Too slack — the ${sp.name} shook the hook free.`, () => sound.splash());
    return;
  }
  if (f.dist <= 2) landCatch();
}

function landCatch() {
  const sp = G.fight.species;
  const price = sp.price;
  G.mode = 'caught'; G.caughtTimer = 0;
  G.caughtFish = { species: sp, x: G.fight.x, y: G.fight.y, x0: G.fight.x, y0: G.fight.y };
  G.fight = null; G.bobber.active = false; G.hooked = null;
  G.coins += price; G.coinsToday += price; G.catchCount++;
  G.journal[sp.id]++;
  const entry = { species: sp, price, clock: fmtClock(G.clock) };
  G.log.unshift(entry);
  if (!G.bestCatch || price > G.bestCatch.price) G.bestCatch = entry;
  G.caughtCard = { species: sp, price, t: 0, perfect: G.perfectCast };
  sound.catchJingle(sp.rarity !== 'Common' && sp.rarity !== 'Uncommon');
  setTimeout(() => sound.coin(), 320);
  splash(G.caughtFish.x, G.caughtFish.y, 22, 1.2);
  if (G.coinsToday >= FESTIVAL_GOAL && !G.goalCelebrated) {
    G.goalCelebrated = true;
    setTimeout(() => sound.fanfare(), 500);
    setTimeout(() => toast('400 coins! The festival goal is yours — keep fishing for glory.', 4), 900);
  }
}

function shopClick(p) {
  const S = SHOP_LAYOUT;
  const rows = shopRows(G);
  for (let i = 0; i < rows.length; i++) {
    const y = S.firstRowY + i * S.rowGap;
    if (p.x < S.rowX || p.x > S.rowX + S.rowW || p.y < y || p.y > y + S.rowH) continue;
    const row = rows[i];
    if (row.price === null) { toast('Already the finest on the shelf.'); return; }
    if (G.coins < row.price) { toast(`Not enough coins — that is ${row.price}, you have ${G.coins}.`); sound.denied(); return; }
    G.coins -= row.price;
    if (row.kind === 'bait') {
      G.baitStock[row.index] += BAITS[row.index].pack;
      toast(`${BAITS[row.index].name} ×5 added. Press ${row.index + 1} to tie it on.`);
    } else {
      G.upgrades[row.index]++;
      toast(`${UPGRADES[row.index].name} upgraded: ${UPGRADES[row.index].tiers[G.upgrades[row.index]]}!`);
    }
    sound.buy();
    return;
  }
}

function newDay() {
  G.day++; G.clock = DAY_START + 10; G.coinsToday = 0; G.catchCount = 0;
  G.log = []; G.bestCatch = null; G.won = false; G.goalCelebrated = false;
  G.mode = 'idle'; G.overlay = 'none'; G.bobber.active = false; G.fight = null;
  G.weather = WEATHERS[0]; G.weatherTimer = 90;
  toast(`Day ${G.day} dawns. ${FESTIVAL_GOAL} coins before the lanterns — good fishing!`, 3.4);
}

function update(dt) {
  G.t += dt;
  if (G.toast) G.toast.t -= dt;
  for (const r of G.ripples) r.age += dt;
  G.ripples = G.ripples.filter((r) => r.age < r.life);
  for (const d of G.droplets) { d.age += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 520 * dt; }
  G.droplets = G.droplets.filter((d) => d.age < d.life);
  for (const f of G.ambient) {
    f.x += f.dir * f.speed * dt;
    if (f.x > 1260) { f.x = 1260; f.dir = -1; }
    if (f.x < 420) { f.x = 420; f.dir = 1; }
  }
  if (G.frozen) return;   // screenshot pose: water moves, the moment holds
  if (G.overlay === 'pause' || G.overlay === 'title') return;
  if (!G.frozen && G.overlay !== 'dayend') {
    G.clock += CLOCK_RATE * dt;
    G.phase = phaseAt(G.clock);
    sound.maybeBird(dt, G.phase.id);
    G.weatherTimer -= dt;
    if (G.weatherTimer <= 0) {
      G.weatherTimer = randRange(70, 115);
      const next = pick(WEATHERS.filter((w) => w !== G.weather));
      G.weather = next;
      toast(next.id === 'rain' ? 'Rain rolls in — fish rise to meet it.'
        : next.id === 'windy' ? 'A breeze picks up, ruffling the lake.'
        : 'The sky clears. Glassy water.', 2.8);
    }
    if (G.clock >= DAY_END && G.mode === 'idle') {
      G.won = G.coinsToday >= FESTIVAL_GOAL;
      G.overlay = 'dayend';
      if (G.won) sound.fanfare();
      return;
    }
    if (G.clock >= DAY_END) G.clock = DAY_END;   // let a last fight finish
  }
  if (G.overlay === 'shop' || G.overlay === 'journal' || G.overlay === 'dayend') return;

  if (G.mode === 'charging') {
    G.power += G.powerDir * 96 * dt;
    if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.mode === 'flying' && G.flight) {
    const fl = G.flight;
    fl.t += dt / fl.dur;
    const k = Math.min(1, fl.t);
    G.bobber.x = fl.x0 + (fl.x1 - fl.x0) * k;
    G.bobber.y = fl.y0 + (fl.y1 - fl.y0) * k - Math.sin(k * Math.PI) * 190;
    if (fl.t >= 1) {
      G.bobber.x = fl.x1; G.bobber.y = fl.y1; G.flight = null; G.mode = 'waiting';
      splash(fl.x1, fl.y1, 10, 0.7);
      sound.plop();
      toast(`Bobber down in ${ZONE_NAMES[zoneOfX(fl.x1)]}. Watch it…`, 1.8);
      scheduleBite();
    }
  } else if (G.mode === 'waiting') {
    updateWaiting(dt);
  } else if (G.mode === 'fight' && G.fight) {
    updateFight(dt);
  } else if (G.mode === 'caught') {
    G.caughtTimer += dt;
    if (G.caughtCard) G.caughtCard.t += dt;
    const c = G.caughtFish;
    if (c) {
      const k = clamp(G.caughtTimer / 0.85, 0, 1);
      c.x = c.x0 + (214 - c.x0) * k;
      c.y = c.y0 + (444 - c.y0) * k - Math.sin(k * Math.PI) * 150;
      if (k >= 1) G.caughtFish = null;
    }
    if (G.caughtTimer > 2.5) {
      G.mode = 'idle'; G.caughtCard = null; G.perfectCast = false;
      if (G.clock >= DAY_END) { G.won = G.coinsToday >= FESTIVAL_GOAL; G.overlay = 'dayend'; }
    }
  }
}

// ---- screenshot staging (?shot=dawn|bite|fight|shop) -------------------------
// Poses the real game in a real state for the entry screenshots; normal play
// without the parameter is untouched.
function stageShot(name) {
  G.frozen = true; G.overlay = 'none';
  const seedCatch = (idx, clock) => {
    const sp = SPECIES[idx];
    G.journal[sp.id]++; G.catchCount++; G.coinsToday += sp.price;
    G.log.push({ species: sp, price: sp.price, clock });
  };
  if (name === 'dawn') {
    G.clock = 6 * 60 + 42; G.weather = WEATHERS[0];
    G.coins = 168; seedCatch(3, '06:18'); seedCatch(0, '06:31'); seedCatch(5, '06:39');
    G.log.reverse();
    G.mode = 'waiting'; G.biteState = 'none';
    G.bobber = { active: true, x: 902, y: 556 };
    ripple(902, 556, 1.6); ripple(902, 556, 1.1);
    toast('Perfect cast! The rare ones take notice…', 99);
  } else if (name === 'bite') {
    G.clock = 7 * 60 + 5; G.weather = WEATHERS[0];
    G.coins = 214; seedCatch(4, '06:47'); seedCatch(1, '06:55'); seedCatch(3, '07:01');
    G.log.reverse();
    G.mode = 'waiting'; G.biteState = 'bite'; G.hooked = SPECIES[7];
    G.bobber = { active: true, x: 846, y: 548 };
    splash(846, 548, 14, 0.9); ripple(846, 548, 1.4);
  } else if (name === 'fight') {
    G.clock = 18 * 60 + 24; G.weather = WEATHERS[1];
    G.coins = 296; seedCatch(7, '17:52'); seedCatch(8, '18:09'); seedCatch(2, '18:17');
    G.log.reverse();
    G.mode = 'fight';
    G.fight = {
      species: SPECIES[8], dist: 44, startDist: 88, tension: 66,
      x: 716, y: 540, baseY: 540, dir: -1, surge: 0.4, surgeForce: 1,
      surgeTimer: 9, breakTimer: 0, slackTimer: 0, leap: 0.34, leapTimer: 9, clickTimer: 0,
    };
    G.bobber = { active: true, x: 716, y: 528 };
    splash(716, 536, 18, 1.1); ripple(716, 540, 1.4);
  } else if (name === 'shop') {
    G.clock = 11 * 60 + 20; G.weather = WEATHERS[2];
    G.coins = 236; G.baitStock = [Infinity, 3, 5, 0]; G.upgrades = [1, 0, 1]; G.baitIdx = 2;
    seedCatch(8, '10:41'); seedCatch(6, '10:58'); seedCatch(4, '11:07'); seedCatch(10, '11:14');
    G.log.reverse();
    G.overlay = 'shop'; G.mode = 'idle';
  }
  G.phase = phaseAt(G.clock);
}
const shot = params.get('shot');
if (shot) stageShot(shot);

// A read-only window for automated playtests.
window.Dawnlight = {
  state: () => ({
    mode: G.mode, overlay: G.overlay, clock: fmtClock(G.clock), phase: G.phase.id,
    weather: G.weather.id, coins: G.coins, coinsToday: G.coinsToday,
    catchCount: G.catchCount, biteState: G.biteState, power: Math.round(G.power),
    tension: G.fight ? Math.round(G.fight.tension) : null,
    dist: G.fight ? Math.round(G.fight.dist) : null,
    log: G.log.map((e) => e.species.name),
  }),
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw(ctx, G);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
