# Dawnlight Angler

[![make.fun bounty](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/Idnafaa/dawnlight-angler/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/Idnafaa/dawnlight-angler/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

One lake, one festival day. You are the angler on the wooden dock from first
light (06:00) to lantern-time (20:00), and the festival table wants **400
coins of fish** before dark. Fourteen species cruise the shallows, the middle
water and the deep drop-off — from the humble Sun Minnow to the legendary
Aurora Serpent — and every one of them fights differently on the line.

The whole game is hand-drawn canvas and procedural WebAudio: a sky that slides
from dawn gold through midday blue to dusk ember, sun glitter on the water,
rain that actually helps the fishing, birds at dawn, a reel that clicks while
you haul. No libraries, no assets, no network requests — it runs offline.

## How to play

- **Aim** with the mouse: the shallows, the middle water, or the deep
  drop-off. Different fish feed in different water.
- **Cast**: hold mouse or Space to charge, release inside the **white band**
  for a perfect cast — rare fish notice a perfect landing. Power decides how
  far the bobber flies.
- **Strike**: nibbles tease the bobber; when the red **!** flashes, click or
  press Space *fast*. Strike early and you scare the fish off.
- **Fight**: hold to reel in, release to ease the line. Pin the tension meter
  in the red and the line snaps; let it go slack and the fish shakes free.
  Dashers surge, stubborn fish pull long and heavy, zigzag fish dart.
- **Tackle shop (B)**: four baits that bend the odds toward rare species, and
  three tiers each of rod (wider perfect band), reel (faster hauling) and
  line (forgives red-line tension). Keys **1–4** switch bait.
- **Journal (J)**: all fourteen species, silhouettes until you land them.
- **P** pauses, **M** mutes. Weather rolls through clear, windy and rain;
  dawn and dusk bite best, and the deep water at night hides the real prizes.
- Reach 400 coins of catch before 20:00 to win the day, then start a new one
  with your gear, journal and purse intact.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Node 22+ is all you need; there is nothing to install. The entry program
copies `game/` and `screenshots/` to the output directory and writes the
judge's `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page (1280×720 canvas, scales to the window)
- `game/src/main.js` — simulation: cast, bite, fight, shop, journal, day clock
- `game/src/render.js` — every pixel: lake, changing light, dock, angler, HUD
- `game/src/data.js` — species, bait, upgrades, weather, day phases
- `game/src/audio.js` — procedural WebAudio: water, birds, reel, jingles
- `screenshots/` — four 1280×720 renders of the real game (`shots.json`
  records the `?shot=` pose each was staged from)
- `vendor/makefun-game.ts` — the make.fun kit library, copied unchanged

MIT licensed; see `LICENSE`.

<sub>Entered on [make.fun](https://make.fun/?ref=01tnmm85&utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
