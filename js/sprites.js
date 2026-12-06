// Original painted-pixel art, drawn in code with gradients, outlines and shading.
// Every sprite is authored on a 32x32 unit tile and rendered at Q times that size, so it stays
// sharp when the game scales it to the screen.
export const TS = 32;
export const Q = 3;

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w * Q; c.height = h * Q;
  const g = c.getContext('2d');
  g.scale(Q, Q);
  return [c, g];
}
function rng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
const lg = (g, x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
const rg = (g, x, y, r0, r1, stops) => { const gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
const ell = (g, x, y, rx, ry, fill) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } };

/* ---------------- noise, for natural-looking stone ---------------- */
const hash2 = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.2;
// rough, weathered surface laid over painted blocks
function grain(c, seed, strength = 0.5) {
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = (y * c.width + x) * 4, u = x / Q, v = y / Q;
    const bump = fbm(u * 0.45 + seed, v * 0.45) - fbm(u * 0.45 + seed + 0.35, v * 0.45 + 0.35);
    let k = 1 + (fbm(u * 0.22 + seed, v * 0.22) - 0.5) * strength + bump * strength * 1.8 + (hash2(x + seed, y) - 0.5) * 0.14;
    if (noise(u * 1.1 + seed, v * 1.1) > 0.8) k *= 0.8;
    a[i] *= k; a[i + 1] *= k; a[i + 2] *= k;
  }
  g.putImageData(d, 0, 0);
  return c;
}

// hard alpha edge + dark outline, so sprites read crisply against any background
function finish(c, col = '#1a1008', thick = Q) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  const d = g.getImageData(0, 0, w, h), a = d.data;
  for (let i = 3; i < a.length; i += 4) a[i] = a[i] > 90 ? 255 : 0;
  const rgb = [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)];
  for (let pass = 0; pass < thick; pass++) {
    const src = new Uint8ClampedArray(a);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3]) continue;
      if ((x > 0 && src[i - 4 + 3]) || (x < w - 1 && src[i + 4 + 3]) || (y > 0 && src[i - w * 4 + 3]) || (y < h - 1 && src[i + w * 4 + 3])) {
        a[i] = rgb[0]; a[i + 1] = rgb[1]; a[i + 2] = rgb[2]; a[i + 3] = 255;
      }
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}
const flipX = (src) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); return c; };
const rot = (src, q) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.translate(src.width / 2, src.height / 2); g.rotate((q * Math.PI) / 2); g.drawImage(src, -src.width / 2, -src.height / 2); return c; };

/* ---------------- foliage ---------------- */
// one pointed leaf with a lit half, a shaded half and a midrib
function leaf(g, x, y, ang, len, wid, lit, dark, rib) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const half = (side, col) => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, side * wid, len, 0); g.lineTo(0, 0); g.fillStyle = col; g.fill(); };
  half(-1, lit); half(1, dark);
  g.strokeStyle = rib; g.lineWidth = 0.3; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -0.25, len * 0.92, 0); g.stroke();
  g.restore();
}

/* ---------------- ground: leaf litter and creepers (grit in the dry worlds) ---------------- */
function floorTile(seed, P, leafy) {
  const [c, g] = cv(TS, TS), r = rng(seed);
  g.fillStyle = lg(g, 0, 0, 0, TS, [[0, P.base], [1, P.base2]]); g.fillRect(0, 0, TS, TS);
  grain(c, seed, 0.55);
  const wrap = (fn) => { for (const ox of [-TS, 0, TS]) for (const oy of [-TS, 0, TS]) fn(ox, oy); };
  for (let i = 0; i < 3; i++) {
    const x = r() * TS, y = r() * TS, bx = (r() - 0.5) * 26, by = (r() - 0.5) * 26;
    wrap((ox, oy) => { g.strokeStyle = P.dark; g.globalAlpha = 0.8; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + bx, y + oy, x + ox + bx, y + oy + by); g.stroke(); g.globalAlpha = 1; });
  }
  for (let i = 0; i < (leafy ? 34 : 9); i++) {
    const x = r() * TS, y = r() * TS, ang = r() * 6.28, len = 3 + r() * 3.4, w = len * 0.36;
    const col = r() > 0.6 ? P.mid : P.dark;
    wrap((ox, oy) => { g.globalAlpha = 0.85; leaf(g, x + ox, y + oy, ang, len, w, col, P.dark, P.leaf); g.globalAlpha = 1; });
  }
  if (!leafy) for (let i = 0; i < 16; i++) { const x = 2 + r() * 28, y = 2 + r() * 28, q = 0.5 + r() * 1.3; ell(g, x + 0.5, y + 0.6, q, q * 0.7, 'rgba(0,0,0,0.35)'); ell(g, x, y, q, q * 0.7, r() > 0.5 ? P.mid : P.dark); }
  return c;
}

