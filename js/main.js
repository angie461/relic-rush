import * as THREE from '../vendor/three.module.js';
import { WORLDS, LEVELS } from './levels.js';
import { THEMES, themeMaterials } from './themes.js';
import { buildDecor } from './decor.js';
import { createExplorer } from './player.js';
import { createGolem } from './boss.js';
import { createSnake } from './snake.js';
import { fernTexture } from './textures.js';
import { sfx, initAudio, setMuted, isMuted } from './audio.js';

/* ------------------------------------------------------------------ */
/*  Setup                                                              */
/* ------------------------------------------------------------------ */
const $ = (s) => document.querySelector(s);
const SAVE_KEY = 'relicrush.save.v2';
let save = { unlocked: 0, stars: [], relics: [] };
try { save = Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* ignore */ }
const writeSave = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };

const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07060a);
scene.fog = new THREE.Fog(0x07060a, 9, 25);
const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 60);
function tallGeo(geo, sv) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * sv); return geo; }

const WALL_H = 0.7;        // low walls: we look down into the maze
const UV_V = WALL_H / 1.7;  // keep the brick size the same on tall walls
const MARGIN = 9;           // solid rock around the temple, so there is never any empty void
const RUN_SPEED = 3.4;
const PUSH_SPEED = 1.7;
const SP_PERIOD = 3.0;

/* ---- lights ---- */
const hemi = new THREE.HemisphereLight(0xa9b6dc, 0x5a4230, 2.0);
scene.add(hemi);
const lantern = new THREE.PointLight(0xffc982, 13, 10, 2);
scene.add(lantern);
const torchLights = [0, 1, 2].map(() => {
  const l = new THREE.PointLight(0xff9a3c, 0, 10, 2);
  scene.add(l);
  return l;
});

/* ---- shared assets ---- */
let mats = themeMaterials('jungle');
let theme = THEMES.jungle;
let climbLevel = false;   // open climbing-wall stages (not boss arenas)
const blockTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8c7b5c'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#3a3022'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 246);
  g.strokeStyle = '#d9a73a'; g.lineWidth = 8;
  g.beginPath(); g.arc(128, 128, 64, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(128, 64); g.lineTo(128, 192); g.moveTo(64, 128); g.lineTo(192, 128); g.stroke();
  g.fillStyle = '#d9a73a'; g.beginPath(); g.arc(128, 128, 12, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const doorTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6b4526'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(255,200,140,0.08)'; g.fillRect(i * 43, 0, 43, 256); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(i * 43, 0, 3, 256); }
  g.fillStyle = '#2b2b30'; g.fillRect(0, 30, 256, 26); g.fillRect(0, 200, 256, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const boulderTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8478'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.08})`; g.fillRect(Math.random() * 256, Math.random() * 128, 2 + Math.random() * 6, 2 + Math.random() * 6); }
  // carved face on the +Z side of the sphere (u = 0.25 faces the camera after the mesh rotation)
  const fx = 64, fy = 66;
  g.fillStyle = 'rgba(40,36,30,.85)';
  g.beginPath(); g.ellipse(fx - 16, fy - 8, 8, 5, 0, 0, 7); g.ellipse(fx + 16, fy - 8, 8, 5, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,200,90,.9)';
  g.beginPath(); g.arc(fx - 16, fy - 8, 2.4, 0, 7); g.arc(fx + 16, fy - 8, 2.4, 0, 7); g.fill();
  g.strokeStyle = 'rgba(40,36,30,.9)'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(fx - 24, fy - 20); g.lineTo(fx - 8, fy - 15); g.moveTo(fx + 24, fy - 20); g.lineTo(fx + 8, fy - 15); g.stroke();
  g.beginPath(); g.moveTo(fx - 18, fy + 20); g.quadraticCurveTo(fx, fy + 10, fx + 18, fy + 20); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const blockMat = new THREE.MeshLambertMaterial({ map: boulderTex });
const boulderGeo = new THREE.SphereGeometry(0.46, 20, 14);
const bushGeo = new THREE.IcosahedronGeometry(0.3, 0);
const frondGeo = new THREE.PlaneGeometry(0.85, 0.7);
const frondMat = new THREE.MeshLambertMaterial({ map: fernTexture(), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
const bushMats = [0x2f7a2c, 0x3d9435, 0x276a2a].map((c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
const chestWood = new THREE.MeshLambertMaterial({ color: 0x7a4a22 });
const chestBand = new THREE.MeshPhongMaterial({ color: 0xc9a03a, shininess: 60 });
const doorMat = new THREE.MeshLambertMaterial({ map: doorTex });
const goldMat = new THREE.MeshPhongMaterial({ color: 0xf0b83a, emissive: 0x3a2506, shininess: 90 });
const spikeMat = new THREE.MeshPhongMaterial({ color: 0xc9cfd6, shininess: 80 });
const darkStone = new THREE.MeshLambertMaterial({ color: 0x4a4540 });
// round "sunstones": amber orbs with a glassy highlight
const gemMats = [0xffa11f, 0xff8f1a].map((c) =>
  new THREE.MeshPhongMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.55), specular: 0xffffff, shininess: 160 }));

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const gemGeo = new THREE.SphereGeometry(0.24, 18, 14);
const coneGeo = new THREE.ConeGeometry(0.065, 0.5, 6);

const glowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
function makeGlow(color, size, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(size, size, 1);
  return s;
}

const explorer = createExplorer();
explorer.root.scale.setScalar(1.25);
scene.add(explorer.root);

// Floating motes (dust / fireflies / embers depending on the world)
const MOTES = 150;
const moteArr = new Float32Array(MOTES * 3);
for (let i = 0; i < MOTES; i++) {
  moteArr[i * 3] = (Math.random() - 0.5) * 16;
  moteArr[i * 3 + 1] = Math.random() * 4;
  moteArr[i * 3 + 2] = (Math.random() - 0.5) * 16;
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(moteArr, 3));
const moteMat = new THREE.PointsMaterial({
  color: 0xffd9a0, size: 0.06, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
const motes = new THREE.Points(moteGeo, moteMat);
motes.frustumCulled = false;
scene.add(motes);

const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.22, 0.32, 28),
  new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
);
marker.rotation.x = -Math.PI / 2;
marker.visible = false;
scene.add(marker);

/* ------------------------------------------------------------------ */
/*  Game state                                                         */
/* ------------------------------------------------------------------ */
let state = 'title'; // title | map | play | paused | won | dead
let levelIndex = 0;
let world = null;
let cells = [];
let W = 0, H = 0;
// Only the chamber you are in is drawn: two clip planes slide along the temple.
const clipN = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const clipS = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
renderer.clippingPlanes = [];
let roomRanges = [], rowRoom = [], curRoom = 0, wallRoom = -1;
const clip = { n: 0, s: 10, snap: true };
const roomOfRow = (y) => { const r = rowRoom[Math.max(0, Math.min(rowRoom.length - 1, Math.round(y)))]; return r == null ? null : r; };
let decorTicks = [], decorProps = [];
let gems = [], keysList = [], spikes = [], torches = [], checkpoints = [], orbs = [];
let wallMesh = null, wallGrid = new Map(), activeRecs = new Set(), crackMeshes = [], blockMeshes = [];
let exitCell = null, exitObj = null;
let anims = [], fxList = [];
let sentinels = [];
let boss = null;
let gameTime = 0;
let totalGems = 0, relicTotal = 0, exitNeed = 0;
let crackDest = null;
let fires = [];

const P = {
  pos: new THREE.Vector3(), yaw: Math.PI, speed: 0,
  path: [], idx: 0, stepping: false, push: null,
  hearts: 3, keys: 0, gems: 0, relic: false, inv: 0,
  lastSafe: { x: 0, y: 0 }, respawn: { x: 0, y: 0 }, cur: null, pending: null,
};

const cam = { yaw: 0, yawT: 0, pitch: 1.0, pitchT: 1.0, look: 0, bias: 0, curDist: 18, focus: new THREE.Vector3(), dist: 18, orbit: 0, shake: 0 };
const dummy = new THREE.Object3D();
let lastStepN = 0;

/* ------------------------------------------------------------------ */
/*  Level building                                                     */
/* ------------------------------------------------------------------ */
function clearWorld() {
  if (!world) return;
  scene.remove(world);
  world.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
  world = null;
}

const solidT = (t) => t === 'wall' || t === 'pillar' || t === 'crack';
function isWall(x, y) {
  return x < 0 || y < 0 || x >= W || y >= H || solidT(cells[y][x].t);
}

function makeTorch(x, z, standing = false, dx = 0, dz = 0) {
  const g = new THREE.Group();
  const T = theme;
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(T.torch).lerp(new THREE.Color(0xffffff), 0.15) });
  let flame, core, light;
  if (standing) {
    g.position.set(x, 0, z);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 8), darkStone);
    ped.position.y = 0.27;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.1, 0.14, 10), darkStone);
    bowl.position.y = 0.6;
    g.add(ped, bowl);
    flame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 7), flameMat);
    flame.position.y = 0.85;
    core = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }));
    core.position.y = 0.8;
    const halo = makeGlow(T.torchHalo, 1.6, 0.5); halo.position.y = 0.85;
    g.add(flame, core, halo);
    light = new THREE.Vector3(x, 1.4, z);
  } else {
    g.position.set(x + dx * 0.5, 1.75, z + dz * 0.5);
    const bracket = new THREE.Mesh(boxGeo, darkStone);
    bracket.scale.set(0.07, 0.34, 0.07);
    bracket.position.set(dx * 0.06, -0.05, dz * 0.06);
    flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 7), flameMat);
    flame.position.set(dx * 0.08, 0.26, dz * 0.08);
    core = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 6), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }));
    core.position.set(dx * 0.08, 0.22, dz * 0.08);
    const halo = makeGlow(T.torchHalo, 1.5, 0.5); halo.position.set(dx * 0.1, 0.25, dz * 0.1);
    g.add(bracket, flame, core, halo);
    light = new THREE.Vector3(x + dx * 0.9, 1.95, z + dz * 0.9);
  }
  return { group: g, flame, core, light, seed: Math.random() * 10 };
}

const pitBottomGeo = new THREE.PlaneGeometry(1, 1);
const pitBottomMat = new THREE.MeshBasicMaterial({ color: 0x120805 });
const pitGlowMat = new THREE.MeshBasicMaterial({ color: 0x5a1a08, transparent: true, opacity: 0.5 });
function addPitBottom(c) {
  const b = new THREE.Mesh(pitBottomGeo, pitBottomMat);
  b.rotation.x = -Math.PI / 2;
  b.position.set(c.x, -1.95, c.y);
  world.add(b);
  const glow = new THREE.Mesh(pitBottomGeo, pitGlowMat);
  glow.scale.set(0.7, 0.7, 1);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(c.x, -1.9, c.y);
  world.add(glow);
}

function applyWall(rec) {
  const h = WALL_H * rec.s * (rec.r || 1);
  if (rec.mesh) { rec.mesh.scale.y = h; rec.mesh.position.y = h / 2; return; }
  dummy.position.set(rec.x, h / 2, rec.z);
  dummy.scale.set(1, h, 1);
  dummy.updateMatrix();
  wallMesh.setMatrixAt(rec.n, dummy.matrix);
}

function applyTheme(key) {
  theme = THEMES[key];
  mats = themeMaterials(key);
  scene.background.setHex(theme.fog);
  scene.fog.color.setHex(theme.fog);
  scene.fog.near = theme.fogNear; scene.fog.far = theme.fogFar;
  hemi.color.setHex(theme.hemiSky); hemi.groundColor.setHex(theme.hemiGround); hemi.intensity = theme.hemiI * 2.8;
  lantern.color.setHex(theme.lantern);
  torchLights.forEach((l) => l.color.setHex(theme.torch));
  moteMat.color.setHex(theme.motes); moteMat.size = theme.moteSize;
}

