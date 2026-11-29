// The voxel world: a floating meadow disc, its soil garden, and the blight that
// creeps in from the rim. Pure data plus the generation and decay rules; no drawing.

import { B, RULES, WORLD } from './config.js';
import { makeRng } from './random.js';

const AIR = B.AIR;

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.sx = WORLD.sx;
    this.sy = WORLD.sy;
    this.sz = WORLD.sz;
    this.data = new Uint8Array(this.sx * this.sy * this.sz);
    this.dirty = true;
    this.front = RULES.blightStart;
    this.elapsed = 0;
    this.blightTime = 0;
    this.blighted = 0;
    this.builtTop = -1;
    this.heart = { x: 24, y: 0, z: 24 };
    this.generate();
  }

  index(x, y, z) {
    return (x * this.sy + y) * this.sz + z;
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, type, grown = false) {
    if (!this.inside(x, y, z)) return false;
    this.data[this.index(x, y, z)] = type;
    this.dirty = true;
    if (grown && y > this.builtTop) this.builtTop = y;
    return true;
  }

  solid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  /** Height of the meadow's top face at a column (0 when the column is off the island). */
  surfaceY(x, z) {
    const cx = Math.round(x);
    const cz = Math.round(z);
    for (let y = this.sy - 1; y >= 0; y--) {
      if (this.get(cx, y, cz) !== AIR) return y + 1;
    }
    return 0;
  }

  /** True where a seed may be tucked in: empty cell with garden soil directly beneath. */
  canPlant(x, y, z) {
    if (this.get(x, y, z) !== AIR) return false;
    const below = this.get(x, y - 1, z);
    return below === B.SOIL || below === B.TURF || below === B.DIRT;
  }

  generate() {
    const rng = makeRng(this.seed);
    const R = WORLD.islandRadius;
    const garden = WORLD.gardenRadius;
    const phase = rng() * Math.PI * 2;
    const phase2 = rng() * Math.PI * 2;

    for (let x = 0; x < this.sx; x++) {
      for (let z = 0; z < this.sz; z++) {
        const dx = x + 0.5 - WORLD.centerX;
        const dz = z + 0.5 - WORLD.centerZ;
        const r = Math.hypot(dx, dz);
        const rim = 1 - Math.min(1, r / R);
        if (rim <= 0) continue;

        const roll = Math.sin(x * 0.21 + phase) * Math.cos(z * 0.19 + phase2);
        const roll2 = Math.sin((x + z) * 0.13 + phase) * 0.6;
        const top = WORLD.groundY + Math.round((roll * 1.5 + roll2) * (0.35 + rim * 0.65));
        const depth = Math.max(2, Math.round(3 + 9 * rim * rim));
        const bottom = Math.max(1, Math.min(WORLD.groundY, top) - depth);

        for (let y = top; y >= bottom; y--) {
          const below = top - y;
          let type = B.STONE;
          if (below === 0) type = B.TURF;
          else if (below < 3) type = B.DIRT;
          if (below === 0 && r < garden && Math.abs(dx) + Math.abs(dz) < garden * 1.25) type = B.SOIL;
          this.data[this.index(x, y, z)] = type;
        }
        // Sparkle of meadow flowers on untouched turf: purely decorative petals.
        if (rim > 0.35 && rng() < 0.012 && this.get(x, top + 1, z) === AIR && r < R - 1) {
          this.data[this.index(x, top + 1, z)] = B.PETAL;
        }
      }
    }

    // The garden heart: a pale glowing cube at the meadow's centre; if the blight
    // takes it, the garden is lost.
    const hy = this.surfaceY(this.heart.x, this.heart.z) - 1;
    this.heart.y = hy;
    this.data[this.index(this.heart.x, hy, this.heart.z)] = B.HEART;
    this.builtTop = -1;
    this.dirty = true;
  }

  /** Highest player-built or grown block, measured as blocks above the meadow line. */
  towerHeight() {
    if (this.builtTop < 0) return 0;
    return Math.max(0, this.builtTop + 1 - WORLD.groundY);
  }

  /** 0..1 for the HUD meter: how far the rot has pushed toward the heart. */
  blightMeter() {
    const span = RULES.blightStart - RULES.blightLoseAt;
    return Math.max(0, Math.min(1, (RULES.blightStart - this.front) / span));
  }

  /** Advance the rot: the front slides inward and rim columns turn to blight. */
  updateBlight(dt, onEvent) {
    this.elapsed += dt;
    this.blightTime += dt;
    if (this.front <= 0) return;

    const speed = RULES.blightCreep + Math.min(0.06, this.elapsed * RULES.blightAccel);
    this.front = Math.max(0, this.front - dt * speed);

    if (this.blightTime < 0.4) return;
    this.blightTime = 0;

    const rng = makeRng((this.seed ^ Math.floor(this.elapsed * 37)) >>> 0);
    const cols = 5 + Math.floor(this.elapsed / 40);
    for (let i = 0; i < cols; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = this.front + rng() * 2.4;
      const x = Math.round(WORLD.centerX + Math.cos(ang) * rad);
      const z = Math.round(WORLD.centerZ + Math.sin(ang) * rad);
      if (!this.inside(x, 0, z)) continue;
      const top = this.surfaceY(x, z) - 1;
      if (top < 1) continue;
      this.rotColumn(x, top, z, onEvent);
    }

    if (this.front <= RULES.blightLoseAt) {
      onEvent?.({ kind: 'heart', x: this.heart.x, y: this.heart.y, z: this.heart.z });
    }
  }

  rotColumn(x, top, z, onEvent) {
    const type = this.get(x, top, z);
    if (type === B.HEART) {
      onEvent?.({ kind: 'heart', x, y: top, z });
      return;
    }
    if (type === AIR || type === B.BLIGHT) return;
    this.set(x, top, z, B.BLIGHT);
    this.blighted++;
    onEvent?.({ kind: 'rot', x, y: top, z });
    if (top > WORLD.groundY && this.get(x, top - 1, z) !== AIR) {
      this.set(x, top - 1, z, B.BLIGHT);
    }
  }

  /** Water clears rot in a small sphere and shoves the front back. */
  cleanse(x, y, z, radius) {
    let cleared = 0;
    const r2 = radius * radius;
    for (let dx = -3; dx <= 3; dx++) {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dz = -3; dz <= 3; dz++) {
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          const bx = x + dx;
          const by = y + dy;
          const bz = z + dz;
          if (this.get(bx, by, bz) === B.BLIGHT) {
            this.set(bx, by, bz, B.TURF);
            cleared++;
          }
        }
      }
    }
    if (cleared > 0) {
      this.front = Math.min(RULES.blightStart, this.front + RULES.blightCleansePush);
      this.dirty = true;
      this.cleansed = (this.cleansed ?? 0) + cleared;
    }
    return cleared;
  }
}
