// Relic Rush: 2D engine. Pixel-art tiles drawn on a small canvas (9 tiles across, like a handheld
// adventure) and scaled up crisp. Game rules are the same as the 3D build; only the drawing changed.
import { WORLDS, LEVELS } from './levels.js';
import { sfx, initAudio, setMuted, isMuted, setMusic, isMusicOn, setScene } from './audio.js';
import { TS, Q, buildSprites } from './sprites.js';

/* ------------------------------------------------------------------ */
/*  Setup                                                              */
/* ------------------------------------------------------------------ */
const $ = (s) => document.querySelector(s);
const SAVE_KEY = 'relicrush.save.v2';
let save = { unlocked: 0, stars: [], relics: [] };
try { save = Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* ignore */ }
const writeSave = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };

const ACCENT = { jungle: '#7fd36b', sand: '#f0c060', ember: '#ff7a3a' };
const VW = 9 * TS;           // exactly nine tiles across, like the original
let VH = 200;
let sc = 1;
const canvas = $('#game');
const ctx = canvas.getContext('2d');
const spriteCache = {};
let S = null;

const RUN_SPEED = 2.6;
const PUSH_SPEED = 1.7;
const SP_PERIOD = 3.0;
const FIRE_PERIOD = 3.2;

let state = 'title'; // title | map | intro | play | paused | won | dead
let levelIndex = 0;
let climbLevel = false;
let cells = [];
let W = 0, H = 0;
let gems = [], keysList = [], spikes = [], checkpoints = [], orbs = [], blocks = [], fires = [];
let exitCell = null, exitObj = null, exitSealed = true;
let anims = [], parts = [], bolts = [];
let sentinels = [];
let boss = null;
let gameTime = 0;
let totalGems = 0, relicTotal = 0, exitNeed = 0;
let crackDest = null;
let themeKey = 'jungle';

const P = {
  pos: { x: 0, z: 0 }, speed: 0, dir: null, pd: Infinity, face: 1, phase: 0,
  path: [], idx: 0, stepping: false, push: null,
  hearts: 3, keys: 0, gems: 0, relic: false, inv: 0,
  lastSafe: { x: 0, y: 0 }, respawn: { x: 0, y: 0 }, cur: null, pending: null,
};
const cam = { x: 0, y: 0, shake: 0, snap: true };
let marker = null;
const hash = (x, y) => (Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663)) >>> 0;

const solidT = (t) => t === 'wall' || t === 'pillar' || t === 'crack';
function isWall(x, y) {
  return x < 0 || y < 0 || x >= W || y >= H || solidT(cells[y][x].t);
}

/* ------------------------------------------------------------------ */
/*  Level building                                                     */
/* ------------------------------------------------------------------ */
function loadLevel(i) {
  levelIndex = i;
  const L = LEVELS[i];
  climbLevel = !!L.climb;
  themeKey = L.theme;
  setScene(themeKey);
  S = spriteCache[themeKey] || (spriteCache[themeKey] = buildSprites(themeKey));
  H = L.map.length;
  W = Math.max(...L.map.map((r) => r.length));
  cells = []; gems = []; keysList = []; spikes = []; checkpoints = []; orbs = []; blocks = [];
  fires = []; anims = []; parts = []; bolts = []; sentinels = []; boss = null; exitCell = null; exitObj = null; crackDest = null;
  relicTotal = 0;
  let start = { x: 1, y: 1 };
  const specials = [];

  for (let y = 0; y < H; y++) {
    cells[y] = [];
    for (let x = 0; x < W; x++) {
      const ch = (L.map[y][x]) || '#';
      const c = { x, y, t: 'floor', item: null, block: null, open: false, spike: null };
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
        case '@': start = { x, y }; break;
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
        case 'Z': c.item = 'orb'; break;
        case 'B': c.hasBlock = true; break;
        case 'S': specials.push(['sentinel', c]); break;
        case 'M': specials.push(['boss', c]); break;
      }
      cells[y][x] = c;
    }
  }

  setupFires();

  for (const row of cells) for (const c of row) {
    if (c.item === 'gem' || c.item === 'boots' || c.item === 'snow' || c.item === 'hammer') {
      c.visible = !c.hidden;
      if (c.item === 'gem') { if (!c.hidden) gems.push(c); else gems.push(c); } else { c.isPower = true; gems.push(c); }
    } else if (c.item === 'key') keysList.push(c);
    else if (c.item === 'relic') { c.isRelic = true; gems.push(c); }
    else if (c.item === 'orb') orbs.push(c);
    if (c.hasBlock) { c.block = { x: c.x, y: c.y }; blocks.push(c.block); }
    if (c.t === 'spike') { c.spike = { off: ((c.x + c.y) % 2) * 1.5, fired: false }; spikes.push(c); }
    if (c.cp) checkpoints.push(c);
    if (c.t === 'exit') exitCell = c;
  }
  exitObj = exitCell;

  for (const [kind, c] of specials) {
    if (kind === 'sentinel') {
      const horiz = !isWall(c.x + 1, c.y) || !isWall(c.x - 1, c.y);
      sentinels.push({ x: c.x, z: c.y, cx: c.x, cy: c.y, tx: c.x, ty: c.y, dx: horiz ? 1 : 0, dy: horiz ? 0 : 1, wait: 0.6, face: 1, moving: false });
    } else {
      boss = { x: c.x, z: c.y, cx: c.x, cy: c.y, tx: c.x, ty: c.y, spawn: { x: c.x, y: c.y },
        hp: 3, max: 3, stun: 0, slamT: 5, slam: null, awake: false, dead: false, speed: 1.5, moving: false, name: L.boss || 'Guardian' };
    }
  }

  totalGems = gems.filter((c) => !c.isRelic && !c.isPower).length;
  exitNeed = Math.max(5, Math.ceil(totalGems * 0.45));
  P.pos.x = start.x; P.pos.z = start.y;
  P.speed = 0; P.path = []; P.idx = 0; P.stepping = false; P.push = null; P.pending = null; P.dir = null; P.pd = Infinity; P.face = 1;
  P.hearts = 3; P.keys = 0; P.gems = 0; P.relic = false; P.inv = 0; P.hits = 0; P.retries = 0; P.boots = 0; P.snow = 0; P.freeze = 0;
  P.hammer = !!save.hammer || L.hammerMode === 'owned';
  P.lastSafe = { x: start.x, y: start.y };
  P.respawn = { x: start.x, y: start.y };
  P.cur = cells[start.y][start.x];
  marker = null;
  cam.snap = true; cam.shake = 0;
  settleBoulders();
  refreshExit();
  updateHUD();
  $('#bossBar').classList.add('hidden');
}

