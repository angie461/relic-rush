// Checks every level: well-formed, solvable, and that every diamond / relic / orb can be reached.
// The search models walls, pillars, doors+keys, pushable blocks, pits, crumbling tiles and
// cracked secret walls. Spikes, sentinels and the boss are timing-based, so they are ignored.
// Usage: node scripts/validate-levels.mjs [stageNumber]
import { LEVELS } from '../js/levels.js';

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// climb: open-field stages. Rocks are treated as walls: if every gem is reachable without moving a single
// rock, the stage is solvable and pushing rocks only ever makes it easier.
function solve(map, hammerOwned = false, climb = false) {
  const H = map.length, W = map[0].length;
  const cells = [];
  const idx = { door: {}, crack: {}, crumble: {}, fill: {}, dgem: {} };
  const collect = {}; // cell -> kind
  const keyAt = {};
  let start = null, blocks = [], nd = 0, nb = 0, nc = 0, nf = 0, ndg = 0, nz = 0, nk = 0;
  const zAt = {};
  const hammerAt = {};
  let totalGems = 0, totalRelics = 0;
  for (let y = 0; y < H; y++) {
    cells[y] = [];
    for (let x = 0; x < W; x++) {
      const ch = map[y][x];
      const k = y * W + x;
      let t = 'floor';
      if (ch === '#' || ch === 'P' || ch === 'F') t = 'wall';
      else if (ch === 'O') { t = 'pit'; idx.fill[k] = nf++; }
      else if (ch === 'L') { t = 'door'; idx.door[k] = nd++; }
      else if (ch === '%') { t = 'crack'; idx.crack[k] = nb++; }
      else if (ch === 'X') t = 'exit';
      else if (ch === '~' || ch === 'd') { t = 'crumble'; idx.crumble[k] = nc++; idx.fill[k] = nf++; }
      if (ch === 'd') { idx.dgem[k] = ndg++; collect[k] = 'gem'; totalGems++; }
      if (ch === 'D' || ch === 'h' || ch === 'q') { collect[k] = 'gem'; totalGems++; }
      if (ch === 'R') { collect[k] = 'relic'; totalRelics++; }
      if (ch === 'H') { collect[k] = 'hammer'; hammerAt[k] = true; }
      if (ch === 'K') { keyAt[k] = nk++; }
      if (ch === 'Z') { zAt[k] = nz++; }
      if (ch === '@') start = [x, y];
      if (ch === 'B') { if (climb) t = 'wall'; else blocks.push(k); }
      cells[y][x] = { t };
    }
  }
  if (!start) return { error: 'no start' };
  if (!map.some((r) => r.includes('X'))) return { error: 'no exit' };

  const bit = (m, i) => (m >> i) & 1;
  const s0 = { x: start[0], y: start[1], held: 0, km: 0, dm: 0, bm: 0, cm: 0, fm: 0, zm: 0, dg: 0, hm: hammerOwned ? 1 : 0, blocks: blocks.slice().sort((a, b) => a - b) };
  const keyOf = (s) => `${s.x},${s.y}|${s.held}|${s.km}|${s.dm}|${s.bm}|${s.cm}|${s.fm}|${s.zm}|${s.dg}|${s.hm}|${s.blocks.join(',')}`;
  const seen = new Set([keyOf(s0)]);
  let queue = [s0], steps = 0, visited = 0;
  let solvedAt = -1, bestD = -1, allZ = false;
  const touched = new Set();
  const fullZ = (1 << nz) - 1;
  const isNonPushable = (k) => (k in collect) || (k in keyAt) || (k in zAt);

  while (queue.length) {
    const next = [];
    for (const s of queue) {
      if (++visited > 6e6) return { error: 'state limit' };
      const cur = s.y * W + s.x;
      for (const [dx, dy] of D4) {
        const nx = s.x + dx, ny = s.y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nk = ny * W + nx;
        const c = cells[ny][nx];
        const n = { ...s };
        const filled = (k) => (k in idx.fill) && bit(s.fm, idx.fill[k]);
        const fell = (k) => (k in idx.crumble) && bit(s.cm, idx.crumble[k]);
        if (c.t === 'wall') continue;
        if (c.t === 'pit' && !filled(nk)) continue;
        if (c.t === 'crumble' && fell(nk) && !filled(nk)) continue;
        if (c.t === 'door' && !bit(s.dm, idx.door[nk])) {
          if (s.held <= 0) continue;
          n.held = s.held - 1; n.dm = s.dm | (1 << idx.door[nk]);
        }
        if (c.t === 'crack') { if (!s.hm) continue; n.bm = s.bm | (1 << idx.crack[nk]); }
        const bi = s.blocks.indexOf(nk);
        if (bi >= 0) {
          const bx = nx + dx, by = ny + dy;
          if (bx < 0 || by < 0 || bx >= W || by >= H) continue;
          const bk = by * W + bx, bc = cells[by][bx];
          if (s.blocks.includes(bk)) continue;
          const isPit = (bc.t === 'pit' || (bc.t === 'crumble' && fell(bk))) && !filled(bk);
          const plainFloor = bc.t === 'floor' && !isNonPushable(bk);
          if (isPit) { n.fm = s.fm | (1 << idx.fill[bk]); n.blocks = s.blocks.filter((v) => v !== nk); }
          else if (plainFloor) { n.blocks = s.blocks.filter((v) => v !== nk).concat(bk).sort((a, b) => a - b); }
          else continue;
        }
        // leaving a crumbling tile makes it fall
        if (cells[s.y][s.x].t === 'crumble' && !bit(s.cm, idx.crumble[cur])) n.cm = s.cm | (1 << idx.crumble[cur]);
        n.x = nx; n.y = ny;
        if (nk in collect) touched.add(nk);
        if (nk in idx.dgem) n.dg = s.dg | (1 << idx.dgem[nk]);
        if (nk in keyAt && !bit(n.km, keyAt[nk])) { n.km |= 1 << keyAt[nk]; n.held++; }
        if (nk in hammerAt) n.hm = 1;
        if (nk in zAt) n.zm = s.zm | (1 << zAt[nk]);
        if (c.t === 'exit') {
          if (n.zm !== fullZ) continue; // sealed until the boss falls
          if (solvedAt < 0) solvedAt = steps + 1;
          let d = 0; for (let i = 0; i < ndg; i++) d += bit(n.dg, i);
          if (d > bestD) bestD = d;
          continue;
        }
        const key = keyOf(n);
        if (seen.has(key)) continue;
        seen.add(key);
        next.push(n);
      }
    }
    queue = next; steps++;
  }
  const hasHammer = Object.keys(hammerAt).length > 0;
  // before the hammer is found, treasure behind cracked walls is out of reach by design
  const missing = Object.keys(collect).filter((k) => !touched.has(+k) && !(collect[k] === 'relic' && !hammerOwned && !hasHammer)).map((k) => `(${k % W},${(k / W) | 0})`);
  return { solvable: solvedAt >= 0, minSteps: solvedAt, dgemsOk: ndg === 0 || bestD === ndg, missing, totalGems, totalRelics, orbs: nz, rows: H, states: visited };
}

const only = process.argv[2] ? +process.argv[2] : null;
let bad = 0;
LEVELS.forEach((L, i) => {
  if (only && only !== i + 1) return;
  const w = L.map[0].length;
  const ragged = L.map.filter((r) => r.length !== w).length;
  const r = solve(L.map, L.hammerMode === 'owned', L.climb);
  const ok = !ragged && !r.error && r.solvable && r.dgemsOk && r.missing.length === 0;
  if (!ok) bad++;
  const label = `${ok ? 'OK ' : 'BAD'} ${String(i + 1).padStart(2)} ${L.id.padEnd(9)} "${L.name}"`;
  if (ragged) console.log(label, `[${ragged} ragged rows, width ${w}]`);
  else if (r.error) console.log(label, r.error);
  else console.log(label, `rows=${r.rows} solvable=${r.solvable} gems=${r.totalGems} relics=${r.totalRelics} orbs=${r.orbs} unreachable=${r.missing.join(' ') || 'none'} dgems=${r.dgemsOk} states=${r.states}`);
});
process.exit(bad ? 1 : 0);