function loadLevel(i) {
  clearWorld();
  levelIndex = i;
  const L = LEVELS[i];
  climbLevel = !!L.climb;
  applyTheme(L.theme);
  H = L.map.length;
  W = Math.max(...L.map.map((r) => r.length));
  world = new THREE.Group();
  scene.add(world);
  cells = []; gems = []; keysList = []; spikes = []; torches = []; checkpoints = []; orbs = [];
  wallGrid = new Map(); activeRecs = new Set(); crackMeshes = []; blockMeshes = [];
  fires = []; anims = []; fxList = []; sentinels = []; boss = null; exitCell = null; exitObj = null; crackDest = null;
  relicTotal = 0;
  let start = { x: 1, y: 1 };
  const specials = [];

  for (let y = 0; y < H; y++) {
    cells[y] = [];
    for (let x = 0; x < W; x++) {
      const ch = (L.map[y][x]) || '#';
      const c = { x, y, t: 'floor', item: null, block: null, open: false, door: null, spike: null };
      switch (ch) {
        case '#': c.t = 'wall'; break;
        case 'P': c.t = 'pillar'; break;
        case '%': c.t = 'crack'; break;
        case 'O': c.t = 'pit'; break;
        case 'L': c.t = 'door'; break;
        case '^': c.t = 'spike'; break;
        case 'T': c.trap = true; break;
        case 'X': c.t = 'exit'; break;
        case '~': c.t = 'crumble'; break;
        case 'd': c.t = 'crumble'; c.item = 'gem'; break;
        case 'C': c.cp = true; break;
        case '@': start = { x, y }; c.special = true; break;
        case 'g': c.bush = true; break;
        case 'J': c.item = 'boots'; break;
        case 'N': c.item = 'snow'; break;
        case 'H': c.item = 'hammer'; c.bush = true; break;
        case 'F': c.t = 'wall'; c.fire = true; break;
        case 'q': c.item = 'gem'; c.bush = true; break;
        case 'D': c.item = 'gem'; break;
        case 'h': c.item = 'gem'; c.hidden = true; break;
        case 'K': c.item = 'key'; break;
        case 'R': c.item = 'relic'; relicTotal++; break;
        case 'Z': c.item = 'orb'; c.special = true; break;
        case 'B': c.hasBlock = true; break;
        case 'S': specials.push(['sentinel', c]); c.special = true; break;
        case 'M': specials.push(['boss', c]); c.special = true; break;
      }
      cells[y][x] = c;
    }
  }

  // Floors (instanced) - under everything that is not a pit / crumble tile / plain wall
  const floorCells = [];
  for (const row of cells) for (const c of row) if (c.t !== 'wall' && c.t !== 'pit' && c.t !== 'crumble') floorCells.push(c);
  const floorMesh = new THREE.InstancedMesh(boxGeo, mats.floor, floorCells.length);
  floorCells.forEach((c, n) => {
    dummy.position.set(c.x, -1, c.y);
    dummy.scale.set(1, 2, 1);
    dummy.updateMatrix();
    floorMesh.setMatrixAt(n, dummy.matrix);
    const v = 0.85 + Math.random() * 0.25;
    floorMesh.setColorAt(n, new THREE.Color(v, v * 0.98, v * 0.95));
  });
  world.add(floorMesh);
  for (const row of cells) for (const c of row) if (c.t === 'pit') addPitBottom(c);

  // Walls: every wall cell plus a thick ring of solid rock around the temple
  const wallList = [];
  for (let y = -MARGIN; y < H + MARGIN; y++) for (let x = -MARGIN; x < W + MARGIN; x++) {
    const inside = x >= 0 && y >= 0 && x < W && y < H;
    if (inside && cells[y][x].t !== 'wall') continue;
    wallList.push({ x, z: y, s: 1, n: wallList.length, outer: !inside, torch: null, deco: null, mesh: null,
      r: !inside || Math.random() > 0.28 ? 1 : 0.55 + Math.random() * 0.3 });   // ruins: some blocks have crumbled
  }
  wallMesh = new THREE.InstancedMesh(tallGeo(new THREE.BoxGeometry(1, 1, 1), UV_V), mats.wall, wallList.length);
  const rockCol = new THREE.Color(theme.rockTint);
  for (const rec of wallList) {
    applyWall(rec);
    const v = 0.8 + Math.random() * 0.25;
    if (rec.outer) wallMesh.setColorAt(rec.n, rockCol.clone().multiplyScalar(0.5 + Math.random() * 0.2));
    else wallMesh.setColorAt(rec.n, new THREE.Color(v, v, v * 0.97));
    wallGrid.set(rec.x + ',' + rec.z, rec);
  }
  world.add(wallMesh);

  // Cracked (secret) walls
  for (const row of cells) for (const c of row) if (c.t === 'crack') {
    const m = new THREE.Mesh(tallGeo(new THREE.BoxGeometry(1, 1, 1), UV_V), mats.crack);
    m.scale.set(1, WALL_H, 1);
    m.position.set(c.x, WALL_H / 2, c.y);
    world.add(m);
    c.wallMesh = m;
    crackMeshes.push({ mesh: m, cell: c });
    const rec = { x: c.x, z: c.y, s: 1, mesh: m, torch: null, deco: null };
    c.rec = rec;
    wallGrid.set(c.x + ',' + c.y, rec);
  }

  // Wall torches on exposed faces
  for (const rec of wallList) {
    if (rec.outer || ((rec.x * 5 + rec.z * 11) % 7) !== 0) continue;
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const nx = rec.x + dx, ny = rec.z + dz;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nc = cells[ny][nx];
      if (nc.t === 'floor' || nc.t === 'exit' || nc.t === 'spike') {
        const t = makeTorch(rec.x, rec.z, false, dx, dz);
        world.add(t.group);
        rec.torch = t.group;
        torches.push(t);
        break;
      }
    }
  }

  setupFires();

  // World decorations
  const decor = buildDecor({ world, cells, W, H, theme: L.theme, wallH: WALL_H, makeTorch, rngSeed: i + 1, stage: L.stageNo });
  decorTicks = decor.ticks; decorProps = decor.props;
  decor.wallDecos.forEach((meshes, key) => { const rec = wallGrid.get(key); if (rec) rec.deco = meshes; });
  for (const t of decor.extraTorches) { world.add(t.group); torches.push(t); }

  // Objects per cell
  for (const row of cells) for (const c of row) {
    if (c.item === 'gem') {
      const gm = gemMats[(c.x + c.y) % gemMats.length];
      const m = new THREE.Group();
      const body = new THREE.Mesh(gemGeo, gm);
      body.scale.set(1, 1, 1);
      m.add(body, makeGlow(gm.color, 1.1, 0.55));
      m.position.set(c.x, 0.55, c.y);
      if (c.hidden) { m.visible = false; m.scale.setScalar(0.01); }
      world.add(m);
      c.itemMesh = m;
      gems.push(c);
    } else if (c.item === 'key') {
      const k = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), goldMat); ring.position.y = 0.17;
      const shaft = new THREE.Mesh(boxGeo, goldMat); shaft.scale.set(0.05, 0.3, 0.05); shaft.position.y = -0.05;
      const t1 = new THREE.Mesh(boxGeo, goldMat); t1.scale.set(0.12, 0.05, 0.05); t1.position.set(0.06, -0.13, 0);
      const t2 = new THREE.Mesh(boxGeo, goldMat); t2.scale.set(0.09, 0.05, 0.05); t2.position.set(0.045, -0.04, 0);
      k.add(ring, shaft, t1, t2, makeGlow(0xffc860, 0.7, 0.6));
      k.position.set(c.x, 0.6, c.y);
      k.scale.setScalar(1.35);
      world.add(k);
      c.itemMesh = k;
      keysList.push(c);
    } else if (c.item === 'boots' || c.item === 'snow') {
      const pg = new THREE.Group();
      if (c.item === 'boots') {
        const lm = new THREE.MeshLambertMaterial({ color: 0x8a5a2a });
        for (const sx of [-0.13, 0.13]) {
          const sole = new THREE.Mesh(boxGeo, lm); sole.scale.set(0.18, 0.1, 0.34); sole.position.set(sx, 0, 0.04);
          const shaft = new THREE.Mesh(boxGeo, lm); shaft.scale.set(0.16, 0.26, 0.16); shaft.position.set(sx, 0.16, -0.05);
          pg.add(sole, shaft);
        }
        const wing = new THREE.Mesh(boxGeo, goldMat); wing.scale.set(0.5, 0.06, 0.06); wing.position.set(0, 0.2, -0.05);
        pg.add(wing, makeGlow(0xffd36b, 1.2, 0.5));
      } else {
        const sn = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), new THREE.MeshPhongMaterial({ color: 0x9fe8ff, emissive: 0x2a7aa8, shininess: 100 }));
        sn.scale.set(1, 1, 0.5); pg.add(sn, makeGlow(0x8fe0ff, 1.4, 0.6));
      }
      pg.position.set(c.x, 0.55, c.y);
      world.add(pg);
      c.itemMesh = pg; c.isPower = true;
      gems.push(c);
    } else if (c.item === 'hammer') {
      // buried under the undergrowth: no model is visible until it is picked up
      const hm = new THREE.Group();
      const handle = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: 0x8a5a2a })); handle.scale.set(0.07, 0.5, 0.07);
      const head = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: 0x8c949c })); head.scale.set(0.32, 0.18, 0.18); head.position.y = 0.24;
      hm.add(handle, head); hm.position.set(c.x, 0.55, c.y); hm.visible = false;
      world.add(hm);
      c.itemMesh = hm; c.isPower = true;
      gems.push(c);
    } else if (c.item === 'relic') {
      const r = new THREE.Group();
      const base = new THREE.Mesh(boxGeo, chestWood); base.scale.set(0.74, 0.34, 0.5); base.position.y = 0.17;
      const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.34, -0.25);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.74, 14, 1, false, 0, Math.PI), chestWood);
      lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2; lid.position.set(0, 0, 0.25); lid.scale.set(1, 1, 1);
      lidPivot.add(lid);
      for (const bx of [-0.26, 0.26]) {
        const band = new THREE.Mesh(boxGeo, chestBand); band.scale.set(0.07, 0.36, 0.52); band.position.set(bx, 0.17, 0); r.add(band);
      }
      const lock = new THREE.Mesh(boxGeo, chestBand); lock.scale.set(0.1, 0.12, 0.05); lock.position.set(0, 0.32, 0.26);
      const amber = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xffa23a }));
      amber.position.y = 0.34; amber.visible = false;
      r.add(base, lidPivot, lock, amber, makeGlow(0xffc86b, 1.8, 0.55));
      r.userData = { lidPivot, amber };
      r.position.set(c.x, 0, c.y);
      world.add(r);
      c.itemMesh = r;
      gems.push(c);
      c.isRelic = true;
    } else if (c.item === 'orb') {
      const g = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.4, 10), darkStone); ped.position.y = 0.2;
      const orbM = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12),
        new THREE.MeshBasicMaterial({ color: theme.golem ? theme.golem.glow : 0x9dff7a }));
      orbM.position.y = 0.65;
      const halo = makeGlow(theme.golem.glow, 1.4, 0.8); halo.position.y = 0.65;
      g.add(ped, orbM, halo);
      g.position.set(c.x, 0, c.y);
      world.add(g);
      c.orbObj = { orb: orbM, halo };
      orbs.push(c);
    }

    if (c.bush) {
      const bg = new THREE.Group();
      // a leafy shrub: a lumpy core ringed with feathery fronds that fan outward
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(bushGeo, bushMats[k % 3]);
        const s0 = 0.75 + Math.random() * 0.5;
        m.scale.set(s0, s0 * 0.8, s0);
        m.position.set((Math.random() - 0.5) * 0.35, 0.2 + Math.random() * 0.08, (Math.random() - 0.5) * 0.35);
        m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        bg.add(m);
      }
      const a0 = Math.random() * 6.28;
      for (let k = 0; k < 4; k++) {
        const fr = new THREE.Mesh(frondGeo, frondMat);
        const s = 0.8 + Math.random() * 0.4;
        fr.scale.set(s, s, 1);
        fr.rotation.order = 'YXZ';
        fr.rotation.y = a0 + (k * Math.PI) / 2 + (Math.random() - 0.5) * 0.5;
        fr.rotation.x = -0.45 - Math.random() * 0.25;
        fr.position.set(0, 0.28 + Math.random() * 0.06, 0);
        bg.add(fr);
      }
      bg.position.set(c.x, 0, c.y);
      world.add(bg);
      c.bushMesh = bg;
    }

    if (c.hasBlock) {
      const b = new THREE.Mesh(boulderGeo, blockMat);
      b.rotation.y = Math.PI * 0.0;
      b.position.set(c.x, 0.46, c.y);
      world.add(b);
      c.block = b;
      blockMeshes.push({ mesh: b });
    }

    if (c.t === 'pillar') {
      const g = new THREE.Group();
      const base = new THREE.Mesh(boxGeo, mats.wall); base.scale.set(0.8, 0.22, 0.8); base.position.y = 0.11;
      const shaft = new THREE.Mesh(tallGeo(new THREE.CylinderGeometry(0.3, 0.34, WALL_H - 0.4, 12), UV_V), mats.wall); shaft.position.y = (WALL_H - 0.4) / 2 + 0.2;
      const cap = new THREE.Mesh(boxGeo, mats.wall); cap.scale.set(0.8, 0.2, 0.8); cap.position.y = WALL_H - 0.1;
      g.add(base, shaft, cap);
      g.position.set(c.x, 0, c.y);
      world.add(g);
    }

    if (c.t === 'crumble') {
      const tile = new THREE.Mesh(boxGeo, mats.crumble);
      tile.scale.set(0.96, 0.4, 0.96);
      tile.position.set(c.x, -0.2, c.y);
      world.add(tile);
      c.tile = tile;
    }

    if (c.t === 'door') {
      const alongX = isWall(c.x - 1, c.y) && isWall(c.x + 1, c.y);
      const g = new THREE.Group();
      const slab = new THREE.Mesh(boxGeo, doorMat);
      slab.scale.set(1, WALL_H, 0.3); slab.position.y = WALL_H / 2;
      g.add(slab);
      const lock = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 14), goldMat);
      lock.position.set(0, 1.3, 0.17);
      g.add(lock);
      const lock2 = lock.clone(); lock2.position.z = -0.17; g.add(lock2);
      g.position.set(c.x, 0, c.y);
      if (!alongX) g.rotation.y = Math.PI / 2;
      world.add(g);
      c.door = g;
    }

    if (c.t === 'spike') {
      const g = new THREE.Group();
      g.position.set(c.x, 0, c.y);
      const plate = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: 0x2c2622, emissive: 0x000000 }));
      plate.scale.set(0.92, 0.04, 0.92); plate.position.y = 0.02;
      g.add(plate);
      const sp = new THREE.Group();
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const cone = new THREE.Mesh(coneGeo, spikeMat);
        cone.position.set(a * 0.27, 0, b * 0.27);
        sp.add(cone);
      }
      sp.position.y = -0.32;
      g.add(sp);
      world.add(g);
      c.spike = { off: ((c.x + c.y) % 2) * 1.5, sp, plate, grp: g };
      spikes.push(c);
    }

    if (c.cp) {
      const g = new THREE.Group();
      const add = (m) => { g.add(m); return m; };
      const ped = add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.34, 8), darkStone)); ped.position.y = 0.17;
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x4fe8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const ring = add(new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 36), ringMat)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
      const cryMat = new THREE.MeshPhongMaterial({ color: 0x9fefff, emissive: 0x1a8aa0, shininess: 90, flatShading: true });
      const cry = add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), cryMat)); cry.scale.y = 1.5; cry.position.y = 0.85;
      const glow = add(makeGlow(0x6ff2ff, 2.0, 0.9)); glow.position.y = 0.85;
      const beamMat = new THREE.MeshBasicMaterial({ color: 0x4fe8ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const beam = add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 5, 16, 1, true), beamMat)); beam.position.y = 2.5;
      // flag on a pole
      const pole = add(new THREE.Mesh(boxGeo, darkStone)); pole.scale.set(0.05, 1.5, 0.05); pole.position.set(0.42, 0.75, 0);
      const flagMat = new THREE.MeshBasicMaterial({ color: 0x4fe8ff, side: THREE.DoubleSide });
      const flag = add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), flagMat)); flag.position.set(0.68, 1.3, 0);
      // floating label (always visible, even through walls)
      const lc = document.createElement('canvas'); lc.width = 256; lc.height = 72;
      const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
      const label = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: lt, transparent: true, depthTest: false, fog: false })));
      label.scale.set(1.7, 0.48, 1); label.position.y = 2.15; label.renderOrder = 10;
      const drawLabel = (saved) => {
        const x = lc.getContext('2d'); x.clearRect(0, 0, 256, 72);
        x.fillStyle = saved ? 'rgba(10,50,25,0.88)' : 'rgba(5,35,48,0.88)';
        x.beginPath(); x.roundRect(4, 6, 248, 60, 18); x.fill();
        x.lineWidth = 4; x.strokeStyle = saved ? '#7dff9a' : '#4fe8ff'; x.stroke();
        x.fillStyle = '#fff'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(saved ? '✔ SAVED' : '⚑ CHECKPOINT', 128, 38);
        lt.needsUpdate = true;
      };
      drawLabel(false);
      g.position.set(c.x, 0, c.y);
      world.add(g);
      c.cpObj = { cry, cryMat, glow, ring, ringMat, beam, beamMat, flag, flagMat, label, drawLabel };
      checkpoints.push(c);
    }

    if (c.t === 'exit') {
      const g = new THREE.Group();
      g.position.set(c.x, 0, c.y);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 28), goldMat);
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.06;
      const discMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.38, 28), discMat);
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04;
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, WALL_H, 20, 1, true), beamMat);
      beam.position.y = WALL_H / 2;
      const light = new THREE.PointLight(0xffd070, 6, 7, 2);
      light.position.y = 1.1;
      const lc = document.createElement('canvas'); lc.width = 256; lc.height = 72;
      const lx = lc.getContext('2d');
      lx.fillStyle = 'rgba(60,40,5,0.9)'; lx.beginPath(); lx.roundRect(4, 6, 248, 60, 18); lx.fill();
      lx.lineWidth = 4; lx.strokeStyle = '#ffd36b'; lx.stroke();
      lx.fillStyle = '#fff'; lx.font = 'bold 32px sans-serif'; lx.textAlign = 'center'; lx.textBaseline = 'middle';
      lx.fillText('⬆ EXIT', 128, 38);
      const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
      const exitLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: lt, transparent: true, depthTest: false, fog: false }));
      exitLabel.scale.set(1.5, 0.42, 1); exitLabel.position.y = 2.6; exitLabel.renderOrder = 10;
      g.add(ring, disc, beam, light, exitLabel);
      world.add(g);
      exitCell = c;
      exitObj = { ring, beam, disc, light, discMat, beamMat, exitLabel };
    }
  }

  // Sentinels and boss
  for (const [kind, c] of specials) {
    if (kind === 'sentinel') {
      const g = createSnake({ scale: 1.5 });
      g.root.position.set(c.x, 0, c.y);
      world.add(g.root);
      const horiz = !isWall(c.x + 1, c.y) || !isWall(c.x - 1, c.y);
      sentinels.push({ g, x: c.x, z: c.y, cx: c.x, cy: c.y, tx: c.x, ty: c.y, dx: horiz ? 1 : 0, dy: horiz ? 0 : 1, wait: 0.6, yaw: 0, moving: false });
    } else if (kind === 'boss') {
      const g = createGolem({ body: theme.golem.body, glow: theme.golem.glow, scale: 1.55 });
      g.root.position.set(c.x, 0, c.y);
      world.add(g.root);
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(3, 3),
        new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      decal.rotation.x = -Math.PI / 2; decal.position.y = 0.04; decal.visible = false;
      world.add(decal);
      boss = { g, decal, x: c.x, z: c.y, cx: c.x, cy: c.y, tx: c.x, ty: c.y, spawn: { x: c.x, y: c.y },
        hp: 3, max: 3, stun: 0, slamT: 5, slam: null, awake: false, dead: false, speed: 1.5, yaw: Math.PI, moving: false, name: L.boss || 'Guardian' };
    }
  }
  refreshExit();

  rowRoom = L.map.rowRoom || L.map.map(() => 0);
  roomRanges = [];
  rowRoom.forEach((r, y) => { if (r == null) return; const q = roomRanges[r] || (roomRanges[r] = { z0: y, z1: y }); q.z0 = Math.min(q.z0, y); q.z1 = Math.max(q.z1, y); });
  curRoom = roomOfRow(start.y) ?? 0; wallRoom = -1; clip.snap = true;
  totalGems = gems.filter((c) => !c.isRelic && !c.isPower).length;
  exitNeed = Math.max(5, Math.ceil(totalGems * 0.45));
  P.pos.set(start.x, 0, start.y);
  P.yaw = Math.PI;
  P.speed = 0; P.path = []; P.idx = 0; P.stepping = false; P.push = null; P.pending = null;
  P.hearts = 3; P.keys = 0; P.gems = 0; P.relic = false; P.inv = 0; P.hits = 0; P.retries = 0; P.boots = 0; P.snow = 0; P.freeze = 0; P.hammer = !!save.hammer || L.hammerMode === 'owned';
  P.lastSafe = { x: start.x, y: start.y };
  P.respawn = { x: start.x, y: start.y };
  P.cur = cells[start.y][start.x];
  marker.visible = false;
  explorer.root.position.copy(P.pos);
  explorer.root.rotation.y = P.yaw;
  cam.focus.set(start.x, 0.6, start.y);
  cam.yaw = cam.yawT = 0; cam.curDist = 12; clip.snap = true; cam.focus.set(start.x, 0, start.y);
  cam.shake = 0;
  updateHUD();
  $('#bossBar').classList.add('hidden');
}

