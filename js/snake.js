import * as THREE from '../vendor/three.module.js';

// A low-poly slithering snake made of spheres. Original design, no external assets.
const segGeo = new THREE.SphereGeometry(0.5, 10, 8);
const mats = {};
function mat(c) { return mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c, flatShading: true })); }

export function createSnake({ body = 0x3fae3a, belly = 0xd9d36a, scale = 1 } = {}) {
  const root = new THREE.Group();
  const holder = new THREE.Group();
  holder.scale.setScalar(scale);
  root.add(holder);
  const N = 9;
  const segs = [];
  for (let i = 0; i < N; i++) {
    const r = i === 0 ? 0.2 : 0.17 - i * 0.012;
    const m = new THREE.Mesh(segGeo, mat(i % 2 ? body : 0x2f8f2c));
    m.scale.setScalar(Math.max(0.07, r) * 2);
    holder.add(m); segs.push(m);
  }
  const head = segs[0];
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xffe14a });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(segGeo, eyeM); e.scale.setScalar(0.07);
    e.position.set(sx * 0.3, 0.3, 0.4); head.add(e);
  }
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.28), mat(0xe03030));
  tongue.position.set(0, -0.05, 0.75); head.add(tongue);
  let t = Math.random() * 6;
  return {
    root,
    // speed 0 = coiled and swaying, >0 = slithering forward (+z)
    animate(dt, speed) {
      t += dt * (speed > 0 ? 9 : 2.2);
      const amp = speed > 0 ? 0.16 : 0.07;
      segs.forEach((m, i) => {
        const along = speed > 0 ? -i * 0.2 : -Math.sin(i * 0.7) * 0.16 * i * 0.4;
        m.position.set(Math.sin(t - i * 0.9) * amp * (0.4 + i * 0.12) + (speed > 0 ? 0 : Math.cos(i * 0.7) * 0.12 * i * 0.4), 0.12, along);
      });
      head.rotation.y = Math.sin(t * 0.7) * 0.15;
      tongue.visible = Math.sin(t * 3) > 0;
    },
  };
}