function refreshExit() {
  exitSealed = exitNeed > 0 && P.gems < exitNeed || !!(boss && !boss.dead);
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
    if (climbLevel && dy < 0) return null;
    cost += 2;
  }
  if (c.t === 'spike') { if (diag) return null; cost += 3; }
  if (c.trap) cost += 2;
  if (c.fires) cost += 3;
  if (diag && (!isClear(x + dx, y) || !isClear(x, y + dy))) return null;
  return cost;
}

// Four-way routing (like the classic), with a small cost for every turn so walks stay straight.
function planPath(tx, ty) {
  const sx = Math.round(P.pos.x), sy = Math.round(P.pos.z);
  const n = W * H * 5;                       // cell x arrival direction (4 = start)
  const dist = new Float32Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  dist[(sy * W + sx) * 5 + 4] = 0;
  let goal = -1, near = -1, nd = Infinity;
  for (;;) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; best = i; }
    if (best < 0) break;
    done[best] = 1;
    const cell = (best / 5) | 0, from = best % 5, x = cell % W, y = (cell / W) | 0;
    if (x === tx && y === ty) { goal = best; break; }
    const away = Math.hypot(x - tx, y - ty) + bd * 0.001;
    if (away < nd) { nd = away; near = best; }
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIRS[d];
      const c = stepCost(x, y, dx, dy);
      if (c === null) continue;
      const ni = ((y + dy) * W + (x + dx)) * 5 + d;
      const total = bd + c + (from !== 4 && from !== d ? 0.2 : 0);
      if (total < dist[ni]) { dist[ni] = total; prev[ni] = best; }
    }
  }
  // unreachable: only settle for a tile right beside the tap, never wander off somewhere else
  if (goal < 0 && nd <= 1.5) goal = near;
  if (goal < 0) return null;
  const out = [];
  for (let i = goal; i !== -1; i = prev[i]) { const c = (i / 5) | 0; out.push([c % W, (c / W) | 0]); }
  out.reverse();
  return out;
}

function setDestination(tx, ty) {
  if (P.push) { P.pending = { tx, ty }; return; }
  const dc = cells[ty] && cells[ty][tx];
  crackDest = dc && dc.t === 'crack' ? dc : null;
  const path = planPath(tx, ty);
  crackDest = null;
  const direct = Math.abs(tx - Math.round(P.pos.x)) + Math.abs(ty - Math.round(P.pos.z));
  if (!path || path.length - 1 > direct + 6) {
    stopPath(); sfx('locked'); toast('No direct way there. Tap closer, towards the opening.', 1800); return;
  }
  if (path.length < 2) { P.path = []; marker = null; return; }
  let idx = 0;
  const [x0, y0] = path[0], [x1, y1] = path[1];
  const dot = (x1 - x0) * (P.pos.x - x0) + (y1 - y0) * (P.pos.z - y0);
  const lined = Math.abs(P.pos.x - x1) < 0.05 || Math.abs(P.pos.z - y1) < 0.05;
  if (dot > 0.05 && lined) idx = 1;
  P.path = path; P.idx = idx; P.stepping = false;
  const last = path[path.length - 1];
  marker = { x: last[0], y: last[1], t: 0 };
}

function stopPath() {
  P.path = []; P.idx = 0; P.stepping = false; marker = null;
}

/* ------------------------------------------------------------------ */
/*  Spikes                                                             */
/* ------------------------------------------------------------------ */
const spPhase = (c) => (((gameTime + c.spike.off) % SP_PERIOD) + SP_PERIOD) % SP_PERIOD;
const spikeDangerous = (c) => { const p = spPhase(c); return p >= 2.0 && p < 2.9; };

function updateSpikes() {
  for (const c of spikes) {
    const p = spPhase(c);
    const up = p >= 2.0 && p < 2.15;
    if (up && !c.spike.fired && state === 'play' && Math.hypot(c.x - P.pos.x, c.y - P.pos.z) < 6) sfx('spike');
    c.spike.fired = up;
  }
}

/* ------------------------------------------------------------------ */
/*  Fire jets: a carved face in the wall breathes flame along its passage */
/* ------------------------------------------------------------------ */
const firePhase = (f) => (((gameTime + f.off) % FIRE_PERIOD) + FIRE_PERIOD) % FIRE_PERIOD;
const fireOn = (f) => { const p = firePhase(f); return p >= 2.0 && p < 2.9; };
const fireBlocked = (f) => { const p = firePhase(f); return p >= 0.8 && p < 3.0; };

function setupFires() {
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
    const f = { x: c.x, z: c.y, dx, dz, len, off: n++ * 1.1, tiles: [], ext: 0 };
    for (let i = 1; i <= len; i++) {
      const tc = cells[c.y + dz * i] && cells[c.y + dz * i][c.x + dx * i];
      if (tc && tc.t !== 'wall') { (tc.fires = tc.fires || []).push(f); f.tiles.push(tc); }
    }
    c.fireObj = f;
    fires.push(f);
  }
}

