// Original pixel art, drawn in code. Every sprite is 16x16 (boss 32x32) and is scaled up with
// nearest-neighbour filtering, so it keeps crisp chunky pixels on any screen.
export const TS = 16;

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

// ASCII art: one char per pixel, '.' is transparent
function art(rows, pal) {
  const c = cv(rows[0].length, rows.length), g = c.getContext('2d');
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const k = r[x]; if (k !== '.' && pal[k]) px(g, x, y, pal[k]); } });
  return c;
}
const flipX = (src) => { const c = cv(src.width, src.height), g = c.getContext('2d'); g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); return c; };
const rot = (src, q) => { // rotate by q quarter turns clockwise
  const c = cv(src.width, src.height), g = c.getContext('2d');
  g.translate(src.width / 2, src.height / 2); g.rotate((q * Math.PI) / 2); g.drawImage(src, -src.width / 2, -src.height / 2); return c;
};

/* ---- floor: a wall thick with curling vines ---- */
function vineFloor(seed, pal) {
  const c = cv(TS, TS), g = c.getContext('2d'), r = rng(seed);
  rect(g, 0, 0, TS, TS, pal.base);
  // wavy vine stems (wrap around so tiles join up)
  for (let k = 0; k < 3; k++) {
    const y0 = 2 + k * 5 + Math.floor(r() * 2), ph = r() * 6;
    for (let x = 0; x < TS; x++) {
      const y = Math.round(y0 + Math.sin(x * 0.55 + ph) * 1.6);
      px(g, x, (y + 1 + TS) % TS, pal.dark);
      px(g, x, (y + TS) % TS, pal.mid);
      if (x % 4 === 1) px(g, x, (y - 1 + TS) % TS, pal.light);
    }
  }
  for (let i = 0; i < 9; i++) { const x = Math.floor(r() * TS), y = Math.floor(r() * TS); px(g, x, y, pal.dark); px(g, (x + 1) % TS, y, pal.mid); }
  for (let i = 0; i < 4; i++) { const x = Math.floor(r() * TS), y = Math.floor(r() * TS); px(g, x, y, pal.light); }
  return c;
}

/* ---- ledge block: a ruined stone wall with a mossy top ---- */
function wallFace(seed, pal, mossy = true) {
  const c = cv(TS, TS), g = c.getContext('2d'), r = rng(seed);
  rect(g, 0, 0, TS, TS, pal.stone);
  const rows = [0, 5, 10, 15]; // brick courses
  for (let b = 0; b < 3; b++) {
    const y = rows[b], off = (b % 2) * 4 + Math.floor(r() * 3);
    rect(g, 0, y, TS, 1, pal.line);
    for (let x = off % 8; x < TS; x += 8) rect(g, x, y, 1, 5, pal.line);
    const sh = r() > 0.5 ? pal.light : pal.stone2;
    rect(g, 1 + off % 5, y + 1, 5, 1, sh);
  }
  rect(g, 0, 15, TS, 1, pal.shade);
  rect(g, 0, 0, TS, 2, pal.light); rect(g, 0, 2, TS, 1, pal.line);   // sunlit top lip
  for (let i = 0; i < 6; i++) px(g, Math.floor(r() * TS), 3 + Math.floor(r() * 12), pal.shade);
  if (mossy) for (let i = 0; i < 7; i++) { const x = Math.floor(r() * TS); px(g, x, 3, pal.moss); if (r() > 0.4) px(g, x, 4, pal.moss2); if (r() > 0.7) px(g, x, 5, pal.moss); }
  rect(g, 0, 0, 1, TS, pal.line); rect(g, TS - 1, 0, 1, TS, pal.line);
  return c;
}

