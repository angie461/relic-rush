import * as THREE from '../vendor/three.module.js';
import { placeProps } from './props.js';
import { vineTexture, fernTexture, glyphTexture, mossDecalTexture, lavaCrackTexture, stoneTexture } from './textures.js';

// Procedural scenery that makes each world feel different. All meshes are cheap and
// purely visual (they never block movement).

const planeGeo = new THREE.PlaneGeometry(1, 1);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const tex = {};
const T = (k, fn) => tex[k] || (tex[k] = fn());

function seeded(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0]];

export function buildDecor({ world, cells, W, H, theme, wallH, makeTorch, rngSeed = 1, stage = 1 }) {
  const rnd = seeded(rngSeed * 7919 + 13);
  const wallDecos = new Map(); // "x,y" -> meshes hidden when that wall is cut away
  const extraTorches = [];
  const ticks = [];
  const props = [];

  const walkable = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const c = cells[y][x];
    return c.t !== 'wall' && c.t !== 'pit' && c.t !== 'pillar' && c.t !== 'crack';
  };
  const plainFloor = (c) => c.t === 'floor' && !c.item && !c.hasBlock && !c.cp && !c.special;
  const addWallDeco = (x, y, m) => {
    const k = x + ',' + y;
    if (!wallDecos.has(k)) wallDecos.set(k, []);
    wallDecos.get(k).push(m);
    world.add(m);
  };

  const mat = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, ...extra });

  /* ----- wall decorations ----- */
  const wallFaces = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (cells[y][x].t !== 'wall') continue;
    for (const [dx, dz] of DIRS) if (walkable(x + dx, y + dz)) wallFaces.push({ x, y, dx, dz });
  }

  if (theme === 'jungle') {
    const vm = mat(T('vine', vineTexture));
    // ivy that climbs the walls from the floor up
    for (const f of wallFaces) {
      if (rnd() > 0.5) continue;
      const m = new THREE.Mesh(planeGeo, vm);
      const h = 0.3 + rnd() * 0.45;
      m.scale.set(0.5 + rnd() * 0.45, h, 1);
      m.position.set(f.x + f.dx * 0.507 + (rnd() - 0.5) * 0.3 * Math.abs(f.dz), h / 2 - 0.01, f.y + f.dz * 0.507 + (rnd() - 0.5) * 0.3 * Math.abs(f.dx));
      m.rotation.y = Math.atan2(f.dx, f.dz);
      addWallDeco(f.x, f.y, m);
    }
    for (const f of wallFaces) {
      if (rnd() > 0.55) continue;
      const m = new THREE.Mesh(planeGeo, vm);
      const h = 0.5 + rnd() * 0.6;
      m.scale.set(0.95, h, 1);
      m.position.set(f.x + f.dx * 0.505 + (rnd() - 0.5) * 0.1 * f.dz, wallH - h / 2, f.y + f.dz * 0.505 + (rnd() - 0.5) * 0.1 * f.dx);
      m.rotation.y = Math.atan2(f.dx, f.dz);
      addWallDeco(f.x, f.y, m);
    }
  } else if (theme === 'sand') {
    const gm = new THREE.MeshLambertMaterial({ map: T('glyph', glyphTexture), emissive: 0x2a1a05, emissiveMap: T('glyph', glyphTexture) });
    for (const f of wallFaces) {
      if (rnd() > 0.12) continue;
      const m = new THREE.Mesh(planeGeo, gm);
      m.scale.set(0.6, 0.7, 1);
      m.position.set(f.x + f.dx * 0.505, 0.75, f.y + f.dz * 0.505);
      m.rotation.y = Math.atan2(f.dx, f.dz);
      addWallDeco(f.x, f.y, m);
    }
  }

  /* ----- floor decorations ----- */
  const floorCells = [];
  for (const row of cells) for (const c of row) if (plainFloor(c)) {
    let adjWalls = 0, nearWall = null;
    for (const [dx, dz] of DIRS) if (!walkable(c.x + dx, c.y + dz)) { adjWalls++; nearWall = [dx, dz]; }
    floorCells.push({ c, adjWalls, nearWall });
  }

  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x77706a });
  const rubble = (x, z) => {
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(boxGeo, stoneMat);
      const s = 0.07 + rnd() * 0.1;
      b.scale.set(s * 1.4, s, s * 1.2);
      b.position.set(x + (rnd() - 0.5) * 0.3, s / 2, z + (rnd() - 0.5) * 0.3);
      b.rotation.y = rnd() * 3;
      world.add(b);
    }
  };

  const urnMat = new THREE.MeshLambertMaterial({ color: theme === 'ember' ? 0x3a2c2c : 0x8a5a3a });
  const urnGeo = new THREE.CylinderGeometry(0.13, 0.17, 0.34, 10);
  const neckGeo = new THREE.CylinderGeometry(0.07, 0.11, 0.12, 10);
  const urn = (x, z) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(urnGeo, urnMat); body.position.y = 0.17;
    const neck = new THREE.Mesh(neckGeo, urnMat); neck.position.y = 0.4;
    g.add(body, neck);
    g.position.set(x, 0, z);
    world.add(g);
  };

  const fernMat = mat(T('fern', fernTexture));
  const mossMat = new THREE.MeshBasicMaterial({ map: T('moss', () => mossDecalTexture()), transparent: true, depthWrite: false });
  const driftMat = new THREE.MeshLambertMaterial({ color: 0xd2b479 });
  const boneMat = new THREE.MeshLambertMaterial({ color: 0xe8e0cc });
  const lavaMat = new THREE.MeshBasicMaterial({ map: T('lava', lavaCrackTexture), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const driftGeo = new THREE.SphereGeometry(0.5, 10, 6);
  const skullGeo = new THREE.SphereGeometry(0.1, 8, 8);

  for (const { c, adjWalls, nearWall } of floorCells) {
    const r = rnd();
    const ox = nearWall ? nearWall[0] * 0.34 : 0, oz = nearWall ? nearWall[1] * 0.34 : 0;
    // everywhere: a little rubble and the odd urn in corners
    if (adjWalls >= 2 && r < 0.28) { urn(c.x + ox, c.y + oz); continue; }
    if (adjWalls >= 1 && r < 0.12) { rubble(c.x + ox, c.y + oz); continue; }

    if (theme === 'jungle') {
      if (adjWalls >= 1 && r < 0.32) {
        for (let k = 0; k < 2; k++) {
          const m = new THREE.Mesh(planeGeo, fernMat);
          m.scale.set(0.6, 0.55, 1);
          m.position.set(c.x + ox, 0.27, c.y + oz);
          m.rotation.y = k * Math.PI / 2 + rnd();
          world.add(m);
        }
      } else if (r > 0.82) {
        const m = new THREE.Mesh(planeGeo, mossMat);
        m.rotation.x = -Math.PI / 2;
        m.scale.set(0.9 + rnd() * 0.5, 0.9 + rnd() * 0.5, 1);
        m.position.set(c.x + (rnd() - 0.5) * 0.3, 0.012, c.y + (rnd() - 0.5) * 0.3);
        world.add(m);
      }
    } else if (theme === 'sand') {
      if (adjWalls >= 1 && r < 0.4) {
        const m = new THREE.Mesh(driftGeo, driftMat);
        m.scale.set(0.5 + rnd() * 0.4, 0.07 + rnd() * 0.07, 0.4 + rnd() * 0.3);
        m.position.set(c.x + ox * 0.9, 0.0, c.y + oz * 0.9);
        m.rotation.y = rnd() * 3;
        world.add(m);
      } else if (r > 0.95) {
        const sk = new THREE.Mesh(skullGeo, boneMat);
        sk.position.set(c.x + (rnd() - 0.5) * 0.4, 0.09, c.y + (rnd() - 0.5) * 0.4);
        sk.scale.set(1, 0.9, 1.1);
        world.add(sk);
        const jaw = new THREE.Mesh(boxGeo, boneMat);
        jaw.scale.set(0.12, 0.04, 0.1);
        jaw.position.set(sk.position.x, 0.03, sk.position.z + 0.06);
        world.add(jaw);
      }
    } else if (theme === 'ember') {
      if (r > 0.86) {
        const m = new THREE.Mesh(planeGeo, lavaMat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = rnd() * 3;
        m.scale.set(0.95, 0.95, 1);
        m.position.set(c.x, 0.014, c.y);
        world.add(m);
      } else if (adjWalls >= 1 && r < 0.2 && extraTorches.length < 5) {
        extraTorches.push(makeTorch(c.x + ox * 1.2, c.y + oz * 1.2, true));
      }
    }
  }

  placeProps({ props, world, cells, W, H, theme, wallH, rnd, floorCells: floorCells.map((f) => ({ ...f })), walkable, addWallDeco, wallFaces, ticks, stage, fernMat, vineMat: mat(T('vine', vineTexture)), lavaMat });

  return { wallDecos, extraTorches, ticks, props };
}
