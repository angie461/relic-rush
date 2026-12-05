import * as THREE from '../vendor/three.module.js';

// A low-poly adventurer built from primitives (original design, no external assets).
export function createExplorer() {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const skin = mat(0xe3ac80), top = mat(0x1e9a93), shorts = mat(0x6a4a2c),
        boot = mat(0x35271b), hair = mat(0x2b1b13), pack = mat(0x80603a),
        band = mat(0xc8352e), glove = mat(0x3d2c1d), eye = mat(0x1a1210);

  const box = (w, h, d, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    return o;
  };

  function leg(x) {
    const p = new THREE.Group();
    p.position.set(x, 0.5, 0);
    p.add(box(0.15, 0.3, 0.16, skin, 0, -0.15));
    p.add(box(0.17, 0.2, 0.22, boot, 0, -0.4, 0.02));
    return p;
  }
  function arm(x) {
    const p = new THREE.Group();
    p.position.set(x, 0.93, 0);
    p.add(box(0.1, 0.34, 0.11, skin, 0, -0.17));
    p.add(box(0.12, 0.1, 0.13, glove, 0, -0.37));
    return p;
  }

  const legL = leg(-0.1), legR = leg(0.1);
  const armL = arm(-0.24), armR = arm(0.24);
  model.add(legL, legR, armL, armR);
  model.add(box(0.34, 0.18, 0.21, shorts, 0, 0.52));
  const torso = box(0.34, 0.36, 0.2, top, 0, 0.77);
  model.add(torso);
  model.add(box(0.24, 0.3, 0.1, pack, 0, 0.78, -0.15));

  const head = new THREE.Group();
  head.position.set(0, 1.03, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), skin);
  head.add(skull);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.162, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair);
  hairCap.position.set(0, 0.01, -0.012);
  head.add(hairCap);
  head.add(box(0.31, 0.04, 0.31, band, 0, 0.07, 0));
  head.add(box(0.03, 0.04, 0.02, eye, -0.055, 0.0, 0.14));
  head.add(box(0.03, 0.04, 0.02, eye, 0.055, 0.0, 0.14));
  model.add(head);

  const tail = new THREE.Group();
  tail.position.set(0, 1.05, -0.15);
  const tailMesh = box(0.07, 0.3, 0.07, hair, 0, -0.14, -0.02);
  tail.add(tailMesh);
  model.add(tail);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  root.add(shadow);

  let t = 0;
  // speed: cells/second, mode: 'idle' | 'push' | 'climb' | 'cheer' | 'hurt'
  function animate(dt, speed, mode) {
    t += dt;
    const run = Math.min(1, speed / 3);
    root.userData.phase = (root.userData.phase || 0) + dt * (4 + speed * 3.2);
    const ph = root.userData.phase;
    const swing = Math.sin(ph) * 0.95 * run;
    legL.rotation.x = swing;
    legR.rotation.x = -swing;
    if (mode !== 'climb') { armL.rotation.z = armR.rotation.z = legL.rotation.z = legR.rotation.z = 0; }
    const breath = Math.sin(t * 2) * 0.02;
    model.position.y = Math.abs(Math.sin(ph)) * 0.06 * run + breath * (1 - run);
    torso.rotation.x = 0.12 * run;
    head.rotation.x = -0.05 * run;
    if (mode === 'push') {
      armL.rotation.x = armR.rotation.x = -1.35;
      torso.rotation.x = 0.35;
    } else if (mode === 'climb') {
      // hand over hand: arms reach up alternately, legs scramble, body hugs the wall
      const c1 = Math.sin(ph * 0.8);
      const sway = Math.sin(t * 1.6) * 0.06 * (1 - run);      // gentle sway while hanging still
      armL.rotation.x = -2.6 + c1 * 0.5 * run + sway; armR.rotation.x = -2.6 - c1 * 0.5 * run - sway;
      armL.rotation.z = 0.35 + c1 * 0.25 * run; armR.rotation.z = -0.35 + c1 * 0.25 * run;   // reach out to the sides
      legL.rotation.x = 0.5 * Math.max(0, c1) * run; legR.rotation.x = 0.5 * Math.max(0, -c1) * run;   // knees lift
      legL.rotation.z = 0.18 - c1 * 0.3 * run; legR.rotation.z = -0.18 - c1 * 0.3 * run;
      torso.rotation.x = 0;
      model.position.y = 0;
    } else if (mode === 'cheer') {
      armL.rotation.x = armR.rotation.x = Math.PI + Math.sin(t * 14) * 0.25;
      model.position.y = Math.abs(Math.sin(t * 7)) * 0.18;
    } else {
      armL.rotation.x = -swing * 0.9;
      armR.rotation.x = swing * 0.9;
    }
    tail.rotation.x = 0.35 * run + Math.sin(ph * 0.5) * 0.2 * run + Math.sin(t * 2) * 0.03;
    tail.rotation.z = Math.sin(ph) * 0.25 * run;
  }

  const setClimb = (on) => { shadow.visible = !on; };
  return { root, animate, setClimb };
}
