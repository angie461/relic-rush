// Procedural temple mazes in the spirit of classic tile-based treasure hunts:
// winding 1-wide passages, open rooms full of boulders and grass, dead ends with
// diamonds, secret closets behind cracked walls, keys and doors, pits to fill with a
// boulder, spikes, guards and checkpoints.
//
// The generator builds a spanning tree of the maze, so every place is connected, and it
// only puts obstacles on the main route when the thing that solves them (a key, a
// boulder in the room before a pit) lies earlier. scripts/validate-levels.mjs proves it.

function rngMaker(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function genMaze(o) {
  const { seed, nw = 5, nh, extraRooms = 3, keys = 0, pits = 1, spikes = 0, sentinels = 0, cracks = 1,
    cps = 2, grass = 0.3, exitOpen = false, traps = 0, fires = 0, gardens = 0, hammer = false } = o;
  const rnd = rngMaker(seed);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  const W = 2 * nw + 1, H = 2 * nh + 1;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const id = (i, j) => j * nw + i;
  const ij = (n) => [n % nw, Math.floor(n / nw)];
  const cellOf = (n) => { const [i, j] = ij(n); return [2 * i + 1, 2 * j + 1]; };

  /* rooms */
  const rooms = [];
  const roomAt = new Array(nw * nh).fill(-1);
  const addRoom = (i0, j0, i1, j1) => {
    if (i0 < 0 || j0 < 0 || i1 >= nw || j1 >= nh) return false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (roomAt[id(i, j)] !== -1) return false;
    const r = { i0, j0, i1, j1, n: rooms.length };
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) roomAt[id(i, j)] = r.n;
    rooms.push(r); return true;
  };
  const sx = Math.floor(rnd() * (nw - 1));
  addRoom(sx, nh - 2, sx + 1, nh - 1);           // start room (bottom)
  const ex = Math.floor(rnd() * (nw - 1));
  addRoom(ex, 0, ex + 1, 1);                     // exit room (top)
  const SIZES = [[2, 2], [3, 2], [2, 3], [3, 1], [2, 2]];
  for (let t = 0, made = 0; t < 80 && made < extraRooms; t++) {
    const [w, h] = pick(SIZES);
    const i0 = Math.floor(rnd() * (nw - w + 1)), j0 = 2 + Math.floor(rnd() * Math.max(1, nh - 4 - h));
    if (j0 + h - 1 > nh - 3) continue;
    if (addRoom(i0, j0, i0 + w - 1, j0 + h - 1)) made++;
  }

  /* spanning tree (randomised Kruskal; each room is pre-joined) */
  const parent = Array.from({ length: nw * nh }, (_, k) => k);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const union = (a, b) => { a = find(a); b = find(b); if (a === b) return false; parent[a] = b; return true; };
  const adj = Array.from({ length: nw * nh }, () => []);
  const link = (a, b, inter) => {
    const [ia, ja] = ij(a), [ib, jb] = ij(b);
    const e = { a, b, ex: ia + ib + 1, ey: ja + jb + 1, inter };
    adj[a].push(e); adj[b].push({ a: b, b: a, ex: e.ex, ey: e.ey, inter });
    return e;
  };
  for (const r of rooms) {
    for (let j = r.j0; j <= r.j1; j++) for (let i = r.i0; i <= r.i1; i++) {
      if (i < r.i1) { union(id(i, j), id(i + 1, j)); link(id(i, j), id(i + 1, j), false); }
      if (j < r.j1) { union(id(i, j), id(i, j + 1)); link(id(i, j), id(i, j + 1), false); }
    }
    for (let y = 2 * r.j0 + 1; y <= 2 * r.j1 + 1; y++) for (let x = 2 * r.i0 + 1; x <= 2 * r.i1 + 1; x++) g[y][x] = '.';
  }
  const cand = [];
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    if (i + 1 < nw && !(roomAt[id(i, j)] >= 0 && roomAt[id(i, j)] === roomAt[id(i + 1, j)])) cand.push([id(i, j), id(i + 1, j)]);
    if (j + 1 < nh && !(roomAt[id(i, j)] >= 0 && roomAt[id(i, j)] === roomAt[id(i, j + 1)])) cand.push([id(i, j), id(i, j + 1)]);
  }
  shuffle(cand);
  for (const [a, b] of cand) if (union(a, b)) {
    const e = link(a, b, true);
    const [xa, ya] = cellOf(a), [xb, yb] = cellOf(b);
    g[ya][xa] = '.'; g[yb][xb] = '.'; g[e.ey][e.ex] = '.';
  }

  /* main route from the start room to the exit room */
  const startRoom = rooms[0], exitRoom = rooms[1];
  const startNode = id(startRoom.i0 + Math.floor(rnd() * 2), startRoom.j1);
  const exitNode = id(exitRoom.i0 + Math.floor(rnd() * 2), exitRoom.j0);
  const prev = new Map([[startNode, null]]);
  const queue = [startNode];
  while (queue.length) {
    const n = queue.shift();
    if (n === exitNode) break;
    for (const e of adj[n]) if (!prev.has(e.b)) { prev.set(e.b, e); queue.push(e.b); }
  }
  const path = [];       // nodes
  const pathEdges = [];  // edges between consecutive nodes
  for (let n = exitNode; n !== null;) { path.unshift(n); const e = prev.get(n); if (e) { pathEdges.unshift(e); n = e.a; } else n = null; }
  const pathIdx = new Map(path.map((n, k) => [n, k]));

  const used = new Set();
  const key = (x, y) => y * W + x;
  const setCell = (x, y, ch) => { g[y][x] = ch; used.add(key(x, y)); };
  const [startX, startY] = cellOf(startNode), [exitX, exitY] = cellOf(exitNode);
  setCell(startX, startY, '@');
  g[exitY][exitX] = '.'; used.add(key(exitX, exitY));
  g[0][exitX] = exitOpen ? '.' : 'X';   // the gate sits in the top wall so it never splits a room

  /* leaves = dead-end single nodes (not on the route) */
  const anchor = new Map(); // node -> route index of the place its branch starts
  {
    const q = [];
    path.forEach((n, k) => { anchor.set(n, k); q.push(n); });
    while (q.length) { const n = q.shift(); for (const e of adj[n]) if (!anchor.has(e.b)) { anchor.set(e.b, anchor.get(n)); q.push(e.b); } }
  }
  const leaves = [];
  for (let n = 0; n < nw * nh; n++) {
    if (roomAt[n] >= 0 || pathIdx.has(n)) continue;
    if (adj[n].length === 1) leaves.push(n);
  }
  shuffle(leaves);

  /* obstacles on the route */
  const inter = pathEdges.map((e, k) => ({ e, k })).filter((o) => o.e.inter);
  shuffle(inter);
  const taken = new Set();
  const dirOf = (e) => { const [ia, ja] = ij(e.a), [ib, jb] = ij(e.b); return [Math.sign(ib - ia), Math.sign(jb - ja)]; };

  let placedPits = 0;
  for (const o of inter) {
    if (placedPits >= pits) break;
    const e = o.e, r = roomAt[e.a];
    if (r < 0 || o.k < 1) continue;
    const [dx, dy] = dirOf(e);
    const [ia, ja] = ij(e.a);
    const bi = ia - dx, bj = ja - dy;
    if (bi < 0 || bj < 0 || bi >= nw || bj >= nh || roomAt[id(bi, bj)] !== r) continue;
    if (adj[e.a].some((x) => x.inter && x.b !== e.b)) continue;   // boulder must not sit in another doorway
    const [bx, by] = cellOf(e.a);
    if (used.has(key(bx, by)) || used.has(key(e.ex, e.ey))) continue;
    setCell(e.ex, e.ey, 'O'); setCell(bx, by, 'B');
    taken.add(o.k); placedPits++;
  }
  let placedKeys = 0;
  for (const o of inter) {
    if (placedKeys >= keys) break;
    if (taken.has(o.k) || o.k < 2) continue;
    const li = leaves.findIndex((n) => anchor.get(n) <= pathIdx.get(o.e.a));
    if (li < 0) continue;
    const leaf = leaves.splice(li, 1)[0];
    const [lx, ly] = cellOf(leaf);
    setCell(o.e.ex, o.e.ey, 'L'); setCell(lx, ly, 'K');
    taken.add(o.k); placedKeys++;
  }
  let placedSpikes = 0;
  for (const o of inter) {
    if (placedSpikes >= spikes) break;
    if (taken.has(o.k) || used.has(key(o.e.ex, o.e.ey))) continue;
    setCell(o.e.ex, o.e.ey, '^'); taken.add(o.k); placedSpikes++;
  }

  /* secret closets: the dead end is walled off behind a cracked wall and holds a chest */
  let placedCracks = 0;
  for (let t = 0; t < leaves.length && placedCracks < cracks;) {
    const leaf = leaves[t];
    const e = adj[leaf][0];
    const [lx, ly] = cellOf(leaf);
    if (used.has(key(lx, ly))) { t++; continue; }
    setCell(e.ex, e.ey, '%'); setCell(lx, ly, 'R');
    leaves.splice(t, 1); placedCracks++;
  }

  /* the hidden hammer: cracked walls stay solid until it is found. It is buried under leaves
     in the dead end farthest from the start, so only a thorough explorer stumbles onto it. */
  if (hammer) {
    let best = -1, bd = -1;
    leaves.forEach((leaf, k) => {
      const [lx, ly] = cellOf(leaf);
      if (used.has(key(lx, ly))) return;
      const d = Math.hypot(lx - startX, ly - startY);
      if (d > bd) { bd = d; best = k; }
    });
    if (best >= 0) { const [lx, ly] = cellOf(leaves.splice(best, 1)[0]); setCell(lx, ly, 'H'); }
  }

  /* diamonds in the rest of the dead ends, rooms and corridors */
  for (const leaf of leaves) {
    const [lx, ly] = cellOf(leaf);
    if (!used.has(key(lx, ly))) setCell(lx, ly, rnd() < 0.3 ? 'h' : 'D');
  }
  const open = () => { const out = []; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (g[y][x] === '.' && !used.has(key(x, y))) out.push([x, y]); return out; };
  const roomCells = (r) => { const out = []; for (let y = 2 * r.j0 + 1; y <= 2 * r.j1 + 1; y++) for (let x = 2 * r.i0 + 1; x <= 2 * r.i1 + 1; x++) if (g[y][x] === '.' && !used.has(key(x, y))) out.push([x, y]); return out; };
  for (const r of rooms) {
    const cells = shuffle(roomCells(r));
    const n = r.n < 2 ? 2 : Math.max(2, Math.floor(cells.length / 6));
    for (let k = 0; k < n && k < cells.length; k++) setCell(cells[k][0], cells[k][1], 'D');
  }
  for (const [x, y] of open()) if (rnd() < 0.07) setCell(x, y, rnd() < 0.2 ? 'h' : 'D');

  /* gem gardens: whole rooms of dense shrubs with diamonds tucked inside them */
  for (const r of shuffle(rooms.slice(2)).slice(0, gardens)) {
    for (const [x, y] of roomCells(r)) {
      const t = rnd();
      if (t < 0.4) setCell(x, y, 'q'); else if (t < 0.88) g[y][x] = 'g';
    }
  }

  /* checkpoints along the route */
  for (let k = 1; k <= cps; k++) {
    let idx = Math.floor((path.length * k) / (cps + 1));
    for (let tries = 0; tries < 6; tries++, idx++) {
      const n = path[Math.min(path.length - 2, idx)];
      const [cx, cy] = cellOf(n);
      if (!used.has(key(cx, cy)) && g[cy][cx] === '.') { setCell(cx, cy, 'C'); break; }
    }
  }

  /* guards */
  let placedGuards = 0;
  for (const r of shuffle(rooms.slice(2))) {
    if (placedGuards >= sentinels) break;
    const cells = roomCells(r).filter(([x, y]) => (x + y) % 2 === 0);
    if (!cells.length) continue;
    const [x, y] = pick(cells); setCell(x, y, 'S'); placedGuards++;
  }

  /* falling-stone traps: warning ring, then a stone drops on the tile */
  {
    const cs = shuffle(open()).filter(([x, y]) => Math.hypot(x - startX, y - startY) > 3 && Math.hypot(x - exitX, y - exitY) > 2);
    for (let k = 0; k < traps && k < cs.length; k++) setCell(cs[k][0], cs[k][1], 'T');
  }

  /* power-ups: speed boots, and a snowflake when there are snakes about */
  {
    const cs = shuffle(open()).filter(([x, y]) => Math.hypot(x - startX, y - startY) > 2);
    if (cs.length) setCell(cs[0][0], cs[0][1], 'J');
    if (sentinels > 0 && cs.length > 1) setCell(cs[1][0], cs[1][1], 'N');
  }

  /* fire jets: a carved statue set into the wall breathes flame along 3 tiles on a rhythm */
  {
    const cand = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (g[y][x] !== '#') continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let ok = true;
        for (let k = 1; k <= 3 && ok; k++) {
          const px = x + dx * k, py = y + dy * k;
          if (px < 1 || py < 1 || px >= W - 1 || py >= H - 1 || g[py][px] !== '.') ok = false;
        }
        if (ok && Math.hypot(x - startX, y - startY) > 5 && Math.hypot(x - exitX, y - exitY) > 3) cand.push([x, y, dx, dy]);
      }
    }
    const placed = [];
    for (const [x, y, dx, dy] of shuffle(cand)) {
      if (placed.length >= fires) break;
      if (g[y][x] !== '#') continue;
      if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 5)) continue;
      g[y][x] = 'F';
      for (let k = 1; k <= 3; k++) used.add(key(x + dx * k, y + dy * k));   // keep other pickups off the flame line
      placed.push([x, y]);
    }
  }

  /* undergrowth */
  for (const [x, y] of open()) if (rnd() < grass) g[y][x] = 'g';

  return g.map((r) => r.join(''));
}

