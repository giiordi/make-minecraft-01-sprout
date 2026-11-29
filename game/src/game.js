// Sproutbound's game loop: it wires the world, garden, player, renderer, HUD, sound
// and input together, and owns the rules — scoring, the win and the two ways to lose.

import { B, MATERIALS, RULES, WORLD } from './config.js';
import { World } from './world.js';
import { Garden } from './plants.js';
import { Player, raycast } from './player.js';
import { Renderer } from './render.js';
import { HUD } from './hud.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { makeRng } from './random.js';

const TOWER_GOAL = WORLD.beaconY - WORLD.groundY;

export class Game {
  constructor({ canvas, seed = 7, shot = null }) {
    this.canvas = canvas;
    this.seed = seed;
    this.shot = shot;
    this.world = new World(seed);
    this.garden = new Garden(this.world);
    this.renderer = new Renderer(canvas, this.world);
    this.hud = new HUD();
    this.sfx = new Sfx();
    this.input = new Input(canvas);
    this.player = new Player(this.world, 28.5, 28.5);

    this.seeds = MATERIALS.map((m) => m.start);
    this.selected = 0;
    this.water = RULES.waterStart;
    this.state = 'title';
    this.clock = 0;
    this.playTime = 0;
    this.blooms = 0;
    this.hit = null;
    this.rebuildClock = 0;
    this.rotSoundClock = 0;
    this.fixedView = null;
    this.ended = false;

    this.hud.setSelected(0);
    this.hud.showTitle(true);
    this.renderer.resize(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', () => this.renderer.resize(window.innerWidth, window.innerHeight));

    this.input.onFirstGesture = () => this.sfx.ensure();
    this.input.onLockChange = (locked) => {
      if (!locked && this.state === 'play' && !this.shot && !this.ended) {
        this.hud.toast('Click the meadow to capture the mouse', 2400);
      }
    };
    // The title screen covers the canvas, so the click that starts the game is
    // caught on the overlay itself (the card's button and the backdrop alike).
    const titleScreen = document.getElementById('title');
    const startFromTitle = () => {
      if (this.state === 'title' && !this.shot) this.begin();
    };
    titleScreen.addEventListener('mousedown', startFromTitle);
    titleScreen.addEventListener('touchend', startFromTitle);

    if (shot) this.stageShot(shot);
  }

  begin() {
    if (this.state !== 'title') return;
    this.state = 'play';
    this.hud.showTitle(false);
    this.hud.setVisible(true);
    this.sfx.ensure();
    if (!this.shot) this.input.requestLock();
    this.renderer.setCamera(this.player.eye(), this.player.yaw, this.player.pitch);
  }

  /* ------------------------------------------------------------------ loop */

  update(dt) {
    this.clock += dt;
    if (this.state === 'title') {
      this.renderer.orbitCamera(this.clock);
      this.renderer.update(dt, this.clock);
      this.renderer.syncSprouts(this.garden.sprouts);
      this.renderer.draw();
      return;
    }

    if (this.state === 'play') this.stepPlay(dt);
    this.renderer.update(dt, this.clock);

    this.rebuildClock += dt;
    if (this.world.dirty && this.rebuildClock > 0.12) {
      this.renderer.rebuildWorld();
      this.rebuildClock = 0;
    }
    this.renderer.syncSprouts(this.garden.sprouts);

    if (this.fixedView && this.state === 'play') {
      const v = this.fixedView;
      this.renderer.lookFrom(v.pos, v.look);
      this.renderer.showHighlight(null);
    } else if (this.state === 'play') {
      this.renderer.setCamera(this.player.eye(), this.player.yaw, this.player.pitch);
      this.renderer.showHighlight(this.hit);
    }

    this.renderer.draw();
    if (this.state !== 'end') this.hud.update(this.hudState());
  }

  hudState() {
    return {
      score: this.score(),
      blooms: this.blooms,
      tower: this.world.towerHeight(),
      sprouts: this.garden.living(),
      seeds: this.seeds,
      selected: this.selected,
      water: this.water,
      blight: this.world.blightMeter(),
    };
  }

  score() {
    return this.blooms + this.world.towerHeight();
  }

  stepPlay(dt) {
    this.playTime += dt;
    const free = !this.input.locked && !this.shot;
    const look = this.input.takeLook();
    if (!free) {
      this.player.yaw -= look.x * 0.0023;
      this.player.pitch -= look.y * 0.0023;
      this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch));
    }

    if (!this.shot) {
      const move = {
        forward: (this.input.down('KeyW') ? 1 : 0) - (this.input.down('KeyS') ? 1 : 0),
        strafe: (this.input.down('KeyD') ? 1 : 0) - (this.input.down('KeyA') ? 1 : 0),
        jump: this.input.down('Space'),
        sprint: this.input.down('ShiftLeft') || this.input.down('ShiftRight'),
      };
      this.player.update(dt, free ? { forward: 0, strafe: 0, jump: false } : move);
    }

