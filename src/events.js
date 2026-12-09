'use strict';
// 판 중간 사건: ① 보급 상자 투하(비행기가 지나가며 낙하산 상자를 떨어뜨리고, 붉은 연기로 위치를 알린다)
//              ② 폭격 구역(경고 후 몇 초 동안 원 안 무작위 지점에 폭발. 건물 안은 안전)
(() => {
  const T = window.THREE, C = LZ.CFG, U = LZ.U, W = LZ.W, K = LZ.K, M = LZ.M;
  const E = LZ.E = {};
  const G = () => LZ.game;
  let scene = null;

  /* ---------- 모양 ---------- */
  function crateMesh() {
    const g = new T.Group(), body = M.mat(0xb8352b, { rough: .6 }), band = M.mat(0xf1ece0), metal = M.mat(0x3b3f42, { metal: .4, rough: .5 });
    const b = new T.Mesh(new T.BoxGeometry(1.4, 1.1, 1.4), body); b.position.y = .55; g.add(b);
    for (const z of [-.45, .45]) { const s = new T.Mesh(new T.BoxGeometry(1.44, 1.14, .16), band); s.position.set(0, .55, z); g.add(s); }
    const lid = new T.Mesh(new T.BoxGeometry(1.46, .12, 1.46), metal); lid.position.y = 1.12; g.add(lid);
    g.traverse(o => { if (o.isMesh) { o.castShadow = !!M.shadowOn; o.receiveShadow = !!M.shadowOn; } });
    return g;
  }
  // 붉은 연기 기둥: 투명한 다면체 몇 개가 위로 올라가며 커지고 옅어진다
  function smokeMesh() {
    const g = new T.Group(), geo = new T.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 9; i++) { const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: 0xd8453a, emissive: 0x5a1410, transparent: true, opacity: .5, depthWrite: false, flatShading: true })); m.userData.k = i / 9; g.add(m); }
    return g;
  }
  function ringMesh(color) {
    const m = new T.Mesh(new T.CircleGeometry(1, 48), new T.MeshBasicMaterial({ color, transparent: true, opacity: .22, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; const edge = new T.Mesh(new T.RingGeometry(.97, 1, 64), new T.MeshBasicMaterial({ color, transparent: true, opacity: .7, depthWrite: false, side: T.DoubleSide })); m.add(edge); edge.position.z = .01;
    return m;
  }

  /* ---------- 시작 ---------- */
  E.init = sc => {
    scene = sc;
    const D = C.AIRDROP, R = C.REDZONE;
    const g = G(); g.drops = []; g.reds = [];
    g.dropPlan = D.times.map(t => t + U.rr(-8, 8));
    g.redNext = R.first + U.rr(-10, 10);
  };
  // 안전지대 안, 섬 위, 건물·벽에 걸리지 않는 곳
  function spot(cx, cz, r, pad = 2) {
    for (let i = 0; i < 60; i++) {
      const a = U.rr(0, U.TAU), d = Math.sqrt(U.R()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!W.onIsland(x, z, 14) || W.inBuilding(x, z)) continue;
      const c = { x, z, r: pad }; W.pushOut(c); if (!c.hitWall) return { x, z };
    }
    return null;
  }

  /* ---------- ① 보급 상자 ---------- */
  E.dropAt = (x, z) => {
    const g = G(), D = C.AIRDROP, a = U.rr(0, U.TAU), L = 220;
    const plane = M.plane(); plane.scale.setScalar(.8); scene.add(plane);
    const d = { x, z, y: D.alt, state: 'plane', px: x - Math.cos(a) * L, pz: z - Math.sin(a) * L, ex: x + Math.cos(a) * L, ez: z + Math.sin(a) * L, t: 0, plane, crate: null, chute: null, smoke: null, item: null, opened: false };
    plane.rotation.y = Math.atan2(d.ex - d.px, d.ez - d.pz);
    g.drops.push(d);
    LZ.H.toast('보급 상자 수송기 접근! 지도의 붉은 표시를 보세요'); LZ.A.play('zone');
    return d;
  };
  function updateDrops(dt) {
    const g = G(), D = C.AIRDROP;
    if (g.dropPlan.length && g.t >= g.dropPlan[0] && g.fighters.every(f => f.state !== 'plane')) {
      g.dropPlan.shift(); const z = g.zone, p = spot(z.nx || z.cx, z.nz || z.cz, Math.max(10, (z.nr || z.r) * .8)) || spot(z.cx, z.cz, z.r * .7);
      if (p) E.dropAt(p.x, p.z);
    }
    for (const d of g.drops) {
      if (d.state === 'plane' || d.planeGone === false) {
        d.t += dt; const k = d.t * D.planeSpeed / 440, px = U.lerp(d.px, d.ex, k), pz = U.lerp(d.pz, d.ez, k);
        d.plane.position.set(px, D.alt + 14, pz);
        if (d.state === 'plane' && k >= .5) { d.state = 'fall'; d.planeGone = false; d.crate = crateMesh(); d.chute = M.chute(); d.chute.scale.setScalar(1.3); scene.add(d.crate); scene.add(d.chute); }
        if (k >= 1) { scene.remove(d.plane); d.planeGone = true; }
      }
      if (d.state === 'fall') {
        d.y -= D.fall * dt; const gy = W.height(d.x, d.z);
        d.crate.position.set(d.x, Math.max(gy, d.y), d.z); d.crate.rotation.y += dt * .4; d.chute.position.set(d.x, Math.max(gy, d.y) - .6, d.z);
        if (d.y <= gy) {
          d.state = 'land'; scene.remove(d.chute); d.crate.position.y = gy; d.smoke = smokeMesh(); d.smoke.position.set(d.x, gy, d.z); scene.add(d.smoke);
          d.item = K.addItem(d.x, d.z, { t: 'box', drop: true, owner: '보급', c: { guns: [{ type: D.gun, mag: C.GUNS[D.gun].mag }], ammo: { heavy: 40, light: 0, shell: 0 }, meds: { kit: 1, drink: 2, band: 0 }, armor: 3, armorHp: C.ARMOR[3].hp } });
          LZ.FX.burst(d.x, gy + .3, d.z, 16, 'dust'); G().sound('land', { x: d.x, z: d.z });
        }
      }
      if (d.state === 'land') {
        if (d.item && !g.items.includes(d.item)) { d.opened = true; d.item = null; }
        d.smokeT = (d.smokeT || 0) + dt;
        if (d.smoke) { d.smoke.visible = d.smokeT < D.smokeTime; for (const m of d.smoke.children) { const k = (m.userData.k + d.smokeT * .12) % 1; m.position.set(Math.sin(k * 9 + m.userData.k * 20) * (.4 + k * 1.5), 1 + k * 16, Math.cos(k * 7) * (.4 + k * 1.2)); m.scale.setScalar(.6 + k * 2.6); m.material.opacity = .55 * (1 - k); } }
        if (d.opened && !d.crateDim) { d.crateDim = true; d.crate.traverse(o => { if (o.isMesh && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(.5); } }); d.crate.scale.y = .6; }   // 빈 상자는 어둡고 낮게
      }
    }
  }

  /* ---------- ② 폭격 구역 ---------- */
  E.redAt = (x, z, r = C.REDZONE.radius) => {
    const g = G(), R = C.REDZONE, ring = ringMesh(0xff3b2f); ring.scale.set(r, r, 1); ring.position.set(x, W.height(x, z) + .15, z); scene.add(ring);
    const red = { x, z, r, warn: R.warn, left: R.dur, next: 0, ring };
    g.reds.push(red);
    const me = g.me; if (me.alive && U.d2(me.x, me.z, x, z) < (r + 30) ** 2) LZ.H.toast('⚠ 폭격 예고! 붉은 원에서 벗어나거나 건물 안으로');
    else LZ.H.toast('폭격 구역이 지정됐어요 (지도의 붉은 원)');
    LZ.A.play('zone');
    return red;
  };
  E.inRed = (x, z, pad = 0) => { const g = G(); return (g.reds || []).find(r => U.d2(x, z, r.x, r.z) < (r.r + pad) ** 2) || null; };
  function updateReds(dt) {
    const g = G(), R = C.REDZONE;
    if (g.t >= g.redNext && g.fighters.every(f => f.state !== 'plane') && g.zone.phase < R.lastPhase) {
      g.redNext = g.t + U.rr(R.every[0], R.every[1]);
      const z = g.zone, p = spot(z.cx, z.cz, Math.max(5, z.r - R.radius * .5), 1);
      if (p) E.redAt(p.x, p.z);
    }
    for (let i = g.reds.length - 1; i >= 0; i--) {
      const r = g.reds[i];
      r.ring.material.opacity = r.warn > 0 ? .12 + .1 * Math.abs(Math.sin(g.t * 4)) : .25;
      if (r.warn > 0) { r.warn -= dt; continue; }
      r.left -= dt; r.next -= dt;
      while (r.next <= 0) {
        r.next += 1 / R.rate;
        const a = U.rr(0, U.TAU), d = Math.sqrt(U.R()) * r.r, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d, y = W.height(x, z);
        LZ.FX.burst(x, y + .5, z, 16, 'spark'); LZ.FX.burst(x, y + .3, z, 20, 'dust'); g.sound('boom', { x, z });
        if (U.d2(x, z, g.me.x, g.me.z) < 30 * 30) g.shake = Math.max(g.shake, .7);
        for (const f of g.fighters) {
          if (!f.alive || f.state !== 'ground') continue;
          const dd = Math.sqrt(U.d2(f.x, f.z, x, z)); if (dd > R.blast) continue;
          if (W.inBuilding(f.x, f.z)) continue;   // 지붕 아래는 안전
          K.hurt(f, R.dmg * (1 - dd / R.blast * .5), null, 'bomb');
        }
        for (const v of (LZ.V ? LZ.V.list : [])) if (!v.dead && U.d2(v.x, v.z, x, z) < (R.blast + 1) ** 2) LZ.V.damage(v, R.dmg, null);
      }
      if (r.left <= 0) { scene.remove(r.ring); g.reds.splice(i, 1); }
    }
  }
  E.update = dt => { updateDrops(dt); updateReds(dt); };
})();
