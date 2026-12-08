'use strict';
// 효과: 총알 궤적, 총구 불꽃, 명중 불꽃·먼지·피, 탄피. 미리 만든 묶음을 돌려 쓴다(매 프레임 새 객체를 만들지 않음)
(() => {
  const T = window.THREE, F = LZ.FX = {};
  const MAXT = 160, MAXP = 700, MAXS = 60;
  let tracers, tPos, tCol, tList = [], pts, pPos, pCol, pList = [], shells, sList = [], flashes = [], scale = 1;
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), one = new T.Vector3(1, 1, 1);
  F.init = (scene, fxScale) => {
    scale = fxScale;
    tPos = new Float32Array(MAXT * 6); tCol = new Float32Array(MAXT * 6);
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(tPos, 3)); tg.setAttribute('color', new T.BufferAttribute(tCol, 3));
    tracers = new T.LineSegments(tg, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .9, blending: T.AdditiveBlending, depthWrite: false })); tracers.frustumCulled = false; scene.add(tracers);
    pPos = new Float32Array(MAXP * 3); pCol = new Float32Array(MAXP * 3);
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pPos, 3)); pg.setAttribute('color', new T.BufferAttribute(pCol, 3));
    pts = new T.Points(pg, new T.PointsMaterial({ size: .16, vertexColors: true, transparent: true, depthWrite: false })); pts.frustumCulled = false; scene.add(pts);
    shells = new T.InstancedMesh(new T.CylinderGeometry(.012, .012, .05, 5), new T.MeshLambertMaterial({ color: 0xd9a441, emissive: 0x332200 }), MAXS); shells.count = 0; shells.frustumCulled = false; scene.add(shells);
    tList = []; pList = []; sList = []; flashes = [];
  };
  F.tracer = (x1, y1, z1, x2, y2, z2, hot) => { if (tList.length >= MAXT) tList.shift(); tList.push({ a: [x1, y1, z1], b: [x2, y2, z2], t: .07, hot }); };
  F.burst = (x, y, z, n, kind) => {
    n = Math.max(1, Math.round(n * scale));
    const col = kind === 'blood' ? [.75, .08, .06] : kind === 'dust' ? [.62, .55, .42] : [1, .85, .45];
    for (let i = 0; i < n; i++) { if (pList.length >= MAXP) pList.shift(); const sp = kind === 'dust' ? 1.5 : 4; pList.push({ x, y, z, vx: (Math.random() - .5) * sp * 2, vy: Math.random() * sp + (kind === 'dust' ? .5 : 1), vz: (Math.random() - .5) * sp * 2, t: kind === 'spark' ? .25 : .6, t0: kind === 'spark' ? .25 : .6, col, g: kind === 'dust' ? 2 : 9 }); }
  };
  F.shell = (x, y, z, ang) => { if (scale < 1 && Math.random() < .5) return; if (sList.length >= MAXS) sList.shift(); const s = ang + Math.PI / 2; sList.push({ x, y, z, vx: Math.cos(s) * 2.2 + (Math.random() - .5), vy: 2.5 + Math.random(), vz: Math.sin(s) * 2.2 + (Math.random() - .5), rx: 0, rz: 0, t: 1.5, ground: null }); };
  // 총구 불꽃: 사람 모델의 총구에 붙은 작은 십자 판
  F.flash = (P) => {
    const gun = P.gunObj; if (!gun) return;
    let fl = gun.userData.flash;
    if (!fl) {
      fl = new T.Group();
      const mat = new T.MeshBasicMaterial({ color: 0xffd36e, transparent: true, opacity: .95, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
      for (const r of [0, Math.PI / 2]) { const p = new T.Mesh(new T.PlaneGeometry(.22, .5), mat); p.rotation.set(Math.PI / 2, 0, r); p.position.z = .22; fl.add(p); }
      gun.userData.muzzle.add(fl); gun.userData.flash = fl;
    }
    fl.visible = true; fl.rotation.z = Math.random() * 3; fl.scale.setScalar(.8 + Math.random() * .5); flashes.push({ fl, t: .05 });
  };
  F.update = (dt, heightAt) => {
    let n = 0;
    for (let i = tList.length - 1; i >= 0; i--) { const t = tList[i]; t.t -= dt; if (t.t <= 0) { tList.splice(i, 1); continue; } }
    for (const t of tList) { const k = Math.min(1, t.t * 16); tPos.set(t.a, n * 6); tPos.set(t.b, n * 6 + 3); const c = t.hot ? [1 * k, .8 * k, .35 * k] : [1 * k, .9 * k, .6 * k]; tCol.set(c, n * 6); tCol.set(c, n * 6 + 3); n++; }
    tracers.geometry.setDrawRange(0, n * 2); tracers.geometry.attributes.position.needsUpdate = true; tracers.geometry.attributes.color.needsUpdate = true;
    n = 0;
    for (let i = pList.length - 1; i >= 0; i--) { const p = pList[i]; p.t -= dt; if (p.t <= 0) { pList.splice(i, 1); continue; } p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    for (const p of pList) { const k = p.t / p.t0; pPos[n * 3] = p.x; pPos[n * 3 + 1] = p.y; pPos[n * 3 + 2] = p.z; pCol[n * 3] = p.col[0] * k; pCol[n * 3 + 1] = p.col[1] * k; pCol[n * 3 + 2] = p.col[2] * k; n++; }
    pts.geometry.setDrawRange(0, n); pts.geometry.attributes.position.needsUpdate = true; pts.geometry.attributes.color.needsUpdate = true;
    let s = 0;
    for (let i = sList.length - 1; i >= 0; i--) { const c = sList[i]; c.t -= dt; if (c.t <= 0) { sList.splice(i, 1); continue; } }
    for (const c of sList) {
      if (c.ground === null) { c.vy -= 12 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += dt * 18; c.rz += dt * 11; const g = heightAt(c.x, c.z) + .02; if (c.y < g) { if (c.vy < -1.5) { c.vy *= -.35; c.vx *= .5; c.vz *= .5; c.y = g; } else { c.y = g; c.ground = g; } } }
      m4.compose(v.set(c.x, c.y, c.z), q.setFromEuler(e.set(c.rx, 0, c.ground === null ? c.rz : Math.PI / 2)), one); shells.setMatrixAt(s++, m4);
    }
    shells.count = s; shells.instanceMatrix.needsUpdate = true;
    for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].t -= dt; if (flashes[i].t <= 0) { flashes[i].fl.visible = false; flashes.splice(i, 1); } }
  };
})();