function updateFires() {
  for (const f of fires) {
    const p = firePhase(f);
    f.warn = p >= 1.5 && p < 2.0 ? (p - 1.5) / 0.5 : (p >= 2.0 && p < 2.9 ? 1 : 0);
    const on = p >= 2.0 && p < 3.0;
    if (on && !f.roared && state === 'play' && Math.hypot(P.pos.x - f.x, P.pos.z - f.z) < 6) sfx('fire');
    f.roared = on;
    f.ext = !on ? 0 : p < 2.25 ? (p - 2.0) / 0.25 : p > 2.8 ? Math.max(0, (3.0 - p) / 0.2) : 1;
    if (state === 'play' && P.inv <= 0 && fireOn(f)) {
      const along = (P.pos.x - f.x) * f.dx + (P.pos.z - f.z) * f.dz;
      const lat = f.dx ? Math.abs(P.pos.z - f.z) : Math.abs(P.pos.x - f.x);
      if (lat < 0.42 && along > 0.5 && along < f.ext * f.len + 0.55) { hurt('fire'); break; }
    }
  }
}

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
    if (climbLevel && dy < 0) { toast('Too heavy to push uphill.'); sfx('locked'); stopPath(); return false; }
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
    if (c.fires.some(fireBlocked)) return false;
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
    block.x = to.x; block.y = to.y;
    if (to.t === 'pit') {
      to.t = 'floor'; to.filled = true;
      blocks = blocks.filter((b) => b !== block);
      anims.push({ type: 'sink', x: to.x, y: to.y, t: 0 });
      sfx('thud');
    } else if (to.t === 'spike' && to.spike) {
      spikes = spikes.filter((q) => q !== to);
      to.spike = null; to.t = 'floor';
      blocks = blocks.filter((b) => b !== block);
      anims.push({ type: 'sink', x: to.x, y: to.y, t: 0 });
      burst(to.x, 0.3, to.y, 0xc9cfd6, 14); sfx('thud');
      toast('The stone jams the spikes!', 1600);
    } else {
      to.block = block;
      checkSupport(to.x, to.y, 0.15);
      for (let k = sentinels.length - 1; k >= 0; k--) {
        const sn = sentinels[k];
        if (Math.hypot(sn.x - to.x, sn.z - to.y) < 0.75) {
          sentinels.splice(k, 1);
          burst(to.x, 0.3, to.y, 0x58c24a, 16); sfx('thud'); toast('Snake squashed!', 1400);
        }
      }
    }
    P.push = null;
    checkSupport(from.x, from.y - 1, 0.3);
  }

  if (c.bush) clearBush(c);
  if (c.trap && !c.trapBusy) dropRock(c);
  if (c.item && c.item !== 'orb') collect(c);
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
  sfx('spike');
  anims.push({ type: 'rock', c, t: 0, hit: false });
}

function clearBush(c) {
  sfx('rustle');
  c.bush = false;
  burst(c.x, 0.35, c.y, 0x58c24a, 10);
  anims.push({ type: 'shrink', c, t: 0 });
  checkSupport(c.x, c.y - 1, 1.0, true);
}

// A boulder in a climb level must rest on something: stone, a shrub, a diamond, a door or another boulder.
function supported(x, y) {
  if (y + 1 >= H) return true;
  const c = cells[y + 1][x];
  if (['wall', 'pillar', 'crack', 'exit'].includes(c.t)) return true;
  if (c.t === 'door' && !c.open) return true;
  if (c.block || c.bush) return true;
  if (c.item && !c.hidden) return true;
  if (isWall(x - 1, y) && isWall(x + 1, y)) return true;   // wedged in a one-wide gap
  return false;
}
// start a fall if the boulder at (x, y) has lost what it was resting on
function checkSupport(x, y, wait = 0.35, warn = false) {
  if (!climbLevel || y < 0 || x < 0 || x >= W) return;
  const c = cells[y][x], b = c.block;
  if (!b || b.falling || (P.push && P.push.block === b) || supported(x, y)) return;
  b.falling = true;
  sfx('wobble');
  anims.push({ type: 'fall', b, cx: x, cy: y, t: 0, wait, v: 0, ty: y });
  if (warn) toast('Loose boulder! Step out from under it.', 1600);
}

// can a falling boulder drop into this cell?
function fallInto(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const c = cells[y][x];
  if (c.block || c.bush || c.cp || (c.item && !c.hidden)) return false;
  if (isWall(x - 1, y) && isWall(x + 1, y)) return false;
  return c.t === 'floor' || c.t === 'pit' || (c.t === 'spike' && !!c.spike);
}

// settle any boulder that starts a level hanging in the air
function settleBoulders() {
  if (!climbLevel) return;
  for (let y = H - 2; y >= 0; y--) for (let x = 0; x < W; x++) {
    const b = cells[y][x].block;
    if (!b) continue;
    let cy = y;
    while (!supported(x, cy) && fallInto(x, cy + 1)) {
      cells[cy][x].block = null; cy++; cells[cy][x].block = b; b.x = x; b.y = cy;
      const t = cells[cy][x];
      if (t.t === 'pit' || t.t === 'spike') { landBoulder({ b }, t); break; }
    }
  }
}

function landBoulder(a, to) {
  const b = a.b; b.falling = false;
  if (to.t === 'pit') {
    to.block = null; to.t = 'floor'; to.filled = true;
    blocks = blocks.filter((q) => q !== b);
    anims.push({ type: 'sink', x: to.x, y: to.y, t: 0 }); sfx('thud');
  } else if (to.t === 'spike' && to.spike) {
    to.block = null; spikes = spikes.filter((q) => q !== to); to.spike = null; to.t = 'floor';
    blocks = blocks.filter((q) => q !== b);
    anims.push({ type: 'sink', x: to.x, y: to.y, t: 0 });
    burst(to.x, 0.3, to.y, 0xc9cfd6, 14); sfx('thud'); toast('The stone jams the spikes!', 1600);
  } else {
    burst(to.x, 0.2, to.y, 0xb8ad94, 10); sfx('thud'); cam.shake = Math.max(cam.shake, 0.15);
  }
}

function crumble(c) {
  if (c.crumbling) return;
  c.crumbling = true;
  sfx('crumble');
  anims.push({ type: 'crumble', c, t: 0 });
}

