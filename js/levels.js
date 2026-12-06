// ---------------------------------------------------------------------------
// Level format (every row is 11 characters wide)
//   #  wall            .  floor           @  player start     X  exit portal
//   D  diamond         h  hidden diamond  K  key              L  locked door
//   ^  spike trap      O  pit             B  boulder          g  undergrowth (clears when walked through)
//   C  checkpoint      P  pillar          %  cracked wall (tap it: secret!)
//   R  treasure chest  S  patrolling guard   M  boss          Z  power orb (hurts the boss)
//   F  fire statue (a wall tile that breathes flame)   q  diamond tucked inside a shrub
//   H  hidden hammer (jungle stage 3 only; cracked walls are solid until you have it)
//
// Stages are generated (js/gen.js) from a seed, so they are big winding mazes;
// boss stages put an arena on top. Check them with: node scripts/validate-levels.mjs
// ---------------------------------------------------------------------------
import { genMaze, genClimb } from './gen.js';

const M = {
  // Boss arenas: three power orbs (Z) hurt the guardian (M). The exit (X) stays sealed until it falls.
  // Boss arenas: three power orbs (Z) hurt the guardian (M). The exit (X) stays sealed until it falls.
  ARENA_JUNGLE: [
    '#####X#####',
    '#.........#',
    '#.Z..M..Z.#',
    '#.........#',
    '#.P..^..P.#',
    '#...^Z^...#',
    '#.P..^..P.#',
    '#.........#',
    '#.........#',
    '#.........#',
  ],
  ARENA_SAND: [
    '#####X#####',
    '#.........#',
    '#.Z..M..Z.#',
    '#.........#',
    '#.OO...OO.#',
    '#.OO.Z.OO.#',
    '#.OO...OO.#',
    '#.........#',
    '#.........#',
    '#.........#',
  ],
  ARENA_EMBER: [
    '#####X#####',
    '#.........#',
    '#.Z..M..Z.#',
    '#.P.....P.#',
    '#.........#',
    '#OO~OOO~OO#',
    '#.........#',
    '#.........#',
    '#....Z....#',
    '#.........#',
  ],
};

// A stage's difficulty grows with its number (1-4) and the world (0-2).
function stage(w, s) {
  const tiers = 3 + (s >= 3 ? 1 : 0) + (s >= 4 ? 1 : 0);
  return genClimb({
    seed: 4100 + w * 97 + s * 13,
    tiers,
    rocks: 3 + s,
    keys: s >= 2 ? 1 + (w >= 1 && s >= 3 ? 1 : 0) : 0,
    spikes: s >= 2 ? Math.min(tiers - 2, s - 1 + w) : 0,
    sentinels: w + (s >= 3 ? 1 : 0),
    cracks: s >= 2 ? 1 + (s >= 3 ? 1 : 0) : 0,   // cracked walls appear from stage 2
    hammer: w === 0 && s === 3,                    // ...but the hammer is only found in the jungle's stage 3
    cps: 2 + (s >= 3 ? 1 : 0),
    gardens: 2 + (s >= 3 ? 1 : 0),
    traps: 0,   // no stones out of nowhere: boulders only fall when their support goes
    fires: s >= 2 ? Math.min(5, s + w) : 1,
    shrubs: 0.2 + w * 0.02,
  });
}
function bossStage(w, arena) {
  const body = genMaze({ seed: 9100 + w * 31, nh: 9 + w * 2, extraRooms: 2 + w, keys: 1, pits: 1 + w, spikes: 1 + w,
    sentinels: 1 + w, cracks: 1, cps: 1, grass: 0.26, exitOpen: true });
  return [...arena, ...body];
}

export const WORLDS = [
  {
    id: 'jungle', theme: 'jungle', name: 'Jungle Ruins', blurb: 'Roots have swallowed the old gate.',
    stages: [
      { name: 'Overgrown Gate', hint: 'Collect enough diamonds to unlock the exit. Push boulders into pits!', map: stage(0, 1) },
      { name: 'Vine Gallery', hint: 'Grass hides the way. Spikes rise on a rhythm. Some walls are cracked, but you have nothing to break them with... yet.', map: stage(0, 2) },
      { name: 'Root Maze', hint: 'Stone guards patrol the open rooms. A hammer lies hidden in a far dead end.', map: stage(0, 3) },
      { name: 'Sunken Courtyard', hint: 'Look for cracked walls: treasure hides behind them.', map: stage(0, 4) },
      { name: 'Moss Colossus', boss: 'Moss Colossus', hint: 'Step on the glowing orbs to shock the guardian. Watch for its slam!', map: bossStage(0, M.ARENA_JUNGLE) },
    ],
  },
  {
    id: 'sand', theme: 'sand', name: 'Sunken Sands', blurb: 'Buried halls of glyphs and golden dust.',
    stages: [
      { name: 'Whispering Dunes', hint: 'Sand hides what the sun never sees.', map: stage(1, 1) },
      { name: 'Scarab Passage', hint: 'Keys open doors. Find the key before the door.', map: stage(1, 2) },
      { name: 'Hall of Glyphs', hint: 'Guards patrol the crossings.', map: stage(1, 3) },
      { name: 'Buried Vault', hint: 'A long road. Checkpoints keep your progress.', map: stage(1, 4) },
      { name: 'Sand Pharaoh', boss: 'Sand Pharaoh', hint: 'Lure the pharaoh around the pits and shock it with the orbs.', map: bossStage(1, M.ARENA_SAND) },
    ],
  },
  {
    id: 'ember', theme: 'ember', name: 'Ember Vault', blurb: 'A forge deep underground still burns.',
    stages: [
      { name: 'Smoldering Gate', hint: 'The floor here is hot. Keep moving.', map: stage(2, 1) },
      { name: 'Cinder Halls', hint: 'Plan each crossing carefully.', map: stage(2, 2) },
      { name: 'Forge of Echoes', hint: 'Every mechanic, one after another.', map: stage(2, 3) },
      { name: 'Lava Labyrinth', hint: 'Almost there. Take your time.', map: stage(2, 4) },
      { name: 'Magma Titan', boss: 'Magma Titan', hint: 'Take the lower orb first, then cross the bridge.', map: bossStage(2, M.ARENA_EMBER) },
    ],
  },
];

// Flat list used by the engine and the validator.
export const LEVELS = [];
WORLDS.forEach((w, wi) => w.stages.forEach((s, si) => {
  const n = LEVELS.length;   // the hammer is found in the 3rd stage of the first world and kept from then on
  LEVELS.push({ ...s, world: wi, theme: w.theme, stageNo: si + 1, id: `${w.id}-${si + 1}`, hammerMode: n < 2 ? 'none' : n === 2 ? 'find' : 'owned', climb: !s.boss });
}));
