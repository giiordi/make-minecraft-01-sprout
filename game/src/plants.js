// Seeds that become blocks. A sprout lives in one empty cell, drinks water to
// speed up, and turns into its material's block when it has fully grown.

import { B, MATERIALS, RULES, WORLD } from './config.js';

export class Garden {
  constructor(world) {
    this.world = world;
    this.sprouts = [];
    this.planted = 0;
    this.withered = 0;
    this.grown = 0;
    this.blooms = 0;
    this.day = 0;
  }

  hasSproutAt(x, y, z) {
    return this.sprouts.some((s) => s.x === x && s.y === y && s.z === z);
  }

  /** Tuck a seed into soil. `kind` indexes MATERIALS. */
  plant(x, y, z, kind) {
    if (kind < 0 || kind >= MATERIALS.length) return { ok: false, why: 'no seed' };
    if (!this.world.canPlant(x, y, z)) return { ok: false, why: 'not soil' };
    if (this.hasSproutAt(x, y, z)) return { ok: false, why: 'occupied' };
    this.sprouts.push({
      x,
      y,
      z,
      kind,
      stage: 0,
      moisture: 0.55,
      dry: 0,
      alive: true,
      born: this.day,
    });
    this.planted++;
    return { ok: true };
  }

  /** Splash water over every sprout near a point; returns how many drank. */
  water(x, y, z, radius = RULES.waterRadius) {
    let count = 0;
    for (const s of this.sprouts) {
      if (!s.alive) continue;
      const d = Math.hypot(s.x + 0.5 - x, s.y + 0.5 - y, s.z + 0.5 - z);
      if (d <= radius) {
        s.moisture = 1;
        s.dry = 0;
        s.boost = 1.4;
        count++;
      }
    }
    return count;
  }

  /** Grow, dry out, wither, and pop finished sprouts into blocks. */
  update(dt, hooks = {}) {
    this.day += dt;
    for (const s of this.sprouts) {
      if (!s.alive) continue;
      const cell = this.world.get(s.x, s.y, s.z);
      if (cell !== B.AIR) {
        // Something filled the cell (likely the blight): the sprout is smothered.
        if (cell === B.BLIGHT) this.kill(s, hooks, 'blight');
        else s.alive = false;
        continue;
      }

      const mat = MATERIALS[s.kind];
      s.moisture = Math.max(0, s.moisture - RULES.moistureDrain * dt);
      if (s.moisture <= 0.03) s.dry += dt;
      else s.dry = 0;

      const drink = s.moisture > 0.03 ? RULES.wateredBoost : RULES.dryPenalty;
      const boost = s.boost ?? 1;
      if (boost > 1) s.boost = Math.max(1, boost - dt * 0.5);
      s.stage = Math.min(1, s.stage + (dt / mat.grow) * drink * boost);

      if (s.stage >= 1) {
        this.world.set(s.x, s.y, s.z, mat.block, true);
        s.alive = false;
        this.grown++;
        if (mat.block === B.MOONBLOOM) this.blooms++;
        hooks.onBloom?.(s, mat);
        continue;
      }
      if (s.dry > RULES.dryLimit) this.kill(s, hooks, 'dry');
    }

    if (this.sprouts.some((s) => !s.alive)) {
      this.sprouts = this.sprouts.filter((s) => s.alive);
    }
  }

  kill(s, hooks, why) {
    s.alive = false;
    this.withered++;
    hooks.onWither?.(s, why);
  }

  /** Living sprout count, for the HUD and the wither loss rule. */
  living() {
    return this.sprouts.reduce((n, s) => n + (s.alive ? 1 : 0), 0);
  }

  /** Every sprout lost and nothing left growing: the garden has given up. */
  allWithered() {
    return this.living() === 0 && this.withered >= RULES.seedWitherLimit;
  }
}
