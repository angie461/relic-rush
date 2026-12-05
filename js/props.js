import * as THREE from '../vendor/three.module.js';

// Big, readable scenery built from primitives: guardian statues, carved totems, columns,
// palms and giant ruined heads (jungle); jackal statues, obelisks, pyramids (sand);
// gargoyles, obsidian pillars, lava spires (ember). Purely visual.

const BOX = new THREE.BoxGeometry(1, 1, 1);
const PLANE = new THREE.PlaneGeometry(1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 12);
const CONE = new THREE.ConeGeometry(1, 1, 8);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
const CONE5 = new THREE.ConeGeometry(1, 1, 5);
const TAPER = new THREE.CylinderGeometry(0.5, 1, 1, 4);
const BALL = new THREE.IcosahedronGeometry(1, 1);
const OPEN_CYL = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);

const PAL = {
  jungle: { stone: 0x7d8768, dark: 0x4a5340, moss: 0x3f6a35, glow: 0x9dff7a, leaf: 0x2f6a2a, leaf2: 0x3f7f34, cloth: '#2f6b3a', trim: '#e0c060', face: '#78826a' },
  sand: { stone: 0xcbae78, dark: 0x8f7648, moss: 0xd8c28a, glow: 0xffd24a, leaf: 0x6a7a3a, leaf2: 0x8a8a44, cloth: '#a63a2a', trim: '#f0c860', face: '#c9ad78' },
  ember: { stone: 0x4f3e3e, dark: 0x251c1c, moss: 0x6a3a2a, glow: 0xff5a20, leaf: 0x3a2a2a, leaf2: 0x4a3030, cloth: '#6a1a14', trim: '#ff8a30', face: '#4f3e3e' },
};

