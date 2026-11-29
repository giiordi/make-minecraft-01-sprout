// The gardener: walking, jumping, and looking at the world through a voxel ray.
// Collision is a simple axis-separated AABB sweep against the block grid.

import { B, RULES, WORLD } from './config.js';

const HALF = 0.32;
const HEIGHT = 1.74;
const EYE = 1.6;

export class Player {
  constructor(world, x, z) {
    this.world = world;
    this.x = x;
    this.y = world.surfaceY(x, z) + 0.02;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = Math.PI * 0.25;
    this.pitch = -0.18;
    this.onGround = false;
    this.bob = 0;
    this.spawn = { x, z };
    this.reset(x, z);
  }

  reset(x = this.spawn.x, z = this.spawn.z) {
    this.x = x;
    this.z = z;
    this.y = this.world.surfaceY(x, z) + 0.02;
    this.vx = this.vy = this.vz = 0;
    this.yaw = Math.PI * 0.25;
    this.pitch = -0.18;
    this.onGround = false;
  }

  eye() {
    return { x: this.x, y: this.y + EYE + Math.sin(this.bob) * 0.035, z: this.z };
  }

  forward() {
    const cp = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cp,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cp,
    };
  }

  blocked(x, y, z) {
    const x0 = Math.floor(x - HALF);
    const x1 = Math.floor(x + HALF);
    const y0 = Math.floor(y + 0.001);
    const y1 = Math.floor(y + HEIGHT);
    const z0 = Math.floor(z - HALF);
    const z1 = Math.floor(z + HALF);
    for (let bx = x0; bx <= x1; bx++) {
      for (let by = y0; by <= y1; by++) {
        for (let bz = z0; bz <= z1; bz++) {
          if (this.world.get(bx, by, bz) !== B.AIR) return true;
        }
      }
    }
    return false;
  }

  /** Move a whole axis at once, stopping at the face of the first blocking cube. */
  moveAxis(axis, amount) {
    if (amount === 0) return;
    const step = 0.04;
    let left = Math.abs(amount);
    const sign = Math.sign(amount);
    while (left > 0) {
      const n = Math.min(step, left);
      const nx = axis === 'x' ? this.x + n * sign : this.x;
      const ny = axis === 'y' ? this.y + n * sign : this.y;
      const nz = axis === 'z' ? this.z + n * sign : this.z;
      if (this.blocked(nx, ny, nz)) {
        if (axis === 'y') {
          if (sign < 0) this.onGround = true;
          this.vy = 0;
        } else if (axis === 'x') this.vx = 0;
        else this.vz = 0;
        return;
      }
      this.x = nx;
      this.y = ny;
      this.z = nz;
      left -= n;
    }
  }

  update(dt, move) {
    const speed = move.sprint ? RULES.sprint : RULES.walk;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wishX = move.strafe * cos - move.forward * sin;
    let wishZ = move.strafe * sin - move.forward * cos;
    const len = Math.hypot(wishX, wishZ);
    if (len > 1) {
      wishX /= len;
      wishZ /= len;
    }

    const accel = this.onGround ? 16 : 6;
    this.vx += (wishX * speed - this.vx) * Math.min(1, accel * dt);
    this.vz += (wishZ * speed - this.vz) * Math.min(1, accel * dt);
    if (move.jump && this.onGround) {
      this.vy = RULES.jump;
      this.onGround = false;
    }
    this.vy -= RULES.gravity * dt;
    if (this.vy < -30) this.vy = -30;

    this.onGround = false;
    this.moveAxis('y', this.vy * dt);
    this.moveAxis('x', this.vx * dt);
    this.moveAxis('z', this.vz * dt);

    // Never fall out of the world: land on the meadow or tumble back to the centre.
    if (this.y < -6) this.reset();

    const planar = Math.hypot(this.vx, this.vz);
    this.bob += dt * (planar > 0.6 && this.onGround ? 9 : 2);

    // Keep the gardener inside the island's footprint.
    const dx = this.x - WORLD.centerX;
    const dz = this.z - WORLD.centerZ;
    const r = Math.hypot(dx, dz);
    if (r > WORLD.islandRadius + 1) {
      const k = (WORLD.islandRadius + 1) / r;
      this.x = WORLD.centerX + dx * k;
      this.z = WORLD.centerZ + dz * k;
    }
  }
}

/** Amanatides & Woo voxel walk: first block and the face it was entered through. */
export function raycast(world, origin, dir, maxDist) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;
  const tDeltaX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
  const tDeltaY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
  const tDeltaZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
  let tMaxX = dir.x === 0 ? Infinity : ((dir.x > 0 ? x + 1 - origin.x : origin.x - x) || 1e-9) * tDeltaX;
  let tMaxY = dir.y === 0 ? Infinity : ((dir.y > 0 ? y + 1 - origin.y : origin.y - y) || 1e-9) * tDeltaY;
  let tMaxZ = dir.z === 0 ? Infinity : ((dir.z > 0 ? z + 1 - origin.z : origin.z - z) || 1e-9) * tDeltaZ;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  for (let i = 0; i < 256; i++) {
    const type = world.get(x, y, z);
    if (type !== B.AIR) return { x, y, z, nx, ny, nz, dist: t, type };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (t > maxDist) break;
  }
  return null;
}