function refreshExit() {
  setExitSealed(exitNeed > 0 && P.gems < exitNeed || !!(boss && !boss.dead));
}
function setExitSealed(sealed) {
  if (!exitObj) return;
  exitObj.sealed = sealed;
  const col = sealed ? 0xff3a2a : 0xffd36b;
  exitObj.discMat.color.setHex(col);
  exitObj.beamMat.color.setHex(col);
  exitObj.light.color.setHex(sealed ? 0xff4a30 : 0xffd070);
}

/* ------------------------------------------------------------------ */
/*  Pathfinding (8-way Dijkstra over the tile grid)                    */
/* ------------------------------------------------------------------ */
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function canPushInto(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const c = cells[y][x];
  if (c.block) return false;
  if (c.t === 'pit' || (c.t === 'spike' && c.spike)) return true;
  return c.t === 'floor' && !c.item && !c.cp;
}

function isClear(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const c = cells[y][x];
  return (c.t === 'floor' || c.t === 'exit') && !c.block;
}

function stepCost(x, y, dx, dy) {
  const nx = x + dx, ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= W || ny >= H) return null;
  const c = cells[ny][nx];
  const diag = dx !== 0 && dy !== 0;
  let cost = diag ? 1.414 : 1;
  if (c.t === 'wall' || c.t === 'pit' || c.t === 'pillar') return null;
  if (c.t === 'crack') return (P.hammer && crackDest === c && !diag) ? 3 : null;
  if (c.t === 'door' && !c.open && P.keys <= 0) return null;
  if (c.t === 'door' && diag) return null;
  if (c.t === 'crumble') { if (diag) return null; cost += 1; }
  if (c.block) {
    if (diag || !canPushInto(nx + dx, ny + dy)) return null;
    cost += 2;
  }
  if (c.t === 'spike') { if (diag) return null; cost += 3; }
  if (c.trap) cost += 2;
  if (c.fires) cost += 3;
  if (diag && (!isClear(x + dx, y) || !isClear(x, y + dy))) return null;
  return cost;
}