    for (let i = 0; i < MATERIALS.length; i++) {
      if (this.input.pressed(`Digit${i + 1}`)) {
        this.selected = i;
        this.hud.setSelected(i);
      }
    }

    const eye = this.fixedView ? this.fixedView.pos : this.player.eye();
    const dir = this.fixedView
      ? normalize(sub(this.fixedView.look, this.fixedView.pos))
      : this.player.forward();
    this.hit = raycast(this.world, eye, dir, RULES.reach);

    if (!this.shot) {
      const clicks = this.input.takeClicks();
      if (clicks.left) this.breakBlock(this.hit);
      if (clicks.right) this.placeBlock(this.hit);
      if (this.input.pressed('KeyE')) this.plant(this.hit);
      if (this.input.pressed('KeyQ')) this.pourWater(this.hit);
    }

    this.water = Math.min(RULES.waterMax, this.water + RULES.waterRegen * dt);
    this.garden.update(dt, {
      onBloom: (s, mat) => {
        this.sfx.bloom();
        this.sfx.setBlight(this.world.blightMeter());
        this.hud.toast(mat.block === B.MOONBLOOM ? 'A Moonbloom opens!' : `${mat.label} block grown`, 1500);
        this.checkWin();
      },
      onWither: () => {
        this.hud.toast('A sprout withered — water them sooner', 2000);
        if (!this.shot && this.garden.allWithered()) {
          this.endGame(false, 'Every sprout withered. The garden went dry.');
        }
      },
    });

    this.world.updateBlight(dt, (ev) => {
      if (ev.kind === 'heart') {
        if (!this.shot) this.endGame(false, 'The blight reached the garden heart.');
        return;
      }
      this.rotSoundClock += dt;
      if (this.rotSoundClock > 1.6) {
        this.sfx.rot();
        this.rotSoundClock = 0;
      }
    });
    this.sfx.setBlight(this.world.blightMeter());