function collect(c) {
  const color = c.item === 'gem' ? 0x6ff2ff : c.item === 'snow' ? 0x9fe8ff : 0xffd25a;
  burst(c.x, 0.6, c.y, color, c.item === 'relic' ? 40 : c.item === 'gem' ? 16 : 22);
  if (c.item === 'relic') anims.push({ type: 'chest', c, t: 0 });
  if (c.item === 'gem') { P.gems++; sfx('gem'); }
  else if (c.item === 'relic') { P.relic = true; sfx('secret'); toast('✦ Treasure chest opened! ✦', 2800); }
  else if (c.item === 'boots') { P.boots = 14; sfx('secret'); toast('👟 Speed boots! Run faster for 14 seconds.', 2200); }
  else if (c.item === 'snow') { P.snow++; sfx('key'); toast('❄ Snowflake! Tap ❄ to freeze the snakes.', 2600); }
  else if (c.item === 'hammer') { P.hammer = true; save.hammer = true; writeSave(); sfx('secret'); burst(c.x, 0.6, c.y, 0xffd25a, 30); toast('🔨 A hidden hammer! Tap a cracked wall to smash it.', 3600); }
  else if (c.item === 'key') { P.keys++; sfx('key'); toast('Key found!'); }
  const wasGem = c.item === 'gem';
  c.item = null;
  if (wasGem) checkSupport(c.x, c.y - 1, 1.0, true);
  if (c.isRelic) gems = gems.filter((g) => g !== c);
  updateHUD();
}

function activateCheckpoint(c) {
  c.active = true;
  P.respawn = { x: c.x, y: c.y };
  burst(c.x, 0.8, c.y, 0x7dff9a, 40);
  burst(c.x, 0.2, c.y, 0xffffff, 16);
  sfx('checkpoint');
  toast('✔ CHECKPOINT SAVED — you will restart here', 2600);
}

/* ------------------------------------------------------------------ */
/*  Snakes + boss                                                      */
/* ------------------------------------------------------------------ */
function sentOK(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const c = cells[y][x];
  return c.t === 'floor' && !c.block && !c.cp;
}

function updateSentinels(dt) {
  for (const s of sentinels) {
    // a snake nearby hisses now and then
    s.hissT = (s.hissT || 0) - dt;
    if (state === 'play' && P.freeze <= 0 && s.hissT <= 0 && Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 2.6) { sfx('hiss'); s.hissT = 2.8; }
    if (P.freeze > 0) continue;
    if (s.wait > 0) { s.wait -= dt; s.moving = false; }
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
        if (Math.abs(ddx) > 0.01) s.face = ddx > 0 ? 1 : -1;
      }
    }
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
  if (b.dead) { b.deathT = (b.deathT || 0) + dt; return; }
  const dP = Math.hypot(P.pos.x - b.x, P.pos.z - b.z);
  if (!b.awake) {
    if (state === 'play' && dP < 9) {
      b.awake = true;
      $('#bossBar').classList.remove('hidden');
      updateBossBar();
      toast(`${b.name} awakens!`, 2400);
      sfx('slam');
      cam.shake = 0.4;
    } else return;
  }

  b.slamT -= dt;
  if (b.stun > 0) {
    b.stun -= dt; b.moving = false;
  } else if (b.slam) {
    b.slam.t -= dt;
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
    }
    if (state === 'play' && P.inv <= 0 && Math.hypot(P.pos.x - b.x, P.pos.z - b.z) < 0.95) hurt('boss');
  }
}

function activateOrb(c) {
  if (c.orbUsed) return;
  c.orbUsed = true;
  c.item = null;
  if (!boss || boss.dead) return;
  boss.hp--;
  boss.stun = 3.2;
  boss.slam = null;
  boss.speed = 1.5 + 0.45 * (boss.max - boss.hp);
  boss.awake = true;
  bolts.push({ x1: c.x, y1: c.y, x2: boss.x, y2: boss.z, life: 0.5 });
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

function solidAt(x, z) {
  const c = cells[Math.round(z)] && cells[Math.round(z)][Math.round(x)];
  return !c || c.t === 'wall' || c.t === 'pillar' || c.t === 'crack' || c.t === 'pit';
}

function updatePlayer(dt) {
  // safety net: if the climber ever ends up inside stone, put them back on the last safe ledge
  if (state === 'play' && solidAt(P.pos.x, P.pos.z) && !P.push) {
    stopPath(); P.speed = 0; P.dir = null;
    P.pos.x = P.lastSafe.x; P.pos.z = P.lastSafe.y; P.cur = cells[P.lastSafe.y][P.lastSafe.x];
  }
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

      const ux = dist > 0.0001 ? dx / dist : 0, uz = dist > 0.0001 ? dz / dist : 0;
      P.dir = { x: ux, z: uz };
      if (step >= dist) {
        P.pos.x = cx; P.pos.z = cy;
        arrive();
      } else {
        P.pos.x += ux * step; P.pos.z += uz * step;
      }
      if (Math.abs(P.dir.x) > 0.25) P.face = P.dir.x > 0 ? 1 : -1;
      moving = true;
      if (P.push) { P.push.block.x = P.pos.x + P.push.dx; P.push.block.y = P.pos.z + P.push.dy; }
    }
  }
  if (!moving) P.speed = Math.max(0, P.speed - dt * 18);
  else P.phase += dt * P.speed * 1.5;
  if (moving && Math.floor(P.phase) !== P.lastStep && P.speed > 1) sfx('step');
  P.lastStep = Math.floor(P.phase);

  if (state === 'play' && P.inv <= 0) {
    for (const c of spikes) {
      if (spikeDangerous(c) && Math.abs(P.pos.x - c.x) < 0.42 && Math.abs(P.pos.z - c.y) < 0.42) { hurt('spike'); break; }
    }
  }
  P.moving = moving;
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
  stopPath(); P.speed = 0;
  if (P.push) { P.push.block.x = P.push.from.x; P.push.block.y = P.push.from.y; P.push = null; }
  const tgt = kind === 'boss' ? P.respawn : P.lastSafe;
  P.pos.x = tgt.x; P.pos.z = tgt.y;
  P.cur = cells[tgt.y][tgt.x];
  if (kind === 'boss' && boss && !boss.dead) resetBoss(1.5);
  toast(kind === 'rock' ? 'The boulder you loosened hit you!' : kind === 'spike' ? 'Ouch! Watch the spikes.' : kind === 'sentinel' ? 'A snake bit you!' : kind === 'fire' ? 'Burned! Time your run past the flames.' : 'The guardian hit you!');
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
  P.pos.x = P.respawn.x; P.pos.z = P.respawn.y;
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
// x, z in tiles; y is height above the floor in tiles
function burst(x, y, z, color, n = 14) {
  const col = '#' + color.toString(16).padStart(6, '0');
  for (let i = 0; i < n; i++) {
    parts.push({ x: x * TS + TS / 2, y: z * TS + TS / 2 - y * TS, vx: (Math.random() - 0.5) * 80, vy: -(Math.random() * 70 + 20), life: 0.8, col });
  }
}

