// All drawing: the block mesh, the sprouts, the sky, and the sky-beacon.
// The renderer owns the Three.js scene and is told what the world looks like;
// it never changes world data itself.

import { B, BLOCK_COLORS, MATERIALS, WORLD } from './config.js';
import { hash3 } from './random.js';

const FACE_SHADE = [0.82, 0.7, 1.0, 0.55, 0.76, 0.64];
const NEIGHBOURS = [
  [1, 0, 0, 0],
  [-1, 0, 0, 1],
  [0, 1, 0, 2],
  [0, -1, 0, 3],
  [0, 0, 1, 4],
  [0, 0, -1, 5],
];
// Corners of a unit cube face, in the order the two triangles need.
const CORNERS = {
  0: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]],
  1: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]],
  2: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
  3: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]],
  4: [[1, 1, 0], [0, 1, 0], [0, 0, 0], [1, 0, 0]],
  5: [[0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1]],
};

export class Renderer {
  constructor(canvas, world) {
    this.world = world;
    this.three = window.THREE;
    const T = this.three;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(0xb6e3f7, 46, 128);
    this.camera = new T.PerspectiveCamera(68, 16 / 9, 0.08, 400);
    this.camera.position.set(24, 26, 46);

    this.scene.add(new T.HemisphereLight(0xeafcff, 0x3c6b30, 0.62));
    const sun = new T.DirectionalLight(0xfff6dd, 0.62);
    sun.position.set(28, 60, 18);
    this.scene.add(sun);
    const fill = new T.DirectionalLight(0xcfe9ff, 0.2);
    fill.position.set(-30, 20, -24);
    this.scene.add(fill);

    this.blockMaterial = new T.MeshLambertMaterial({ vertexColors: true });
    this.blockMesh = new T.Mesh(new T.BufferGeometry(), this.blockMaterial);
    this.blockMesh.frustumCulled = false;
    this.scene.add(this.blockMesh);

    this.colorCache = new Map();
    Object.entries(BLOCK_COLORS).forEach(([id, hex]) => {
      const c = new T.Color(hex);
      this.colorCache.set(Number(id), c);
    });

    this.buildSky();
    this.buildBeacon();
    this.buildSprouts();
    this.buildHighlight();
    this.rebuildWorld();
  }

  colorOf(type) {
    return this.colorCache.get(type) ?? new window.THREE.Color(0xff00ff);
  }