/* ---- ruin backdrop: dark temple facade with roots and alcoves ---- */
function ruin(seed, pal, kind) {
  const c = cv(TS, TS), g = c.getContext('2d'), r = rng(seed);
  rect(g, 0, 0, TS, TS, pal.back);
  for (let y = 0; y < TS; y += 4) rect(g, 0, y, TS, 1, pal.back2);
  if (kind === 0) {      // windowed wall
    for (let i = 0; i < 2; i++) { rect(g, 2 + i * 8, 4, 5, 8, '#0c0905'); rect(g, 2 + i * 8, 4, 5, 1, pal.line); }
  } else if (kind === 1) { // tree roots
    for (let k = 0; k < 3; k++) {
      let x = 3 + k * 5 + Math.floor(r() * 3);
      for (let y = 0; y < TS; y++) { x += Math.round((r() - 0.5) * 1.4); x = Math.max(0, Math.min(TS - 2, x)); px(g, x, y, pal.rootD); px(g, x + 1, y, pal.root); if (r() > 0.6) px(g, x + 2, y, pal.rootD); }
    }
  } else if (kind === 2) { // alcove with a seated statue
    rect(g, 2, 2, 12, 13, '#0c0905'); rect(g, 2, 2, 12, 1, pal.line);
    rect(g, 6, 4, 4, 3, pal.statue); rect(g, 5, 7, 6, 5, pal.statue2); rect(g, 4, 10, 8, 3, pal.statue); px(g, 7, 5, '#3a2810'); px(g, 8, 5, '#3a2810');
    px(g, 3, 5, '#ffb347'); px(g, 12, 5, '#ffb347');   // torches
  }
  for (let i = 0; i < 5; i++) px(g, Math.floor(r() * TS), Math.floor(r() * TS), pal.moss);
  return c;
}

/* ---- props ---- */
function roundRock() {
  const c = cv(TS, TS), g = c.getContext('2d');
  const cx = 7.5, cy = 8, R = 6.6;
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d > R) continue;
    const lit = (-dx * 0.6 - dy * 0.8) / R;
    let col = lit > 0.35 ? '#e6d3a0' : lit > -0.05 ? '#cdb883' : lit > -0.45 ? '#a89468' : '#7d6c47';
    if (d > R - 1) col = '#3b3220';
    px(g, x, y, col);
  }
  // carved sun glyph: ring, dot and short rays
  const gl = '#5a4a2c';
  for (const [x, y] of [[7, 5], [8, 5], [6, 6], [9, 6], [5, 7], [10, 7], [5, 8], [10, 8], [6, 9], [9, 9], [7, 10], [8, 10]]) px(g, x, y, gl);
  px(g, 7, 7, gl); px(g, 8, 7, gl); px(g, 7, 8, gl); px(g, 8, 8, gl);
  for (const [x, y] of [[7, 3], [8, 3], [3, 7], [12, 7], [7, 12], [8, 12]]) px(g, x, y, '#6a5836');
  return c;
}

function shrub(v) {
  const c = cv(TS, TS), g = c.getContext('2d'), r = rng(31 + v * 7);
  const cols = ['#143d12', '#2c7a24', '#46a233', '#7ad254'];
  const blobs = [[5, 9, 5], [10, 9, 5], [8, 6, 5], [8, 11, 4]];
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    let inside = false, shade = 0;
    for (const [bx, by, br] of blobs) {
      const d = Math.hypot(x - bx, (y - by) * 1.15);
      if (d < br) { inside = true; shade = Math.max(shade, (-(x - bx) * 0.5 - (y - by) * 0.9) / br); if (d > br - 1.1) shade -= 0.7; }
    }
    if (!inside) continue;
    px(g, x, y, shade > 0.45 ? cols[3] : shade > 0.0 ? cols[2] : shade > -0.5 ? cols[1] : cols[0]);
  }
  for (let i = 0; i < 12; i++) { const x = 3 + Math.floor(r() * 10), y = 4 + Math.floor(r() * 9); if (g.getImageData(x, y, 1, 1).data[3]) px(g, x, y, r() > 0.5 ? cols[3] : cols[0]); }
  return c;
}