function dijkstra(sx, sy) {
  const dist = new Float32Array(W * H).fill(Infinity);
  const prev = new Int32Array(W * H).fill(-1);
  const done = new Uint8Array(W * H);
  dist[sy * W + sx] = 0;
  for (;;) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; best = i; }
    if (best < 0) break;
    done[best] = 1;
    const x = best % W, y = (best / W) | 0;
    for (const [dx, dy] of DIRS) {
      const c = stepCost(x, y, dx, dy);
      if (c === null) continue;
      const ni = (y + dy) * W + (x + dx);
      if (bd + c < dist[ni]) { dist[ni] = bd + c; prev[ni] = best; }
    }
  }
  return { dist, prev };
}

function planPath(tx, ty) {
  const sx = Math.round(P.pos.x), sy = Math.round(P.pos.z);
  const { dist, prev } = dijkstra(sx, sy);
  let goal = ty * W + tx;
  if (!isFinite(dist[goal])) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < dist.length; i++) {
      if (!isFinite(dist[i])) continue;
      const d = Math.hypot((i % W) - tx, ((i / W) | 0) - ty) * 10 + dist[i] * 0.01;
      if (d < bd) { bd = d; best = i; }
    }
    goal = best;
  }
  if (goal < 0) return [];
  const out = [];
  for (let n = goal; n !== -1; n = prev[n]) out.push([n % W, (n / W) | 0]);
  out.reverse();
  return out;
}

function setDestination(tx, ty) {
  if (P.push) { P.pending = { tx, ty }; return; }
  const dc = cells[ty] && cells[ty][tx];
  crackDest = dc && dc.t === 'crack' ? dc : null;
  const path = planPath(tx, ty);
  crackDest = null;
  if (path.length < 2) { P.path = []; marker.visible = false; return; }
  let idx = 0;
  const [x0, y0] = path[0], [x1, y1] = path[1];
  const dot = (x1 - x0) * (P.pos.x - x0) + (y1 - y0) * (P.pos.z - y0);
  if (dot > 0.05) idx = 1;
  P.path = path; P.idx = idx; P.stepping = false;
  P.pd = Infinity; if (P.speed < 0.8) P.dir = null;   // standing start: aim straight; moving: keep heading and curve
  const last = path[path.length - 1];
  marker.position.set(last[0], 0.04, last[1]);
  marker.visible = true;
  marker.userData.t = 0;
}

function stopPath() {
  P.path = []; P.idx = 0; P.stepping = false; marker.visible = false;
}

/* ------------------------------------------------------------------ */
/*  Spikes                                                             */
/* ------------------------------------------------------------------ */
const spPhase = (c) => (((gameTime + c.spike.off) % SP_PERIOD) + SP_PERIOD) % SP_PERIOD;
const spikeDangerous = (c) => { const p = spPhase(c); return p >= 2.0 && p < 2.9; };

function updateSpikes() {
  for (const c of spikes) {
    const p = spPhase(c);
    const s = c.spike;
    let y = -0.32, warn = 0;
    if (p < 1.7) y = -0.32;
    else if (p < 2.0) { warn = (p - 1.7) / 0.3; y = -0.32 + warn * 0.12; }
    else if (p < 2.15) y = -0.2 + ((p - 2.0) / 0.15) * 0.42;
    else if (p < 2.85) y = 0.22;
    else y = 0.22 - ((p - 2.85) / 0.15) * 0.54;
    s.sp.position.y = y;
    s.sp.position.x = warn > 0 ? (Math.random() - 0.5) * 0.03 : 0;
    s.plate.material.emissive.setRGB(warn * 0.6 + (p >= 2.0 && p < 2.9 ? 0.35 : 0), 0, 0);
    const up = p >= 2.0 && p < 2.15;
    if (up && !s.fired && state === 'play' && Math.hypot(c.x - P.pos.x, c.y - P.pos.z) < 6) sfx('spike');
    s.fired = up;
  }
}

/* ------------------------------------------------------------------ */
/*  Fire jets: a statue in the wall breathes flame along its passage    */
/* ------------------------------------------------------------------ */
const FIRE_PERIOD = 3.2;
const firePhase = (f) => (((gameTime + f.off) % FIRE_PERIOD) + FIRE_PERIOD) % FIRE_PERIOD;
const fireOn = (f) => { const p = firePhase(f); return p >= 2.0 && p < 2.9; };
const fireBlocked = (f) => { const p = firePhase(f); return p >= 0.8 && p < 3.0; };   // too late to cross safely

function setupFires() {
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const stone = new THREE.MeshLambertMaterial({ color: 0x4a4540, emissive: 0x000000 });
  let n = 0;
  for (const row of cells) for (const c of row) {
    if (!c.fire) continue;
    let dx = 0, dz = 0;
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = cells[c.y + az] && cells[c.y + az][c.x + ax];
      if (nc && nc.t !== 'wall' && nc.t !== 'pillar') { dx = ax; dz = az; break; }
    }
    if (!dx && !dz) continue;
    const len = 3;
    const f = { x: c.x, z: c.y, dx, dz, len, off: n++ * 1.1, stone, grp: new THREE.Group(), flames: [], tiles: [] };
    // carved snarling face set into the wall, facing the passage
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.62), stone.clone());
    head.position.set(c.x + dx * 0.42, 0.34, c.y + dz * 0.42);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.2 + Math.abs(dz) * 0.2, 0.16, 0.2 + Math.abs(dx) * 0.2), new THREE.MeshBasicMaterial({ color: 0x2a0a00 }));
    mouth.position.set(c.x + dx * 0.74, 0.32, c.y + dz * 0.74);
    f.head = head; f.mouth = mouth;
    f.grp.add(head, mouth);
    for (let i = 1; i <= len; i++) {
      const fl = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.15, 7), flameMat);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.8, 7), coreMat);
      outer.position.y = 0.58; core.position.y = 0.4;
      fl.add(outer, core);
      fl.position.set(c.x + dx * (i + 0.05), 0, c.y + dz * (i + 0.05));
      fl.visible = false;
      f.grp.add(fl); f.flames.push(fl);
      const tc = cells[c.y + dz * i] && cells[c.y + dz * i][c.x + dx * i];
      if (tc && tc.t !== 'wall') { (tc.fires = tc.fires || []).push(f); f.tiles.push(tc); }
    }
    world.add(f.grp);
    fires.push(f);
  }
}

function updateFires(dt) {
  for (const f of fires) {
    const p = firePhase(f);
    const warn = p >= 1.5 && p < 2.0 ? (p - 1.5) / 0.5 : (p >= 2.0 && p < 2.9 ? 1 : 0);
    f.mouth.material.color.setRGB(0.16 + warn * 0.84, 0.04 + warn * 0.3, 0.0);
    f.head.material.emissive.setRGB(warn * 0.5, warn * 0.12, 0);
    f.head.position.x = f.x + f.dx * 0.42 + (warn > 0 && warn < 1 ? (Math.random() - 0.5) * 0.02 : 0);
    // flames grow outward at the start, shrink away at the end
    const on = p >= 2.0 && p < 3.0;
    const ext = !on ? 0 : p < 2.25 ? (p - 2.0) / 0.25 : p > 2.8 ? Math.max(0, (3.0 - p) / 0.2) : 1;
    f.flames.forEach((fl, i) => {
      const show = on && ext > i / f.len;
      fl.visible = show;
      if (show) {
        const fk = 0.85 + Math.random() * 0.4;
        fl.scale.set(1, fk * Math.min(1, ext * f.len - i + 0.3), 1);
      }
    });
    if (state === 'play' && P.inv <= 0 && fireOn(f)) {
      const along = (P.pos.x - f.x) * f.dx + (P.pos.z - f.z) * f.dz;
      const lat = f.dx ? Math.abs(P.pos.z - f.z) : Math.abs(P.pos.x - f.x);
      if (lat < 0.42 && along > 0.5 && along < ext * f.len + 0.55) { hurt('fire'); break; }
    }
  }
}

// Is it safe to start crossing a run of `n` spike tiles right now?
function spikeRunSafe(c, n) {
  const p = spPhase(c);
  return p < 1.3 && p + 0.32 * n + 0.2 < 1.95;
}

/* ------------------------------------------------------------------ */
/*  Player update                                                      */
/* ------------------------------------------------------------------ */
function isPlain(c) { return c.t === 'floor' && !c.block && !c.cp; }

function beginStep() {
  const [cx, cy] = P.path[P.idx];
  const c = cells[cy][cx];
  const fx = Math.round(P.pos.x), fy = Math.round(P.pos.z);

  if (c.t === 'pit' || c.t === 'wall' || c.t === 'pillar') { stopPath(); return false; }

  if (c.t === 'crack') {
    if (!P.hammer) { stopPath(); return false; }
    if (!c.breaking) {
      c.breaking = true;
      sfx('crack');
      toast('The wall shudders...');
      anims.push({ type: 'crack', c, t: 0 });
    }
    return false;
  }

  if (c.t === 'door' && !c.open) {
    if (!c.opening) {
      if (P.keys > 0) {
        P.keys--; c.opening = true; sfx('door'); updateHUD();
        anims.push({ type: 'door', c, t: 0 });
      } else {
        toast('Locked! Find a key.'); sfx('locked'); stopPath(); return false;
      }
    }
    return false;
  }

  if (c.block) {
    const dx = cx - fx, dy = cy - fy;
    if ((dx && dy) || (Math.abs(dx) + Math.abs(dy)) !== 1 || !canPushInto(cx + dx, cy + dy)) {
      toast("It won't budge."); sfx('locked'); stopPath(); return false;
    }
    P.push = { block: c.block, dx, dy, from: c, to: cells[cy + dy][cx + dx] };
    sfx('push');
  }

  if (c.t === 'spike') {
    let n = 0;
    for (let k = P.idx; k < P.path.length; k++) {
      const [sx, sy] = P.path[k];
      if (cells[sy][sx].t === 'spike') n++; else if (n) break;
    }
    if (!spikeRunSafe(c, Math.max(1, n))) return false;
  }

  if (c.fires && !(P.cur && P.cur.fires && P.cur.fires.some((f) => c.fires.includes(f)))) {
    if (c.fires.some(fireBlocked)) return false;   // wait for the flames to die before stepping into the line
  }

  P.stepping = true;
  return true;
}

