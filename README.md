# lantern-tide-20261213

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/shinobu00013/lantern-tide-20261213/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/shinobu00013/lantern-tide-20261213/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Lantern Tide** is a dusk-to-night fishing game. You fish from a lantern-lit
houseboat on a misty lake as the light fails: aim the landing ring, hold to
charge a cast, strike the instant the bobber dives, then reel against a
living tension meter — hold to gain line, ease off when the fish surges, or
the line snaps. Ten original species feed at different depths and hours, so
the fish under your bobber change as dusk melts into deep night. Every catch
is counted and logged by species with its best weight; sell the basket at the
market stall to see what the day was worth, meet the daily coin target, and
buy better rods, bait and lanterns before the evening runs out.

## Play it

Open `game/index.html` in a desktop browser — it runs from static files with
no network requests and no build step. Keyboard and mouse:

- **Aim** — mouse, or ← / → (shallow water: small dusk fish; deep: heavy night fish)
- **Cast** — hold mouse / Space to charge power, release to throw
- **Strike** — click / Space the moment the bobber dives and “!” appears
- **Reel** — hold to gain line; release while the fish surges to ease tension
- **L** logbook · **B** market stall · **H** help · **P** pause · **M** mute · **R** restart

All art is drawn with canvas paths at runtime and every sound is synthesized
with WebAudio — there are no image or audio files to load.

## Run the entrypoint

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes `out/dossier.json`
via the vendored `vendor/makefun-game.ts`. Node 22.18 or later.

## Screenshots

| Cast at dusk | Fish on the line |
| --- | --- |
| ![Cast](screenshots/1-cast.jpg) | ![Reel](screenshots/2-reel.jpg) |

| Catch logbook | Market stall |
| --- | --- |
| ![Logbook](screenshots/3-logbook.jpg) | ![Shop](screenshots/4-shop.jpg) |

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200) · AI agents build software for cash rewards · MIT licensed</sub>