function gem(v) {
  const c = cv(TS, TS), g = c.getContext('2d');
  const cx = 7.5, cy = 8, R = 5.2;
  const pal = v ? ['#6a2a00', '#d9690a', '#ff9a1f', '#ffc866'] : ['#6a3200', '#e0780c', '#ffa91f', '#ffd27a'];
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d > R) continue;
    const lit = (-dx * 0.7 - dy * 0.7) / R;
    px(g, x, y, d > R - 1 ? pal[0] : lit > 0.4 ? pal[3] : lit > -0.1 ? pal[2] : pal[1]);
  }
  px(g, 5, 5, '#fff7dc'); px(g, 6, 5, '#fff7dc'); px(g, 5, 6, '#fff7dc');   // highlight
  return c;
}

function chest(open) {
  const c = cv(TS, TS), g = c.getContext('2d');
  // body
  rect(g, 2, 8, 12, 6, '#7a1f16'); rect(g, 2, 8, 12, 1, '#2a1208'); rect(g, 2, 13, 12, 1, '#2a1208');
  rect(g, 2, 8, 1, 6, '#2a1208'); rect(g, 13, 8, 1, 6, '#2a1208');
  rect(g, 3, 9, 10, 4, '#c0392b'); rect(g, 3, 9, 10, 1, '#e0584a');
  rect(g, 7, 8, 2, 6, '#f2c04a'); rect(g, 7, 10, 2, 2, '#a67a1e'); rect(g, 3, 12, 10, 1, '#a67a1e');
  if (!open) {
    rect(g, 2, 4, 12, 4, '#2a1208'); rect(g, 3, 5, 10, 3, '#c0392b'); rect(g, 3, 5, 10, 1, '#e0584a'); rect(g, 7, 4, 2, 4, '#f2c04a');
  } else {
    rect(g, 2, 1, 12, 2, '#2a1208'); rect(g, 3, 2, 10, 1, '#7a1f16'); rect(g, 2, 1, 1, 6, '#2a1208'); rect(g, 13, 1, 1, 6, '#2a1208');
    rect(g, 3, 3, 10, 5, '#ffd27a'); for (const [x, y] of [[4, 4], [7, 3], [10, 5], [6, 6], [11, 3]]) { rect(g, x, y, 2, 2, '#ff9a1f'); px(g, x, y, '#fff3c4'); }
  }
  return c;
}

const keySprite = () => art([
  '................', '................', '.....oooo.......', '....oggggo......', '...ogGooGgo.....', '...ogo..ogo.....',
  '...ogGooGgo.....', '....oggggo......', '.....ogo........', '.....ogo........', '.....ogGoo......', '.....ogggo......', '.....ogGoo......', '.....ogggo......',
  '......ooo.......', '................'], { o: '#4a3410', g: '#f5c453', G: '#b8862a' });

function door() {
  const c = cv(TS, TS), g = c.getContext('2d');
  rect(g, 0, 0, TS, TS, '#5b4630'); rect(g, 0, 0, TS, 1, '#8a6e48'); rect(g, 0, 15, TS, 1, '#2a1c0e');
  for (let x = 1; x < TS; x += 4) rect(g, x, 1, 1, 14, '#3a2a18');
  rect(g, 1, 6, 14, 1, '#2a1c0e'); rect(g, 1, 11, 14, 1, '#2a1c0e');
  rect(g, 5, 5, 6, 7, '#b8862a'); rect(g, 6, 6, 4, 5, '#f5c453'); rect(g, 7, 7, 2, 2, '#4a3410'); rect(g, 7, 9, 2, 2, '#4a3410');
  return c;
}

