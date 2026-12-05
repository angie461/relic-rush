import * as THREE from '../vendor/three.module.js';
import { stoneTexture, crackWallTexture, vineWallTexture } from './textures.js';

// Each world has its own look: stone colours, fog, light and particles.
export const THEMES = {
  jungle: {
    name: 'Jungle Ruins',
    fog: 0x2f6a22, fogNear: 4, fogFar: 20,
    hemiSky: 0xa6c99a, hemiGround: 0x3e4a2a, hemiI: 2.0,
    lantern: 0xffd08a, torch: 0xffa040, torchHalo: 0xff9a3c,
    wall: { base: '#b89a52', seed: 3, moss: false },
    floor: { base: '#3f8a2e', seed: 9, mortar: '#2a5c1e', vine: true },   // a vine-covered wall to climb
    climb: true,
    crumble: '#8a7a50',
    rockTint: 0xb89a52,
    motes: 0xc8ffb0, moteRise: 0.07, moteSize: 0.07,
    accent: '#7fd36b', golem: { body: 0x5f7a4d, glow: 0x9dff7a },
  },
  sand: {
    name: 'Sunken Sands',
    fog: 0x7a5c30, fogNear: 4, fogFar: 20,
    hemiSky: 0xffe3b4, hemiGround: 0x7a5a34, hemiI: 2.1,
    lantern: 0xffe0a0, torch: 0xffb255, torchHalo: 0xffa840,
    wall: { base: '#e2c27c', seed: 14 },
    floor: { base: '#b98d4c', seed: 19, mortar: '#7a5a2c' },
    crumble: '#c0a070',
    rockTint: 0xe2c27c,
    motes: 0xffe2a0, moteRise: 0.02, moteSize: 0.06,
    accent: '#f0c060', golem: { body: 0xc8a560, glow: 0xffd24a },
  },
  ember: {
    name: 'Ember Vault',
    fog: 0x5e2a16, fogNear: 4, fogFar: 18,
    hemiSky: 0xff9d78, hemiGround: 0x4b1c12, hemiI: 2.3,
    lantern: 0xffb070, torch: 0xff5a22, torchHalo: 0xff4a18,
    wall: { base: '#8d6552', seed: 31, veins: '#ff6a20' },
    floor: { base: '#5b4038', seed: 37, veins: '#ff5a18' },
    crumble: '#6a4a3a',
    rockTint: 0x8d6552,
    motes: 0xff8a40, moteRise: 0.35, moteSize: 0.08,
    accent: '#ff7a3a', golem: { body: 0x5a3a36, glow: 0xff6a20 },
  },
};

const cache = {};
export function themeMaterials(key) {
  if (cache[key]) return cache[key];
  const T = THEMES[key];
  const lit = T.wall.veins;
  const wallTex = stoneTexture({ mode: 'brick', ...T.wall });
  const floorTex = T.floor.vine ? vineWallTexture(T.floor.seed) : stoneTexture({ mode: 'flag', ...T.floor });
  for (const t of [wallTex]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  const crackTex = crackWallTexture(); crackTex.wrapS = crackTex.wrapT = THREE.RepeatWrapping;
  const m = {
    wall: new THREE.MeshLambertMaterial({ map: wallTex, ...(lit ? { emissive: 0x3a1206, emissiveMap: wallTex } : {}) }),
    floor: new THREE.MeshLambertMaterial({ map: floorTex, ...(lit ? { emissive: 0x2a0d05, emissiveMap: floorTex } : {}) }),
    crumble: new THREE.MeshLambertMaterial({
      map: stoneTexture({ base: T.crumble, seed: 21, mode: 'flag', mortar: '#2a1a0c' }), color: 0xf0c8a0 }),
    crack: new THREE.MeshLambertMaterial({ map: crackTex }),
  };
  cache[key] = m;
  return m;
}