/* ====================================================================== */
/*  Climbing wall: a tall vine-covered wall cut into tiers.                */
/*  Each tier is an open field (rocks, shrubs, gems, fire, snakes) and the */
/*  tiers are divided by thick ruined ledges you pass through gaps in.     */
/*  Every tier stays connected (rocks never touch each other or face a    */
/*  gap), so stages are solvable by construction; the validator re-checks. */
/* ====================================================================== */
export function genClimb(o) {
  const { seed, tiers = 4, th = 5, keys = 0, spikes = 0, sentinels = 0, cracks = 0, hammer = false, fires = 0,
    gardens = 1, traps = 0, cps = 2, rocks = 5, shrubs = 0.2, gems = 0.17, exitOpen = false } = o;
  const rnd = rngMaker(seed);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const W = 11, LED = 3;
  const H = 2 + tiers * th + (tiers - 1) * LED;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const used = new Set();
  const key = (x, y) => y * W + x;
  const setCell = (x, y, ch) => { g[y][x] = ch; used.add(key(x, y)); };

  /* tiers (0 = top, next to the exit) and the ledges between them */
  const tierRows = [];
  let y = 1;
  for (let t = 0; t < tiers; t++) {
    tierRows.push([y, y + th - 1]);
    for (let r = y; r < y + th; r++) for (let x = 1; x < W - 1; x++) g[r][x] = '.';
    y += th;
    if (t < tiers - 1) y += LED;
  }
  const ledges = [];   // ledge t sits between tier t (above) and tier t+1 (below)
  for (let t = 0; t < tiers - 1; t++) {
    const ly = tierRows[t][1] + 1;
    const gapsN = rnd() < 0.45 ? 2 : 1;
    const gx = [1 + Math.floor(rnd() * (W - 2))];
    if (gapsN === 2) { let x2 = 1 + Math.floor(rnd() * (W - 2)); for (let k = 0; k < 20 && Math.abs(x2 - gx[0]) < 4; k++) x2 = 1 + Math.floor(rnd() * (W - 2)); if (Math.abs(x2 - gx[0]) >= 4) gx.push(x2); }
    for (const x of gx) for (let r = 0; r < LED; r++) g[ly + r][x] = '.';
    ledges.push({ t, ly, gx });
  }
  const free = (x, yy) => g[yy][x] === '.' && !used.has(key(x, yy));
  const tierCells = (t, pred = () => true) => { const out = []; const [a, b] = tierRows[t]; for (let yy = a; yy <= b; yy++) for (let x = 1; x < W - 1; x++) if (free(x, yy) && pred(x, yy)) out.push([x, yy]); return out; };

  /* start (bottom tier) and exit (top wall) */
  const startX = 3 + Math.floor(rnd() * 5), startY = tierRows[tiers - 1][1];
  setCell(startX, startY, '@');
  const exitX = 3 + Math.floor(rnd() * 5);
  used.add(key(exitX, 1)); used.add(key(exitX, 2));
  g[0][exitX] = exitOpen ? '.' : 'X';
  const gapFacing = new Set();   // cells right above / below a gap: never block them
  for (const L of ledges) for (const x of L.gx) for (let dx = -1; dx <= 1; dx++) { gapFacing.add(key(x + dx, L.ly - 1)); gapFacing.add(key(x + dx, L.ly + LED)); }

  /* locked doors (one gap only) with their key in the tier below */
  const order = shuffle(ledges.map((L, i) => i));
  let placedKeys = 0;
  for (const i of order) {
    if (placedKeys >= keys) break;
    const L = ledges[i];
    if (L.gx.length > 1) { L.gx.length = 1; for (let r = 0; r < LED; r++) for (let x = 1; x < W - 1; x++) if (x !== L.gx[0]) g[L.ly + r][x] = '#'; }
    const kc = tierCells(L.t + 1, (x, yy) => !gapFacing.has(key(x, yy)) && Math.hypot(x - startX, yy - startY) > 2);
    if (!kc.length) continue;
    L.door = true;
    setCell(L.gx[0], L.ly + 1, 'L');
    const [kx, ky] = pick(kc); setCell(kx, ky, 'K'); placedKeys++;
  }
  /* spike gates */
  let placedSpikes = 0;
  for (const i of shuffle(ledges.map((L, k) => k))) {
    if (placedSpikes >= spikes) break;
    const L = ledges[i]; if (L.door) continue;
    for (const x of L.gx) setCell(x, L.ly + 1, '^');
    placedSpikes++;
  }
  /* secret closets inside a ledge: a chest behind a cracked wall facing the tier below */
  let placedCracks = 0;
  for (const i of shuffle(ledges.map((L, k) => k))) {
    if (placedCracks >= cracks) break;
    const L = ledges[i];
    const xs = shuffle([...Array(W - 4)].map((_, k) => k + 2)).filter((x) => L.gx.every((gxx) => Math.abs(gxx - x) > 1));
    if (!xs.length) continue;
    const px = xs[0];
    setCell(px, L.ly + 1, 'R'); setCell(px, L.ly + 2, '%'); placedCracks++;
    for (let dx = -1; dx <= 1; dx++) gapFacing.add(key(px + dx, L.ly + LED));   // keep the way to the crack clear
  }
  /* the hidden hammer: buried under leaves in a far corner of an upper tier */
  if (hammer) {
    const t = Math.min(1, tiers - 2);
    const cs = tierCells(t).filter(([x, yy]) => x <= 2 || x >= W - 3).sort((a, b) => Math.hypot(b[0] - exitX, b[1]) - Math.hypot(a[0] - exitX, a[1]));
    if (cs.length) setCell(cs[0][0], cs[0][1], 'H');
  }
  /* fire jets set in the side walls, breathing across 3 tiles of a tier */
  {
    const cand = [];
    for (let t = 0; t < tiers - 1; t++) {
      const [a, b] = tierRows[t];
      for (let yy = a; yy <= b; yy++) for (const [wx, dx] of [[0, 1], [W - 1, -1]]) {
        if ([1, 2, 3].every((k) => free(wx + dx * k, yy) && !gapFacing.has(key(wx + dx * k, yy)))) cand.push([wx, yy, dx]);
      }
    }
    const placed = [];
    for (const [wx, yy, dx] of shuffle(cand)) {
      if (placed.length >= fires) break;
      if (placed.some(([px, py]) => Math.hypot(px - wx, py - yy) < 4)) continue;
      g[yy][wx] = 'F';
      for (let k = 1; k <= 3; k++) used.add(key(wx + dx * k, yy));
      placed.push([wx, yy]);
    }
  }
  /* gem gardens: patches of dense shrubs with diamonds inside */
  for (const t of shuffle([...Array(tiers).keys()].filter((k) => k < tiers - 1)).slice(0, gardens)) {
    const [a, b] = tierRows[t];
    const gw = 4 + Math.floor(rnd() * 3), gh = Math.min(3, th - 1);
    const gx0 = 1 + Math.floor(rnd() * (W - 2 - gw)), gy0 = a + Math.floor(rnd() * (b - a + 2 - gh));
    for (let yy = gy0; yy < gy0 + gh; yy++) for (let x = gx0; x < gx0 + gw; x++) {
      if (!free(x, yy) || gapFacing.has(key(x, yy))) continue;
      const r = rnd();
      if (r < 0.42) setCell(x, yy, 'q'); else if (r < 0.9) g[yy][x] = 'g';
    }
  }
  /* snakes sweep the open tiers */
  let placedSn = 0;
  for (const t of shuffle([...Array(tiers - 1).keys()])) {
    if (placedSn >= sentinels) break;
    const cs = tierCells(t, (x, yy) => (x + yy) % 2 === 0 && !gapFacing.has(key(x, yy)));
    if (!cs.length) continue;
    const [x, yy] = pick(cs); setCell(x, yy, 'S'); placedSn++;
  }
  /* checkpoints just above the gaps */
  for (let k = 0; k < Math.min(cps, ledges.length); k++) {
    const L = ledges[ledges.length - 1 - k];
    const x = L.gx[0], yy = L.ly - 1;
    if (free(x, yy)) setCell(x, yy, 'C');
  }
  /* falling-stone traps */
  {
    const cs = shuffle(tierCells(-1 + tiers, () => true).concat(...[...Array(tiers - 1).keys()].map((t) => tierCells(t))))
      .filter(([x, yy]) => Math.hypot(x - startX, yy - startY) > 3 && !gapFacing.has(key(x, yy)));
    for (let k = 0; k < traps && k < cs.length; k++) setCell(cs[k][0], cs[k][1], 'T');
  }
  /* diamonds scattered over the open ground (a few hidden), then undergrowth */
  for (let t = 0; t < tiers; t++) for (const [x, yy] of tierCells(t)) {
    if (rnd() < gems) setCell(x, yy, rnd() < 0.25 ? 'h' : 'D');
  }
  for (let t = 0; t < tiers; t++) for (const [x, yy] of tierCells(t)) if (rnd() < shrubs) g[yy][x] = 'g';

  /* round carved rocks only ever REST on something: a ledge, a shrub, a diamond or another rock.
     Take that away and the game drops them (shrub-held and gem-held rocks are little traps). */
  {
    const rockAt = new Set();
    const holds = (x, yy) => { const c = g[yy + 1] && g[yy + 1][x]; return c === '#' || c === 'g' || c === 'q' || c === 'D' || c === 'B'; };
    for (let t = 0; t < tiers; t++) {
      const [ta, tb] = tierRows[t];
      const cs = shuffle(tierCells(t, (x, yy) => !gapFacing.has(key(x, yy)) && Math.hypot(x - startX, yy - startY) > 2 && Math.hypot(x - exitX, yy - 1) > 1.5)
        .filter(([x, yy]) => holds(x, yy)));
      cs.sort((p1, p2) => (g[p2[1] + 1][p2[0]] !== '#') - (g[p1[1] + 1][p1[0]] !== '#'));   // rocks on shrubs/gems first
      let n = 0;
      for (const [x, yy] of cs) {
        if (n >= rocks) break;
        if (!holds(x, yy) || g[yy][x] !== '.') continue;
        let near = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !(dx === 0 && dy === 1) && rockAt.has(key(x + dx, yy + dy))) near = true;
        if (near) continue;
        rockAt.add(key(x, yy)); setCell(x, yy, 'B'); n++;
      }
    }
  }

  return g.map((r) => r.join(''));
}