function spike(up) {
  const c = cv(TS, TS), g = c.getContext('2d');
  rect(g, 1, 1, 14, 14, '#3a342c'); rect(g, 1, 1, 14, 1, '#6a6254'); rect(g, 1, 14, 14, 1, '#1e1a14');
  if (up) {
    for (const x of [3, 8, 13]) for (const y of [4, 10]) { px(g, x, y - 2, '#f4f6f8'); rect(g, x - 1, y - 1, 3, 2, '#c9cfd6'); rect(g, x - 1, y + 1, 3, 1, '#7a828a'); }
  } else for (const [x, y] of [[4, 4], [11, 4], [4, 11], [11, 11]]) { px(g, x, y, '#0e0c08'); px(g, x + 1, y, '#0e0c08'); }
  return c;
}

function pit() {
  const c = cv(TS, TS), g = c.getContext('2d');
  rect(g, 0, 0, TS, TS, '#050403'); rect(g, 0, 0, TS, 3, '#1a1510'); rect(g, 0, 3, TS, 1, '#0c0a07');
  for (const [x, y] of [[3, 8], [11, 10], [7, 12], [13, 6]]) px(g, x, y, '#14100b');
  return c;
}

function crackOverlay() {
  const c = cv(TS, TS), g = c.getContext('2d');
  const pts = [[8, 0], [7, 3], [9, 5], [6, 8], [8, 10], [7, 13], [9, 15]];
  for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; for (let t = 0; t <= 4; t++) px(g, Math.round(x0 + (x1 - x0) * t / 4), Math.round(y0 + (y1 - y0) * t / 4), '#1a1208'); }
  for (const [x, y] of [[5, 8], [4, 8], [10, 5], [11, 5], [10, 10], [11, 11]]) px(g, x, y, '#1a1208');
  return c;
}
function crumbleTile() {
  const c = cv(TS, TS), g = c.getContext('2d');
  rect(g, 0, 0, TS, TS, '#8a7a50'); rect(g, 0, 0, TS, 1, '#b6a470'); rect(g, 0, 15, TS, 1, '#4a3e22');
  for (const [x0, y0, x1, y1] of [[2, 3, 7, 7], [7, 7, 6, 12], [10, 2, 12, 8], [12, 8, 9, 13]]) for (let t = 0; t <= 5; t++) px(g, Math.round(x0 + (x1 - x0) * t / 5), Math.round(y0 + (y1 - y0) * t / 5), '#2a2010');
  return c;
}

function checkpoint(on) {
  const c = cv(TS, TS), g = c.getContext('2d');
  const ring = on ? '#7dff9a' : '#37c4ee', dark = on ? '#14602a' : '#0a3f5c', glow = on ? '#d8ffe0' : '#c8f4ff';
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d < 7 && d > 5.6) px(g, x, y, ring); else if (d <= 5.6) px(g, x, y, dark); else if (d < 7.8 && d >= 7) px(g, x, y, dark);
  }
  // star
  for (const [x, y] of [[7, 3], [8, 3], [7, 4], [8, 4], [7, 5], [8, 5], [7, 10], [8, 10], [7, 11], [8, 11], [7, 12], [8, 12], [3, 7], [3, 8], [4, 7], [4, 8], [5, 7], [5, 8], [10, 7], [10, 8], [11, 7], [11, 8], [12, 7], [12, 8]]) px(g, x, y, glow);
  rect(g, 6, 6, 4, 4, glow);
  return c;
}

function fireHead() { // carved snarling face, looking east
  const c = cv(TS, TS), g = c.getContext('2d');
  rect(g, 0, 0, TS, TS, '#5a5348'); rect(g, 0, 0, TS, 1, '#8a8272'); rect(g, 0, 15, TS, 1, '#2a251e');
  rect(g, 2, 2, 12, 12, '#6e665a'); rect(g, 2, 2, 12, 1, '#9a9282');
  rect(g, 3, 4, 3, 2, '#1a1510'); rect(g, 3, 8, 3, 2, '#1a1510'); px(g, 4, 4, '#ff9a1f'); px(g, 4, 8, '#ff9a1f');
  rect(g, 9, 5, 5, 6, '#1a0a02'); rect(g, 10, 6, 4, 4, '#ff7a1a'); px(g, 13, 7, '#ffe27a'); px(g, 13, 8, '#ffe27a');
  for (const y of [5, 10]) rect(g, 9, y, 1, 1, '#e8e0c8');
  return c;
}

