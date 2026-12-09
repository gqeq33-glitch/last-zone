'use strict';
// 봇: 살펴보기(0.2초마다) → 싸우기 / 쫓기 / 회복 / 줍기 / 안전지대로 이동. 성격(돌격·균형·잠복)마다 거리·끈기·자리 지키기가 다르다
(() => {
  const C = LZ.CFG, U = LZ.U, W = LZ.W, K = LZ.K, B = LZ.B = {};
  B.landingSpot = f => {
    if (U.R() < .65 && W.buildings.length) { const b = W.buildings[U.ri(0, W.buildings.length - 1)]; if (U.d2(b.x, b.z, f.x, f.z) < 110 * 110) return { x: b.x + b.w / 2 + U.rr(-2, 2), z: b.z + b.d / 2 + U.rr(-2, 2) }; }
    for (let i = 0; i < 20; i++) { const x = f.x + U.rr(-40, 40), z = f.z + U.rr(-40, 40); if (W.onIsland(x, z, 10)) return { x, z }; }
    return { x: W.CX, z: W.CZ };
  };
  function wants(f, it) {
    if (it.t === 'gun') return !f.guns[0] || !f.guns[1] || C.GUN_RANK[it.gun] > Math.min(C.GUN_RANK[f.guns[0].type], C.GUN_RANK[f.guns[1].type]);
    if (it.t === 'armor') return it.lv > f.armor;
    if (it.t === 'ammo') return f.guns.some(g => g && C.GUNS[g.type].ammo === it.ammo) && f.ammo[it.ammo] < 90;
    if (it.t === 'box') return true;
    return (f.meds[it.t] || 0) < 2;
  }
  // 운전 중: 목적지까지 달리고, 가까이 오면·적을 보면·차가 많이 부서지면 내린다. 막히면 잠깐 후진
  function carThink(f, dt) {
    const game = LZ.game, z = game.zone, v = f.car, VC = C.VEHICLES;
    f.aiT -= dt;
    if (f.aiT <= 0) {
      f.aiT = .3;
      const outside = U.d2(f.x, f.z, z.nx, z.nz) > (z.nr * .8) ** 2;
      if (outside && (!f.carDest || U.d2(f.carDest.x, f.carDest.z, z.nx, z.nz) > (z.nr * .8) ** 2)) f.carDest = { x: z.nx + U.rr(-z.nr * .3, z.nr * .3), z: z.nz + U.rr(-z.nr * .3, z.nr * .3) };
      let foe = null; for (const o of game.fighters) { if (o === f || !o.alive || o.state !== 'ground' || U.d2(f.x, f.z, o.x, o.z) > 24 * 24) continue; if (W.canSee(f, o)) { foe = o; break; } }
      if ((foe && Math.abs(v.speed) < 12) || v.hp < VC.hp * .3 || (f.carStuckN || 0) >= 3) { LZ.V.exit(f); f.carDest = null; f.carStuckN = 0; if (foe) { f.target = foe; f.react = U.rr(f.skill.react[0], f.skill.react[1]); } return; }
    }
    const d = f.carDest || { x: z.nx, z: z.nz }, dx = d.x - f.x, dz = d.z - f.z, l = Math.hypot(dx, dz);
    if (l < 9) { LZ.V.exit(f); f.carDest = null; f.wander = null; return; }
    if ((f.revT || 0) > 0) { f.revT -= dt; LZ.V.drive(f, -Math.cos(v.ang), -Math.sin(v.ang)); return; }
    LZ.V.drive(f, dx / l, dz / l);
    if (Math.abs(v.speed) < 1.2 && v.throttle > 0) { f.carStuck = (f.carStuck || 0) + dt; if (f.carStuck > 1.6) { f.carStuck = 0; f.revT = .9; f.carStuckN = (f.carStuckN || 0) + 1; } } else f.carStuck = 0;
  }
  B.think = (f, dt) => {
    if (f.car) return carThink(f, dt);
    const S = f.skill, Y = f.style, game = LZ.game, z = game.zone;
    f.aiT -= dt;
    if (f.aiT <= 0) {
      f.aiT = U.rr(.15, .3);
      const see = S.see + Y.see;
      if (f.target && (!f.target.alive || f.target.state !== 'ground' || U.d2(f.x, f.z, f.target.x, f.target.z) > (see + 25) ** 2)) f.target = null;
      if (!f.target) {
        let best = null, bd = see * see;
        for (const o of game.fighters) { if (o === f || !o.alive || o.state !== 'ground') continue; const d = U.d2(f.x, f.z, o.x, o.z); if (d < bd && W.canSee(f, o)) { bd = d; best = o; } }
        if (best) { f.target = best; f.react = U.rr(S.react[0], S.react[1]); }
      }
      f.seeT = f.target && W.canSee(f, f.target) ? 1 : 0;
      const outside = U.d2(f.x, f.z, z.nx, z.nz) > (z.nr * .85) ** 2 && (z.shrinking || z.timer < 25 || U.d2(f.x, f.z, z.cx, z.cz) > (z.r * .9) ** 2);
      if (outside && f.use) f.use = null;   // 자기장 밖에서는 회복보다 이동이 먼저
      // 폭격 구역 안이면 건물로 숨거나 원 밖으로 피한다 (가장 먼저)
      const red = LZ.E.inRed(f.x, f.z, 3);
      if (red && !W.inBuilding(f.x, f.z)) {
        const b = W.buildings.find(b => U.d2(f.x, f.z, b.x + b.w / 2, b.z + b.d / 2) < 14 * 14);
        if (b) f.wander = { x: b.x + b.w / 2, z: b.z + b.d / 2, why: 'red' };
        else { const a = Math.atan2(f.z - red.z, f.x - red.x), d = red.r + 6; f.wander = { x: red.x + Math.cos(a) * d, z: red.z + Math.sin(a) * d, why: 'red' }; }
        if (f.use) f.use = null; f.target = f.seeT ? f.target : null;
      } else if (f.wander && f.wander.why === 'red') f.wander = null;
      // 보급 상자: 가까우면(돌격형은 더 멀리서도) 노린다
      if (!red && (!f.target || !f.seeT) && !outside && (!f.wander || f.wander.why !== 'drop')) {
        const D = (game.drops || []).find(d => d.state === 'land' && !d.opened && U.d2(f.x, f.z, d.x, d.z) < (Y.range < 1 ? 110 : 70) ** 2);
        if (D && U.R() < .25) f.wander = { x: D.x, z: D.z, why: 'drop' };
      }
      if ((!f.target || !f.seeT) && !(f.wander && (f.wander.why === 'red' || f.wander.why === 'drop'))) {
        if (outside) f.wander = { x: z.nx + U.rr(-z.nr * .4, z.nr * .4), z: z.nz + U.rr(-z.nr * .4, z.nr * .4), why: 'zone' };
        else if (f.hp < 60 && !f.use && (f.meds.kit || (f.meds.band && f.hp < 75))) K.useMed(f, f.hp < 40 && f.meds.kit ? 'kit' : f.meds.band ? 'band' : 'kit');
        else if (f.boost < 20 && f.meds.drink && f.hp < 90 && !f.use) K.useMed(f, 'drink');
        else if (f.wander && f.wander.why === 'car') { const v = f.wander.v; if (v.dead || v.driver) f.wander = null; }
        else if (Y.hold && f.guns[0] && f.guns[1] && f.armor && U.R() < Y.hold) f.wander = null;
        else if (!f.wander || f.wander.why !== 'loot' || U.R() < .1) {
          let best = null, bd = 40 * 40;
          for (const it of game.items) { const d = U.d2(f.x, f.z, it.x, it.z); if (d < bd && wants(f, it)) { bd = d; best = it; } }
          f.wander = best ? { x: best.x, z: best.z, why: 'loot' } : (!f.wander || U.d2(f.x, f.z, f.wander.x, f.wander.z) < 16 ? { x: U.clamp(z.cx + U.rr(-z.r * .6, z.r * .6), 10, C.WORLD - 10), z: U.clamp(z.cz + U.rr(-z.r * .6, z.r * .6), 10, C.WORLD - 10), why: 'roam' } : f.wander);
        }
      }
      // 목적지가 멀고 가까이에 빈 차가 있으면 타러 간다 (돌격형은 덜, 잠복형은 자기장에 쫓길 때만)
      if ((!f.target || !f.seeT) && f.wander && f.wander.why !== 'car' && !f.use && U.d2(f.x, f.z, f.wander.x, f.wander.z) > 40 * 40 && (f.wander.why === 'zone' || !Y.hold)) {
        const v = LZ.V.near(f, 32); if (v) f.wander = { x: v.x, z: v.z, why: 'car', v, dest: { x: f.wander.x, z: f.wander.z } };
      }
      if (f.target && f.seeT && f.use && f.hp > 30) f.use = null;
      const g = K.curGun(f);
      if (g && g.mag === 0 && f.reload <= 0) K.startReload(f);
      const o = f.guns[1 - f.cur];
      if (g && o && g.mag === 0 && o.mag > 0) K.switchGun(f, 1 - f.cur);
      if (f.target && g && o) { const d = Math.sqrt(U.d2(f.x, f.z, f.target.x, f.target.z)), fit = t => t === 'shotgun' ? (d < 15 ? 3 : 0) : t === 'sniper' ? (d > 35 ? 3 : 0) : C.GUN_RANK[t]; if (fit(o.type) > fit(g.type) + 1 && o.mag > 0) K.switchGun(f, 1 - f.cur); }
    }
    let mx = 0, mz = 0;
    const g = K.curGun(f);
    if (f.target && f.seeT && g) {
      const t = f.target, d = Math.sqrt(U.d2(f.x, f.z, t.x, t.z)), want = C.PREF_RANGE[g.type] * Y.range, a = Math.atan2(t.z - f.z, t.x - f.x);
      f.strafeT -= dt; if (f.strafeT <= 0 || f.hitWall) { f.strafe = U.R() < .5 ? -1 : 1; f.strafeT = U.rr(.6, 1.6); }
      const fwd = d > want * 1.15 ? 1 : d < want * .7 ? -1 : 0;
      mx = Math.cos(a) * fwd - Math.sin(a) * f.strafe * .8; mz = Math.sin(a) * fwd + Math.cos(a) * f.strafe * .8;
      if (f.hp < 35 && (f.meds.kit || f.meds.band)) { mx = -Math.cos(a) - Math.sin(a) * f.strafe; mz = -Math.sin(a) + Math.cos(a) * f.strafe; }
      f.react -= dt;
      // 조준 오차는 잠시 유지한다 (매 프레임 새로 뽑으면 서로 상쇄돼 난이도 차이가 사라진다)
      const tm = Math.hypot(t.vx, t.vz) > 1.5 ? 1.4 : 1;
      f.aimT = (f.aimT || 0) - dt; if (f.aimT <= 0) { f.aimOff = (U.R() - .5) * 2 * S.aim; f.aimT = U.rr(.4, .9); }
      f.ang += U.angDiff(f.ang, a + (f.aimOff || 0) * tm) * Math.min(1, dt * 12);
      if (f.react <= 0 && f.cool <= 0 && f.reload <= 0 && d < C.GUNS[g.type].range * .95 && Math.abs(U.angDiff(f.ang, a)) < .3 + S.aim) K.fire(f);
    } else if (f.target && !f.seeT && g) {
      mx = f.target.x - f.x; mz = f.target.z - f.z; f.ang = Math.atan2(mz, mx);
      if (U.R() < dt * Y.chase) f.target = null;
    } else if (f.wander && f.wander.why === 'car') {
      const v = f.wander.v; mx = v.x - f.x; mz = v.z - f.z; const l = Math.hypot(mx, mz);
      if (v.dead || v.driver) f.wander = null;
      else if (l < C.VEHICLES.enter * .8) { const dest = f.wander.dest; f.wander = null; if (LZ.V.enter(f, v)) { f.carDest = dest; return; } }
      else f.ang += U.angDiff(f.ang, Math.atan2(mz, mx)) * Math.min(1, dt * 6);
    } else if (f.wander) {
      mx = f.wander.x - f.x; mz = f.wander.z - f.z; const l = Math.hypot(mx, mz);
      if (l < .8) { mx = mz = 0; if (f.wander.why !== 'zone') f.wander = null; } else f.ang += U.angDiff(f.ang, Math.atan2(mz, mx)) * Math.min(1, dt * 6);
    }
    if (f.hitWall) { f.stuck += dt; if (f.stuck > .5) { f.stuckN = (f.stuckN || 0) + 1; if (f.stuckN >= 3) { f.wander = { x: z.cx + U.rr(-z.r * .4, z.r * .4), z: z.cz + U.rr(-z.r * .4, z.r * .4), why: 'roam' }; f.stuckN = 0; f.target = f.seeT ? f.target : null; } else { const a = Math.atan2(mz, mx) + (U.R() < .5 ? 1.9 : -1.9); f.wander = { x: f.x + Math.cos(a) * 14, z: f.z + Math.sin(a) * 14, why: f.wander && f.wander.why !== 'car' ? f.wander.why : 'roam' }; } f.stuck = 0; } } else { f.stuck = Math.max(0, f.stuck - dt); if (f.stuck === 0) f.stuckN = 0; }
    K.move(f, mx, mz, dt);
  };
})();