function arrive() {
  const [cx, cy] = P.path[P.idx];
  const c = cells[cy][cx];
  P.stepping = false;

  if (P.push) {
    const { block, dx, dy, from, to } = P.push;
    from.block = null;
    block.position.set(to.x, 0.46, to.y);
    if (to.t === 'pit') {
      to.t = 'floor'; to.filled = true;
      anims.push({ type: 'sink', mesh: block, t: 0, y0: 0.46 });
      sfx('thud');
    } else if (to.t === 'spike' && to.spike) {
      // a stone wedged into the spikes jams them for good
      spikes = spikes.filter((q) => q !== to);
      world.remove(to.spike.grp); to.spike = null; to.t = 'floor';
      anims.push({ type: 'sink', mesh: block, t: 0, y0: 0.46 });
      burst(to.x, 0.3, to.y, 0xc9cfd6, 14); sfx('thud');
      toast('The stone jams the spikes!', 1600);
    } else {
      to.block = block;
      // squash any snake caught under it
      for (let k = sentinels.length - 1; k >= 0; k--) {
        const sn = sentinels[k];
        if (Math.hypot(sn.x - to.x, sn.z - to.y) < 0.75) {
          world.remove(sn.g.root); sentinels.splice(k, 1);
          burst(to.x, 0.3, to.y, 0x58c24a, 16); sfx('thud'); toast('Snake squashed!', 1400);
        }
      }
    }
    P.push = null;
  }

  if (c.bushMesh) clearBush(c);
  if (c.trap && !c.trapBusy) dropRock(c);
  if (c.item && c.itemMesh) collect(c);
  if (c.item === 'orb') activateOrb(c);
  if (c.cp && !c.active) activateCheckpoint(c);

  if (P.cur && P.cur !== c && P.cur.t === 'crumble') crumble(P.cur);
  P.cur = c;
  if (c.t === 'floor') P.lastSafe = { x: cx, y: cy };
  P.idx++;

  if (c.t === 'exit') {
    if (boss && !boss.dead) {
      toast('The portal is sealed by the guardian!'); sfx('locked'); stopPath(); return;
    }
    if (P.gems < exitNeed) {
      toast(`🔒 The gate needs ${exitNeed} diamonds — ${exitNeed - P.gems} more!`, 2600); sfx('locked'); stopPath(); return;
    }
    win(); return;
  }

  if (P.idx >= P.path.length) {
    stopPath();
    if (P.pending) { const p = P.pending; P.pending = null; setDestination(p.tx, p.ty); }
  } else if (P.pending) {
    const p = P.pending; P.pending = null; setDestination(p.tx, p.ty);
  }
}

function dropRock(c) {
  c.trapBusy = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.46, 24), new THREE.MeshBasicMaterial({ color: 0xff4a2a, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(c.x, 0.04, c.y); world.add(ring);
  const rock = new THREE.Mesh(boulderGeo, blockMat); rock.scale.setScalar(0.85); rock.position.set(c.x, 5, c.y); world.add(rock);
  sfx('spike');
  anims.push({ type: 'rock', c, ring, rock, t: 0, hit: false });
}

function clearBush(c) {
  const bg = c.bushMesh; c.bushMesh = null;
  burst(c.x, 0.35, c.y, 0x58c24a, 10);
  anims.push({ type: 'shrink', mesh: bg, t: 0 });
}

function crumble(c) {
  if (c.crumbling) return;
  c.crumbling = true;
  sfx('crumble');
  anims.push({ type: 'crumble', c, t: 0, vy: 0 });
}

function collect(c) {
  const m = c.itemMesh;
  const color = c.item === 'gem' ? 0x6ff2ff : c.item === 'snow' ? 0x9fe8ff : 0xffd25a;
  if (c.item === 'hammer') m.visible = true;
  burst(c.x, 0.6, c.y, color, c.item === 'relic' ? 40 : c.item === 'gem' ? 16 : 22);
  if (c.item === 'relic') {
    m.userData.amber.visible = true;
    anims.push({ type: 'chest', mesh: m, t: 0 });
  } else world.remove(m);
  c.itemMesh = null;
  if (c.item === 'gem') { P.gems++; sfx('gem'); }
  else if (c.item === 'relic') { P.relic = true; sfx('secret'); toast('✦ Treasure chest opened! ✦', 2800); }
  else if (c.item === 'boots') { P.boots = 14; sfx('secret'); toast('👟 Speed boots! Run faster for 14 seconds.', 2200); }
  else if (c.item === 'snow') { P.snow++; sfx('key'); toast('❄ Snowflake! Tap ❄ to freeze the snakes.', 2600); }
  else if (c.item === 'hammer') { P.hammer = true; save.hammer = true; writeSave(); sfx('secret'); burst(c.x, 0.6, c.y, 0xffd25a, 30); toast('🔨 A hidden hammer! Tap a cracked wall to smash it.', 3600); }
  else if (c.item === 'key') { P.keys++; sfx('key'); toast('Key found!'); }
  c.item = null;
  if (c.isRelic) gems = gems.filter((g) => g !== c);
  updateHUD();
}

function activateCheckpoint(c) {
  c.active = true;
  P.respawn = { x: c.x, y: c.y };
  const o = c.cpObj;
  o.cryMat.color.setHex(0xa8ffb8); o.cryMat.emissive.setHex(0x1a9a40);
  o.ringMat.color.setHex(0x7dff9a); o.beamMat.color.setHex(0x7dff9a); o.flagMat.color.setHex(0x7dff9a);
  o.glow.material.color.setHex(0x7dff9a);
  o.drawLabel(true);
  burst(c.x, 0.8, c.y, 0x7dff9a, 40);
  burst(c.x, 0.2, c.y, 0xffffff, 16);
  sfx('checkpoint');
  toast('✔ CHECKPOINT SAVED — you will restart here', 2600);
}

/* ------------------------------------------------------------------ */
/*  Sentinels + boss                                                   */
/* ------------------------------------------------------------------ */
function sentOK(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const c = cells[y][x];
  return c.t === 'floor' && !c.block && !c.cp;
}

function updateSentinels(dt) {
  for (const s of sentinels) {
    if (P.freeze > 0) { s.g.animate(dt, 0); continue; }
    let mode = 'walk';
    if (s.wait > 0) { s.wait -= dt; mode = 'idle'; s.moving = false; }
    else {
      if (!s.moving) {
        const nx = s.cx + s.dx, ny = s.cy + s.dy;
        if (sentOK(nx, ny)) { s.tx = nx; s.ty = ny; s.moving = true; }
        else { s.dx = -s.dx; s.dy = -s.dy; s.wait = 0.55; }
      }
      if (s.moving) {
        const ddx = s.tx - s.x, ddz = s.ty - s.z;
        const d = Math.hypot(ddx, ddz), step = 1.7 * dt;
        if (step >= d) { s.x = s.tx; s.z = s.ty; s.cx = s.tx; s.cy = s.ty; s.moving = false; }
        else { s.x += ddx / d * step; s.z += ddz / d * step; }
        s.yaw = Math.atan2(ddx, ddz);
      }
    }
    s.g.root.position.set(s.x, 0, s.z);
    s.g.root.rotation.y = s.yaw;
    s.g.animate(dt, mode === 'walk' ? 1.7 : 0);
    if (state === 'play' && P.inv <= 0 && Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 0.7) hurt('sentinel');
  }
}

function bossOK(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const c = cells[y][x];
  if (c.block) return false;
  return c.t === 'floor' || c.t === 'spike' || c.t === 'crumble' || (c.t === 'door' && c.open);
}

function bossNextCell() {
  const sx = boss.cx, sy = boss.cy;
  const px = Math.round(P.pos.x), py = Math.round(P.pos.z);
  if (sx === px && sy === py) return null;
  const prev = new Map([[sy * W + sx, -1]]);
  const q = [[sx, sy]];
  let goal = null, bestD = Infinity, bestK = -1;
  for (let qi = 0; qi < q.length; qi++) {
    const [x, y] = q[qi];
    const d = Math.abs(x - px) + Math.abs(y - py);
    if (d < bestD) { bestD = d; bestK = y * W + x; }
    if (x === px && y === py) { goal = y * W + x; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = ny * W + nx;
      if (prev.has(k) || !bossOK(nx, ny)) continue;
      prev.set(k, y * W + x);
      q.push([nx, ny]);
    }
  }
  let k = goal != null ? goal : bestK;
  if (k === sy * W + sx) return null;
  while (prev.get(k) !== sy * W + sx) k = prev.get(k);
  return [k % W, (k / W) | 0];
}

function updateBoss(dt, t) {
  if (!boss) return;
  const b = boss;
  b.decal.visible = !!b.slam;
  if (b.dead) {
    b.deathT = (b.deathT || 0) + dt;
    const k = Math.min(1, b.deathT / 1.2);
    b.g.root.scale.setScalar(Math.max(0.001, 1 - k * k));
    b.g.root.position.y = -k * 1.2;
    if (k >= 1) b.g.root.visible = false;
    return;
  }
  const dP = Math.hypot(P.pos.x - b.x, P.pos.z - b.z);
  if (!b.awake) {
    if (state === 'play' && dP < 9) {
      b.awake = true;
      $('#bossBar').classList.remove('hidden');
      updateBossBar();
      toast(`${b.name} awakens!`, 2400);
      sfx('slam');
      cam.shake = 0.4;
    } else { b.g.animate(dt, 0, 'idle'); return; }
  }

  let mode = 'walk';
  b.slamT -= dt;
  if (b.stun > 0) {
    b.stun -= dt; mode = 'stun'; b.moving = false;
  } else if (b.slam) {
    b.slam.t -= dt; mode = 'slam';
    b.decal.position.set(b.slam.cx, 0.04, b.slam.cy);
    b.decal.material.opacity = 0.25 + 0.25 * Math.sin(t * 30) + (1 - b.slam.t) * 0.2;
    if (b.slam.t <= 0) {
      if (state === 'play' && Math.abs(P.pos.x - b.slam.cx) <= 1.55 && Math.abs(P.pos.z - b.slam.cy) <= 1.55 && P.inv <= 0) hurt('boss');
      burst(b.slam.cx, 0.2, b.slam.cy, 0xff8a40, 30);
      sfx('slam'); cam.shake = 0.5;
      b.slam = null;
      b.slamT = 5.5 - 0.6 * (b.max - b.hp);
      b.stun = 0.5;
    }
  } else {
    if (b.slamT <= 0 && dP < 6 && state === 'play') {
      b.slam = { t: 1.1, cx: Math.round(P.pos.x), cy: Math.round(P.pos.z) };
      sfx('slamwarn');
    }
    if (!b.moving) {
      const nxt = bossNextCell();
      if (nxt) { b.tx = nxt[0]; b.ty = nxt[1]; b.moving = true; }
    }
    if (b.moving) {
      const ddx = b.tx - b.x, ddz = b.ty - b.z;
      const d = Math.hypot(ddx, ddz), step = b.speed * dt;
      if (step >= d) { b.x = b.tx; b.z = b.ty; b.cx = b.tx; b.cy = b.ty; b.moving = false; cam.shake = Math.max(cam.shake, 0.08); }
      else { b.x += ddx / d * step; b.z += ddz / d * step; }
      let da = Math.atan2(ddx, ddz) - b.yaw;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      b.yaw += da * Math.min(1, dt * 6);
    }
    if (state === 'play' && P.inv <= 0 && Math.hypot(P.pos.x - b.x, P.pos.z - b.z) < 0.95) hurt('boss');
  }
  b.g.root.position.set(b.x, 0, b.z);
  b.g.root.rotation.y = b.yaw;
  b.g.animate(dt, b.moving ? b.speed : 0, mode);
}

function activateOrb(c) {
  if (c.orbUsed) return;
  c.orbUsed = true;
  c.item = null;
  c.orbObj.orb.material.color.setHex(0x333333);
  c.orbObj.halo.material.opacity = 0.05;
  if (!boss || boss.dead) return;
  boss.hp--;
  boss.stun = 3.2;
  boss.slam = null;
  boss.speed = 1.5 + 0.45 * (boss.max - boss.hp);
  boss.awake = true;
  lightning(c.x, 1.0, c.y, boss.x, 1.7, boss.z);
  burst(boss.x, 1.5, boss.z, 0x9df6ff, 30);
  sfx('zap'); cam.shake = 0.35;
  toast(boss.hp > 0 ? `Direct hit! ${boss.hp} more.` : 'Final blow!', 1600);
  updateBossBar();
  if (boss.hp <= 0) killBoss();
}

function killBoss() {
  boss.dead = true;
  boss.slam = null;
  burst(boss.x, 1.2, boss.z, 0xffd25a, 60);
  sfx('boom'); cam.shake = 0.9;
  refreshExit();
  setTimeout(() => { $('#bossBar').classList.add('hidden'); toast('The guardian crumbles! The portal opens.', 3000); }, 400);
}

function updateBossBar() {
  if (!boss) return;
  $('#bossName').textContent = boss.name;
  $('#bossPips').innerHTML = [0, 1, 2].map((i) => `<span class="${i < boss.hp ? 'on' : ''}"></span>`).join('');
}

function lightning(x1, y1, z1, x2, y2, z2) {
  const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
  const m = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0x9df6ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.scale.set(0.1, 0.1, len);
  m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  m.lookAt(x2, y2, z2);
  scene.add(m);
  fxList.push({ m, life: 0.5 });
}

function updatePlayer(dt) {
  P.inv = Math.max(0, P.inv - dt);
  const hadBoots = P.boots > 0;
  P.boots = Math.max(0, (P.boots || 0) - dt);
  if (hadBoots !== P.boots > 0) $('#bootsIcon').classList.toggle('hidden', !(P.boots > 0));
  else if (P.boots > 0 && $('#bootsIcon').classList.contains('hidden')) $('#bootsIcon').classList.remove('hidden');
  P.freeze = Math.max(0, (P.freeze || 0) - dt);
  let moving = false;

  if (state === 'play' && P.path.length && P.idx < P.path.length) {
    if (!P.stepping) beginStep();
    if (P.stepping) {
      const [cx, cy] = P.path[P.idx];
      const dx = cx - P.pos.x, dz = cy - P.pos.z;
      const dist = Math.hypot(dx, dz);
      const last = P.idx === P.path.length - 1;
      const vmax = (P.push ? PUSH_SPEED : RUN_SPEED) * (P.boots > 0 ? 1.55 : 1);
      let desired = vmax;
      if (last) desired = Math.max(1.2, vmax * Math.min(1, dist / 0.8));
      P.speed += (desired - P.speed) * Math.min(1, dt * 9);
      const step = P.speed * dt;

      const nxt = P.path[P.idx + 1];
      // Plain floor -> plain floor: round the corner instead of stopping to aim at every tile centre.
      const smooth = !P.push && !!nxt && isPlain(cells[cy][cx]) && isPlain(cells[nxt[1]][nxt[0]]);
      let ux = dist > 0.0001 ? dx / dist : 0, uz = dist > 0.0001 ? dz / dist : 0;
      if (smooth) {
        const nx = nxt[0] - cx, nz = nxt[1] - cy, nl = Math.hypot(nx, nz) || 1;
        const b = Math.max(0, 1 - dist / 0.7) * 0.55;   // lean toward the next leg as the corner nears
        ux = ux * (1 - b) + (nx / nl) * b; uz = uz * (1 - b) + (nz / nl) * b;
        const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
      }
      // Heading eases toward the wanted direction (no hard snaps); exact aim for pushes/specials.
      if (!P.dir) P.dir = { x: ux, z: uz };
      const tk = smooth ? 1 - Math.exp(-dt * 13) : 1;
      P.dir.x += (ux - P.dir.x) * tk; P.dir.z += (uz - P.dir.z) * tk;
      const dl = Math.hypot(P.dir.x, P.dir.z) || 1; P.dir.x /= dl; P.dir.z /= dl;

      const growing = dist > (P.pd ?? Infinity) + 1e-4 && dist < 0.5;   // sailed past the centre while curving
      P.pd = dist;
      const early = smooth && !cells[cy][cx].cp && (dist < 0.32 || growing);
      if (early) {
        arrive(); P.pd = Infinity;
      } else if (step >= dist && !(smooth && dist > 0.32)) {
        P.pos.x = cx; P.pos.z = cy;
        arrive(); P.pd = Infinity;
      } else if (dist > 0.0001) {
        P.pos.x += P.dir.x * step;
        P.pos.z += P.dir.z * step;
      }
      if (P.dir.x || P.dir.z) {
        const ty = Math.atan2(P.dir.x, P.dir.z);
        let d = ty - P.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        P.yaw += d * (1 - Math.exp(-dt * 12));
      }
      moving = true;
      if (P.push) P.push.block.position.set(P.pos.x + P.push.dx, 0.46, P.pos.z + P.push.dy);
    }
  }
  if (!moving) P.speed = Math.max(0, P.speed - dt * 18);

  if (state === 'play' && P.inv <= 0) {
    for (const c of spikes) {
      if (spikeDangerous(c) && Math.abs(P.pos.x - c.x) < 0.42 && Math.abs(P.pos.z - c.y) < 0.42) { hurt('spike'); break; }
    }
  }

  let mode = 'idle';
  if (P.push) mode = 'push';
  if (state === 'won') mode = 'cheer';
  else if (climbLevel && !P.push) mode = 'climb';
  explorer.animate(dt, moving ? P.speed : 0, mode);
  const stepN = Math.floor((explorer.root.userData.phase || 0) / Math.PI);
  if (moving && stepN !== lastStepN && P.speed > 1) sfx('step');
  lastStepN = stepN;
  if (climbLevel && state !== 'won') {
    // hang on the wall facing the viewer: head up the screen, leaning into the direction of travel
    const leanT = moving && P.dir ? -P.dir.x * 0.3 : 0;
    P.lean = (P.lean || 0) + (leanT - (P.lean || 0)) * Math.min(1, dt * 8);
    explorer.root.position.set(P.pos.x, 0.32, P.pos.z + 0.42);
    explorer.root.rotation.set(-Math.PI / 2, 0, P.lean);
    explorer.setClimb(true);
  } else {
    explorer.root.position.set(P.pos.x, 0, P.pos.z);
    explorer.root.rotation.set(0, P.yaw, 0);
    explorer.setClimb(false);
  }
  if (P.inv > 0 && state === 'play') explorer.root.visible = Math.floor(P.inv * 14) % 2 === 0;
  else explorer.root.visible = true;
}

function hurt(kind) {
  P.hearts--; P.hits = (P.hits || 0) + 1;
  P.inv = 1.8;
  sfx('hurt');
  cam.shake = Math.max(cam.shake, 0.25);
  const f = $('#flash'); f.classList.add('on');
  setTimeout(() => f.classList.remove('on'), 90);
  updateHUD();
  if (P.hearts <= 0) {
    state = 'dead';
    stopPath();
    setTimeout(() => { if (state === 'dead') show('#dead'); }, 700);
    return;
  }
  stopPath(); P.speed = 0; P.push = null;
  const tgt = kind === 'boss' ? P.respawn : P.lastSafe;
  P.pos.set(tgt.x, 0, tgt.y);
  P.cur = cells[tgt.y][tgt.x];
  if (kind === 'boss' && boss && !boss.dead) resetBoss(1.5);
  toast(kind === 'rock' ? 'A stone fell on you! Keep moving.' : kind === 'spike' ? 'Ouch! Watch the spikes.' : kind === 'sentinel' ? 'A snake bit you!' : kind === 'fire' ? 'Burned! Time your run past the flames.' : 'The guardian hit you!');
}

function resetBoss(stun) {
  boss.x = boss.cx = boss.tx = boss.spawn.x;
  boss.z = boss.cy = boss.ty = boss.spawn.y;
  boss.moving = false; boss.slam = null; boss.stun = stun; boss.slamT = 4;
}

function continueRun() {
  P.retries = (P.retries || 0) + 1;
  P.hearts = 3; P.inv = 2.5; P.speed = 0; P.push = null;
  stopPath();
  P.pos.set(P.respawn.x, 0, P.respawn.y);
  P.cur = cells[P.respawn.y][P.respawn.x];
  P.lastSafe = { x: P.respawn.x, y: P.respawn.y };
  if (boss && !boss.dead) resetBoss(2);
  updateHUD();
  state = 'play';
  show(null);
  toast('Back at the last checkpoint');
}

function win() {
  stopPath();
  state = 'won';
  sfx('win');
  burst(P.pos.x, 1.0, P.pos.z, 0xffd25a, 40);
  const ratio = totalGems ? P.gems / totalGems : 1;
  const stars = ratio >= 1 ? 3 : ratio >= 0.5 ? 2 : 1;
  save.stars[levelIndex] = Math.max(save.stars[levelIndex] || 0, stars);
  if (P.relic) save.relics[levelIndex] = true;
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length - 1, levelIndex + 1));
  writeSave();
  setTimeout(() => {
    $('#stars').innerHTML = [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
    const lastLevel = levelIndex + 1 >= LEVELS.length;
    const rows = [
      ['💎', 'Diamonds', `${P.gems}/${totalGems}`, P.gems >= totalGems],
      ['🔴', 'Red diamonds', `${P.relic ? relicTotal : 0}/${relicTotal}`, !relicTotal || P.relic],
      ['⚔️', 'Hits', `${P.hits || 0}`, !P.hits],
      ['↩️', 'Retries', `${P.retries || 0}`, !P.retries],
    ];
    $('#tally').innerHTML = rows.map(([i, n, v, ok], k) => `<div class="trow" style="animation-delay:${k * 0.25}s"><span>${i}</span><b>${n}</b><em>${v}</em><u class="${ok ? 'perfect' : ''}">${ok ? 'PERFECT' : ''}</u></div>`).join('');
    $('#summary').textContent = lastLevel ? 'Every temple conquered!' : '';
    $('#nextBtn').style.display = lastLevel ? 'none' : '';
    show('#complete');
  }, 1500);
}