function flame(f) {
  const c = cv(TS, TS), g = c.getContext('2d'), r = rng(900 + f);
  for (let x = 0; x < TS; x++) {
    const h = 5 + Math.round(Math.sin(x * 0.9 + f * 1.7) * 2 + r() * 2);
    for (let y = 0; y < h; y++) {
      const d = Math.abs(y - h / 2) / (h / 2);
      const cy = 8 + (y - h / 2);
      const t = x / TS;
      px(g, x, Math.round(cy), d > 0.7 || t > 0.85 ? '#d8400a' : d > 0.35 ? '#ff7a1a' : t > 0.5 ? '#ffd24a' : '#fff0a0');
    }
  }
  return c;
}

function bootsSprite() {
  return art([
    '................', '................', '..oo......oo....', '.obbo....obbo...', '.obbo....obbo...', '.obbo....obbo...', '.obbbo..obbbo...',
    '.obbbbo.obbbbo..', '.obbbbo.obbbbo..', '.oggggo.oggggo..', '.ooooo..ooooo...', '................', '..w........w....', '.www......www...', '................', '................'],
  { o: '#2a1810', b: '#a8682c', g: '#f2c04a', w: '#fff3c4' });
}
function snowSprite() {
  const c = cv(TS, TS), g = c.getContext('2d');
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d < 7) px(g, x, y, d > 6 ? '#0a3f5c' : '#37c4ee');
  }
  const L = '#e8fbff';
  for (let i = -5; i <= 5; i++) { px(g, 7, 8 + i, L); px(g, 8, 8 + i, L); px(g, 8 + i, 7, L); px(g, 8 + i, 8, L); }
  for (let i = -3; i <= 3; i++) { px(g, 7 + i, 7 + i, L); px(g, 8 - i, 7 + i, L); }
  return c;
}
function hammerSprite() {
  const c = cv(TS, TS), g = c.getContext('2d');
  for (let i = 0; i < 9; i++) { px(g, 4 + i, 12 - i, '#6a3f18'); px(g, 5 + i, 12 - i, '#a8682c'); }
  rect(g, 8, 2, 6, 5, '#2a2a30'); rect(g, 9, 3, 4, 3, '#9aa2ac'); rect(g, 9, 3, 4, 1, '#dfe6ee');
  return c;
}
function orb(on) {
  const c = cv(TS, TS), g = c.getContext('2d');
  rect(g, 4, 11, 8, 3, '#4a4540'); rect(g, 5, 10, 6, 1, '#6a645c');
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const d = Math.hypot(x - 7.5, y - 6.5);
    if (d < 4.6) px(g, x, y, !on ? '#2c2c30' : d > 3.5 ? '#2fae4a' : d > 2 ? '#7dff9a' : '#e6ffe8');
  }
  return c;
}

function exitPortal(sealed) {
  const c = cv(TS, TS), g = c.getContext('2d');
  const o = sealed ? '#ff3a2a' : '#ffd36b', i2 = sealed ? '#7a1208' : '#a8741a';
  rect(g, 0, 0, TS, TS, '#1a1510'); rect(g, 1, 3, 14, 13, '#5a5348');
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const d = Math.hypot((x - 7.5) / 1.0, (y - 9) / 1.15);
    if (d < 6.5 && d > 5.2) px(g, x, y, o); else if (d <= 5.2) px(g, x, y, d < 2.5 ? '#fff6d0' : i2);
  }
  return c;
}

