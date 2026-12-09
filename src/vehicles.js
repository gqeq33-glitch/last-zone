'use strict';
// 탈것: 섬 길가에 놓인 사륜 버기(코드로 직접 만든 저폴리곤 모양). 타기·내리기(F), 운전, 벽 충돌, 치이기, 총알 피해, 폭발
// 운전은 '가고 싶은 방향'을 누르면 차가 그쪽으로 돌며 달린다(휴대폰 한 손 조작). 반대 방향을 누르면 멈췄다가 후진
(() => {
  const T = window.THREE, C = LZ.CFG, U = LZ.U, W = LZ.W, K = LZ.K, M = LZ.M;
  const V = LZ.V = { list: [] }, VC = C.VEHICLES;
  const G = () => LZ.game;

  /* ---------- 모양 ---------- */
  const box = (w, h, d, m) => new T.Mesh(new T.BoxGeometry(w, h, d), m);
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const collapse = (g, m) => M.collapse(g, m);
  V.model = color => {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const paint = M.mat(color, { rough: .55, metal: .15 }), dark = M.mat(0x2b2e30), metal = M.mat(0x8d9399, { rough: .35, metal: .6 }), seat = M.mat(0x5a4636), tire = M.mat(0x1d1f21, { rough: 1 }), hub = M.mat(0xb8bcc0, { rough: .4, metal: .5 });
    const light = M.mat(0xfff4c8, { emissive: 0x77663a }), tail = M.mat(0xc4352b, { emissive: 0x401010 });
    body.add(at(box(1.62, .32, 3.3, dark), 0, .62, 0));                 // 바닥 틀
    body.add(at(box(1.7, .34, 1.05, paint), 0, .88, 1.15));             // 앞 덮개
    const hood = box(1.5, .18, .7, paint); hood.rotation.x = -.22; body.add(at(hood, 0, 1.06, 1.05));
    body.add(at(box(1.72, .4, .95, paint), 0, .92, -1.2));              // 뒤 짐칸
    body.add(at(box(1.2, .12, .8, dark), 0, 1.13, -1.2));
    for (const x of [-.86, .86]) { body.add(at(box(.08, .32, 1.3, paint), x, .92, .02)); }   // 옆 막이
    body.add(at(box(1.85, .18, .2, metal), 0, .62, 1.72));              // 앞 범퍼
    body.add(at(box(1.85, .18, .16, metal), 0, .64, -1.7));
    for (const x of [-.55, .55]) { body.add(at(box(.26, .14, .06, light), x, .9, 1.69)); body.add(at(box(.24, .1, .05, tail), x, .95, -1.69)); }
    for (const x of [-.36, .36]) { body.add(at(box(.6, .14, .62, seat), x, .9, -.1)); const back = box(.6, .62, .12, seat); back.rotation.x = -.18; body.add(at(back, x, 1.22, -.42)); }
    const wheelBar = box(.06, .06, .5, metal); body.add(at(wheelBar, -.36, 1.12, .45)); const sw = new T.Mesh(new T.TorusGeometry(.17, .025, 5, 12), dark); body.add(at(sw, -.36, 1.28, .62)); sw.rotation.x = -.9;
    // 둥근 보호대(롤 케이지)
    const cage = M.mat(0x3d4246, { rough: .4, metal: .5 });
    for (const x of [-.78, .78]) for (const z of [.55, -.62]) { const p = new T.Mesh(new T.CylinderGeometry(.045, .045, 1.05, 6), cage); body.add(at(p, x, 1.55, z)); }
    for (const z of [.55, -.62]) { const p = new T.Mesh(new T.CylinderGeometry(.045, .045, 1.56, 6), cage); p.rotation.z = Math.PI / 2; body.add(at(p, 0, 2.07, z)); }
    for (const x of [-.78, .78]) { const p = new T.Mesh(new T.CylinderGeometry(.045, .045, 1.17, 6), cage); p.rotation.x = Math.PI / 2; body.add(at(p, x, 2.07, -.035)); }
    body.add(at(box(.5, .4, .3, M.mat(0x6c7a52)), 0, 1.25, -1.45));    // 예비 연료통
    // 바퀴: 앞바퀴는 조향 축에 달아 돈다
    const wheels = [], steer = [];
    for (const [x, z, front] of [[-.95, 1.15, 1], [.95, 1.15, 1], [-.95, -1.12, 0], [.95, -1.12, 0]]) {
      const pivot = new T.Group(); at(pivot, x, .44, z); g.add(pivot);
      const w = new T.Group(); pivot.add(w);
      const tr = new T.Mesh(new T.CylinderGeometry(.44, .44, .34, 12), tire); tr.rotation.z = Math.PI / 2; w.add(tr);
      const hb = new T.Mesh(new T.CylinderGeometry(.2, .2, .36, 8), hub); hb.rotation.z = Math.PI / 2; w.add(hb);
      for (let k = 0; k < 3; k++) { const tread = box(.36, .07, .16, dark); tread.rotation.x = k * Math.PI / 3; w.add(tread); }
      wheels.push(w); if (front) steer.push(pivot);
    }
    // 조각들을 합친다: 몸체 1덩어리 + 바퀴 4개
    const vm = M.mat(0xffffff, { vc: true, rough: .6, metal: .15 });
    const bodyMesh = collapse(body, vm); g.remove(body); const b2 = new T.Group(); b2.add(bodyMesh); g.add(b2);
    const wheels2 = wheels.map(w => { const p = w.parent, m = collapse(w, vm); p.remove(w); const ng = new T.Group(); ng.add(m); p.add(ng); return ng; });
    g.traverse(o => { if (o.isMesh) { o.castShadow = !!M.shadowOn; o.receiveShadow = !!M.shadowOn; } });
    g.userData = { body: b2, wheels: wheels2, steer, mat: vm };
    return g;
  };

  /* ---------- 배치 ---------- */
  const free = (x, z, r) => { const c = { x, z, r }; W.pushOut(c); return !c.hitWall && Math.abs(c.x - x) < .01 && Math.abs(c.z - z) < .01; };
  V.spawn = scene => {
    for (const v of V.list) if (v.mesh && v.mesh.parent) v.mesh.parent.remove(v.mesh);
    V.list = [];
    let tries = 0;
    while (V.list.length < VC.count && tries++ < 4000) {
      let x, z, ang;
      if (W.roads.length && U.R() < .8) {
        const r = W.roads[U.ri(0, W.roads.length - 1)], t = U.rr(.12, .88), dx = r.x2 - r.x1, dz = r.z2 - r.z1, l = Math.hypot(dx, dz) || 1, side = U.R() < .5 ? -1 : 1, off = U.rr(3.4, 4.6);
        x = r.x1 + dx * t - dz / l * off * side; z = r.z1 + dz * t + dx / l * off * side; ang = Math.atan2(dz, dx) + (U.R() < .5 ? 0 : Math.PI) + U.rr(-.25, .25);
      } else { x = U.rr(0, C.WORLD); z = U.rr(0, C.WORLD); ang = U.rr(0, U.TAU); }
      if (!W.onIsland(x, z, 14) || !free(x, z, VC.radius + .6) || V.list.some(o => U.d2(o.x, o.z, x, z) < 22 * 22)) continue;
      const color = VC.colors[V.list.length % VC.colors.length];
      const v = { id: V.list.length, x, z, y: W.height(x, z), ang, speed: 0, steer: 0, throttle: 0, hp: VC.hp, driver: null, dead: false, color, mesh: V.model(color), spin: 0, smokeT: 0, pitch: 0, roll: 0, stillT: 0 };
      scene.add(v.mesh); V.list.push(v);
    }
  };

  /* ---------- 타기·내리기 ---------- */
  V.near = (f, d = VC.enter) => { let best = null, bd = d * d; for (const v of V.list) { if (v.dead || v.driver) continue; const q = U.d2(f.x, f.z, v.x, v.z); if (q < bd) { bd = q; best = v; } } return best; };
  V.enter = (f, v) => {
    if (!v || v.dead || v.driver || f.car || !f.alive) return false;
    v.driver = f; f.car = v; f.use = null; f.reload = 0; f.vx = f.vz = 0; f.x = v.x; f.z = v.z; f.target = f.bot ? f.target : null;
    if (!f.bot) { LZ.A.play('door'); LZ.H.toast(LZ.I.isTouch ? '운전: 왼쪽을 끌어 가고 싶은 방향으로 · 내리기 버튼' : '운전: WASD로 가고 싶은 방향 · F 내리기'); }
    return true;
  };
  V.exit = f => {
    const v = f.car; if (!v) return;
    v.driver = null; f.car = null; v.throttle = 0; v.steer = 0;
    // 운전석 쪽(왼쪽) → 오른쪽 → 뒤 → 앞 순서로 내릴 자리를 찾는다
    const s = Math.sin(v.ang), c = Math.cos(v.ang), D = VC.radius + f.r + .35;
    const spots = [[s * D, -c * D], [-s * D, c * D], [-c * (D + .6), -s * (D + .6)], [c * (D + .6), s * (D + .6)]];
    let placed = false;
    for (const [ox, oz] of spots) { const x = v.x + ox, z = v.z + oz; if (free(x, z, f.r + .05)) { f.x = x; f.z = z; placed = true; break; } }
    if (!placed) { f.x = v.x + spots[0][0]; f.z = v.z + spots[0][1]; W.pushOut(f); }
    f.y = W.height(f.x, f.z); f.cool = Math.max(f.cool, .3);
    if (Math.abs(v.speed) > 9) K.hurt(f, (Math.abs(v.speed) - 9) * 3, null, 'fall');
    if (!f.bot) LZ.A.play('door');
  };
  V.release = f => { if (f.car) { f.car.driver = null; f.car = null; } };

  /* ---------- 운전 입력: 가고 싶은 방향 (mx, mz) ---------- */
  V.drive = (f, mx, mz) => {
    const v = f.car; if (!v) return;
    const want = Math.min(1, Math.hypot(mx, mz));
    if (want < .15) { v.throttle = 0; v.steer = 0; return; }
    const ta = Math.atan2(mz, mx), da = U.angDiff(v.ang, ta);
    if (Math.abs(da) > 2.25 && v.speed < 3) {             // 뒤쪽을 누르면 후진하며 앞머리를 그쪽으로 돌린다(세 번 꺾어 돌기)
      v.throttle = -want * .8; v.steer = -U.clamp(da * 1.6, -1, 1);
    } else { v.throttle = want * (Math.abs(da) > 1.3 ? .45 : 1); v.steer = U.clamp(da * 1.6, -1, 1); }
  };

  /* ---------- 피해·폭발 ---------- */
  V.damage = (v, d, by) => {
    if (v.dead) return; v.hp -= d;
    if (v.hp <= 0) V.explode(v, by);
  };
  V.explode = (v, by) => {
    v.dead = true; v.hp = 0; v.speed *= .3;
    const drv = v.driver; if (drv) { V.release(drv); }
    LZ.FX.burst(v.x, v.y + 1, v.z, 34, 'spark'); LZ.FX.burst(v.x, v.y + .8, v.z, 30, 'dust');
    G().sound('boom', { x: v.x, z: v.z });
    const g = G(); for (const f of g.fighters) { if (!f.alive || f.state !== 'ground') continue; const d = Math.sqrt(U.d2(f.x, f.z, v.x, v.z)); if (d < VC.blast) K.hurt(f, (f === drv ? 1.15 : 1) * VC.blastDmg * (1 - d / VC.blast * .6), by && by !== f ? by : null, 'car'); }
    if (Math.sqrt(U.d2(g.me.x, g.me.z, v.x, v.z)) < 30) g.shake = Math.max(g.shake, .9);
    v.mesh.traverse(o => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(.28); if (o.material.emissive) o.material.emissive.setHex(0); } });
  };
  // 총알이 차에 맞는지: 차 몸체를 원으로 본다. 운전자는 창이 열려 있어 40% 확률로 대신 맞는다
  V.bulletHit = (b, dx, dz) => {
    let best = null, bt = 2;
    for (const v of V.list) { if (b.owner.car === v || Math.abs(v.x - b.x) > 8 || Math.abs(v.z - b.z) > 8) continue; const t = U.segCircle(b.x, b.z, dx, dz, v.x, v.z, VC.radius - .15); if (t < bt) { bt = t; best = v; } }
    return best ? { t: bt, v: best } : null;
  };
  V.onBullet = (v, b, dmg) => {
    if (v.driver && v.driver.alive && U.R() < .4) { K.hurt(v.driver, dmg * .85, b.owner, 'gun'); return; }
    V.damage(v, dmg * .55, b.owner); LZ.FX.burst(b.x, b.y, b.z, 5, 'spark'); if (b.owner.isMe) LZ.A.play('clank', .4);
  };

  /* ---------- 걷는 사람이 차를 통과하지 않게 ---------- */
  V.pushFighter = f => {
    for (const v of V.list) { if (v.driver === f) continue; const rr = VC.radius + f.r, d = U.d2(f.x, f.z, v.x, v.z); if (d < rr * rr && d > 1e-8) { const s = Math.sqrt(d), p = (rr - s) / s; f.x += (f.x - v.x) * p; f.z += (f.z - v.z) * p; f.hitWall = true; } }
  };

  /* ---------- 갱신 ---------- */
  const tmp = { x: 0, z: 0, r: 0 };
  V.update = dt => {
    const g = G();
    for (const v of V.list) {
      const drv = v.driver;
      if (drv && (!drv.alive || drv.car !== v)) { v.driver = null; }
      const thr = v.driver && !v.dead ? v.throttle : 0, st = v.driver && !v.dead ? v.steer : 0;
      // 속도: 가속·브레이크·저항
      if (thr > 0) v.speed += (v.speed < 0 ? VC.brake : VC.accel * (1 - Math.max(0, v.speed) / VC.maxSpeed * .55)) * thr * dt;
      else if (thr < 0) v.speed += (v.speed > 0 ? VC.brake : VC.accel * .6) * thr * dt;
      else v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), VC.roll * dt);
      v.speed -= v.speed * VC.drag * dt;
      const water = !W.onIsland(v.x, v.z, -4), off = W.onIsland(v.x, v.z, 12) ? 1 : .8;
      const top = (water ? VC.waterSpeed : VC.maxSpeed * off) * (v.hp < VC.hp * .3 ? .75 : 1);
      v.speed = U.clamp(v.speed, -VC.reverse, top);
      // 방향: 빠를수록 잘 돈다(정지 상태에서는 돌지 않음)
      v.ang += st * VC.turn * Math.min(1, Math.abs(v.speed) / 5) * Math.sign(v.speed) * dt;
      v.steerVis = U.lerp(v.steerVis || 0, st, Math.min(1, dt * 8));
      if (Math.abs(v.speed) > .01) {
        tmp.x = v.x + Math.cos(v.ang) * v.speed * dt; tmp.z = v.z + Math.sin(v.ang) * v.speed * dt; tmp.r = VC.radius; W.pushOut(tmp);
        // 다른 차와 부딪힘
        for (const o of V.list) { if (o === v) continue; const rr = VC.radius * 2, d = U.d2(tmp.x, tmp.z, o.x, o.z); if (d < rr * rr && d > 1e-8) { const s = Math.sqrt(d), p = (rr - s) / s; tmp.x += (tmp.x - o.x) * p * .5; tmp.z += (tmp.z - o.z) * p * .5; tmp.hitWall = true; o.speed *= .6; } }
        if (tmp.hitWall) {
          const hit = Math.abs(v.speed);
          if (hit > VC.crashMin) {
            V.damage(v, (hit - VC.crashMin) * VC.crashDmg, null);
            if (v.driver) K.hurt(v.driver, (hit - VC.crashMin) * VC.crashHurt, null, 'fall');
            LZ.FX.burst(tmp.x + Math.cos(v.ang) * 1.6, v.y + .8, tmp.z + Math.sin(v.ang) * 1.6, 10, 'dust');
            g.sound('crash', { x: v.x, z: v.z }); if (v.driver === g.me) g.shake = Math.max(g.shake, Math.min(1, hit / 14));
            v.speed = -v.speed * .25;
          } else v.speed *= .45;
        }
        v.x = tmp.x; v.z = tmp.z;
      }
      // 치이기: 달리는 차 앞의 사람
      if (Math.abs(v.speed) > VC.runMin) {
        for (const f of g.fighters) {
          if (!f.alive || f.state !== 'ground' || f.car || f === v.driver || (f.carHitT || 0) > g.t) continue;
          const rr = VC.radius + f.r, d = U.d2(f.x, f.z, v.x, v.z);
          if (d < rr * rr) {
            f.carHitT = g.t + .7; const a = Math.atan2(f.z - v.z, f.x - v.x);
            f.x = v.x + Math.cos(a) * (rr + .2); f.z = v.z + Math.sin(a) * (rr + .2); W.pushOut(f);
            K.hurt(f, Math.abs(v.speed) * VC.runDmg, v.driver, 'car'); v.speed *= .8;
            g.sound('crash', { x: v.x, z: v.z });
          }
        }
      }
      // 땅 높이·기울기
      const ca = Math.cos(v.ang), sa = Math.sin(v.ang);
      const hf = W.height(v.x + ca * 1.3, v.z + sa * 1.3), hb = W.height(v.x - ca * 1.3, v.z - sa * 1.3), hl = W.height(v.x - sa * .9, v.z + ca * .9), hr = W.height(v.x + sa * .9, v.z - ca * .9);
      const y = Math.max((hf + hb) / 2, (hl + hr) / 2, -.5);
      v.y = U.lerp(v.y, water ? -.35 : y, Math.min(1, dt * 10));
      v.pitch = U.lerp(v.pitch, Math.atan2(hf - hb, 2.6), Math.min(1, dt * 8)); v.roll = U.lerp(v.roll, Math.atan2(hl - hr, 1.8), Math.min(1, dt * 8));
      v.spin += v.speed * dt / .44;
      if (v.driver) { const d2 = v.driver; d2.x = v.x; d2.z = v.z; d2.y = v.y; d2.ang = v.ang; d2.vx = ca * v.speed; d2.vz = sa * v.speed; }
      // 연기: 많이 부서지면
      if (!v.dead && v.hp < VC.hp * .35) { v.smokeT -= dt; if (v.smokeT <= 0) { v.smokeT = .25; LZ.FX.burst(v.x + ca * 1.2, v.y + 1.2, v.z + sa * 1.2, 2, 'dust'); } }
      else if (v.dead) { v.smokeT -= dt; if (v.smokeT <= 0) { v.smokeT = .6; LZ.FX.burst(v.x, v.y + 1.4, v.z, 2, 'dust'); } }
    }
    // 내 차 엔진 소리
    const mc = g.me.car; LZ.A.engine(mc && !mc.dead ? Math.min(1, Math.abs(mc.speed) / VC.maxSpeed) : -1, mc ? Math.abs(mc.throttle) : 0);
  };
  V.sync = () => {
    for (const v of V.list) {
      const m = v.mesh; m.position.set(v.x, v.y, v.z); m.rotation.set(0, 0, 0); m.rotation.y = Math.PI / 2 - v.ang;
      const b = m.userData.body; b.rotation.x = -v.pitch; b.rotation.z = v.roll;
      for (const w of m.userData.wheels) w.rotation.x = v.spin;
      for (const p of m.userData.steer) p.rotation.y = -(v.steerVis || 0) * .45;
    }
  };
  V.clearSound = () => LZ.A.engine(-1, 0);
})();