const cache = {};
const memo = (k, fn) => cache[k] || (cache[k] = fn());

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function faceTexture(base) {
  const c = canvas(128, 128), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * 128, Math.random() * 128, 6, 6); }
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 5;
  g.strokeRect(6, 6, 116, 116);
  g.fillStyle = '#15110d';
  // brows
  g.beginPath(); g.moveTo(16, 40); g.lineTo(52, 50); g.lineTo(52, 58); g.lineTo(16, 52); g.fill();
  g.beginPath(); g.moveTo(112, 40); g.lineTo(76, 50); g.lineTo(76, 58); g.lineTo(112, 52); g.fill();
  // eyes
  g.fillRect(22, 58, 26, 16); g.fillRect(80, 58, 26, 16);
  // nose
  g.beginPath(); g.moveTo(64, 56); g.lineTo(54, 92); g.lineTo(74, 92); g.fill();
  // mouth + teeth
  g.fillRect(26, 100, 76, 14);
  g.fillStyle = base;
  for (let x = 32; x < 100; x += 12) g.fillRect(x, 100, 6, 14);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function bannerTexture(cloth, trim) {
  const c = canvas(64, 128), g = c.getContext('2d');
  g.fillStyle = cloth;
  g.beginPath(); g.moveTo(4, 0); g.lineTo(60, 0); g.lineTo(60, 112); g.lineTo(32, 126); g.lineTo(4, 112); g.closePath(); g.fill();
  g.strokeStyle = trim; g.lineWidth = 4;
  g.beginPath(); g.moveTo(8, 6); g.lineTo(56, 6); g.lineTo(56, 108); g.lineTo(32, 120); g.lineTo(8, 108); g.closePath(); g.stroke();
  g.fillStyle = trim;
  g.beginPath(); g.moveTo(32, 30); g.lineTo(48, 58); g.lineTo(32, 86); g.lineTo(16, 58); g.closePath(); g.fill();
  g.fillStyle = cloth; g.beginPath(); g.arc(32, 58, 6, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function crackTexture() {
  return memo('cracktex', () => {
    const c = canvas(128, 128), g = c.getContext('2d');
    g.strokeStyle = 'rgba(10,8,6,0.75)'; g.lineWidth = 2.2; g.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      let x = 64 + (Math.random() - 0.5) * 30, y = 64 + (Math.random() - 0.5) * 30;
      let a = Math.random() * 6.28;
      g.beginPath(); g.moveTo(x, y);
      for (let i = 0; i < 7; i++) { a += (Math.random() - 0.5) * 1.2; x += Math.cos(a) * 11; y += Math.sin(a) * 11; g.lineTo(x, y); }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}

function glowSprite() {
  return memo('glowtex', () => {
    const c = canvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  });
}

function mats(theme) {
  return memo('mats' + theme, () => {
    const P = PAL[theme];
    const L = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
    return {
      P,
      stone: L(P.stone), dark: L(P.dark), moss: L(P.moss), leaf: L(P.leaf, { side: THREE.DoubleSide }), leaf2: L(P.leaf2, { side: THREE.DoubleSide }),
      wood: L(0x5a4228), gold: L(0xd9a93a, { emissive: 0x3a2a05 }),
      glow: new THREE.MeshBasicMaterial({ color: P.glow }),
      face: new THREE.MeshLambertMaterial({ map: faceTexture(P.face) }),
      banner: new THREE.MeshLambertMaterial({ map: bannerTexture(P.cloth, P.trim), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }),
      shaft: new THREE.MeshBasicMaterial({ color: theme === 'jungle' ? 0xd8ffb0 : 0xffe6a8, transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      flame: new THREE.MeshBasicMaterial({ color: theme === 'ember' ? 0xff5a1a : 0xffa840 }),
      halo: new THREE.SpriteMaterial({ map: glowSprite(), color: theme === 'ember' ? 0xff4a18 : 0xffa040, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
  });
}

const part = (g, geo, m, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => {
  const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o;
};

/* ---------- single props (all face +z, base at y = 0) ---------- */
function statue(M, theme) {
  const g = new THREE.Group();
  part(g, BOX, M.dark, 0.6, 0.16, 0.6, 0, 0.08, 0);
  part(g, BOX, M.stone, 0.42, 0.36, 0.5, 0, 0.34, -0.02);
  part(g, BOX, M.stone, 0.11, 0.26, 0.12, -0.12, 0.29, 0.25);
  part(g, BOX, M.stone, 0.11, 0.26, 0.12, 0.12, 0.29, 0.25);
  part(g, BOX, M.stone, 0.34, 0.3, 0.3, 0, 0.68, 0.1);
  if (theme === 'jungle') {
    part(g, BOX, M.moss, 0.52, 0.46, 0.12, 0, 0.68, -0.02);
    part(g, BOX, M.stone, 0.2, 0.13, 0.14, 0, 0.62, 0.28);
    part(g, BOX, M.stone, 0.08, 0.1, 0.06, -0.14, 0.88, 0.08);
    part(g, BOX, M.stone, 0.08, 0.1, 0.06, 0.14, 0.88, 0.08);
  } else if (theme === 'sand') {
    part(g, BOX, M.stone, 0.13, 0.12, 0.26, 0, 0.64, 0.3);
    part(g, CONE, M.stone, 0.07, 0.4, 0.07, -0.1, 0.99, 0.08);
    part(g, CONE, M.stone, 0.07, 0.4, 0.07, 0.1, 0.99, 0.08);
    part(g, BOX, M.gold, 0.44, 0.07, 0.38, 0, 0.52, 0.06);
  } else {
    part(g, CONE, M.dark, 0.05, 0.34, 0.05, -0.14, 0.97, 0.08, 0, 0, 0.45);
    part(g, CONE, M.dark, 0.05, 0.34, 0.05, 0.14, 0.97, 0.08, 0, 0, -0.45);
    part(g, BOX, M.dark, 0.04, 0.46, 0.3, -0.27, 0.58, -0.16, 0, -0.45, 0);
    part(g, BOX, M.dark, 0.04, 0.46, 0.3, 0.27, 0.58, -0.16, 0, 0.45, 0);
  }
  part(g, BOX, M.glow, 0.07, 0.045, 0.03, -0.09, 0.72, 0.255);
  part(g, BOX, M.glow, 0.07, 0.045, 0.03, 0.09, 0.72, 0.255);
  return g;
}

function totem(M) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const y = 0.21 + i * 0.42;
    part(g, BOX, i % 2 ? M.dark : M.stone, 0.54, 0.42, 0.54, 0, y, 0);
    part(g, PLANE, M.face, 0.46, 0.36, 1, 0, y, 0.272);
  }
  part(g, BOX, M.dark, 0.74, 0.1, 0.62, 0, 1.31, 0);
  part(g, BOX, M.glow, 0.07, 0.05, 0.03, -0.09, 1.1, 0.29);
  part(g, BOX, M.glow, 0.07, 0.05, 0.03, 0.09, 1.1, 0.29);
  return g;
}

function column(M, broken, rnd) {
  const g = new THREE.Group();
  const h = broken ? 0.5 + rnd() * 0.45 : 1.35;
  part(g, BOX, M.stone, 0.5, 0.12, 0.5, 0, 0.06, 0);
  part(g, CYL, M.stone, 0.17, h, 0.17, 0, 0.12 + h / 2, 0);
  if (!broken) part(g, BOX, M.stone, 0.46, 0.12, 0.46, 0, 0.12 + h + 0.06, 0);
  else {
    part(g, BOX, M.dark, 0.2, 0.12, 0.18, 0.02, 0.12 + h + 0.04, 0, 0.3, 0.5, 0.2);
    part(g, CYL, M.stone, 0.15, 0.36, 0.15, 0.32, 0.15, 0.22, 0, 0, Math.PI / 2);
  }
  return g;
}

function bush(M, fernMat, rnd) {
  const g = new THREE.Group();
  const n = 5;
  for (let i = 0; i < n; i++) part(g, PLANE, fernMat, 1.0, 0.9, 1, (rnd() - 0.5) * 0.15, 0.4, (rnd() - 0.5) * 0.15, 0, (i / n) * Math.PI + rnd() * 0.4, 0);
  return g;
}

function palm(M, fernMat, h = 2.1, trunkMat = null) {
  const g = new THREE.Group();
  part(g, CYL, trunkMat || M.wood, 0.1, h, 0.1, 0, h / 2, 0, 0, 0, 0.05);
  for (let i = 0; i < 7; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(0, h, 0); pivot.rotation.set(0, (i / 7) * Math.PI * 2, -0.35 - (i % 2) * 0.35);
    part(pivot, PLANE, fernMat, 1.5, 0.65, 1, 0.75, 0, 0, -Math.PI / 2, 0, 0);
    g.add(pivot);
  }
  return g;
}

function tree(M, fernMat, vineMat, rnd) {
  const g = new THREE.Group();
  const h = 3.2 + rnd() * 1.6;
  part(g, CYL, M.wood, 0.3, h, 0.3, 0, h / 2, 0);
  part(g, CYL, M.wood, 0.5, 0.5, 0.5, 0, 0.25, 0);
  part(g, BALL, M.leaf, 1.5, 0.95, 1.5, 0, h + 0.3, 0);
  part(g, BALL, M.leaf2, 1.1, 0.75, 1.1, 0.85, h - 0.1, 0.2);
  part(g, BALL, M.leaf, 1.0, 0.7, 1.0, -0.85, h - 0.3, -0.25);
  if (vineMat) {
    part(g, PLANE, vineMat, 0.9, 1.8, 1, 0.5, h - 0.8, 0.9, 0, rnd() * 3, 0);
    part(g, PLANE, vineMat, 0.9, 1.8, 1, -0.6, h - 0.9, -0.7, 0, rnd() * 3, 0);
  }
  return g;
}

function giantHead(M, theme) {
  const g = new THREE.Group();
  part(g, BOX, M.stone, 2.2, 2.6, 2.0, 0, 1.3, 0);
  part(g, PLANE, M.face, 1.8, 1.8, 1, 0, 1.35, 1.01);
  part(g, BOX, M.glow, 0.34, 0.16, 0.05, -0.5, 1.62, 1.03);
  part(g, BOX, M.glow, 0.34, 0.16, 0.05, 0.5, 1.62, 1.03);
  if (theme === 'jungle') {
    part(g, BOX, M.dark, 2.4, 0.3, 2.2, 0, 2.7, 0);
    part(g, BALL, M.leaf, 1.3, 0.5, 1.2, 0, 3.0, 0);
    part(g, BOX, M.moss, 0.5, 1.2, 0.1, 0.6, 1.4, 1.03);
  } else if (theme === 'sand') {
    part(g, BOX, M.gold, 2.5, 0.35, 2.3, 0, 2.5, 0);
    part(g, TAPER, M.gold, 1.9, 1.0, 1.9, 0, 3.0, 0, 0, Math.PI / 4, 0);
    part(g, BOX, M.gold, 0.5, 1.8, 0.4, -1.2, 1.3, 0.2);
    part(g, BOX, M.gold, 0.5, 1.8, 0.4, 1.2, 1.3, 0.2);
  } else {
    part(g, CONE, M.dark, 0.28, 1.4, 0.28, -0.8, 3.2, 0, 0, 0, 0.35);
    part(g, CONE, M.dark, 0.28, 1.4, 0.28, 0.8, 3.2, 0, 0, 0, -0.35);
    part(g, BOX, M.glow, 1.0, 0.1, 0.05, 0, 0.55, 1.03);
  }
  return g;
}

function obelisk(M, h) {
  const g = new THREE.Group();
  part(g, BOX, M.dark, 0.9, 0.2, 0.9, 0, 0.1, 0);
  part(g, TAPER, M.stone, 0.62, h, 0.62, 0, 0.2 + h / 2, 0, 0, Math.PI / 4, 0);
  part(g, CONE4, M.gold, 0.3, 0.5, 0.3, 0, 0.2 + h + 0.25, 0, 0, Math.PI / 4, 0);
  part(g, BOX, M.glow, 0.16, 0.4, 0.04, 0, 0.2 + h * 0.55, 0.3);
  return g;
}

function pyramid(M) {
  const g = new THREE.Group();
  part(g, CONE4, M.stone, 3.2, 3.2, 3.2, 0, 1.6, 0, 0, Math.PI / 4, 0);
  part(g, CONE4, M.gold, 0.4, 0.5, 0.4, 0, 3.2, 0, 0, Math.PI / 4, 0);
  return g;
}

function spire(M, h) {
  const g = new THREE.Group();
  part(g, CONE5, M.dark, 0.7, h, 0.7, 0, h / 2, 0);
  part(g, CONE5, M.glow, 0.22, 0.9, 0.22, 0, h - 0.35, 0);
  const s = new THREE.Sprite(M.halo); s.scale.set(1.8, 1.8, 1); s.position.y = h; g.add(s);
  return g;
}

function obsidianPillar(M, h = 1.5) {
  const g = new THREE.Group();
  part(g, BOX, M.dark, 0.42, 0.14, 0.42, 0, 0.07, 0);
  part(g, BOX, M.dark, 0.32, h, 0.32, 0, 0.14 + h / 2, 0);
  part(g, BOX, M.glow, 0.04, h * 0.8, 0.03, -0.08, 0.14 + h / 2, 0.165);
  part(g, BOX, M.glow, 0.04, h * 0.8, 0.03, 0.08, 0.14 + h / 2, 0.165);
  part(g, BOX, M.dark, 0.42, 0.12, 0.42, 0, 0.14 + h + 0.06, 0);
  return g;
}

function brazier(M, ticks, scale = 1) {
  const g = new THREE.Group();
  part(g, CYL, M.dark, 0.1, 0.55, 0.1, 0, 0.27, 0);
  part(g, CYL, M.dark, 0.22, 0.12, 0.22, 0, 0.6, 0);
  const flame = part(g, CONE, M.flame, 0.14, 0.42, 0.14, 0, 0.88, 0);
  const halo = new THREE.Sprite(M.halo); halo.scale.set(1.5, 1.5, 1); halo.position.y = 0.9; g.add(halo);
  const off = Math.random() * 10;
  ticks.push((t) => { flame.scale.y = 0.42 + Math.sin(t * 9 + off) * 0.07; halo.material.opacity = 0.5 + Math.sin(t * 7 + off) * 0.06; });
  g.scale.setScalar(scale);
  return g;
}

/* ---------- placement ---------- */
export function placeProps(ctx) {
  const { props, world, cells, W, H, theme, wallH, rnd, floorCells, walkable, addWallDeco, wallFaces, ticks, stage, fernMat, vineMat, lavaMat } = ctx;
  const M = mats(theme);
  const place = (obj, x, y, z, rotY = 0) => { obj.position.set(x, y, z); obj.rotation.y = rotY; world.add(obj); return obj; };

  /* wall hangings: banners and carved faces */
  for (const f of wallFaces) {
    const r = rnd();
    const faceY = Math.atan2(f.dx, f.dz);
    if (r < 0.09) {
      const m = new THREE.Mesh(PLANE, M.banner); m.scale.set(0.4, 0.8, 1);
      m.position.set(f.x + f.dx * 0.51, 0.85, f.y + f.dz * 0.51); m.rotation.y = faceY; addWallDeco(f.x, f.y, m);
    } else if (r < 0.15) {
      const m = new THREE.Mesh(PLANE, M.face); m.scale.set(0.55, 0.55, 1);
      m.position.set(f.x + f.dx * 0.51, 0.7, f.y + f.dz * 0.51); m.rotation.y = faceY; addWallDeco(f.x, f.y, m);
    }
  }

  /* interior props against walls */
  const open4 = (c) => [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([a, b]) => walkable(c.x + a, c.y + b)).length;
  const placed = [];
  const p = 0.3 + stage * 0.02;
  for (const { c, adjWalls, nearWall } of floorCells) {
    if (adjWalls !== 1 || !nearWall || open4(c) < 3 || rnd() > p) continue;
    // only in rooms (3+ open cells away from that wall), never in corridors
    if (!walkable(c.x - nearWall[0], c.y - nearWall[1]) || !walkable(c.x - nearWall[0] * 2, c.y - nearWall[1] * 2)) continue;
    if (placed.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 1.4)) continue;
    placed.push(c);
    const [dx, dz] = nearWall;
    const r = rnd();
    let o;
    if (theme === 'jungle') o = r < 0.24 ? totem(M) : r < 0.46 ? statue(M, theme) : r < 0.78 ? bush(M, fernMat, rnd) : column(M, rnd() < 0.5, rnd);
    else if (theme === 'sand') o = r < 0.32 ? statue(M, theme) : r < 0.52 ? column(M, rnd() < 0.4, rnd) : r < 0.74 ? brazier(M, ticks) : obelisk(M, 1.0 + rnd() * 0.3);
    else o = r < 0.3 ? statue(M, theme) : r < 0.5 ? obsidianPillar(M, 1.2 + rnd() * 0.4) : r < 0.8 ? brazier(M, ticks) : column(M, rnd() < 0.6, rnd);
    o.scale.multiplyScalar(0.5); o.userData.isProp = true; props.push(o);
    place(o, c.x + dx * 0.3, 0, c.y + dz * 0.3, Math.atan2(-dx, -dz));
    addWallDeco(c.x + dx, c.y + dz, o);
    world.remove(o); world.add(o); // addWallDeco already adds it
  }

  /* shafts of light through the ruined roof */
  if (false) {
    let n = 0;
    for (let i = 0; i < floorCells.length && n < 7; i += Math.max(3, Math.floor(floorCells.length / 8))) {
      const c = floorCells[i].c;
      const s = new THREE.Mesh(OPEN_CYL, M.shaft); s.scale.set(0.5, wallH, 0.5); s.position.set(c.x, wallH / 2, c.y); world.add(s); n++;
    }
  }

  /* gate of the exit portal, standing on the far wall */
  let exit = null;
  for (const row of cells) for (const c of row) if (c.t === 'exit') exit = c;
  if (exit) {
    const gz = exit.y - 0.25;
    const gate = new THREE.Group();
    part(gate, BOX, M.dark, 0.7, 2.8, 0.7, -1.7, 1.4, 0);
    part(gate, BOX, M.dark, 0.7, 2.8, 0.7, 1.7, 1.4, 0);
    part(gate, BOX, M.stone, 4.6, 0.55, 0.8, 0, 3.05, 0);
    part(gate, BOX, M.gold, 1.0, 0.5, 0.2, 0, 3.05, 0.45);
    part(gate, BOX, M.glow, 0.3, 0.3, 0.22, 0, 3.05, 0.5);
    part(gate, BOX, M.stone, 0.9, 0.3, 0.9, -1.7, 2.95, 0);
    part(gate, BOX, M.stone, 0.9, 0.3, 0.9, 1.7, 2.95, 0);
    gate.scale.set(0.5, 0.5, 0.5); gate.position.set(exit.x, 0, gz); world.add(gate);
  }

  /* ground: cracked flagstones, moss, grass tufts and foliage along the walls */
  const crackMat = new THREE.MeshBasicMaterial({ map: crackTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const { c, adjWalls, nearWall } of floorCells) {
    if (rnd() < 0.3) {
      const m = new THREE.Mesh(PLANE, crackMat); m.rotation.x = -Math.PI / 2; m.rotation.z = rnd() * 6;
      m.scale.set(0.95, 0.95, 1); m.position.set(c.x, 0.02, c.y); world.add(m);
    }
    if (theme === 'jungle') {
      if (adjWalls >= 1 && nearWall && rnd() < 0.3) {
        const b = bush(M, fernMat, rnd); b.scale.setScalar(0.4 + rnd() * 0.3);
        b.position.set(c.x + nearWall[0] * 0.33, 0, c.y + nearWall[1] * 0.33); world.add(b);
      } else if (false) {
        const b = bush(M, fernMat, rnd); b.scale.setScalar(0.4 + rnd() * 0.25);
        b.position.set(c.x + (rnd() - 0.5) * 0.5, 0, c.y + (rnd() - 0.5) * 0.5); world.add(b);
      }
    } else if (adjWalls >= 1 && nearWall && rnd() < 0.18) {
      const rk = new THREE.Mesh(BOX, M.dark); const q = 0.15 + rnd() * 0.18;
      rk.scale.set(q * 1.5, q, q * 1.2); rk.position.set(c.x + nearWall[0] * 0.36, q / 2, c.y + nearWall[1] * 0.36); rk.rotation.y = rnd() * 3; world.add(rk);
    }
  }

  /* stone gateways at every doorway between chambers */
  for (let y = 1; y < 1; y++) {
    const open = []; for (let x = 0; x < W; x++) if (cells[y][x].t !== 'wall') open.push(x);
    if (!open.length || open.length > 3 || open[open.length - 1] - open[0] !== open.length - 1) continue;
    const x0 = open[0], x1 = open[open.length - 1];
    const gate = new THREE.Group();
    part(gate, BOX, M.dark, 0.6, wallH, 1.0, -(x1 - x0) / 2 - 0.85, wallH / 2, 0);
    part(gate, BOX, M.dark, 0.6, wallH, 1.0, (x1 - x0) / 2 + 0.85, wallH / 2, 0);
    part(gate, BOX, M.stone, x1 - x0 + 3.0, 0.5, 1.05, 0, wallH - 0.35, 0);
    part(gate, BOX, M.gold, 0.5, 0.4, 0.2, 0, wallH - 0.35, 0.55);
    part(gate, BOX, M.glow, 0.18, 0.18, 0.1, 0, wallH - 0.35, 0.62);
    gate.position.set((x0 + x1) / 2, 0, y); world.add(gate);
    if (cells[y - 1] && walkable(x0 - 1, y) === false) addWallDeco(x0 - 1, y, gate);
  }

  /* overgrowth and ruins crowning the walls around each chamber */
  const topSeen = new Set();
  for (const f of wallFaces) {
    const key = f.x + ',' + f.y;
    if (topSeen.has(key)) continue; topSeen.add(key);
    if (rnd() > 0.3) continue;
    let o;
    if (theme === 'jungle') { o = bush(M, fernMat, rnd); o.scale.setScalar(1.0 + rnd() * 0.5); }
    else if (theme === 'sand') o = rnd() < 0.5 ? column(M, true, rnd) : obelisk(M, 0.8 + rnd() * 0.6);
    else { o = spire(M, 0.9 + rnd() * 1.2); o.scale.setScalar(0.7); }
    o.scale.multiplyScalar(0.45); o.position.set(f.x + f.dx * 0.15, wallH, f.y + f.dz * 0.15);
    o.rotation.y = rnd() * 6;
    addWallDeco(f.x, f.y, o);
  }

  /* skyline: big scenery standing on the rock outside the temple */
  const cx = W / 2, cz = H / 2;
  const face = (x, z) => Math.atan2(cx - x, cz - z);
  let heads = 0;
  const rimAt = (x, z, south) => {
    if (!south || theme !== 'jungle') return;
    const r = rnd();
    let o = null;
    if (theme === 'jungle') {
      if (south) o = bush(M, fernMat, rnd);
      else o = r < 0.5 ? tree(M, fernMat, vineMat, rnd) : r < 0.82 ? palm(M, fernMat, 2.2 + rnd() * 1.4) : (heads++ < 5 ? giantHead(M, theme) : tree(M, fernMat, vineMat, rnd));
    } else if (theme === 'sand') {
      if (south) o = column(M, true, rnd);
      else o = r < 0.5 ? obelisk(M, 2.2 + rnd() * 2.2) : r < 0.68 ? pyramid(M) : r < 0.8 ? (heads++ < 4 ? giantHead(M, theme) : obelisk(M, 3)) : column(M, false, rnd);
      if (!south && o && r >= 0.8) o.scale.setScalar(1.8);
    } else {
      if (south) { o = new THREE.Mesh(PLANE, lavaMat); o.rotation.x = -Math.PI / 2; o.scale.set(2 + rnd() * 2, 2 + rnd() * 2, 1); o.position.set(x, wallH + 0.02, z); world.add(o); return; }
      o = r < 0.55 ? spire(M, 2.2 + rnd() * 3) : r < 0.75 ? obsidianPillar(M, 2.6) : (heads++ < 4 ? giantHead(M, theme) : spire(M, 3));
      if (rnd() < 0.3) { const pool = new THREE.Mesh(PLANE, lavaMat); pool.rotation.x = -Math.PI / 2; pool.scale.set(3, 3, 1); pool.position.set(x + 1.2, wallH + 0.02, z); world.add(pool); }
    }
    if (o) place(o, x, wallH, z, face(x, z) + (rnd() - 0.5) * 0.5);
  };
  for (let z = -2; z < H + 2; z += 1.5 + rnd() * 0.6) {
    rimAt(-1.6 - rnd() * 4, z);
    rimAt(W + 0.8 + rnd() * 4, z);
  }
  for (let x = 0; x < W; x += 2.4 + rnd() * 0.8) {
    rimAt(x, -2.2 - rnd() * 3.5);
    rimAt(x, H + 1.2 + rnd() * 2, true);
  }
}