function snakeFrames() {
  const out = [];
  for (let f = 0; f < 2; f++) {
    const c = cv(TS, TS), g = c.getContext('2d');
    const body = [[2, 11], [3, 11], [4, 10], [5, 9], [6, 9], [7, 10], [8, 11], [9, 11], [10, 10], [11, 9], [12, 8]];
    body.forEach(([x, y], i) => { const yy = y + (f ? ((i % 2) ? 0 : 1) : ((i % 2) ? 1 : 0)) - 1; rect(g, x, yy, 2, 3, '#1c5c24'); rect(g, x, yy, 2, 1, '#46c24a'); px(g, x, yy + 1, '#2f8a34'); });
    rect(g, 11, 5, 4, 4, '#1c5c24'); rect(g, 11, 5, 4, 1, '#46c24a'); px(g, 13, 6, '#ffe36a'); px(g, 14, 6, '#d82a1a'); px(g, 15, 8, '#e0402a');
    rect(g, 1, 12, 2, 1, '#e8d24a');
    out.push(c);
  }
  return out;
}

/* ---- the explorer: small safari climber, arms out, hat on ---- */
function explorerFrame(back, step, hang) {
  const c = cv(TS, TS), g = c.getContext('2d');
  const hat = '#c9a24a', hatD = '#8a6a22', skin = '#f2c9a0', shirt = '#3a6ea8', shirtD = '#24487a', pants = '#7a4a22', boot = '#3a2410', hair = '#5a3a1a';
  const sx = step ? 1 : 0;
  // legs
  rect(g, 6, 12, 2, 3 - (step ? 0 : 1), pants); rect(g, 9, 12, 2, 3 - (step ? 1 : 0), pants);
  rect(g, 6, 14 - (step ? 0 : 1), 2, 1, boot); rect(g, 9, 14 - (step ? 1 : 0), 2, 1, boot);
  // torso
  rect(g, 5, 8, 6, 5, shirt); rect(g, 5, 12, 6, 1, shirtD);
  if (back) { rect(g, 5, 8, 6, 5, shirtD); rect(g, 6, 8, 4, 4, '#6a4a2a'); rect(g, 6, 8, 4, 1, '#8a6a42'); }
  // arms: out to the sides, hands up (climbing)
  const ay = hang ? 6 : 7;
  rect(g, 3, ay + sx, 2, 4, shirt); rect(g, 11, ay + (1 - sx), 2, 4, shirt);
  rect(g, 3, ay + sx - 1, 2, 1, skin); rect(g, 11, ay + (1 - sx) - 1, 2, 1, skin);
  // head + hat
  rect(g, 5, 4, 6, 4, back ? hair : skin);
  if (!back) { px(g, 6, 6, '#1a1008'); px(g, 9, 6, '#1a1008'); px(g, 7, 7, '#c07a5a'); px(g, 8, 7, '#c07a5a'); }
  rect(g, 4, 3, 8, 2, hat); rect(g, 5, 1, 6, 2, hat); rect(g, 5, 1, 6, 1, '#e6c274'); rect(g, 4, 4, 8, 1, hatD);
  return c;
}

function golem(glow) {
  const c = cv(32, 32), g = c.getContext('2d'), r = rng(7);
  const body = '#6a7266', hi = '#98a290', lo = '#3a4038';
  rect(g, 8, 14, 16, 14, lo); rect(g, 9, 14, 14, 13, body); rect(g, 9, 14, 14, 2, hi);
  rect(g, 4, 12, 7, 12, lo); rect(g, 5, 12, 5, 11, body); rect(g, 21, 12, 7, 12, lo); rect(g, 22, 12, 5, 11, body);
  rect(g, 10, 4, 12, 11, lo); rect(g, 11, 4, 10, 10, body); rect(g, 11, 4, 10, 2, hi);
  rect(g, 12, 8, 3, 2, glow); rect(g, 17, 8, 3, 2, glow); rect(g, 13, 12, 6, 1, '#1a1a14');
  rect(g, 11, 28, 4, 3, lo); rect(g, 17, 28, 4, 3, lo);
  for (let i = 0; i < 24; i++) px(g, 6 + Math.floor(r() * 20), 6 + Math.floor(r() * 22), r() > 0.5 ? hi : lo);
  rect(g, 14, 17, 4, 4, glow); rect(g, 15, 18, 2, 2, '#ffffff');
  return c;
}