/* ---------------- sandstone ledges ---------------- */
function stoneTexture(g, seed, P, h) {
  const r = rng(seed);
  g.fillStyle = P.mortar; g.fillRect(0, 0, TS, h);
  const rows = [[0, 10], [10, 11], [21, 11]];
  rows.forEach(([y0, bh], ri) => {
    if (y0 >= h) return;
    const off = (ri % 2) * 8 - 4 + Math.floor(r() * 3);
    for (let x = off - 16; x < TS + 16; x += 16 + (r() > 0.7 ? 2 : 0)) {
      const bw = 16, tone = r();
      g.save(); rr(g, x + 0.7, y0 + 0.7, bw - 1.4, bh - 1.4, 1.6); g.clip();
      g.fillStyle = lg(g, x, y0, x + bw * 0.7, y0 + bh, [[0, tone > 0.5 ? P.hi : P.lit], [0.55, P.stone], [1, P.shade]]); g.fillRect(x, y0, bw, bh);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + 1, y0 + 0.7, bw - 3, 1);
      for (let i = 0; i < 4; i++) { g.fillStyle = r() > 0.5 ? P.shade : P.hi; g.globalAlpha = 0.35; g.fillRect(x + r() * bw, y0 + 1.5 + r() * (bh - 3), 1 + r() * 2, 1); }
      g.globalAlpha = 1;
      if (r() > 0.78) { g.fillStyle = P.moss; g.globalAlpha = 0.9; ell(g, x + 3 + r() * 10, y0 + 1.6, 3 + r() * 2.5, 1.4 + r()); g.fill(); g.fillStyle = P.moss2; ell(g, x + 4 + r() * 8, y0 + 2.2, 2, 1); g.fill(); g.globalAlpha = 1; }
      g.restore();
    }
  });
}
function wallTop(seed, P) { const [c, g] = cv(TS, TS); stoneTexture(g, seed, P, TS); return grain(c, seed, 0.6); }
function wallFace(seed, P) {
  const [c, g] = cv(TS, TS), r = rng(seed + 5);
  g.save(); g.beginPath(); g.rect(0, 0, TS, 19); g.clip(); stoneTexture(g, seed, P, 19); g.restore();
  g.fillStyle = 'rgba(255,248,210,0.7)'; g.fillRect(0, 17.6, TS, 1.2);
  g.fillStyle = lg(g, 0, 19, 0, TS, [[0, P.faceHi], [1, P.faceLo]]); g.fillRect(0, 19, TS, 13);
  g.fillStyle = P.mortar; g.fillRect(0, 25, TS, 1);
  const off = Math.floor(r() * 6);
  for (let x = off; x < TS + 8; x += 12) { g.fillRect(x, 19, 1, 6); g.fillRect(x - 6, 26, 1, 6); }
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, 19, TS, 2);
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 31, TS, 1);
  for (let i = 0; i < 4; i++) { g.fillStyle = P.moss; ell(g, r() * TS, 19.6, 2.4, 1.2); g.fill(); }
  return grain(c, seed + 3, 0.55);
}
function edge(kind, P) {   // dark rim where a ledge meets open floor
  const w = kind === 'T' ? TS : 4, h = kind === 'T' ? 4 : TS;
  const [c, g] = cv(w, h);
  if (kind === 'T') { g.fillStyle = lg(g, 0, 0, 0, 4, [[0, 'rgba(20,12,4,0.9)'], [0.5, 'rgba(20,12,4,0.5)'], [1, 'rgba(20,12,4,0)']]); g.fillRect(0, 0, w, h); }
  else { const dirR = kind === 'R'; g.fillStyle = lg(g, dirR ? 4 : 0, 0, dirR ? 0 : 4, 0, [[0, 'rgba(20,12,4,0.9)'], [0.45, 'rgba(20,12,4,0.5)'], [1, 'rgba(20,12,4,0)']]); g.fillRect(0, 0, w, h); }
  return c;
}
function shadow(kind) {
  const w = kind === 'T' ? TS : 9, h = kind === 'T' ? 11 : TS;
  const [c, g] = cv(w, h);
  if (kind === 'T') g.fillStyle = lg(g, 0, 0, 0, h, [[0, 'rgba(8,16,6,0.62)'], [1, 'rgba(8,16,6,0)']]);
  else g.fillStyle = lg(g, kind === 'L' ? 0 : w, 0, kind === 'L' ? w : 0, 0, [[0, 'rgba(8,16,6,0.5)'], [1, 'rgba(8,16,6,0)']]);
  g.fillRect(0, 0, w, h);
  return c;
}

/* ---------------- ruined temple backdrop: roots, arches, idols ---------------- */
function ruin(seed, P, kind) {
  const [c, g] = cv(TS, TS), r = rng(seed);
  g.fillStyle = lg(g, 0, 0, 0, TS, [[0, P.back], [1, P.back2]]); g.fillRect(0, 0, TS, TS);
  g.strokeStyle = P.line; g.lineWidth = 1;
  for (let y = 0; y < TS; y += 8) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(TS, y + 0.5); g.stroke(); for (let x = (y / 8 % 2) * 8 + r() * 4; x < TS; x += 16) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 8); g.stroke(); } }
  const root = (x0, x1, bend) => {
    const path = () => { g.beginPath(); g.moveTo(x0, -2); g.bezierCurveTo(x0 + bend, 10, x1 - bend, 22, x1, TS + 2); };
    g.lineCap = 'round';
    path(); g.strokeStyle = P.rootD; g.lineWidth = 6; g.stroke();
    path(); g.strokeStyle = P.root; g.lineWidth = 4; g.stroke();
    g.save(); g.translate(-1, 0); path(); g.strokeStyle = P.rootHi; g.lineWidth = 1.2; g.stroke(); g.restore();
  };
  if (kind === 1) { root(8, 12, 7); root(25, 21, -6); }
  if (kind === 2) {   // arched alcove holding a gold idol
    g.fillStyle = '#0a0603'; g.beginPath(); g.moveTo(5, TS); g.lineTo(5, 12); g.arc(16, 12, 11, Math.PI, 0); g.lineTo(27, TS); g.fill();
    g.strokeStyle = P.rootHi; g.lineWidth = 1.2; g.beginPath(); g.moveTo(5, TS); g.lineTo(5, 12); g.arc(16, 12, 11, Math.PI, 0); g.lineTo(27, TS); g.stroke();
    g.fillStyle = rg(g, 16, 22, 1, 13, [[0, 'rgba(255,170,60,0.55)'], [1, 'rgba(255,170,60,0)']]); g.fillRect(4, 8, 24, 24);
    g.fillStyle = lg(g, 10, 12, 22, 30, [[0, P.statue], [1, P.statue2]]);
    ell(g, 16, 13.5, 3.4, 3.6, g.fillStyle); rr(g, 11, 17, 10, 9, 3); g.fill(); ell(g, 16, 28, 9, 3.2, g.fillStyle);
    g.fillStyle = '#0a0603'; g.fillRect(14.2, 12.8, 1.2, 1.2); g.fillRect(16.8, 12.8, 1.2, 1.2);
    for (const x of [7.5, 24.5]) { g.fillStyle = '#6a4a22'; g.fillRect(x - 0.5, 22, 1, 8); g.fillStyle = '#ffd25a'; ell(g, x, 21, 1.1, 2); g.fill(); }
  }
  if (kind === 3) {   // slit windows
    for (const x of [6, 19]) { g.fillStyle = '#0a0603'; g.beginPath(); g.moveTo(x, 24); g.lineTo(x, 12); g.arc(x + 3.5, 12, 3.5, Math.PI, 0); g.lineTo(x + 7, 24); g.fill(); g.strokeStyle = P.line; g.stroke(); }
    root(16, 15, 3);
  }
  for (let i = 0; i < 5; i++) { g.fillStyle = P.moss; g.globalAlpha = 0.7; ell(g, r() * TS, r() * TS, 2, 1); g.fill(); }
  g.globalAlpha = 1;
  return c;
}