/* ------------------------------------------------------------------ */
/*  Particles + animations                                             */
/* ------------------------------------------------------------------ */
const parts = [];
const partGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
const partMats = {};
function burst(x, y, z, color, n = 14) {
  const mat = partMats[color] || (partMats[color] = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(partGeo, mat);
    m.position.set(x, y, z);
    scene.add(m);
    parts.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3 + 1, (Math.random() - 0.5) * 3), life: 0.8 });
  }
}

function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    p.v.y -= 7 * dt;
    p.m.position.addScaledVector(p.v, dt);
    p.m.scale.setScalar(Math.max(0.01, p.life / 0.8));
    if (p.life <= 0) { scene.remove(p.m); parts.splice(i, 1); }
  }
  for (let i = fxList.length - 1; i >= 0; i--) {
    const f = fxList[i];
    f.life -= dt;
    f.m.material.opacity = Math.max(0, f.life * 2);
    if (f.life <= 0) { scene.remove(f.m); f.m.material.dispose(); fxList.splice(i, 1); }
  }
}

function updateAnims(dt) {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    a.t += dt;
    if (a.type === 'rock') {
      const fall = 0.95;
      if (a.t < fall) {
        const k = a.t / fall;
        a.rock.position.y = 5 - (5 - 0.4) * k * k;
        a.ring.material.opacity = 0.5 + 0.5 * Math.abs(Math.sin(a.t * 14));
      } else if (!a.hit) {
        a.hit = true; a.rock.position.y = 0.4;
        burst(a.c.x, 0.3, a.c.y, 0xb8ad94, 18); sfx('thud'); cam.shake = Math.max(cam.shake, 0.3);
        if (state === 'play' && P.inv <= 0 && Math.abs(P.pos.x - a.c.x) < 0.55 && Math.abs(P.pos.z - a.c.y) < 0.55) hurt('rock');
      } else if (a.t > fall + 0.7) {
        const k = Math.min(1, (a.t - fall - 0.7) / 0.3);
        a.rock.scale.setScalar(0.85 * (1 - k)); a.ring.visible = false;
        if (k >= 1) { world.remove(a.rock); world.remove(a.ring); a.ring.geometry.dispose(); a.c.trapBusy = false; anims.splice(i, 1); }
      }
    } else if (a.type === 'chest') {
      const k = Math.min(1, a.t / 0.5);
      a.mesh.userData.lidPivot.rotation.x = -k * 1.9;
      a.mesh.userData.amber.position.y = 0.34 + k * 0.5 + Math.sin(a.t * 6) * 0.03;
      a.mesh.userData.amber.rotation.y += dt * 4;
      if (a.t > 2.2) { world.remove(a.mesh); anims.splice(i, 1); }
    } else if (a.type === 'shrink') {
      const k = Math.min(1, a.t / 0.25);
      a.mesh.scale.setScalar(Math.max(0.01, 1 - k));
      a.mesh.rotation.y += dt * 8;
      if (k >= 1) { world.remove(a.mesh); anims.splice(i, 1); }
    } else if (a.type === 'door') {
      const k = Math.min(1, a.t / 0.8);
      a.c.door.position.y = -(WALL_H + 0.2) * k * k;
      if (k >= 1) { a.c.open = true; a.c.door.visible = false; anims.splice(i, 1); }
    } else if (a.type === 'crumble') {
      const tile = a.c.tile;
      if (a.t < 0.4) {
        tile.position.x = a.c.x + (Math.random() - 0.5) * 0.05;
        tile.position.z = a.c.y + (Math.random() - 0.5) * 0.05;
      } else {
        if (a.c.t === 'crumble') { a.c.t = 'pit'; addPitBottom(a.c); }
        a.vy -= 9 * dt;
        tile.position.y += a.vy * dt;
        tile.rotation.x += dt * 1.2;
        tile.rotation.z += dt * 0.8;
        if (tile.position.y < -3) { world.remove(tile); anims.splice(i, 1); }
      }
    } else if (a.type === 'crack') {
      const m = a.c.wallMesh;
      if (a.t < 0.55) {
        m.position.x = a.c.x + (Math.random() - 0.5) * 0.05;
        if (Math.random() < 0.25) burst(a.c.x + (Math.random() - 0.5), 0.5 + Math.random(), a.c.y, 0xc8b894, 2);
      } else {
        burst(a.c.x, 0.8, a.c.y, 0xc8b894, 26);
        sfx('thud');
        world.remove(m);
        a.c.t = 'floor';
        wallGrid.delete(a.c.x + ',' + a.c.y);
        activeRecs.delete(a.c.rec);
        crackMeshes = crackMeshes.filter((e) => e.cell !== a.c);
        toast('A secret passage!', 2000);
        anims.splice(i, 1);
      }
    } else if (a.type === 'sink') {
      const k = Math.min(1, a.t / 0.35);
      a.mesh.position.y = a.y0 - k * (a.y0 + 0.47);
      if (k >= 1) anims.splice(i, 1);
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Camera, walls cut-away, atmosphere                                 */
/* ------------------------------------------------------------------ */
function updateCamera(dt) {
  cam.shake = Math.max(0, cam.shake - dt * 1.6);
  // Follow camera looking steeply down into the maze (about 8.5 tiles across in portrait).
  const th = 1.22;
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const tanH = tanV * camera.aspect;
  const fullW = climbLevel ? W + 0.2 : 8;   // climbing walls fill the screen edge to edge
  const want = Math.max((fullW / 2) / tanH, 6.5 / tanV);
  const snap = clip.snap;
  cam.curDist += (want - cam.curDist) * (snap ? 1 : 1 - Math.exp(-dt * 4));
  const d = cam.curDist;
  const halfW = 3.7;
  // Look a little ahead of the explorer so the view glides in the direction of travel.
  const laT = P.stepping && P.dir ? P.speed * 0.28 : 0;
  cam.la = cam.la || { x: 0, z: 0 };
  const lk = snap ? 1 : 1 - Math.exp(-dt * 2.5);
  cam.la.x += ((P.dir ? P.dir.x : 0) * laT - cam.la.x) * lk;
  cam.la.z += ((P.dir ? P.dir.z : 0) * laT - cam.la.z) * lk;
  const fx = (W <= 9.5 || climbLevel) ? (W - 1) / 2 : Math.max(halfW, Math.min(W - 1 - halfW, P.pos.x + cam.la.x));
  let fz = Math.max(4, Math.min(H - 3.2, P.pos.z - 0.6 + cam.la.z));
  if (climbLevel) {   // never scroll past the top or bottom of the wall: the playfield fills the screen
    const vz = (cam.curDist * tanV / Math.sin(th)) * 0.95, lo = vz - 0.5, hi = H - 0.5 - vz;
    fz = lo > hi ? (H - 1) / 2 : Math.max(lo, Math.min(hi, P.pos.z - 0.4 + cam.la.z));
  }
  const k = snap ? 1 : 1 - Math.exp(-dt * 4.2);
  cam.focus.x += (fx - cam.focus.x) * k;
  cam.focus.z += (fz - cam.focus.z) * k;
  clip.snap = false;
  camera.position.set(cam.focus.x, Math.sin(th) * d, cam.focus.z + Math.cos(th) * d);
  if (cam.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * cam.shake * 0.6;
    camera.position.y += (Math.random() - 0.5) * cam.shake * 0.6;
  }
  camera.lookAt(cam.focus.x, 0, cam.focus.z);
  scene.fog.near = d * 2.2; scene.fog.far = d * 5;
}

function updateWalls(dt) {
  if (!wallMesh) return;
  let dirty = false;
  for (const w of activeRecs) {
    const tgt = w.tgt ?? 1;
    if (Math.abs(w.s - tgt) > 0.004) {
      w.s += (tgt - w.s) * Math.min(1, dt * 8);
      applyWall(w); if (!w.mesh) dirty = true;
    } else {
      w.s = tgt; applyWall(w); if (!w.mesh) dirty = true;
      activeRecs.delete(w);
    }
    const vis = w.s > 0.85;
    if (w.torch) w.torch.visible = vis;
    if (w.deco) for (const d of w.deco) if (!d.userData.isProp) d.visible = vis;
  }
  if (dirty) wallMesh.instanceMatrix.needsUpdate = true;
}

function updateAtmosphere(dt, t) {
  lantern.position.set(P.pos.x, 1.9, P.pos.z + 0.4);
  lantern.intensity = 13 + Math.sin(t * 9) * 0.8 + Math.sin(t * 17) * 0.5;
  const px = P.pos.x, pz = P.pos.z;
  const sorted = torches.slice().sort((a, b) =>
    ((a.light.x - px) ** 2 + (a.light.z - pz) ** 2) - ((b.light.x - px) ** 2 + (b.light.z - pz) ** 2));
  torchLights.forEach((l, i) => {
    const tr = sorted[i];
    if (!tr) { l.intensity = 0; return; }
    l.position.lerp(tr.light, 1 - Math.exp(-dt * 6));
    l.intensity = 11 + Math.sin(t * 11 + tr.seed) * 1.6 + Math.sin(t * 23 + tr.seed * 2) * 0.9;
  });
  for (const tr of torches) {
    const f = 1 + Math.sin(t * 14 + tr.seed) * 0.15 + Math.sin(t * 31 + tr.seed) * 0.08;
    tr.flame.scale.set(1, f, 1);
    tr.core.scale.set(1, f * 1.1, 1);
  }
  for (const c of gems) if (c.itemMesh) {
    const m = c.itemMesh;
    if (c.isRelic) continue;
    m.rotation.y = t * 1.8 + c.x;
    m.position.y = 0.55 + Math.sin(t * 2.4 + c.x * 1.7 + c.y) * 0.07;
    if (c.hidden) {
      const d = Math.hypot(c.x - px, c.y - pz);
      const want = d < 2.7 ? 1 : 0;
      const s = m.scale.x + (want - m.scale.x) * Math.min(1, dt * 5);
      m.scale.setScalar(Math.max(0.01, s));
      m.visible = s > 0.04;
    }
  }
  for (const c of keysList) if (c.itemMesh) {
    c.itemMesh.rotation.y = t * 1.5;
    c.itemMesh.position.y = 0.6 + Math.sin(t * 2.2 + c.x) * 0.07;
  }
  for (const c of orbs) if (!c.orbUsed) {
    c.orbObj.orb.position.y = 0.65 + Math.sin(t * 2.5 + c.x) * 0.06;
    c.orbObj.halo.scale.setScalar(1.3 + Math.sin(t * 4 + c.y) * 0.15);
  }
  for (const c of checkpoints) {
    const o = c.cpObj;
    o.cry.rotation.y = t * 1.6;
    o.cry.position.y = 0.85 + Math.sin(t * 2) * 0.06;
    o.ring.scale.setScalar(1 + (Math.sin(t * 3 + c.x) * 0.5 + 0.5) * (c.active ? 0.1 : 0.35));
    o.beamMat.opacity = (c.active ? 0.14 : 0.3) + Math.sin(t * 3) * 0.06;
    o.flag.rotation.y = Math.sin(t * 4) * 0.25;
    o.label.position.y = 2.15 + Math.sin(t * 2.2) * 0.06;
    o.label.visible = Math.hypot(c.x - P.pos.x, c.y - P.pos.z) < 6.5;
  }
  if (exitObj) {
    exitObj.ring.rotation.z = t * 0.8;
    exitObj.exitLabel.visible = Math.hypot(exitCell.x - P.pos.x, exitCell.y - P.pos.z) < 12;
    exitObj.exitLabel.position.y = 2.6 + Math.sin(t * 2) * 0.07;
    const s = exitObj.sealed;
    exitObj.beamMat.opacity = (s ? 0.1 : 0.14) + Math.sin(t * 3) * 0.04;
    exitObj.discMat.opacity = (s ? 0.3 : 0.4) + Math.sin(t * 4) * 0.1;
  }
  if (marker.visible) {
    marker.userData.t = (marker.userData.t || 0) + dt;
    const s = 1 + Math.sin(marker.userData.t * 7) * 0.12;
    marker.scale.set(s, s, s);
  }
  const arr = moteGeo.attributes.position.array;
  const rise = theme.moteRise;
  for (let i = 0; i < MOTES; i++) {
    arr[i * 3 + 1] += dt * (rise + (i % 5) * 0.02);
    arr[i * 3] += Math.sin(t * 0.3 + i) * dt * 0.05;
    if (arr[i * 3 + 1] > 4) arr[i * 3 + 1] = 0;
  }
  moteGeo.attributes.position.needsUpdate = true;
  motes.position.set(P.pos.x, 0, P.pos.z);
}

/* ------------------------------------------------------------------ */
/*  Input                                                              */
/* ------------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();
const ndc = new THREE.Vector2();

function tapScreen(px, py) {
  ndc.set((px / window.innerWidth) * 2 - 1, -(py / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);

  // Tapping a cracked wall? (secret passages)
  if (crackMeshes.length) {
    const hits = raycaster.intersectObjects(crackMeshes.map((e) => e.mesh), false);
    if (hits.length) {
      const e = crackMeshes.find((c) => c.mesh === hits[0].object);
      if (e && !P.hammer) { sfx('locked'); toast('Solid stone. Only a hammer could break it...', 2400); return; }
      if (e) { sfx('tap'); setDestination(e.cell.x, e.cell.y); return; }
    }
  }
  // Tapping a stone block?
  const bm = blockMeshes.map((e) => e.mesh).filter((m) => m.parent);
  if (bm.length) {
    const hits = raycaster.intersectObjects(bm, false);
    if (hits.length) {
      const m = hits[0].object;
      sfx('tap'); setDestination(Math.round(m.position.x), Math.round(m.position.z)); return;
    }
  }

  const gHit = raycaster.ray.intersectPlane(groundPlane, hitPoint);
  const wHit = wallMesh ? raycaster.intersectObject(wallMesh, false)[0] : null;
  const inRoom = () => true;
  if (wHit && (!gHit || wHit.distance < hitPoint.distanceTo(raycaster.ray.origin) - 0.01)) {
    // tapped a wall: walk to the floor at its foot
    const n = wHit.face.normal;
    const fx = Math.round(wHit.point.x + n.x * 0.55), fy = Math.round(wHit.point.z + n.z * 0.55);
    if (!isWall(fx, fy) && inRoom(fy)) { sfx('tap'); setDestination(fx, fy); }
    return;
  }
  if (!gHit) return;
  let tx = Math.round(hitPoint.x), ty = Math.round(hitPoint.z);
  if (!inRoom(ty)) return;
  if (isWall(tx, ty)) {
    let best = null, bd = 99;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = tx + dx, ny = ty + dy;
      if (isWall(nx, ny)) continue;
      const d = Math.hypot(nx - hitPoint.x, ny - hitPoint.z);
      if (d < bd) { bd = d; best = [nx, ny]; }
    }
    if (!best || bd > 2.2) return;
    [tx, ty] = best;
  }
  sfx('tap');
  setDestination(tx, ty);
}

let down = null;
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  if (state !== 'play') return;
  canvas.setPointerCapture(e.pointerId);
  down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false, id: e.pointerId };
});
canvas.addEventListener('pointermove', (e) => {
  if (!down || e.pointerId !== down.id) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 14) down.moved = true;
  down.lx = e.clientX; down.ly = e.clientY;
});
const endPointer = (e) => {
  if (!down || e.pointerId !== down.id) return;
  const d = down; down = null;
  if (!d.moved && performance.now() - d.t < 600 && e.type === 'pointerup') tapScreen(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

/* ------------------------------------------------------------------ */
/*  UI                                                                 */
/* ------------------------------------------------------------------ */
let toastTimer = 0;
function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

function show(sel) {
  for (const s of ['#title', '#map', '#pause', '#complete', '#dead', '#intro']) $(s).classList.add('hidden');
  if (sel) $(sel).classList.remove('hidden');
}

function updateHUD() {
  $('#hearts').innerHTML = [0, 1, 2].map((i) => `<span class="${i < P.hearts ? 'full' : 'empty'}">♥</span>`).join('');
  $('#gemCount').textContent = P.gems < exitNeed ? `${P.gems}/${exitNeed}` : `${P.gems}/${totalGems} ✔`;
  if (exitObj) refreshExit();
  $('#keyCount').textContent = P.keys;
  $('#relicIcon').classList.toggle('hidden', !P.relic);
  $('#snowBtn').classList.toggle('hidden', !(P.snow > 0));
  $('#snowCount').textContent = P.snow > 1 ? P.snow : '';
  $('#bootsIcon').classList.toggle('hidden', !(P.boots > 0));
  $('#hammerIcon').classList.toggle('hidden', !P.hammer);
}

const NODE_X = [18, 58, 82, 52, 22];
function renderMap() {
  const root = $('#mapList');
  root.innerHTML = '';
  let flat = 0;
  WORLDS.forEach((w, wi) => {
    const T = THEMES[w.theme];
    const first = flat;
    const sec = document.createElement('div');
    sec.className = 'world';
    sec.style.setProperty('--accent', T.accent);
    const n = w.stages.length;
    let starTotal = 0, relicCount = 0, relicMax = 0;
    w.stages.forEach((s, si) => {
      starTotal += save.stars[first + si] || 0;
      if (save.relics[first + si]) relicCount++;
      if (s.map.some((r) => r.includes('R'))) relicMax++;
    });
    const locked = first > save.unlocked;
    const rowH = 96, hgt = n * rowH + 30;
    let svgPts = '';
    const nodes = w.stages.map((s, si) => {
      const idx = first + si;
      const x = NODE_X[si % NODE_X.length], y = 50 + si * rowH;
      svgPts += `${x},${y} `;
      const st = save.stars[idx] || 0;
      const lock = idx > save.unlocked;
      const cls = ['node', lock ? 'locked' : '', st ? 'done' : '', idx === save.unlocked ? 'current' : '', s.boss ? 'boss' : ''].join(' ');
      return `<button class="${cls}" data-idx="${idx}" style="left:${x}%;top:${y}px">
        <i>${lock ? '🔒' : s.boss ? '☠' : si + 1}</i>
        <em>${s.name}</em>
        <small>${[0, 1, 2].map((k) => (k < st ? '★' : '☆')).join('')}${save.relics[idx] ? ' ✦' : ''}</small></button>`;
    }).join('');
    sec.innerHTML = `<header><h3>${w.name}</h3><p>${w.blurb}</p>
      <span class="wstat">★ ${starTotal}/${n * 3} · ✦ ${relicCount}/${relicMax}</span></header>
      <div class="path ${locked ? 'locked' : ''}" style="height:${hgt}px">
        <svg viewBox="0 0 100 ${hgt}" preserveAspectRatio="none"><polyline points="${svgPts.trim()}" fill="none" vector-effect="non-scaling-stroke"/></svg>
        ${nodes}</div>`;
    root.appendChild(sec);
    flat += n;
  });
  root.querySelectorAll('.node').forEach((b) => {
    b.addEventListener('click', () => {
      const idx = +b.dataset.idx;
      if (idx > save.unlocked) { toast('Complete the previous stage first'); return; }
      initAudio(); startLevel(idx);
    });
  });
  const cur = root.querySelector('.node.current');
  if (cur) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 30);
}

const TIPS = [
  ['D', '💎', 'Collect diamonds. Get them all for 3 stars.'],
  ['h', '✨', 'Some diamonds are hidden in corners. Explore every nook.'],
  ['K', '🗝️', 'Pick up keys to open locked stone doors.'],
  ['g', '🌿', 'Walk through the undergrowth to clear it. Diamonds hide in the leaves.'],
  ['B', '🪨', 'Walk into a boulder to roll it. Drop one in a pit to bridge it, wedge it in spikes, or squash a snake.'],
  ['T', '🪨', 'Red rings mean a stone is about to fall. Keep moving and dodge!'],
  ['^', '⚠️', 'Spikes rise and sink on a rhythm. Cross when they are down.'],
  ['~', '🪨', 'Cracked floor tiles fall once you step off. Go one way only!'],
  ['%', '🧱', 'Cracked walls hide secrets, but they are solid stone until you find the hammer.'],
  ['F', '🔥', 'Carved faces breathe fire along the passage. Watch the glow, wait, then dash past!'],
  ['q', '🌿', 'Diamonds hide inside leafy shrubs. Walk through the leaves to find them.'],
  ['H', '🔨', 'A hammer is hidden somewhere in a far dead end, under the leaves. Explore to find it.'],
  ['R', '🧰', 'A treasure chest of amber gems waits in a secret room.'],
  ['J', '👟', 'Speed boots make you run faster for a while.'],
  ['N', '❄️', 'A snowflake freezes snakes. Collect it, then tap the ❄ button.'],
  ['S', '🐍', 'Snakes slither up and down the passages. Time your move to slip past.'],
  ['Z', '⚡', 'Step on glowing orbs to shock the guardian. Dodge its slam!'],
  ['C', '⚑', 'Blue flag beacons are CHECKPOINTS. Touch one to save your spot.'],
];

function showIntro(i) {
  const L = LEVELS[i];
  const map = L.map.join('');
  const tips = [['👆', 'Tap the floor to walk anywhere in the chamber.'],
    ['🚪', L.boss ? 'Defeat the guardian to unseal the golden portal.' : 'Reach the golden portal at the far end of the temple.']];
  for (const [ch, icon, text] of TIPS) {
    if (ch === 'D' && L.boss && !map.includes('D')) continue;
    if (map.includes(ch)) tips.push([icon, text]);
  }
  $('#introWorld').textContent = `${WORLDS[L.world].name} · Stage ${L.stageNo}`;
  $('#introName').textContent = L.name;
  $('#introTips').innerHTML = tips.slice(0, 7).map(([ic, t]) => `<li><span>${ic}</span><p>${t}</p></li>`).join('');
  $('#introHint').textContent = L.hint;
  show('#intro');
  state = 'intro';
}

function startLevel(i, intro = true) {
  loadLevel(i);
  show(null);
  const L = LEVELS[i];
  if (intro) { $('#hud').classList.add('hidden'); showIntro(i); return; }
  $('#hud').classList.remove('hidden');
  state = 'play';
  toast(`${WORLDS[L.world].name} · ${L.name}`, 1800);
}

$('#snowBtn').addEventListener('click', () => {
  if (state !== 'play' || !(P.snow > 0)) return;
  P.snow--; P.freeze = 7; sfx('checkpoint'); toast('❄ Snakes frozen for 7 seconds!', 1800);
  updateHUD();
});
$('#startBtn').addEventListener('click', () => { if (state !== 'intro') return; sfx('tap'); show(null); $('#hud').classList.remove('hidden'); state = 'play'; toast(LEVELS[levelIndex].hint, 3800); });

function toMenu() {
  state = 'map';
  $('#hud').classList.add('hidden');
  $('#bossBar').classList.add('hidden');
  renderMap();
  show('#map');
}

function pause() {
  if (state !== 'play') return;
  state = 'paused';
  show('#pause');
}

$('#playBtn').addEventListener('click', () => {
  initAudio();
  try {
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen({ navigationUI: 'hide' }).then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {});
      }).catch(() => {});
    }
  } catch (e) { /* not supported */ }
  toMenu();
});
$('#backTitle').addEventListener('click', () => { state = 'title'; show('#title'); });
$('#pauseBtn').addEventListener('click', pause);
$('#fsBtn').addEventListener('click', () => {
  const el = document.documentElement;
  try {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    const r = (el.requestFullscreen || el.webkitRequestFullscreen);
    if (!r) throw new Error('none');
    const res = r.call(el); if (res && res.catch) res.catch(() => toast('Full screen is blocked here. Open the page in your browser, or add it to your home screen.', 3200));
  } catch (e) { toast('Full screen is blocked here. Open the page in your browser, or add it to your home screen.', 3200); }
});
$('#restartHud').addEventListener('click', () => { if (state === 'play') { sfx('tap'); startLevel(levelIndex, false); } });
$('#resumeBtn').addEventListener('click', () => { state = 'play'; show(null); });
$('#restartBtn').addEventListener('click', () => startLevel(levelIndex, false));
$('#soundBtn').addEventListener('click', () => {
  setMuted(!isMuted());
  $('#soundBtn').textContent = `Sound: ${isMuted() ? 'Off' : 'On'}`;
});
$('#menuBtn').addEventListener('click', toMenu);
$('#menuBtn2').addEventListener('click', toMenu);
$('#menuBtn3').addEventListener('click', toMenu);
$('#nextBtn').addEventListener('click', () => startLevel(Math.min(LEVELS.length - 1, levelIndex + 1)));
$('#replayBtn').addEventListener('click', () => startLevel(levelIndex, false));
$('#retryBtn').addEventListener('click', () => startLevel(levelIndex, false));
$('#continueBtn').addEventListener('click', continueRun);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
document.addEventListener('gesturestart', (e) => e.preventDefault());

/* ------------------------------------------------------------------ */
/*  Resize + main loop                                                 */
/* ------------------------------------------------------------------ */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? 34 : 30;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 150));
resize();

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  const running = state !== 'paused' && state !== 'intro';
  if (running) gameTime += dt;
  const t = gameTime;
  if (running) {
    updateSpikes();
    updateFires(dt);
    updatePlayer(dt);
    updateSentinels(dt);
    updateBoss(dt, t);
    updateAnims(dt);
    updateParts(dt);
  }
  updateCamera(dt);
  updateWalls(dt);
  updateAtmosphere(running ? dt : 0, t);
  for (const f of decorTicks) f(t);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// Menu backdrop uses the first temple
loadLevel(0);
requestAnimationFrame(frame);

window.__game = {
  P, cam, get cells() { return cells; }, get boss() { return boss; }, get sentinels() { return sentinels; },
  get state() { return state; }, get levelIndex() { return levelIndex; },
  setDestination, startLevel, loadLevel, hurt, LEVELS, save, scene,
};