    if (!this.shot && !this.ended) {
      if (this.world.front <= RULES.blightLoseAt) {
        this.endGame(false, 'The blight overran the meadow.');
      } else if (this.world.towerHeight() >= TOWER_GOAL && this.blooms >= RULES.bloomGoal) {
        this.endGame(true, 'Reached the beacon with five Moonblooms.');
      }
    }
    this.input.endFrame();
  }

  /* ------------------------------------------------------------- actions */

  breakBlock(hit) {
    if (!hit) return;
    const type = this.world.get(hit.x, hit.y, hit.z);
    if (type === B.HEART) {
      this.hud.toast('The garden heart stays where it is', 1600);
      return;
    }
    this.world.set(hit.x, hit.y, hit.z, B.AIR);
    if (type === B.BLIGHT) {
      this.sfx.rot();
      return;
    }
    const index = MATERIALS.findIndex((m) => m.block === type);
    if (index >= 0) {
      this.seeds[index] = Math.min(99, this.seeds[index] + 1);
      if (type === B.MOONBLOOM) {
        this.blooms++;
        this.sfx.bloom();
        this.hud.toast('Moonbloom harvested', 1400);
      } else {
        this.sfx.breakBlock();
      }
    } else {
      this.sfx.breakBlock();
    }
  }

  placeBlock(hit) {
    if (!hit) return;
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (this.world.get(x, y, z) !== B.AIR) return;
    const seedIndex = this.selected;
    if (this.seeds[seedIndex] <= 0) {
      this.hud.toast(`No ${MATERIALS[seedIndex].label} left — grow or harvest more`, 1800);
      return;
    }
    if (this.touchesPlayer(x, y, z)) return;
    this.world.set(x, y, z, MATERIALS[seedIndex].block, true);
    this.seeds[seedIndex]--;
    this.sfx.place();
    this.checkWin();
  }

  touchesPlayer(x, y, z) {
    const p = this.player;
    return (
      p.x + 0.32 > x && p.x - 0.32 < x + 1 &&
      p.y + 1.74 > y && p.y < y + 1 &&
      p.z + 0.32 > z && p.z - 0.32 < z + 1
    );
  }

  plant(hit) {
    if (!hit) return;
    const seedIndex = this.selected;
    if (this.seeds[seedIndex] <= 0) {
      this.hud.toast(`No ${MATERIALS[seedIndex].label} seeds — harvest a grown block`, 1900);
      return;
    }
    let spot = { x: hit.x, y: hit.y + 1, z: hit.z };
    if (!this.world.canPlant(spot.x, spot.y, spot.z)) {
      // Aiming at the side of a block near the ground: try the cell itself and its neighbours.
      const candidates = [
        { x: hit.x, y: hit.y, z: hit.z },
        { x: hit.x + hit.nx, y: hit.y, z: hit.z + hit.nz },
      ];
      spot = candidates.find((c) => this.world.canPlant(c.x, c.y, c.z));
    }
    if (!spot) {
      this.hud.toast('Seeds need open soil', 1500);
      return;
    }
    const result = this.garden.plant(spot.x, spot.y, spot.z, seedIndex);
    if (!result.ok) {
      this.hud.toast(result.why === 'occupied' ? 'Something already grows here' : 'Seeds need garden soil', 1500);
      return;
    }
    this.seeds[seedIndex]--;
    this.sfx.plant();
  }

  pourWater(hit) {
    if (this.water < RULES.waterCost) {
      this.hud.toast('Canteen is empty — it refills slowly', 1700);
      return;
    }
    const eye = this.player.eye();
    const p = hit
      ? { x: hit.x + 0.5, y: hit.y + 0.5, z: hit.z + 0.5 }
      : { x: eye.x + this.player.forward().x * 3, y: eye.y + this.player.forward().y * 3, z: eye.z + this.player.forward().z * 3 };
    const cleared = this.world.cleanse(p.x, p.y, p.z, 3);
    const watered = this.garden.water(p.x, p.y, p.z);
    if (cleared === 0 && watered === 0) {
      this.hud.toast('Nothing here needs water', 1400);
      return;
    }
    this.water = Math.max(0, this.water - (cleared > 0 ? RULES.cleanseCost : RULES.waterCost));
    if (cleared > 0) {
      this.sfx.cleanse();
      this.hud.toast(`Blight washed away (${cleared})`, 1500);
    } else {
      this.sfx.water();
      this.hud.toast(`${watered} sprout${watered === 1 ? '' : 's'} watered`, 1300);
    }
  }

  checkWin() {
    if (this.ended || this.shot) return;
    if (this.world.towerHeight() >= TOWER_GOAL && this.blooms >= RULES.bloomGoal) {
      this.endGame(true, 'Reached the beacon with five Moonblooms.');
    }
  }

  endGame(win, reason) {
    if (this.ended) return;
    this.ended = true;
    this.state = 'end';
    this.input.releaseLock();
    const stats = {
      score: this.score(),
      blooms: this.blooms,
      tower: this.world.towerHeight(),
      time: this.playTime,
      reason,
    };
    this.hud.showEnd(win, stats);
    if (win) this.sfx.win();
    else this.sfx.lose();
  }

  restart() {
    this.seed = (this.seed + 1) >>> 0;
    this.world = new World(this.seed);
    this.garden = new Garden(this.world);
    this.renderer.world = this.world;
    this.renderer.rebuildWorld();
    this.player = new Player(this.world, 28.5, 28.5);
    this.seeds = MATERIALS.map((m) => m.start);
    this.selected = 0;
    this.water = RULES.waterStart;
    this.blooms = 0;
    this.playTime = 0;
    this.ended = false;
    this.fixedView = null;
    this.hit = null;
    this.state = 'play';
    this.hud.hideEnd();
    this.hud.showTitle(false);
    this.hud.setVisible(true);
    this.hud.setSelected(0);
    this.hud.update(this.hudState());
    if (!this.shot) this.input.requestLock();
  }

  /* ---------------------------------------------------------- shot scenes */

  stageShot(name) {
    this.shot = name;
    if (name === 'start') {
      this.state = 'title';
      return;
    }
    this.state = 'play';
    this.hud.showTitle(false);
    this.hud.setVisible(true);
    this.seeds = [14, 11, 9, 5, 3];
    this.water = 31;

    if (name === 'play') {
      this.scatterGarden(12, 0.45, 4);
      this.stump(27, 19, [B.TIMBER, B.FROND, B.PETAL]);
      this.world.front = 12.5;
      this.rotRim(0.55);
      this.blooms = 1;
      this.water = 26;
      this.fixedView = { pos: { x: 31.5, y: 20.8, z: 32.5 }, look: { x: 23.5, y: 18.2, z: 23.5 } };
    } else if (name === 'build') {
      this.scatterGarden(14, 0.9, 6);
      this.raiseTower(15);
      this.world.front = 14.4;
      this.rotRim(0.5);
      this.blooms = 3;
      this.selected = 3;
      this.hud.setSelected(3);
      this.fixedView = { pos: { x: 38.5, y: 27.5, z: 37.5 }, look: { x: 23, y: 26.5, z: 23 } };
    } else if (name === 'end') {
      this.scatterGarden(9, 1, 6);
      this.raiseTower(TOWER_GOAL);
      this.world.front = 10.5;
      this.rotRim(0.6);
      this.blooms = RULES.bloomGoal;
      this.playTime = 214;
      this.hud.update(this.hudState());
      this.fixedView = { pos: { x: 30, y: 26.5, z: 33 }, look: { x: 24.5, y: 28.5, z: 22.5 } };
      this.hud.showEnd(true, { score: this.score(), blooms: this.blooms, tower: this.world.towerHeight(), time: this.playTime });
      this.state = 'end';
    }
    this.renderer.rebuildWorld();
    this.hud.update(this.hudState());
  }

  /** Every free soil cell in the garden, shuffled by the seed. */
  soilSpots() {
    const rng = makeRng(this.seed * 31 + 7);
    const spots = [];
    for (let x = 0; x < this.world.sx; x++) {
      for (let z = 0; z < this.world.sz; z++) {
        const y = this.world.surfaceY(x, z);
        if (this.world.canPlant(x, y, z)) spots.push({ x, y, z });
      }
    }
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    return spots;
  }

  /** Sprouts at mixed ages around the heart, the twist visible at a glance. */
  scatterGarden(count, moisture, grownBlocks) {
    const rng = makeRng(this.seed * 31 + 7);
    const spots = this.soilSpots();
    let planted = 0;
    for (const spot of spots) {
      if (planted >= count) break;
      const kind = planted % 5;
      const res = this.garden.plant(spot.x, spot.y, spot.z, kind);
      if (!res.ok) continue;
      const sprout = this.garden.sprouts[this.garden.sprouts.length - 1];
      sprout.stage = 0.18 + rng() * 0.72;
      sprout.moisture = rng() < 0.8 ? moisture : 0.04;
      sprout.dry = sprout.moisture < 0.1 ? rng() * 3 : 0;
      planted++;
    }
    // A few blocks the garden already produced, so the shot shows the payoff.
    for (let i = 0; i < grownBlocks; i++) {
      const x = Math.round(WORLD.centerX + (i + 3) * 0.9);
      const z = Math.round(WORLD.centerZ - 2.6 + (i % 2) * 1.2);
      const y = this.world.surfaceY(x, z);
      this.world.set(x, y, z, MATERIALS[i % 4].block, true);
    }
  }

  stump(x, z, blocks) {
    const y = this.world.surfaceY(x, z);
    blocks.forEach((type, i) => {
      this.world.set(x, y + i, z, type, true);
    });
    this.world.set(x + 1, y, z, B.TIMBER, true);
    this.world.set(x, y, z + 1, B.FROND, true);
    this.world.set(x + 1, y + 1, z, B.PETAL, true);
  }

  /** A trunk of grown blocks with frond balconies and a Moonbloom crown. */
  raiseTower(height) {
    const baseX = 22;
    const baseZ = 22;
    const ground = this.world.surfaceY(baseX, baseZ);
    for (let i = 0; i < height; i++) {
      const y = ground + i;
      const trunk = i % 4 === 3 ? B.CRYSTAL : B.TIMBER;
      this.world.set(baseX, y, baseZ, trunk, true);
      this.world.set(baseX + 1, y, baseZ, i % 2 === 0 ? B.FROND : B.TIMBER, true);
      if (i % 3 === 2) {
        for (let dx = -1; dx <= 2; dx++) {
          for (let dz = -1; dz <= 2; dz++) {
            const edge = dx === -1 || dx === 2 || dz === -1 || dz === 2;
            if (!edge) continue;
            if ((dx + dz + i) % 3 === 0) continue;
            const type = (dx + dz) % 2 === 0 ? B.FROND : B.PETAL;
            this.world.set(baseX + dx, y, baseZ + dz, type, true);
          }
        }
      }
      if (i % 6 === 5) {
        this.world.set(baseX - 1, y, baseZ - 1, B.PETAL, true);
        this.world.set(baseX + 2, y, baseZ + 2, B.CRYSTAL, true);
      }
    }
    this.world.set(baseX, ground + height, baseZ, B.MOONBLOOM, true);
    this.world.set(baseX + 1, ground + height, baseZ, B.MOONBLOOM, true);
    this.world.set(baseX, ground + height - 4, baseZ + 1, B.MOONBLOOM, true);
  }

  /** A ragged band of rot all the way around the rim, so the threat is legible. */
  rotRim(density) {
    const rng = makeRng(this.seed + 99);
    for (let a = 0; a < Math.PI * 2; a += 0.045) {
      const rad = this.world.front + 0.2 + rng() * 2.2;
      const x = Math.round(WORLD.centerX + Math.cos(a) * rad);
      const z = Math.round(WORLD.centerZ + Math.sin(a) * rad);
      const top = this.world.surfaceY(x, z) - 1;
      if (top > 0 && rng() < density) this.world.rotColumn(x, top, z, () => {});
      if (top > 0 && rng() < density * 0.6) this.world.rotColumn(x, top + 1, z, () => {});
    }
  }
}

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function normalize(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}