/* ---------------- objects ---------------- */
// a weathered granite boulder, lit from the upper left, rendered pixel by pixel
function boulder() {
  const [c, g] = cv(TS, TS);
  const w = c.width, d = g.createImageData(w, w), a = d.data;
  const L = [-0.52, -0.62, 0.59];
  const height = (u, v, R) => {
    const q = 1 - (u * u + v * v) / (R * R);
    return q <= 0 ? 0 : Math.sqrt(q) * R + (fbm(u * 0.3 + 7, v * 0.3 + 3) - 0.5) * 6 + (noise(u * 1.1, v * 1.1) - 0.5) * 1.1;
  };
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const u = x / Q - 16, v = y / Q - 16.3;
    const th = Math.atan2(v, u);
    const R = 13.6 * (1 + (noise(Math.cos(th) * 2.4 + 5, Math.sin(th) * 2.4 + 9) - 0.5) * 0.16);
    const dist = Math.hypot(u, v);
    const cover = Math.max(0, Math.min(1, (R - dist) * Q + 0.5));
    if (!cover) continue;
    const e = 0.35, h = height(u, v, R);
    let nx = (height(u - e, v, R) - height(u + e, v, R)) / (2 * e), ny = (height(u, v - e, R) - height(u, v + e, R)) / (2 * e), nz = 1;
    const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    let light = 0.28 + 0.92 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    light *= 0.7 + 0.3 * Math.min(1, h / 8);                    // darker towards the rim
    const tone = fbm(u * 0.17 + 20, v * 0.17 + 11);
    let col = [128 + tone * 60, 118 + tone * 54, 100 + tone * 44];
    const speck = hash2(x >> 1, y >> 1);
    if (speck > 0.9) col = col.map((k) => k * 1.3); else if (speck < 0.12) col = col.map((k) => k * 0.62);
    if (Math.abs(fbm(u * 0.2 + 40, v * 0.2 + 2) - 0.5) < 0.012) light *= 0.45;          // cracks
    const moss = fbm(u * 0.24 + 3, v * 0.24 + 31) - (v + 13) / 60;
    if (moss > 0.44) col = [62 + speck * 40, 98 + speck * 52, 34 + speck * 18];
    const i = (y * w + x) * 4;
    a[i] = col[0] * light; a[i + 1] = col[1] * light; a[i + 2] = col[2] * light; a[i + 3] = cover * 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}