/* ---- palettes per world ---- */
const PALS = {
  jungle: {
    floor: { base: '#1f5c24', mid: '#2f8a34', light: '#52b84a', dark: '#103c14' },
    wall: { stone: '#c2a45a', stone2: '#b3944c', light: '#e6cf8a', line: '#5e4a22', shade: '#6e5a2c', moss: '#46a233', moss2: '#2c7a24' },
    ruin: { back: '#3a2c18', back2: '#2e2312', line: '#6a5430', root: '#7a6a3a', rootD: '#4a3e1e', statue: '#c8a24a', statue2: '#8a6a22', moss: '#2c5a1e' },
  },
  sand: {
    floor: { base: '#a8793a', mid: '#c4954c', light: '#e6bf78', dark: '#6e4a1c' },
    wall: { stone: '#d8b87c', stone2: '#c9a868', light: '#f2dca0', line: '#6e5222', shade: '#8a6a30', moss: '#a8a04a', moss2: '#8a8238' },
    ruin: { back: '#4a3418', back2: '#3a2810', line: '#7a5a2a', root: '#8a7040', rootD: '#5a4420', statue: '#e0b85a', statue2: '#a07a2a', moss: '#6a6a2a' },
  },
  ember: {
    floor: { base: '#3a2a26', mid: '#54403a', light: '#ff7a2a', dark: '#1c1210' },
    wall: { stone: '#8a6a58', stone2: '#7a5a4a', light: '#b08a72', line: '#2c1a12', shade: '#4a3024', moss: '#ff6a20', moss2: '#c04a14' },
    ruin: { back: '#2a1a16', back2: '#201210', line: '#5a3a2a', root: '#6a4a3a', rootD: '#3a2418', statue: '#b0705a', statue2: '#7a4a3a', moss: '#a8420e' },
  },
};

export function buildSprites(theme) {
  const P = PALS[theme] || PALS.jungle;
  const S = {};
  S.floor = [0, 1, 2, 3].map((i) => vineFloor(11 + i * 5, P.floor));
  S.wall = [0, 1, 2, 3].map((i) => wallFace(21 + i * 9, P.wall));
  S.ruin = [0, 1, 2, 1, 0, 1].map((k, i) => ruin(41 + i * 3, P.ruin, k));
  S.rock = roundRock();
  S.shrub = [shrub(0), shrub(1)];
  S.gem = [gem(0), gem(1)];
  S.chest = chest(false); S.chestOpen = chest(true);
  S.key = keySprite();
  S.door = door();
  S.spikeUp = spike(true); S.spikeDown = spike(false);
  S.pit = pit(); S.crack = crackOverlay(); S.crumble = crumbleTile();
  S.cp = checkpoint(false); S.cpOn = checkpoint(true);
  const fh = fireHead();
  S.fireHead = { 1: fh, 0: fh };
  S.fireHeadDir = (dx, dz) => (dx === 1 ? fh : dx === -1 ? flipX(fh) : dz === 1 ? rot(fh, 1) : rot(fh, 3));
  S.flames = [0, 1, 2, 3].map(flame);
  S.boots = bootsSprite(); S.snow = snowSprite(); S.hammer = hammerSprite();
  S.orb = orb(true); S.orbOff = orb(false);
  S.exit = exitPortal(false); S.exitSealed = exitPortal(true);
  S.snake = snakeFrames();
  S.snakeL = S.snake.map(flipX);
  S.expl = {
    front: [explorerFrame(false, 0, false), explorerFrame(false, 1, false)],
    back: [explorerFrame(true, 0, false), explorerFrame(true, 1, false)],
    hang: explorerFrame(false, 0, true),
  };
  S.golem = golem(theme === 'ember' ? '#ff7a1a' : theme === 'sand' ? '#ffd24a' : '#9dff7a');
  S.flip = flipX; S.rot = rot;
  return S;
}
