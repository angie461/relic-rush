import * as THREE from '../vendor/three.module.js';

// A chunky stone guardian built from boxes. Used for the big bosses (scale ~1.6)
// and, smaller, for the patrolling sentinels.
export function createGolem({ body = 0x66705a, glow = 0x9dff7a, scale = 1 } = {}) {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const stone = new THREE.MeshLambertMaterial({ color: body });
  const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color(body).multiplyScalar(0.6) });
  const glowMat = new THREE.MeshBasicMaterial({ color: glow });

  const box = (w, h, d, m, x, y, z) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    return o;
  };

  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.25, 0.6, 0); legR.position.set(0.25, 0.6, 0);
  legL.add(box(0.3, 0.6, 0.34, dark, 0, -0.3, 0));
  legR.add(box(0.3, 0.6, 0.34, dark, 0, -0.3, 0));
  model.add(legL, legR);

  const torso = box(0.95, 0.85, 0.6, stone, 0, 1.05, 0);
  model.add(torso);
  model.add(box(0.5, 0.5, 0.05, glowMat, 0, 1.08, 0.31)); // glowing core
  model.add(box(1.15, 0.22, 0.7, dark, 0, 1.52, 0));       // shoulders

  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.68, 1.45, 0); armR.position.set(0.68, 1.45, 0);
  armL.add(box(0.32, 0.9, 0.34, stone, 0, -0.45, 0));
  armR.add(box(0.32, 0.9, 0.34, stone, 0, -0.45, 0));
  armL.add(box(0.42, 0.34, 0.44, dark, 0, -0.98, 0));
  armR.add(box(0.42, 0.34, 0.44, dark, 0, -0.98, 0));
  model.add(armL, armR);

  const head = new THREE.Group();
  head.position.set(0, 1.85, 0);
  head.add(box(0.5, 0.42, 0.46, stone, 0, 0, 0));
  head.add(box(0.1, 0.07, 0.04, glowMat, -0.13, 0.03, 0.24));
  head.add(box(0.1, 0.07, 0.04, glowMat, 0.13, 0.03, 0.24));
  model.add(head);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);
  model.scale.setScalar(scale);
  shadow.scale.setScalar(scale);

  let t = 0, phase = 0;
  function animate(dt, speed, mode) {
    t += dt;
    phase += dt * (2 + speed * 3);
    const run = Math.min(1, speed / 1.5);
    legL.rotation.x = Math.sin(phase) * 0.6 * run;
    legR.rotation.x = -Math.sin(phase) * 0.6 * run;
    armL.rotation.x = -Math.sin(phase) * 0.4 * run;
    armR.rotation.x = Math.sin(phase) * 0.4 * run;
    model.position.y = Math.abs(Math.sin(phase)) * 0.05 * run * scale;
    head.rotation.z = Math.sin(t * 1.5) * 0.04;
    if (mode === 'slam') { armL.rotation.x = armR.rotation.x = -2.6; model.rotation.x = -0.15; }
    else if (mode === 'stun') { model.rotation.x = 0.25 + Math.sin(t * 20) * 0.03; armL.rotation.x = armR.rotation.x = 0.3; head.rotation.x = 0.4; }
    else { model.rotation.x = 0; head.rotation.x = 0; }
  }
  return { root, animate, shadow, model, glowMat };
}
