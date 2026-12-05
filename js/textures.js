import * as THREE from '../vendor/three.module.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function finish(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function speckle(g, r, size, n) {
  for (let i = 0; i < n; i++) {
    const light = r() > 0.5;
    g.fillStyle = light ? `rgba(255,240,220,${r() * 0.07})` : `rgba(0,0,0,${r() * 0.1})`;
    const s = 2 + r() * 9;
    g.fillRect(r() * size, r() * size, s, s);
  }
}

// mode: 'brick' (walls) or 'flag' (floor flagstones)
export function stoneTexture({ base = '#7a6d5c', seed = 1, mode = 'brick', mortar = '#201b16', moss = false, veins = null, mossColor = '70,110,50' } = {}) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);

  if (mode === 'brick') {
    const rows = 4, rh = size / rows;
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (size / 4);
      for (let x = -1; x < 3; x++) {
        const bx = off + x * (size / 2), by = y * rh;
        const v = (r() - 0.5) * 36;
        g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 235 : 0},${v > 0 ? 210 : 0},${Math.abs(v) / 255})`;
        g.fillRect(bx, by, size / 2, rh);
      }
    }
    g.strokeStyle = mortar;
    g.lineWidth = 5;
    for (let y = 0; y <= rows; y++) {
      g.beginPath(); g.moveTo(0, y * rh); g.lineTo(size, y * rh); g.stroke();
      const off = (y % 2) * (size / 4);
      for (let x = -1; x < 3; x++) {
        const px = off + x * (size / 2);
        g.beginPath(); g.moveTo(px, y * rh); g.lineTo(px, (y + 1) * rh); g.stroke();
      }
    }
  } else {
    const n = 2, s = size / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = (r() - 0.5) * 30;
      g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 235 : 0},${v > 0 ? 210 : 0},${Math.abs(v) / 255})`;
      g.fillRect(x * s, y * s, s, s);
    }
    g.strokeStyle = mortar;
    g.lineWidth = 6;
    g.strokeRect(0, 0, size, size);
    g.beginPath(); g.moveTo(size / 2, 0); g.lineTo(size / 2, size); g.moveTo(0, size / 2); g.lineTo(size, size / 2); g.stroke();
    // hairline cracks
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      let x = r() * size, y = r() * size;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
  }
  speckle(g, r, size, 900);
  if (moss) {
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${mossColor},${0.08 + r() * 0.12})`;
      g.beginPath(); g.arc(r() * size, r() * size, 3 + r() * 14, 0, 7); g.fill();
    }
  }
  if (veins) {
    g.strokeStyle = veins; g.lineWidth = 2.5; g.shadowColor = veins; g.shadowBlur = 8;
    for (let i = 0; i < 5; i++) {
      let x = r() * size, y = r() * size;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y += (r() - 0.3) * 50; g.lineTo(x, y); }
      g.stroke();
    }
    g.shadowBlur = 0;
  }
  return finish(c);
}

export function woodTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(7);
  g.fillStyle = '#6b4526';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 6; i++) {
    const x = i * (size / 6);
    g.fillStyle = `rgba(${r() > 0.5 ? '255,200,140' : '0,0,0'},${r() * 0.12})`;
    g.fillRect(x, 0, size / 6, size);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(x, 0, 3, size);
  }
  g.fillStyle = '#2b2b30';
  g.fillRect(0, 30, size, 26);
  g.fillRect(0, size - 56, size, 26);
  g.fillStyle = '#55555e';
  for (let i = 0; i < 6; i++) { g.fillRect(14 + i * 42, 38, 8, 8); g.fillRect(14 + i * 42, size - 48, 8, 8); }
  speckle(g, r, size, 400);
  return finish(c);
}

export function runeTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(11);
  g.fillStyle = '#8c7b5c';
  g.fillRect(0, 0, size, size);
  speckle(g, r, size, 900);
  g.strokeStyle = '#3a3022';
  g.lineWidth = 10;
  g.strokeRect(5, 5, size - 10, size - 10);
  g.strokeStyle = '#d9a73a';
  g.lineWidth = 8;
  g.beginPath(); g.arc(size / 2, size / 2, 64, 0, 7); g.stroke();
  g.beginPath();
  g.moveTo(size / 2, size / 2 - 64); g.lineTo(size / 2, size / 2 + 64);
  g.moveTo(size / 2 - 64, size / 2); g.lineTo(size / 2 + 64, size / 2);
  g.stroke();
  g.fillStyle = '#d9a73a';
  g.beginPath(); g.arc(size / 2, size / 2, 12, 0, 7); g.fill();
  return finish(c);
}


/* ---------- transparent decoration textures ---------- */
function alphaTex(size, draw, seed) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size, rng(seed));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function vineTexture() {
  return alphaTex(128, (g, s, r) => {
    for (let i = 0; i < 6; i++) {
      let x = (i + 0.5) * s / 6 + (r() - 0.5) * 8, y = 0;
      const len = s * (0.45 + r() * 0.55);
      g.strokeStyle = '#27501d'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x, y);
      const leaves = [];
      while (y < len) { y += 8; x += (r() - 0.5) * 6; g.lineTo(x, y); if (r() > 0.45) leaves.push([x, y, r() > 0.5 ? 1 : -1]); }
      g.stroke();
      for (const [lx, ly, d] of leaves) {
        g.fillStyle = r() > 0.5 ? '#3f7a2c' : '#2f6422';
        g.beginPath(); g.ellipse(lx + d * 5, ly, 6, 3, d * 0.5, 0, 7); g.fill();
      }
    }
  }, 5);
}

export function fernTexture() {
  return alphaTex(128, (g, s, r) => {
    g.translate(s / 2, s);
    for (let i = -5; i <= 5; i++) {
      const a = (i / 5) * 1.15, len = s * (0.55 + r() * 0.35);
      g.save(); g.rotate(a);
      g.strokeStyle = '#2e6b28'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len); g.stroke();
      for (let k = 12; k < len; k += 9) {
        g.strokeStyle = k % 2 ? '#3f8a35' : '#34752c'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, -k); g.lineTo(-9 * (1 - k / len) - 3, -k - 6); g.moveTo(0, -k); g.lineTo(9 * (1 - k / len) + 3, -k - 6); g.stroke();
      }
      g.restore();
    }
  }, 8);
}

export function glyphTexture() {
  return alphaTex(128, (g, s, r) => {
    g.fillStyle = 'rgba(30,22,10,0.92)'; g.fillRect(8, 8, s - 16, s - 16);
    g.strokeStyle = '#d9a73a'; g.lineWidth = 4; g.strokeRect(12, 12, s - 24, s - 24);
    g.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const cx = s / 2, cy = 32 + i * 32;
      g.beginPath();
      const t = Math.floor(r() * 3);
      if (t === 0) { g.arc(cx, cy, 9, 0, 7); g.moveTo(cx - 16, cy); g.lineTo(cx + 16, cy); }
      else if (t === 1) { g.moveTo(cx - 16, cy + 8); g.lineTo(cx - 6, cy - 8); g.lineTo(cx + 6, cy + 8); g.lineTo(cx + 16, cy - 8); }
      else { g.moveTo(cx, cy - 12); g.lineTo(cx, cy + 12); g.moveTo(cx - 10, cy - 4); g.lineTo(cx + 10, cy - 4); }
      g.stroke();
    }
  }, 4);
}

export function mossDecalTexture(rgb = '60,110,45') {
  return alphaTex(64, (g, s) => {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, `rgba(${rgb},0.75)`); grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad; g.fillRect(0, 0, s, s);
  }, 2);
}

export function lavaCrackTexture() {
  return alphaTex(128, (g, s, r) => {
    g.strokeStyle = '#ff7a2a'; g.lineWidth = 4; g.shadowColor = '#ff5a10'; g.shadowBlur = 12;
    let x = 10, y = 64;
    g.beginPath(); g.moveTo(x, y);
    while (x < s - 10) { x += 12 + r() * 14; y += (r() - 0.5) * 36; g.lineTo(x, Math.max(14, Math.min(s - 14, y))); }
    g.stroke();
  }, 12);
}

export function crackWallTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(77);
  g.fillStyle = '#6e6252'; g.fillRect(0, 0, size, size);
  speckle(g, r, size, 700);
  g.strokeStyle = '#17120d'; g.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    let x = size / 2 + (r() - 0.5) * 80, y = 0;
    g.beginPath(); g.moveTo(x, y);
    while (y < size) { y += 24 + r() * 20; x += (r() - 0.5) * 50; g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,210,120,0.55)'; g.lineWidth = 2;
  for (let i = 0; i < 2; i++) {
    let x = size / 2 + (r() - 0.5) * 40, y = 20;
    g.beginPath(); g.moveTo(x, y);
    while (y < size - 20) { y += 30; x += (r() - 0.5) * 36; g.lineTo(x, y); }
    g.stroke();
  }
  return finish(c);
}

// The climbing surface: a wall thick with curling vines and leaves (drawn wrapped so tiles join up).
export function vineWallTexture(seed = 9) {
  const size = 256, c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = rng(seed);
  const bg = g.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#2c6428'); bg.addColorStop(1, '#245620');
  g.fillStyle = bg; g.fillRect(0, 0, size, size);
  const drawAll = (fn) => { for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };
  // curling tendrils: dark outline under a lighter stem, with small leaves
  for (let i = 0; i < 26; i++) {
    const x0 = r() * size, y0 = r() * size, a0 = r() * 6.28, curl = (r() - 0.5) * 0.35, len = 30 + r() * 46;
    const pts = []; let x = x0, y = y0, a = a0;
    for (let k = 0; k < len / 3; k++) { x += Math.cos(a) * 3; y += Math.sin(a) * 3; a += curl; pts.push([x, y]); }
    drawAll(() => {
      for (const [col, lw] of [['#17401a', 5], ['#3f9a38', 2.6]]) {
        g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0, y0); for (const [px, py] of pts) g.lineTo(px, py); g.stroke();
      }
    });
    const leafN = 2 + Math.floor(r() * 3);
    for (let k = 0; k < leafN; k++) {
      const [lx, ly] = pts[Math.floor(r() * pts.length)], la = r() * 6.28, big = 4 + r() * 4;
      const col = r() > 0.5 ? '#58b648' : '#3f9a38';
      drawAll(() => { g.fillStyle = '#17401a'; g.beginPath(); g.ellipse(lx, ly, big + 1.6, big * 0.55 + 1.6, la, 0, 7); g.fill();
        g.fillStyle = col; g.beginPath(); g.ellipse(lx, ly, big, big * 0.55, la, 0, 7); g.fill(); });
    }
  }
  // dark gaps between the vines so the wall reads as a wall
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`; g.beginPath(); g.arc(r() * size, r() * size, 3 + r() * 6, 0, 7); g.fill(); }
  const t = finish(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