// a brilliant-cut jewel: flat facets that each catch the light differently
function gem(frame) {
  const [c, g] = cv(TS, TS);
  const tri = (pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = 'rgba(255,235,205,0.4)'; g.lineWidth = 0.3; g.stroke(); };
  const at = (r, k, sq = 0.94) => { const a = (k * Math.PI) / 8; return [16 + Math.cos(a) * r, 16 + Math.sin(a) * r * sq]; };
  g.fillStyle = rg(g, 16, 17, 4, 15, [[0, 'rgba(255,120,30,0.45)'], [1, 'rgba(255,120,30,0)']]); g.fillRect(0, 0, TS, TS);
  const shade = (k, base) => {
    const a = (k * Math.PI) / 8, lit = Math.max(0, Math.cos(a + 2.3 - frame * 0.35));
    const flick = hash2(k + frame * 3, base) - 0.5;
    const l = Math.max(10, Math.min(88, base + lit * 36 + flick * 34));
    return `hsl(${14 + lit * 22 + flick * 8}, ${92 - lit * 6}%, ${l}%)`;
  };
  for (let k = 0; k < 16; k += 2) {
    tri([at(12.6, k), at(12.6, k + 1), at(9, k + 1)], shade(k, 20));
    tri([at(12.6, k + 1), at(12.6, k + 2), at(9, k + 1)], shade(k + 1, 28));
    tri([at(12.6, k), at(9, k + 1), at(9, k - 1)], shade(k + 7, 30));
    tri([at(9, k - 1), at(9, k + 1), at(6.2, k)], shade(k + 3, 40));
    tri([at(6.2, k), at(9, k + 1), at(6.2, k + 2)], shade(k + 5, 34));
  }
  g.beginPath(); for (let k = 0; k < 16; k += 2) { const [x, y] = at(6.2, k); if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath();
  g.fillStyle = lg(g, 10, 10, 22, 23, [[0, 'hsl(38,100%,78%)'], [0.35, 'hsl(28,96%,55%)'], [0.6, 'hsl(14,90%,34%)'], [1, 'hsl(32,100%,60%)']]); g.fill();
  g.strokeStyle = 'rgba(255,240,215,0.55)'; g.lineWidth = 0.35; g.stroke();
  tri([[11.5, 13.5], [15, 11], [13.4, 16]], 'rgba(255,255,255,0.7)');
  const sx = 11 + frame, sy = 9.5;
  g.fillStyle = rg(g, sx, sy, 0, 3.4, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(sx - 4, sy - 4, 8, 8);
  return c;
}

// a dense bush built leaf by leaf: shaded ones underneath, sunlit ones on top
function shrub(v) {
  const [c, g] = cv(TS, TS), r = rng(77 + v * 131);
  g.fillStyle = rg(g, 16, 17, 2, 14, [[0, 'rgba(8,30,10,0.95)'], [0.75, 'rgba(8,30,10,0.8)'], [1, 'rgba(8,30,10,0)']]); g.fillRect(0, 0, TS, TS);
  const hue = [98, 112, 86][v % 3];
  const N = 150;
  for (let i = 0; i < N; i++) {
    const depth = i / N;                                          // 0 = buried, 1 = top
    const a = r() * 6.28, rad = Math.sqrt(r()) * (11.5 - depth * 3.5);
    const x = 16 + Math.cos(a) * rad - depth * 1.2, y = 17 + Math.sin(a) * rad * 0.85 - depth * 2.4;
    const ang = a + (r() - 0.5) * 1.5, len = 3.4 + r() * 3.6;
    const light = 10 + depth * 30 + (x + y < 30 ? 9 : -3) + r() * 9;
    const h = hue + (r() - 0.5) * 24;
    leaf(g, x + 0.5, y + 0.7, ang, len, len * 0.42, 'rgba(0,15,0,0.35)', 'rgba(0,15,0,0.35)', 'rgba(0,0,0,0)');
    leaf(g, x, y, ang, len, len * 0.4, `hsl(${h},58%,${light + 7}%)`, `hsl(${h + 8},60%,${light - 3}%)`, `hsla(${h - 22},60%,${light + 22}%,0.75)`);
  }
  return c;
}

function chest(open) {
  const [c, g] = cv(TS, TS);
  g.fillStyle = lg(g, 0, 14, 0, 28, [[0, '#c84a2a'], [1, '#7a1e12']]); rr(g, 3.5, 13, 25, 14, 2); g.fill();
  g.fillStyle = 'rgba(255,170,120,0.45)'; g.fillRect(5, 14, 22, 1.4);
  g.fillStyle = lg(g, 0, 0, 0, 1, [[0, '#f6c44a'], [1, '#b8821e']]);
  for (const x of [7, 22]) { g.fillStyle = lg(g, x, 0, x + 3, 0, [[0, '#ffd75a'], [1, '#b8821e']]); g.fillRect(x, 13, 3, 14); }
  g.fillStyle = '#d6a02a'; g.fillRect(3.5, 22, 25, 2);
  if (!open) {
    g.fillStyle = lg(g, 0, 5, 0, 14, [[0, '#e0583a'], [1, '#9a2a18']]);
    g.beginPath(); g.moveTo(3.5, 14); g.lineTo(3.5, 11); g.quadraticCurveTo(16, 1, 28.5, 11); g.lineTo(28.5, 14); g.closePath(); g.fill();
    for (const x of [7, 22]) { g.fillStyle = '#e6b02e'; g.beginPath(); g.moveTo(x, 13.5); g.lineTo(x, 8); g.quadraticCurveTo(x + 1.5, 6.5, x + 3, 7.4); g.lineTo(x + 3, 13.5); g.fill(); }
    g.fillStyle = 'rgba(255,200,170,0.5)'; g.fillRect(8, 8, 15, 1);
  } else {
    g.fillStyle = rg(g, 16, 14, 1, 14, [[0, '#fff3b0'], [0.5, '#ffb53a'], [1, '#c8620a']]); rr(g, 5, 9, 22, 6, 2); g.fill();
    g.fillStyle = '#ffd25a'; for (const [x, y] of [[9, 9], [14, 7.6], [19, 8.8], [23, 9.6]]) { ell(g, x, y, 2.4, 1.8); g.fill(); }
    g.fillStyle = lg(g, 0, 1, 0, 8, [[0, '#a02a18'], [1, '#6a1810']]); rr(g, 4, 1.5, 24, 6, 2); g.fill();
  }
  g.fillStyle = '#ffe27a'; rr(g, 13.6, 17, 4.8, 5.6, 1.2); g.fill(); g.fillStyle = '#3a2008'; g.fillRect(15.4, 18.6, 1.2, 2.4);
  return finish(c, '#2a0e06');
}

function keySprite() {
  const [c, g] = cv(TS, TS);
  g.strokeStyle = '#f6c44a'; g.lineWidth = 3.4; g.beginPath(); g.arc(16, 9.5, 5, 0, 7); g.stroke();
  g.fillStyle = lg(g, 14, 0, 18, 0, [[0, '#ffe27a'], [1, '#c8921e']]); g.fillRect(14.4, 13, 3.4, 15);
  g.fillRect(17.8, 22, 5, 2.8); g.fillRect(17.8, 26, 3.6, 2.6);
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(14.9, 14, 0.9, 11);
  return finish(c, '#3a2406');
}

function door() {
  const [c, g] = cv(TS, TS);
  g.fillStyle = '#3a2c1a'; g.fillRect(0, 0, TS, TS);
  g.fillStyle = lg(g, 0, 0, TS, 0, [[0, '#8a5a2a'], [0.5, '#a8743a'], [1, '#7a4c22']]); rr(g, 2.5, 2, 27, 29, 2); g.fill();
  g.strokeStyle = '#4a2c10'; g.lineWidth = 1; for (let x = 8; x < 29; x += 5.5) { g.beginPath(); g.moveTo(x, 2.5); g.lineTo(x, 30.5); g.stroke(); }
  g.fillStyle = '#5a5a62'; g.fillRect(2.5, 8, 27, 3.4); g.fillRect(2.5, 21, 27, 3.4);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(2.5, 8, 27, 1); g.fillRect(2.5, 21, 27, 1);
  g.fillStyle = rg(g, 16, 15, 1, 7, [[0, '#ffe98a'], [1, '#c8921e']]); ell(g, 16, 16, 5.6, 5.6); g.fill();
  g.fillStyle = '#2a1608'; ell(g, 16, 14.8, 1.5, 1.5); g.fill(); g.fillRect(15.3, 15, 1.4, 4.4);
  g.strokeStyle = '#1a1008'; g.lineWidth = 1.4; rr(g, 2.5, 2, 27, 29, 2); g.stroke();
  return c;
}

function spike(up) {
  const [c, g] = cv(TS, TS);
  g.fillStyle = lg(g, 0, 0, 0, TS, [[0, '#5a5248'], [1, '#2e2820']]); rr(g, 1.5, 1.5, 29, 29, 3); g.fill();
  g.strokeStyle = '#1a1610'; g.lineWidth = 1.2; rr(g, 1.5, 1.5, 29, 29, 3); g.stroke();
  const pts = [[8, 9], [16, 9], [24, 9], [8, 19], [16, 19], [24, 19]];
  for (const [x, y] of pts) {
    if (up) {
      g.fillStyle = lg(g, x - 3, 0, x + 3, 0, [[0, '#f4f6fa'], [0.55, '#b4bcc8'], [1, '#6a727e']]);
      g.beginPath(); g.moveTo(x - 3.4, y + 8); g.lineTo(x, y - 4.6); g.lineTo(x + 3.4, y + 8); g.closePath(); g.fill();
      g.strokeStyle = '#2a2e36'; g.lineWidth = 0.9; g.stroke();
    } else { g.fillStyle = '#0c0a06'; ell(g, x, y + 5, 2.6, 1.6); g.fill(); g.fillStyle = '#6a6254'; g.fillRect(x - 2.6, y + 6.4, 5.2, 0.8); }
  }
  return c;
}

function pit() {
  const [c, g] = cv(TS, TS);
  g.fillStyle = rg(g, 16, 14, 2, 22, [[0, '#000000'], [0.7, '#0a0705'], [1, '#2a2014']]); g.fillRect(0, 0, TS, TS);
  g.fillStyle = lg(g, 0, 0, 0, 7, [[0, 'rgba(0,0,0,0.9)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, TS, 7);
  g.fillStyle = '#c9b070'; g.fillRect(0, 29.5, TS, 2.5); g.fillStyle = '#5a4824'; g.fillRect(0, 31.4, TS, 0.8);
  return c;
}

function crackOverlay() {
  const [c, g] = cv(TS, TS);
  const pts = [[17, 0], [14, 6], [19, 11], [12, 17], [18, 22], [14, 27], [18, 32]];
  g.lineJoin = 'round';
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = 'rgba(255,230,150,0.55)'; g.lineWidth = 4.2; g.stroke();
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = '#140a02'; g.lineWidth = 2.4; g.stroke();
  for (const [x0, y0, x1, y1] of [[14, 6, 8, 9], [19, 11, 25, 13], [12, 17, 6, 20], [18, 22, 24, 25]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = '#140a02'; g.lineWidth = 1.4; g.stroke(); }
  g.fillStyle = '#6a5428'; for (const [x, y] of [[8, 29], [12, 30], [22, 29]]) { ell(g, x, y, 1.6, 1); g.fill(); }
  return c;
}
function crumbleTile() {
  const [c, g] = cv(TS, TS), r = rng(5);
  g.fillStyle = lg(g, 0, 0, TS, TS, [[0, '#d8c488'], [1, '#a08a52']]); rr(g, 1, 1, 30, 30, 3); g.fill();
  g.strokeStyle = '#4a3a1a'; g.lineWidth = 1.2; rr(g, 1, 1, 30, 30, 3); g.stroke();
  g.strokeStyle = '#3a2a10'; g.lineWidth = 1.3;
  for (const pts of [[[5, 6], [13, 13], [11, 22]], [[22, 4], [20, 14], [26, 22]], [[13, 13], [20, 14]]]) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  for (let i = 0; i < 12; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,245,200,0.5)' : 'rgba(60,40,10,0.3)'; g.fillRect(3 + r() * 26, 3 + r() * 26, 1.5, 1); }
  return c;
}

function checkpoint(on) {
  const [c, g] = cv(TS, TS);
  const hi = on ? '#d8ffe0' : '#d0f6ff', mid = on ? '#5adf7a' : '#37c4ee', lo = on ? '#177a34' : '#0e5a86';
  ell(g, 16, 25, 13, 5, '#5a5348'); ell(g, 16, 24, 12, 4, '#8a8272'); ell(g, 16, 23.4, 9.5, 3, '#4a443a');
  g.fillStyle = rg(g, 16, 14, 1, 14, [[0, on ? 'rgba(120,255,160,0.55)' : 'rgba(90,230,255,0.55)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, TS, TS);
  g.beginPath(); g.moveTo(16, 3); g.lineTo(23, 11); g.lineTo(20, 22); g.lineTo(12, 22); g.lineTo(9, 11); g.closePath();
  g.fillStyle = lg(g, 9, 3, 23, 22, [[0, hi], [0.4, mid], [1, lo]]); g.fill();
  g.strokeStyle = hi; g.lineWidth = 0.9; g.beginPath(); g.moveTo(9, 11); g.lineTo(23, 11); g.moveTo(16, 3); g.lineTo(15, 22); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.moveTo(12, 8); g.lineTo(14.5, 6); g.lineTo(13.5, 14); g.closePath(); g.fill();
  return finish(c, on ? '#08301a' : '#06283e');
}

function fireHead() {   // carved snarling face, looking east
  const [c, g] = cv(TS, TS);
  g.fillStyle = lg(g, 0, 0, TS, TS, [[0, '#8a8272'], [1, '#4a443a']]); g.fillRect(0, 0, TS, TS);
  g.strokeStyle = '#1e1a14'; g.lineWidth = 1.4; g.strokeRect(0.7, 0.7, 30.6, 30.6);
  g.fillStyle = lg(g, 4, 4, 26, 28, [[0, '#b0a690'], [1, '#6a6254']]); rr(g, 4, 4, 24, 24, 5); g.fill();
  g.fillStyle = '#1a1008'; g.beginPath(); g.moveTo(7, 9); g.lineTo(14, 12); g.lineTo(7, 14); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(7, 18); g.lineTo(14, 20); g.lineTo(7, 24); g.closePath(); g.fill();
  g.fillStyle = '#ffae3a'; ell(g, 9, 12, 1.2, 1); g.fill(); ell(g, 9, 21, 1.2, 1); g.fill();
  g.fillStyle = '#1a0802'; rr(g, 18, 9, 11, 14, 3); g.fill();
  g.fillStyle = rg(g, 26, 16, 1, 8, [[0, '#fff0a0'], [0.5, '#ff8a1a'], [1, '#a02a08']]); rr(g, 20, 11, 9, 10, 2.5); g.fill();
  g.fillStyle = '#f4ecd4'; for (const y of [9.2, 12.6, 16, 19.4]) { g.beginPath(); g.moveTo(19, y); g.lineTo(23, y + 1.6); g.lineTo(19, y + 3); g.fill(); }
  return c;
}
function flame(f) {
  const [c, g] = cv(TS, TS), r = rng(900 + f * 7);
  const w = (k) => (r() - 0.5) * 3 + k;
  const body = (h, stops) => {
    g.beginPath(); g.moveTo(0, 16 - h);
    g.bezierCurveTo(8, w(16 - h * 1.15), 18, w(16 - h * 0.7), 31, 16 + w(0));
    g.bezierCurveTo(18, w(16 + h * 0.7), 8, w(16 + h * 1.15), 0, 16 + h);
    g.closePath(); g.fillStyle = lg(g, 0, 0, 32, 0, stops); g.fill();
  };
  body(10, [[0, '#fff2a0'], [0.35, '#ff9a1a'], [0.8, '#e2400a'], [1, 'rgba(160,20,0,0.2)']]);
  body(5.5, [[0, '#ffffff'], [0.5, '#ffe27a'], [1, 'rgba(255,200,60,0)']]);
  return c;
}

function bootsSprite() {
  const [c, g] = cv(TS, TS);
  for (const x of [5, 17]) {
    g.fillStyle = lg(g, x, 6, x + 10, 26, [[0, '#d08a42'], [1, '#7a4a1e']]);
    g.beginPath(); g.moveTo(x, 6); g.lineTo(x + 8, 6); g.lineTo(x + 8, 18); g.quadraticCurveTo(x + 13, 19, x + 12, 25); g.lineTo(x, 25); g.closePath(); g.fill();
    g.fillStyle = '#2e1808'; g.fillRect(x - 0.5, 23.5, 13, 2.5); g.fillStyle = '#f6c44a'; g.fillRect(x, 6, 8, 2.2);
    g.fillStyle = '#fff6d0'; g.beginPath(); g.moveTo(x - 1, 12); g.lineTo(x - 6, 9); g.lineTo(x - 4, 14); g.lineTo(x - 7, 15); g.lineTo(x - 1, 16); g.fill();
  }
  return finish(c, '#2a1406');
}
function snowSprite() {
  const [c, g] = cv(TS, TS);
  g.fillStyle = rg(g, 12, 11, 1, 14, [[0, '#bff4ff'], [0.55, '#37c4ee'], [1, '#0e5a86']]); ell(g, 16, 16, 12.5, 12.5); g.fill();
  g.strokeStyle = '#f2fdff'; g.lineWidth = 1.8; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.beginPath(); g.moveTo(16 + Math.cos(a) * 8.5, 16 + Math.sin(a) * 8.5); g.lineTo(16 - Math.cos(a) * 8.5, 16 - Math.sin(a) * 8.5); g.stroke(); }
  g.lineWidth = 1.2; for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, x = 16 + Math.cos(a) * 5.5, y = 16 + Math.sin(a) * 5.5; g.beginPath(); g.moveTo(x + Math.cos(a + 2.2) * 2.4, y + Math.sin(a + 2.2) * 2.4); g.lineTo(x, y); g.lineTo(x + Math.cos(a - 2.2) * 2.4, y + Math.sin(a - 2.2) * 2.4); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,0.7)'; ell(g, 10, 9, 3, 1.6); g.fill();
  return finish(c, '#06283e');
}
function hammerSprite() {
  const [c, g] = cv(TS, TS);
  g.save(); g.translate(16, 16); g.rotate(-0.7);
  g.fillStyle = lg(g, -2, 0, 2, 0, [[0, '#c8844a'], [1, '#6a3a14']]); rr(g, -1.8, -4, 3.6, 20, 1.2); g.fill();
  g.fillStyle = lg(g, -9, -12, 9, -4, [[0, '#e6ecf4'], [0.5, '#9aa4b0'], [1, '#5a626e']]); rr(g, -9, -12, 18, 9, 2.4); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(-7.5, -11, 13, 1.3);
  g.restore();
  return finish(c, '#1a1a20');
}
function orb(on) {
  const [c, g] = cv(TS, TS);
  g.fillStyle = lg(g, 0, 20, 0, 30, [[0, '#8a8272'], [1, '#3a342c']]); g.beginPath(); g.moveTo(8, 30); g.lineTo(11, 20); g.lineTo(21, 20); g.lineTo(24, 30); g.closePath(); g.fill();
  g.fillStyle = '#a89e88'; g.fillRect(9.5, 19, 13, 2.6);
  g.fillStyle = on ? rg(g, 14, 10, 0.5, 9, [[0, '#f0ffe0'], [0.4, '#7dff9a'], [1, '#1f9a3a']]) : rg(g, 14, 10, 0.5, 9, [[0, '#6a6a72'], [1, '#26262c']]);
  ell(g, 16, 12, 8, 8); g.fill();
  if (on) { g.fillStyle = 'rgba(255,255,255,0.85)'; ell(g, 13, 9, 2.4, 1.6); g.fill(); }
  return finish(c, on ? '#0a3a18' : '#101014');
}
function exitPortal(sealed) {
  const [c, g] = cv(TS, TS);
  const a = sealed ? '#ff4a2a' : '#ffd36b', b = sealed ? '#8a1408' : '#b8780a', core = sealed ? '#ffb0a0' : '#fff8d8';
  g.fillStyle = '#1a1510'; g.fillRect(0, 0, TS, TS);
  g.fillStyle = lg(g, 0, 0, 0, TS, [[0, '#9a9078'], [1, '#5a5348']]); g.beginPath(); g.moveTo(1, TS); g.lineTo(1, 13); g.arc(16, 13, 15, Math.PI, 0); g.lineTo(31, TS); g.fill();
  g.fillStyle = rg(g, 16, 18, 1, 15, [[0, core], [0.35, a], [0.8, b], [1, '#1a0a02']]); g.beginPath(); g.moveTo(5, TS); g.lineTo(5, 14); g.arc(16, 14, 11, Math.PI, 0); g.lineTo(27, TS); g.fill();
  g.strokeStyle = a; g.lineWidth = 1.6; g.beginPath(); g.moveTo(5, TS); g.lineTo(5, 14); g.arc(16, 14, 11, Math.PI, 0); g.lineTo(27, TS); g.stroke();
  g.fillStyle = a; for (const [x, y] of [[16, 2.8], [6.5, 6], [25.5, 6]]) { ell(g, x, y, 1.6, 1.6); g.fill(); }
  return c;
}

function snakeFrames() {
  const out = [];
  for (let f = 0; f < 2; f++) {
    const [c, g] = cv(TS, TS);
    const ph = f * 1.6;
    const pt = (t) => [3 + t * 22, 20 + Math.sin(t * 6.4 + ph) * 4.2 - t * 5];
    const draw = (col, w, dy = 0) => { g.beginPath(); for (let i = 0; i <= 24; i++) { const [x, y] = pt(i / 24); if (i) g.lineTo(x, y + dy); else g.moveTo(x, y + dy); } g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
    draw('#0e4a1a', 8.4); draw('#2f9a3a', 6.6); draw('#6ed05a', 3.6, -1.1); draw('rgba(240,255,190,0.7)', 1, -1.7);
    for (let i = 2; i < 22; i += 3) { const [x, y] = pt(i / 24); g.fillStyle = '#1d6a26'; ell(g, x, y + 0.6, 1.4, 1.1); g.fill(); }
    const [hx, hy] = pt(1);
    g.fillStyle = lg(g, hx, hy - 5, hx, hy + 5, [[0, '#7ee066'], [1, '#2a8a30']]); ell(g, hx + 2, hy - 1, 6, 4.6); g.fill();
    g.fillStyle = '#ffe36a'; ell(g, hx + 3.4, hy - 3, 1.7, 1.5); g.fill(); g.fillStyle = '#1a0a02'; g.fillRect(hx + 3.4, hy - 4, 0.9, 2.4);
    g.strokeStyle = '#e0301c'; g.lineWidth = 1; g.beginPath(); g.moveTo(hx + 7.5, hy); g.lineTo(hx + 11, hy + (f ? 1 : -1)); g.stroke();
    out.push(finish(c, '#06240c'));
  }
  return out;
}

/* ---------------- the explorer ---------------- */
function explorerFrame(back, step, hang) {
  const [c, g] = cv(TS, TS);
  const L = step ? 1 : 0;
  const skin = '#f6cfa4', skinD = '#d09a6a', shirt = ['#5a96e0', '#2c5ca0'], pants = ['#a8703a', '#6a4220'];
  // legs
  for (const [x, up] of [[12.6, L], [19.4, 1 - L]]) {
    g.fillStyle = lg(g, x - 2, 0, x + 2, 0, [[0, pants[0]], [1, pants[1]]]); rr(g, x - 2.4, 22, 4.8, 6 - up * 1.6, 1.6); g.fill();
    g.fillStyle = '#3a2410'; rr(g, x - 3, 27 - up * 1.6, 6, 3.2, 1.4); g.fill();
  }
  // arms reaching up the wall
  const hands = hang ? [[6.5, 8.5], [25.5, 8.5]] : [[6.5, 6 + L * 4], [25.5, 6 + (1 - L) * 4]];
  for (const [i, [hx, hy]] of hands.entries()) {
    const sx = i ? 20.5 : 11.5;
    g.lineCap = 'round'; g.strokeStyle = shirt[1]; g.lineWidth = 5.2; g.beginPath(); g.moveTo(sx, 19); g.lineTo((sx + hx) / 2 + (i ? 1.5 : -1.5), (19 + hy) / 2 + 1); g.stroke();
    g.strokeStyle = shirt[0]; g.lineWidth = 3.6; g.beginPath(); g.moveTo(sx, 19); g.lineTo((sx + hx) / 2 + (i ? 1.5 : -1.5), (19 + hy) / 2 + 1); g.stroke();
    g.strokeStyle = skinD; g.lineWidth = 3.4; g.beginPath(); g.moveTo((sx + hx) / 2 + (i ? 1.5 : -1.5), (19 + hy) / 2 + 1); g.lineTo(hx, hy); g.stroke();
    g.strokeStyle = skin; g.lineWidth = 2.4; g.stroke();
    g.fillStyle = skin; ell(g, hx, hy - 0.5, 2.5, 2.4); g.fill();
  }
  // torso
  g.fillStyle = lg(g, 10, 15, 22, 27, [[0, shirt[0]], [1, shirt[1]]]); rr(g, 10.5, 15.5, 11, 10, 3); g.fill();
  if (back) { g.fillStyle = lg(g, 11, 16, 21, 25, [[0, '#9a6a34'], [1, '#6a4420']]); rr(g, 11.6, 16, 8.8, 8.6, 2); g.fill(); g.fillStyle = '#4a2c10'; g.fillRect(11.6, 19.4, 8.8, 1.2); g.fillStyle = '#e6c274'; g.fillRect(15, 19.2, 2, 1.6); }
  else { g.fillStyle = '#5a3a1a'; g.fillRect(10.5, 23.2, 11, 2); g.fillStyle = '#f6c44a'; g.fillRect(15, 23, 2, 2.4); g.strokeStyle = '#3a2410'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(12.5, 15.8); g.lineTo(14.5, 23); g.moveTo(19.5, 15.8); g.lineTo(17.5, 23); g.stroke(); }
  // head
  g.fillStyle = back ? '#6a4420' : lg(g, 0, 8, 0, 18, [[0, skin], [1, skinD]]); ell(g, 16, 13, 5.6, 5); g.fill();
  if (!back) {
    g.fillStyle = '#2a1608'; ell(g, 13.6, 13.4, 1.15, 1.5); g.fill(); ell(g, 18.4, 13.4, 1.15, 1.5); g.fill();
    g.fillStyle = '#fff'; g.fillRect(13.8, 12.6, 0.7, 0.7); g.fillRect(18.6, 12.6, 0.7, 0.7);
    g.fillStyle = 'rgba(230,110,90,0.5)'; ell(g, 12, 15.2, 1.4, 0.9); g.fill(); ell(g, 20, 15.2, 1.4, 0.9); g.fill();
    g.strokeStyle = '#a0502a'; g.lineWidth = 0.9; g.beginPath(); g.arc(16, 15.6, 1.4, 0.2, 2.9); g.stroke();
  }
  // safari hat
  g.fillStyle = lg(g, 0, 6, 0, 11, [[0, '#f0d488'], [1, '#b8903c']]); ell(g, 16, 9.6, 10, 3.4); g.fill();
  g.fillStyle = lg(g, 0, 1, 0, 9, [[0, '#f6e09a'], [1, '#c8a048']]); g.beginPath(); g.moveTo(10.4, 9); g.quadraticCurveTo(10.5, 2, 16, 2); g.quadraticCurveTo(21.5, 2, 21.6, 9); g.closePath(); g.fill();
  g.fillStyle = '#7a3a1a'; g.fillRect(10.5, 7, 11, 2); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(12, 3.6, 5, 1);
  return finish(c, '#2a1608');
}

function golem(glow) {
  const [c, g] = cv(64, 64), r = rng(9);
  const body = (x, y, w, h, rad) => { g.fillStyle = lg(g, x, y, x + w, y + h, [[0, '#9aa48c'], [0.5, '#6a7466'], [1, '#3a4238']]); rr(g, x, y, w, h, rad); g.fill(); };
  body(16, 28, 32, 26, 6); body(6, 24, 14, 26, 6); body(44, 24, 14, 26, 6); body(20, 6, 24, 24, 7);
  body(18, 52, 11, 10, 3); body(35, 52, 11, 10, 3);
  g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(22, 8, 18, 2);
  g.fillStyle = '#10140c'; rr(g, 24, 16, 16, 4.5, 2); g.fill();
  g.fillStyle = glow; ell(g, 28, 18, 3.4, 2); g.fill(); ell(g, 36, 18, 3.4, 2); g.fill();
  g.fillStyle = rg(g, 32, 40, 0.5, 9, [[0, '#fff'], [0.35, glow], [1, 'rgba(0,0,0,0)']]); ell(g, 32, 40, 9, 9); g.fill();
  g.strokeStyle = glow; g.globalAlpha = 0.7; g.lineWidth = 1.2; for (const [x0, y0, x1, y1] of [[10, 32, 14, 40], [50, 32, 46, 42], [24, 48, 30, 46], [40, 48, 36, 46]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  g.globalAlpha = 1;
  for (let i = 0; i < 20; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.22)'; g.fillRect(8 + r() * 48, 8 + r() * 52, 2, 1.4); }
  g.fillStyle = '#4fa03c'; ell(g, 26, 8, 4, 1.8); g.fill(); ell(g, 12, 25, 3, 1.4); g.fill();
  return finish(c, '#10140c');
}

/* ---------------- palettes per world ---------------- */
const PALS = {
  jungle: {
    floor: { base: '#17582a', base2: '#0f4220', mid: '#27853a', light: '#8fe070', dark: '#082e12', leaf: '#46c44f' },
    wall: { mortar: '#6e5a2a', stone: '#cdb778', lit: '#e8d89c', hi: '#f4eab8', shade: '#a68e52', faceHi: '#a08648', faceLo: '#6e5830', moss: '#58b040', moss2: '#2f8226' },
    ruin: { back: '#33261a', back2: '#1a120a', line: '#3c2d1c', root: '#9a7436', rootD: '#3e2c12', rootHi: '#d8b062', statue: '#f0c860', statue2: '#a8741e', moss: '#3c7a28' },
  },
  sand: {
    floor: { base: '#b07e3e', base2: '#8a5e2a', mid: '#cf9c52', light: '#f2cf8a', dark: '#6a4418', leaf: '#8aa648' },
    wall: { mortar: '#6a4e22', stone: '#e0c488', lit: '#f4dca0', hi: '#fff0c0', shade: '#b8985c', faceHi: '#b89458', faceLo: '#7e5e30', moss: '#a8a850', moss2: '#807a30' },
    ruin: { back: '#3c2a16', back2: '#201408', line: '#4a3420', root: '#a88444', rootD: '#4a3214', rootHi: '#e0bc70', statue: '#f6d070', statue2: '#b07e20', moss: '#6a6a2a' },
  },
  ember: {
    floor: { base: '#3e2c28', base2: '#241816', mid: '#5e4640', light: '#ff8a34', dark: '#150c0a', leaf: '#c8501a' },
    wall: { mortar: '#2c1a12', stone: '#9a7662', lit: '#c09a82', hi: '#d8b49a', shade: '#6a4c3c', faceHi: '#7a5a48', faceLo: '#3e2a20', moss: '#ff6a20', moss2: '#c04a14' },
    ruin: { back: '#2e1c18', back2: '#160c0a', line: '#44281c', root: '#7a523e', rootD: '#2e1a12', rootHi: '#b88468', statue: '#c07a5a', statue2: '#7a4a38', moss: '#a8420e' },
  },
};

export function buildSprites(theme) {
  const P = PALS[theme] || PALS.jungle;
  const S = {};
  S.floor = [0, 1, 2, 3].map((i) => floorTile(11 + i * 5, P.floor, theme === 'jungle'));
  S.wallTop = [0, 1, 2, 3].map((i) => wallTop(21 + i * 9, P.wall));
  S.wallFace = [0, 1, 2, 3].map((i) => wallFace(21 + i * 9, P.wall));
  S.ruin = [0, 1, 2, 3, 0, 1, 3, 1].map((k, i) => ruin(41 + i * 3, P.ruin, k));
  S.edgeT = edge('T'); S.edgeL = edge('L'); S.edgeR = edge('R');
  S.shT = shadow('T'); S.shL = shadow('L'); S.shR = shadow('R');
  S.rock = boulder();
  S.shrub = [shrub(0), shrub(1), shrub(2)];
  S.gem = [gem(0), gem(1)];
  S.chest = chest(false); S.chestOpen = chest(true);
  S.key = keySprite();
  S.door = door();
  S.spikeUp = spike(true); S.spikeDown = spike(false);
  S.pit = pit(); S.crack = crackOverlay(); S.crumble = crumbleTile();
  S.cp = checkpoint(false); S.cpOn = checkpoint(true);
  const fh = fireHead();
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