function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt; p.vy += 220 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) parts.splice(i, 1);
  }
  for (let i = bolts.length - 1; i >= 0; i--) { bolts[i].life -= dt; if (bolts[i].life <= 0) bolts.splice(i, 1); }
}

function updateAnims(dt) {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    a.t += dt;
    if (a.type === 'rock') {
      const fall = 0.95;
      if (a.t >= fall && !a.hit) {
        a.hit = true;
        burst(a.c.x, 0.3, a.c.y, 0xb8ad94, 18); sfx('thud'); cam.shake = Math.max(cam.shake, 0.3);
        if (state === 'play' && P.inv <= 0 && Math.abs(P.pos.x - a.c.x) < 0.55 && Math.abs(P.pos.z - a.c.y) < 0.55) hurt('rock');
      } else if (a.t > fall + 1.0) { a.c.trapBusy = false; anims.splice(i, 1); }
    } else if (a.type === 'fall') {
      const b = a.b;
      if (a.wait > 0) { a.wait -= dt; b.x = a.cx + (Math.random() - 0.5) * 0.06; continue; }
      b.x = a.cx;
      if (state === 'play' && P.inv <= 0 && Math.abs(P.pos.x - a.cx) < 0.55 && Math.abs(P.pos.z - b.y) < 0.65) hurt('rock');
      if (b.y >= a.ty) {
        // arrived in cell (cx, ty): hit anyone here, then try the next cell down
        if (state === 'play' && P.inv <= 0 && Math.abs(P.pos.x - a.cx) < 0.6 && Math.abs(P.pos.z - b.y) < 0.6) hurt('rock');
        for (let k = sentinels.length - 1; k >= 0; k--) {
          const sn = sentinels[k];
          if (Math.hypot(sn.x - a.cx, sn.z - b.y) < 0.75) { sentinels.splice(k, 1); burst(a.cx, 0.3, b.y, 0x58c24a, 16); sfx('thud'); toast('Snake squashed!', 1400); }
        }
        const cur = cells[a.ty][a.cx];
        if (fallInto(a.cx, a.ty + 1) && cur.block === b) {
          cur.block = null; checkSupport(a.cx, a.ty - 1, 0.12);
          const nxt = cells[a.ty + 1][a.cx]; nxt.block = b;
          a.cy = a.ty; a.ty = a.ty + 1;
          if (nxt.t !== 'floor') { /* pit/spike: land when we get there */ }
        } else {
          landBoulder(a, cur);
          anims.splice(i, 1); continue;
        }
      }
      a.v = Math.min(16, a.v + 38 * dt);
      b.y = Math.min(a.ty, b.y + a.v * dt);
      if (b.y >= a.ty && (cells[a.ty][a.cx].t === 'pit' || cells[a.ty][a.cx].t === 'spike')) {
        landBoulder(a, cells[a.ty][a.cx]); anims.splice(i, 1);
      }
    } else if (a.type === 'chest') {
      if (a.t > 2.2) anims.splice(i, 1);
    } else if (a.type === 'shrink') {
      if (a.t > 0.25) anims.splice(i, 1);
    } else if (a.type === 'door') {
      if (a.t >= 0.8) { a.c.open = true; anims.splice(i, 1); }
    } else if (a.type === 'crumble') {
      if (a.t >= 0.4 && a.c.t === 'crumble') a.c.t = 'pit';
      if (a.t > 1.0) anims.splice(i, 1);
    } else if (a.type === 'crack') {
      if (a.t < 0.55) {
        if (Math.random() < 0.25) burst(a.c.x + (Math.random() - 0.5), 0.5 + Math.random(), a.c.y, 0xc8b894, 2);
      } else {
        burst(a.c.x, 0.8, a.c.y, 0xc8b894, 26);
        sfx('thud');
        a.c.t = 'floor';
        toast('A secret passage!', 2000);
        anims.splice(i, 1);
      }
    } else if (a.type === 'sink') {
      if (a.t > 0.35) anims.splice(i, 1);
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Rendering                                                          */
/* ------------------------------------------------------------------ */
const flameCache = new Map();
function flameSprite(f, dx, dz) {
  const k = f + ':' + dx + ':' + dz;
  let s = flameCache.get(k);
  if (!s) {
    const base = S.flames[f];
    s = dx === 1 ? base : dx === -1 ? S.flip(base) : dz === 1 ? S.rot(base, 1) : S.rot(base, 3);
    flameCache.set(k, s);
  }
  return s;
}
const headCache = new Map();
function headSprite(dx, dz) {
  const k = themeKey + dx + ':' + dz;
  let s = headCache.get(k);
  if (!s) { s = S.fireHeadDir(dx, dz); headCache.set(k, s); }
  return s;
}

// draw a sprite at its natural size (sprites are authored at Q times the tile size)
function dr(img, x, y, w, h) {
  if (w === undefined) ctx.drawImage(img, x, y, img.width / Q, img.height / Q);
  else ctx.drawImage(img, x, y, w, h);
}
function blob(x, y, rx, ry, a) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

const isStone = (x, y) => x < 0 || y < 0 || x >= W || y >= H || ['wall', 'pillar', 'crack'].includes(cells[y][x].t);
function nearOpen(x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !isStone(x + dx, y + dy)) return true;
  return false;
}

function drawStone(c, x, y, h) {
  if (!nearOpen(c.x, c.y) && c.t !== 'crack') { dr(S.ruin[h % 8], x, y); return; }
  const below = !isStone(c.x, c.y + 1);
  dr(below ? S.wallFace[h % 4] : S.wallTop[h % 4], x, y);
  if (!isStone(c.x, c.y - 1)) dr(S.edgeT, x, y);
  if (!isStone(c.x - 1, c.y)) dr(S.edgeL, x, y);
  if (!isStone(c.x + 1, c.y)) dr(S.edgeR, x + TS - 4, y);
}

function drawTile(c, ox, oy) {
  const x = c.x * TS - ox, y = c.y * TS - oy;
  const h = hash(c.x, c.y);
  if (c.t === 'wall' || c.t === 'pillar') {
    if (c.fireObj) {
      dr(S.ruin[h % 8], x, y);
      dr(headSprite(c.fireObj.dx, c.fireObj.dz), x, y);
      if (c.fireObj.warn > 0) { ctx.fillStyle = `rgba(255,90,0,${0.4 * c.fireObj.warn})`; ctx.fillRect(x + 4, y + 4, 24, 24); }
      return;
    }
    drawStone(c, x, y, h);
    return;
  }
  if (c.t === 'crack') {
    let jx = 0;
    if (c.breaking) jx = (Math.random() - 0.5) * 2.5;
    drawStone(c, x + jx, y, h);
    dr(S.crack, x + jx, y);
    return;
  }
  dr(S.floor[h % 4], x, y);
  if (isStone(c.x, c.y - 1)) dr(S.shT, x, y);
  if (isStone(c.x - 1, c.y)) dr(S.shL, x, y);
  if (isStone(c.x + 1, c.y)) dr(S.shR, x + TS - 9, y);
  if (c.t === 'pit') dr(S.pit, x, y);
  else if (c.t === 'crumble') {
    let jx = 0, jy = 0;
    if (c.crumbling) { jx = (Math.random() - 0.5) * 2.5; jy = (Math.random() - 0.5) * 2.5; }
    dr(S.crumble, x + jx, y + jy);
  } else if (c.t === 'spike' && c.spike) {
    const p = spPhase(c);
    const up = p >= 2.0 && p < 2.9;
    dr(up ? S.spikeUp : S.spikeDown, x, y);
    if (p >= 1.7 && p < 2.0 && Math.floor(gameTime * 16) % 2) { ctx.fillStyle = 'rgba(255,40,20,0.4)'; ctx.fillRect(x + 2, y + 2, 28, 28); }
  } else if (c.t === 'door' && !c.open) {
    if (c.opening) {
      const k = Math.min(1, (anims.find((a) => a.type === 'door' && a.c === c) || { t: 1 }).t / 0.8);
      const hgt = TS * (1 - k);
      if (hgt > 0.5) ctx.drawImage(S.door, 0, 0, S.door.width, hgt * Q, x, y, TS, hgt);
    } else dr(S.door, x, y);
  } else if (c.t === 'exit') {
    dr(exitSealed ? S.exitSealed : S.exit, x, y);
  }
  if (c.cp) dr(c.active ? S.cpOn : S.cp, x, y);
}

function render(t) {
  ctx.setTransform(sc, 0, 0, sc, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#07060a';
  ctx.fillRect(0, 0, VW, VH + 2);

  // camera: follow the climber, clamped to the temple
  const mw = W * TS, mh = H * TS;
  let tx = P.pos.x * TS + TS / 2 - VW / 2;
  let ty = P.pos.z * TS + TS / 2 - VH * 0.55;
  tx = mw <= VW ? (mw - VW) / 2 : Math.max(0, Math.min(mw - VW, tx));
  ty = mh <= VH ? (mh - VH) / 2 : Math.max(0, Math.min(mh - VH, ty));
  if (cam.snap) { cam.x = tx; cam.y = ty; cam.snap = false; }
  const k = Math.min(1, (1 / 60) * 9);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  const sh = cam.shake > 0 ? cam.shake * 6 : 0;
  const ox = Math.round(cam.x + (sh ? (Math.random() - 0.5) * sh : 0));
  const oy = Math.round(cam.y + (sh ? (Math.random() - 0.5) * sh : 0));
  cam.ox = ox; cam.oy = oy;

  const x0 = Math.max(0, Math.floor(ox / TS)), x1 = Math.min(W - 1, Math.floor((ox + VW) / TS));
  const y0 = Math.max(0, Math.floor(oy / TS)), y1 = Math.min(H - 1, Math.floor((oy + VH) / TS));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) drawTile(cells[y][x], ox, oy);

  // checkpoint pulse
  for (const c of checkpoints) {
    const cx = c.x * TS - ox + 16, cy = c.y * TS - oy + 24, r = 10 + ((t * 10) % 8);
    ctx.strokeStyle = c.active ? `rgba(125,255,154,${0.6 - (r - 10) / 16})` : `rgba(79,232,255,${0.7 - (r - 10) / 14})`;
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // dotted route, so you can see where the explorer is about to go
  ctx.fillStyle = 'rgba(255,240,185,0.8)';
  for (let i = P.idx; i < P.path.length - 1; i++) { const [px, py] = P.path[i]; ctx.beginPath(); ctx.arc(px * TS - ox + 16, py * TS - oy + 16, 1.7, 0, 7); ctx.fill(); }
  if (marker) {
    marker.t += 1 / 60;
    const mx = marker.x * TS - ox, my = marker.y * TS - oy, p = 2 + Math.sin(marker.t * 8) * 1.2;
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const cx = mx + 16 + sx * (13 - p), cy = my + 16 + sy * (13 - p);
      ctx.beginPath(); ctx.moveTo(cx, cy - sy * 6); ctx.lineTo(cx, cy); ctx.lineTo(cx - sx * 6, cy); ctx.stroke();
    }
  }

  // y-sorted objects
  const objs = [];
  const visible = (x, y) => x * TS - ox > -2 * TS && x * TS - ox < VW + TS && y * TS - oy > -3 * TS && y * TS - oy < VH + 2 * TS;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = cells[y][x];
    if (c.item && c.item !== 'orb' && !c.bush && c.item !== 'hammer' && !c.hidden) objs.push({ y: y + 0.01, d: () => drawItem(c, ox, oy, t) });
    if (orbs.includes(c)) objs.push({ y: y + 0.01, d: () => { blob(c.x * TS - ox + 16, c.y * TS - oy + 29, 8, 2.6, 0.3); dr(c.orbUsed ? S.orbOff : S.orb, c.x * TS - ox, c.y * TS - oy + (c.orbUsed ? 0 : Math.sin(t * 3) * 1.2)); } });
    if (c.bush) objs.push({ y: y + 0.4, d: () => { blob(c.x * TS - ox + 16, c.y * TS - oy + 27, 12, 3.4, 0.3); dr(S.shrub[hash(c.x, c.y) % S.shrub.length], c.x * TS - ox, c.y * TS - oy + Math.sin(t * 2 + c.x) * 0.5); } });
  }
  for (const b of blocks) if (visible(b.x, b.y)) objs.push({ y: b.y + 0.3, d: () => {
    const bx = b.x * TS - ox, by = b.y * TS - oy;
    blob(bx + 16, by + 28, 12, 3.6, 0.35);
    dr(S.rock, bx, by - 1);
  } });
  for (const s of sentinels) if (visible(s.x, s.z)) objs.push({ y: s.z + 0.2, d: () => {
    const fr = Math.floor(t * 5) % 2, sx = s.x * TS - ox, sy = s.z * TS - oy;
    blob(sx + 16, sy + 27, 11, 3, 0.3);
    dr((s.face > 0 ? S.snake : S.snakeL)[P.freeze > 0 ? 0 : fr], sx, sy);
    if (P.freeze > 0) { ctx.fillStyle = 'rgba(150,230,255,0.45)'; ctx.fillRect(sx + 4, sy + 8, 24, 18); }
  } });
  if (boss) objs.push({ y: boss.z + 0.6, d: () => drawBoss(ox, oy, t) });
  objs.push({ y: P.pos.z + 0.5, d: () => drawExplorer(ox, oy, t) });
  objs.sort((a, b) => a.y - b.y);
  for (const o of objs) o.d();

  // flames along fire passages (additive glow)
  ctx.globalCompositeOperation = 'lighter';
  for (const f of fires) {
    if (f.ext <= 0) continue;
    for (let i = 1; i <= f.len; i++) {
      if (f.ext <= (i - 1) / f.len) break;
      const fr = (Math.floor(t * 14) + i) % 4;
      const fx = (f.x + f.dx * i) * TS - ox, fy = (f.z + f.dz * i) * TS - oy;
      ctx.globalAlpha = Math.min(1, f.ext * f.len - (i - 1) + 0.2);
      dr(flameSprite(fr, f.dx, f.dz), fx, fy);
      const g2 = ctx.createRadialGradient(fx + 16, fy + 16, 2, fx + 16, fy + 16, 26);
      g2.addColorStop(0, 'rgba(255,150,40,0.35)'); g2.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = g2; ctx.fillRect(fx - 10, fy - 10, 52, 52);
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  drawAnims(ox, oy, t);

  if (boss && boss.slam) {
    const a = 0.25 + 0.2 * Math.sin(t * 30);
    ctx.fillStyle = `rgba(255,40,20,${a})`;
    ctx.fillRect((boss.slam.cx - 1) * TS - ox, (boss.slam.cy - 1) * TS - oy, 3 * TS, 3 * TS);
  }
  for (const b of bolts) {
    ctx.strokeStyle = `rgba(157,246,255,${Math.min(1, b.life * 3)})`; ctx.lineWidth = 3;
    ctx.beginPath();
    const ax = b.x1 * TS + 16 - ox, ay = b.y1 * TS + 12 - oy, bx = b.x2 * TS + 16 - ox, by = b.y2 * TS + 8 - oy;
    ctx.moveTo(ax, ay);
    for (let i = 1; i < 6; i++) ctx.lineTo(ax + (bx - ax) * i / 6 + (Math.random() - 0.5) * 10, ay + (by - ay) * i / 6 + (Math.random() - 0.5) * 10);
    ctx.lineTo(bx, by); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
    ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(p.x - ox, p.y - oy, 1.8 * Math.max(0.3, p.life / 0.8) + 0.6, 0, 6.3); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

  // warm lantern glow around the climber, dark vignette at the edges
  const gx = P.pos.x * TS - ox + 16, gy = P.pos.z * TS - oy + 12;
  const lg2 = ctx.createRadialGradient(gx, gy, 6, gx, gy, 120);
  lg2.addColorStop(0, 'rgba(255,225,150,0.14)'); lg2.addColorStop(1, 'rgba(255,225,150,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lg2; ctx.fillRect(0, 0, VW, VH); ctx.globalCompositeOperation = 'source-over';
  const vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.28, VW / 2, VH / 2, VH * 0.68);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(6,4,2,0.5)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
}

function drawItem(c, ox, oy, t) {
  const x = c.x * TS - ox, y = c.y * TS - oy;
  const bob = Math.sin(t * 3 + c.x + c.y) * 1.4;
  const grounded = c.item === 'relic';
  blob(x + 16, y + 28, grounded ? 12 : 8 - bob * 0.3, 3, 0.3);
  switch (c.item) {
    case 'gem': dr(S.gem[Math.floor(t * 2.5 + c.x) % 2], x, y + bob - 1); break;
    case 'key': dr(S.key, x, y + bob); break;
    case 'boots': dr(S.boots, x, y + bob); break;
    case 'snow': dr(S.snow, x, y + bob); break;
    case 'relic': dr(S.chest, x, y); break;
    default: break;
  }
  if (c.item === 'gem' || c.item === 'key' || c.item === 'relic') {
    const ph = (t * 1.6 + c.x * 0.37 + c.y * 0.21) % 1;
    if (ph < 0.3) {
      const s = Math.sin((ph / 0.3) * Math.PI) * 3.2, sx = x + 21, sy = y + 9 + bob;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sx - s, sy); ctx.lineTo(sx + s, sy); ctx.moveTo(sx, sy - s); ctx.lineTo(sx, sy + s); ctx.stroke();
    }
  }
}

function drawAnims(ox, oy, t) {
  for (const a of anims) {
    if (a.type === 'rock') {
      const x = a.c.x * TS - ox, y = a.c.y * TS - oy;
      const fall = 0.95;
      if (a.t < fall) {
        const k = a.t / fall;
        ctx.strokeStyle = Math.floor(a.t * 14) % 2 ? '#ff4a2a' : '#ffd25a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x + 16, y + 26, 12, 5, 0, 0, 6.3); ctx.stroke();
        blob(x + 16, y + 27, 6 + k * 7, 2 + k * 2, 0.15 + k * 0.25);
        dr(S.rock, x, y - (1 - k * k) * 176);
      } else if (a.t < fall + 0.7) { blob(x + 16, y + 28, 12, 3.6, 0.35); dr(S.rock, x, y - 1); }
      else { const k = Math.min(1, (a.t - fall - 0.7) / 0.3); const s = TS * (1 - k); if (s > 1) dr(S.rock, x + (TS - s) / 2, y + (TS - s), s, s); }
    } else if (a.type === 'chest') {
      const x = a.c.x * TS - ox, y = a.c.y * TS - oy;
      const k = Math.min(1, a.t / 0.5);
      dr(S.chestOpen, x, y);
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, a.t - 1.6) / 0.6);
      dr(S.gem[Math.floor(a.t * 6) % 2], x, y - 6 - k * 24 + Math.sin(a.t * 6) * 1.5);
      ctx.globalAlpha = 1;
    } else if (a.type === 'shrink') {
      const k = Math.min(1, a.t / 0.25), s = TS * (1 - k);
      if (s > 1) dr(S.shrub[hash(a.c.x, a.c.y) % S.shrub.length], a.c.x * TS - ox + (TS - s) / 2, a.c.y * TS - oy + (TS - s), s, s);
    } else if (a.type === 'crumble' && a.t >= 0.4) {
      const k = (a.t - 0.4) / 0.6, s = Math.max(1, TS * (1 - k));
      ctx.globalAlpha = 1 - k;
      dr(S.crumble, a.c.x * TS - ox + (TS - s) / 2, a.c.y * TS - oy + (TS - s) / 2 + k * 12, s, s);
      ctx.globalAlpha = 1;
    } else if (a.type === 'sink') {
      const k = Math.min(1, a.t / 0.35), s = Math.max(1, TS * (1 - k));
      dr(S.rock, a.x * TS - ox + (TS - s) / 2, a.y * TS - oy + (TS - s) / 2, s, s);
    }
  }
}