  buildSky() {
    const T = this.three;
    this.clouds = new T.Group();
    const mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false });
    const rngSeed = this.world.seed;
    for (let i = 0; i < 14; i++) {
      const cloud = new T.Group();
      const puffs = 3 + ((rngSeed >> i) & 3);
      for (let p = 0; p < puffs; p++) {
        const s = new T.Mesh(new T.SphereGeometry(1, 10, 8), mat);
        s.scale.set(1.9 + ((i * 7 + p * 3) % 5) * 0.4, 0.62, 1.4);
        s.position.set(p * 1.7 - puffs * 0.6, ((i + p) % 3) * 0.18, ((p % 2) * 1.3) - 0.6);
        cloud.add(s);
      }
      const ang = (i / 14) * Math.PI * 2 + rngSeed * 0.0001;
      const rad = 62 + (i % 4) * 12;
      cloud.position.set(WORLD.centerX + Math.cos(ang) * rad, 42 + (i % 5) * 5, WORLD.centerZ + Math.sin(ang) * rad);
      cloud.userData.drift = 0.24 + (i % 3) * 0.1;
      this.clouds.add(cloud);
    }
    this.scene.add(this.clouds);

    this.islets = new T.Group();
    const stone = new T.MeshLambertMaterial({ color: 0xa8b6a4 });
    const turf = new T.MeshLambertMaterial({ color: 0x74cc52 });
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + 0.6;
      const rad = 44 + (i % 2) * 10;
      const rock = new T.Mesh(new T.DodecahedronGeometry(2.2 + (i % 3) * 0.9, 0), stone);
      rock.position.set(WORLD.centerX + Math.cos(ang) * rad, 8 + (i % 4) * 4, WORLD.centerZ + Math.sin(ang) * rad);
      rock.scale.y = 1.6;
      const cap = new T.Mesh(new T.SphereGeometry(2.2 + (i % 3) * 0.9, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), turf);
      cap.position.copy(rock.position);
      cap.position.y += 2.3 + (i % 3) * 0.9;
      this.islets.add(rock, cap);
    }
    this.scene.add(this.islets);
  }

  buildBeacon() {
    const T = this.three;
    const group = new T.Group();
    const baseY = WORLD.groundY;
    const top = WORLD.beaconY + 10;
    const shaft = new T.Mesh(
      new T.CylinderGeometry(0.16, 0.26, top - baseY, 16, 1, true),
      new T.MeshBasicMaterial({ color: 0xf2ffd8, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false }),
    );
    shaft.position.set(WORLD.centerX, (baseY + top) / 2, WORLD.centerZ);
    group.add(shaft);
    this.shaft = shaft;

    const ring = new T.Mesh(
      new T.TorusGeometry(1.15, 0.075, 8, 40),
      new T.MeshBasicMaterial({ color: 0xf4ffd6 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(WORLD.centerX, WORLD.beaconY, WORLD.centerZ);
    group.add(ring);
    this.ring = ring;

    const orb = new T.Mesh(
      new T.SphereGeometry(0.42, 16, 12),
      new T.MeshBasicMaterial({ color: 0xffffff }),
    );
    orb.position.set(WORLD.centerX, WORLD.beaconY, WORLD.centerZ);
    group.add(orb);
    this.orb = orb;

    this.beaconTop = top;
    this.scene.add(group);
  }

  buildSprouts() {
    const T = this.three;
    this.sproutMax = 320;
    const stalkGeo = new T.BoxGeometry(0.22, 1, 0.22);
    stalkGeo.translate(0, 0.5, 0);
    const stalkMat = new T.MeshLambertMaterial({ color: 0x9cf073 });
    this.stalks = new T.InstancedMesh(stalkGeo, stalkMat, this.sproutMax);
    this.stalks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.stalks.frustumCulled = false;
    this.scene.add(this.stalks);

    const budGeo = new T.OctahedronGeometry(0.46, 0);
    const budMat = new T.MeshLambertMaterial({ vertexColors: false, color: 0xffffff });
    this.buds = new T.InstancedMesh(budGeo, budMat, this.sproutMax);
    this.buds.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.buds.frustumCulled = false;
    this.buds.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.sproutMax * 3), 3);
    this.buds.instanceColor.setUsage(T.DynamicDrawUsage);
    this.scene.add(this.buds);

    this.dummy = new T.Object3D();
    this.budColor = new T.Color();
    this.tintCache = MATERIALS.map((m) => new T.Color(m.tint));
    this.hideSprouts();
  }

  hideSprouts() {
    this.dummy.position.set(0, -500, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.sproutMax; i++) {
      this.stalks.setMatrixAt(i, this.dummy.matrix);
      this.buds.setMatrixAt(i, this.dummy.matrix);
    }
    this.stalks.instanceMatrix.needsUpdate = true;
    this.buds.instanceMatrix.needsUpdate = true;
    this.stalks.count = 0;
    this.buds.count = 0;
  }

  syncSprouts(sprouts) {
    let n = 0;
    for (const s of sprouts) {
      if (!s.alive || n >= this.sproutMax) continue;
      const h = 0.5 + s.stage * 1.15;
      this.dummy.position.set(s.x + 0.5, s.y, s.z + 0.5);
      this.dummy.rotation.set(0, 0, (s.x * 0.7 + s.z * 0.3) % 0.24 - 0.12);
      this.dummy.scale.set(1, h, 1);
      this.dummy.updateMatrix();
      this.stalks.setMatrixAt(n, this.dummy.matrix);

      const budScale = 0.8 + s.stage * 1.05;
      this.dummy.position.set(s.x + 0.5, s.y + h + 0.1, s.z + 0.5);
      this.dummy.rotation.set(s.stage * 1.2, s.x + s.z, 0);
      this.dummy.scale.setScalar(budScale);
      this.dummy.updateMatrix();
      this.buds.setMatrixAt(n, this.dummy.matrix);
      this.budColor.copy(this.tintCache[s.kind] ?? T_WHITE);
      if (s.moisture <= 0.05) this.budColor.lerp(DRY_TINT, 0.65);
      this.buds.setColorAt(n, this.budColor);
      n++;
    }
    this.stalks.count = n;
    this.buds.count = n;
    this.stalks.instanceMatrix.needsUpdate = true;
    this.buds.instanceMatrix.needsUpdate = true;
    if (this.buds.instanceColor) this.buds.instanceColor.needsUpdate = true;
  }

  buildHighlight() {
    const T = this.three;
    const geo = new T.BoxGeometry(1.02, 1.02, 1.02);
    const edges = new T.EdgesGeometry(geo);
    this.highlight = new T.LineSegments(edges, new T.LineBasicMaterial({ color: 0x1d3d16, transparent: true, opacity: 0.55 }));
    this.highlight.visible = false;
    this.scene.add(this.highlight);
  }

  showHighlight(hit) {
    if (!hit) {
      this.highlight.visible = false;
      return;
    }
    this.highlight.visible = true;
    this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }

  rebuildWorld() {
    const T = this.three;
    const w = this.world;
    const positions = [];
    const normals = [];
    const colors = [];
    const push = (arr, ...vals) => {
      for (const v of vals) arr.push(v);
    };

    for (let x = 0; x < w.sx; x++) {
      for (let y = 0; y < w.sy; y++) {
        for (let z = 0; z < w.sz; z++) {
          const type = w.data[w.index(x, y, z)];
          if (type === B.AIR) continue;
          const base = this.colorOf(type);
          const jitter = 0.9 + hash3(x, y, z) * 0.2;
          for (const [nx, ny, nz, face] of NEIGHBOURS) {
            const nType = w.get(x + nx, y + ny, z + nz);
            if (nType !== B.AIR) continue;
            const shade = FACE_SHADE[face] * jitter;
            const corners = CORNERS[face];
            const r = base.r * shade;
            const g = base.g * shade;
            const b = base.b * shade;
            for (const idx of [0, 1, 2, 0, 2, 3]) {
              const c = corners[idx];
              push(positions, x + c[0], y + c[1], z + c[2]);
              push(normals, nx, ny, nz);
              push(colors, r, g, b);
            }
          }
        }
      }
    }

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeBoundingSphere();
    this.blockMesh.geometry.dispose();
    this.blockMesh.geometry = geo;
    w.dirty = false;
  }

  setCamera(eye, yaw, pitch) {
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.scene.rotation.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = yaw;
    this.camera.rotation.x = pitch;
  }

  /** Place the camera at a point and aim it, used by the staged screenshot scenes. */
  lookFrom(pos, target) {
    this.camera.position.set(pos.x, pos.y, pos.z);
    this.camera.lookAt(target.x, target.y, target.z);
  }

  orbitCamera(t, radius = 41, height = 24) {
    const ang = t * 0.1 + 0.85;
    this.camera.position.set(
      WORLD.centerX + Math.cos(ang) * radius,
      WORLD.groundY + height,
      WORLD.centerZ + Math.sin(ang) * radius,
    );
    // Aim above the island so the whole floating meadow sits in the lower half of
    // the frame, below the title card, with the beacon peeking over the card's top.
    this.camera.lookAt(WORLD.centerX, WORLD.groundY + 12, WORLD.centerZ);
  }

  update(dt, elapsed) {
    if (this.ring) {
      this.ring.rotation.z += dt * 0.6;
      const pulse = 1 + Math.sin(elapsed * 2.2) * 0.05;
      this.ring.scale.setScalar(pulse);
      this.orb.scale.setScalar(pulse);
    }
    if (this.shaft) this.shaft.material.opacity = 0.24 + Math.sin(elapsed * 1.6) * 0.06;
    if (this.clouds) {
      for (const c of this.clouds.children) {
        c.position.x += c.userData.drift * dt;
        if (c.position.x > WORLD.centerX + 96) c.position.x = WORLD.centerX - 96;
      }
    }
  }

  resize(width, height) {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  draw() {
    this.renderer.render(this.scene, this.camera);
  }
}

const T_WHITE = new (window.THREE.Color)(0xffffff);
const DRY_TINT = new (window.THREE.Color)(0x9a7b3c);
