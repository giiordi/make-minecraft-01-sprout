# Sproutbound

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/giiordi/make-minecraft-01-sprout/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/giiordi/make-minecraft-01-sprout/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A voxel sandbox where you garden a floating spring meadow. Every seed you tuck into the soil matures over time into a real block — timber, fronds, petals, crystal and the rare Moonbloom. Water the sprouts or they wither, then harvest and build your way up to the sky-beacon before the blight eats the garden heart. A Three.js scene, hand-made blocks and WebAudio synth sounds, no build step.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 and click to start. WASD to walk, mouse to look, left-click to break, right-click to place, E to plant, Q to pour water, 1-5 to pick a seed, R to regrow.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into the output directory and writes `dossier.json` beside them for the judge.

---

<sub>Entered on [make.fun](https://make.fun/?ref=v0wjehd6&utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