function drawBoss(ox, oy, t) {
  const b = boss;
  let alpha = 1, scale = 1;
  if (b.dead) { const k = Math.min(1, (b.deathT || 0) / 1.2); if (k >= 1) return; alpha = 1 - k; scale = 1 - k * 0.4; }
  if (b.stun > 0 && Math.floor(t * 10) % 2) alpha *= 0.55;
  const bx = b.x * TS - ox, by = b.z * TS - oy;
  blob(bx + 16, by + 29, 26, 6, 0.35 * alpha);
  ctx.globalAlpha = alpha;
  dr(S.golem, bx + 16 - 32 * scale, by + 32 - 64 * scale + (b.moving ? Math.sin(t * 10) * 1.5 : 0), 64 * scale, 64 * scale);
  ctx.globalAlpha = 1;
}

function drawExplorer(ox, oy, t) {
  if (P.inv > 0 && state === 'play' && Math.floor(P.inv * 14) % 2) return;
  const x = P.pos.x * TS - ox, y = P.pos.z * TS - oy;
  blob(x + 16, y + 29, 9, 3, 0.32);
  let spr;
  const fr = Math.floor(P.phase) % 2;
  if (state === 'won') spr = S.expl.front[Math.floor(t * 4) % 2];
  else if (!P.moving) spr = S.expl.hang;
  else if (P.dir && P.dir.z > 0.3) spr = S.expl.front[fr];
  else spr = S.expl.back[fr];
  const bob = P.moving ? (fr ? -1.6 : 0) : Math.sin(t * 2) * 0.5;
  dr(spr, x, y + bob - 2);
  const end = P.path.length ? P.path[P.path.length - 1] : null;
  if (P.hammer && end && cells[end[1]][end[0]].breaking) dr(S.hammer, x + 8 + Math.sin(t * 24) * 3, y - 14);
}

/* ------------------------------------------------------------------ */
/*  Input                                                              */
/* ------------------------------------------------------------------ */
function tapScreen(px, py) {
  const r = canvas.getBoundingClientRect();
  const wx = ((px - r.left) / r.width) * VW + cam.ox, wy = ((py - r.top) / r.height) * VH + cam.oy;
  let tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
  const c = cells[ty][tx];
  if (c.t === 'crack') {
    if (!P.hammer) { sfx('locked'); toast('Solid stone. Only a hammer could break it...', 2400); return; }
    sfx('tap'); setDestination(tx, ty); return;
  }
  if (isWall(tx, ty)) {
    let best = null, bd = 99;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = tx + dx, ny = ty + dy;
      if (isWall(nx, ny)) continue;
      const d = Math.hypot(nx + 0.5 - wx / TS, ny + 0.5 - wy / TS);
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
    const first = flat;
    const sec = document.createElement('div');
    sec.className = 'world';
    sec.style.setProperty('--accent', ACCENT[w.theme]);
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
  setScene(null);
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
$('#musicBtn').addEventListener('click', () => {
  initAudio();
  setMusic(!isMusicOn());
  $('#musicBtn').textContent = `Music: ${isMusicOn() ? 'On' : 'Off'}`;
});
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
  const rc = canvas.getBoundingClientRect();
  const w = rc.width || window.innerWidth, h = rc.height || window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  VH = VW * h / w;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  sc = canvas.width / VW;
  cam.snap = true;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 150));
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const running = state !== 'paused' && state !== 'intro';
  if (running) gameTime += dt;
  if (running) {
    cam.shake = Math.max(0, cam.shake - dt * 1.6);
    updateSpikes();
    updateFires();
    updatePlayer(dt);
    updateSentinels(dt);
    updateBoss(dt, gameTime);
    updateAnims(dt);
    updateParts(dt);
  }
  render(gameTime);
  requestAnimationFrame(frame);
}

loadLevel(0);
requestAnimationFrame(frame);

window.__game = {
  P, cam, get cells() { return cells; }, get boss() { return boss; }, get sentinels() { return sentinels; },
  get state() { return state; }, get levelIndex() { return levelIndex; },
  setDestination, startLevel, loadLevel, hurt, LEVELS, save,
  teleport(x, y) { P.pos.x = x; P.pos.z = y; P.cur = cells[y][x]; stopPath(); cam.snap = true; },
};
