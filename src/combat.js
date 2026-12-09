'use strict';
// 전투: 전투원 상태, 사격·총알·명중·피해·조끼, 장전·무기 교체·회복, 줍기·사망 상자
(() => {
  const C = LZ.CFG, U = LZ.U, W = LZ.W, K = LZ.K = {};
  const G = () => LZ.game;
  K.newFighter = (name, uniform, bot, isMe) => ({
    name, uniform, bot, isMe, x: 0, z: 0, y: 0, r: C.BODY, hp: 100, boost: 0, armor: 0, armorHp: 0, guns: [null, null], cur: 0,
    ammo: { light: 0, heavy: 0, shell: 0 }, meds: { band: 0, kit: 0, drink: 0 }, ang: 0, cool: 0, reload: 0, use: null, alive: true,
    kills: 0, dmg: 0, state: 'plane', chute: 0, jumpAt: 0, target: null, seeT: 0, react: 0, wander: null, stuck: 0, strafe: 1, strafeT: 0,
    hurtDir: null, hurtT: 0, lastHit: null, place: 0, aiT: 0, vx: 0, vz: 0, zoneAcc: 0, model: null, stepT: 0
  });
  K.curGun = f => f.guns[f.cur];
  K.say = (f, t) => { if (!f.bot) LZ.H.toast(t); };
  K.switchGun = (f, i) => { if (!f.guns[i] || f.cur === i) return; f.cur = i; f.reload = 0; f.cool = Math.max(f.cool, .25); f.use = null; if (!f.bot) LZ.A.play('swap'); };
  K.startReload = f => {
    const g = K.curGun(f); if (!g || f.reload > 0) return;
    const S = C.GUNS[g.type];
    if (g.mag >= S.mag) return;
    if (f.ammo[S.ammo] <= 0) { K.say(f, `${C.AMMO_NAME[S.ammo]}이 없어요`); return; }
    f.reload = S.rel; f.use = null; if (!f.bot) LZ.A.play('reload');
  };
  K.useMed = (f, k) => {
    const M = C.MEDS[k];
    if (f.meds[k] <= 0) { K.say(f, `${M.name}이(가) 없어요`); return; }
    if (k !== 'drink' && f.hp >= M.cap) { K.say(f, k === 'band' ? '붕대는 체력 75까지만 채워요' : '체력이 가득해요'); return; }
    f.use = { k, t: M.t, tot: M.t }; f.reload = 0; if (!f.bot) LZ.A.play('med');
  };
  function giveGun(f, type, mag) {
    const slot = !f.guns[0] ? 0 : !f.guns[1] ? 1 : -1; if (slot < 0) return false;
    f.guns[slot] = { type, mag: mag ?? C.GUNS[type].mag };
    if (!f.guns[f.cur] || !f.guns[1 - slot]) f.cur = slot;
    return true;
  }
  K.addItem = (x, z, it) => { it.x = x; it.z = z; it.id = Math.random(); it.mesh = null; G().items.push(it); LZ.game.itemsDirty = true; return it; };
  K.itemName = it => it.t === 'gun' ? C.GUNS[it.gun].name : it.t === 'ammo' ? `${C.AMMO_NAME[it.ammo]} ${it.n}` : it.t === 'armor' ? C.ARMOR[it.lv].name : it.t === 'box' ? '보급 상자' : C.MEDS[it.t].name;
  // 줍기. manual=true면 무기 바꾸기·상자 열기까지
  function take(f, it, manual) {
    if (it.t === 'gun') {
      if (giveGun(f, it.gun, it.mag)) { if (it.mag === undefined) f.ammo[C.GUNS[it.gun].ammo] += C.GUNS[it.gun].mag; return true; }
      if (!manual) return false;
      const old = K.curGun(f); K.addItem(f.x + U.rr(-.6, .6), f.z + U.rr(-.6, .6), { t: 'gun', gun: old.type, mag: old.mag });
      f.guns[f.cur] = { type: it.gun, mag: it.mag ?? C.GUNS[it.gun].mag }; f.reload = 0; return true;
    }
    if (it.t === 'ammo') { f.ammo[it.ammo] += it.n; return true; }
    if (it.t === 'armor') { const hp = it.hp ?? C.ARMOR[it.lv].hp; if (it.lv > f.armor || (it.lv === f.armor && hp > f.armorHp + 20)) { if (f.armor) K.addItem(f.x + .6, f.z, { t: 'armor', lv: f.armor, hp: f.armorHp }); f.armor = it.lv; f.armorHp = hp; return true; } return false; }
    if (C.MEDS[it.t]) { const cap = C.MEDS[it.t].max; if (f.meds[it.t] >= cap) return false; f.meds[it.t] = Math.min(cap, f.meds[it.t] + it.n); return true; }
    if (it.t === 'box') {
      if (!manual) return false;
      const c = it.c; let took = false;
      for (const k in c.ammo) if (c.ammo[k]) { f.ammo[k] += c.ammo[k]; c.ammo[k] = 0; took = true; }
      for (const k in c.meds) if (c.meds[k]) { const n = Math.min(c.meds[k], C.MEDS[k].max - f.meds[k]); if (n > 0) { f.meds[k] += n; c.meds[k] -= n; took = true; } }
      if (c.armor && take(f, { t: 'armor', lv: c.armor, hp: c.armorHp })) { c.armor = 0; took = true; }
      c.guns = c.guns.filter(g => {
        if (!g) return false;
        if (!f.guns[0] || !f.guns[1]) { giveGun(f, g.type, g.mag); took = true; return false; }
        const worst = C.GUN_RANK[f.guns[0].type] <= C.GUN_RANK[f.guns[1].type] ? 0 : 1;
        if (f.bot && C.GUN_RANK[g.type] > C.GUN_RANK[f.guns[worst].type]) { f.guns[worst] = g; took = true; return false; }
        return true;
      });
      const empty = !c.guns.length && !c.armor && !Object.values(c.ammo).some(Boolean) && !Object.values(c.meds).some(Boolean);
      return empty ? true : took ? 'partial' : false;
    }
    return false;
  }
  K.removeItem = it => { const g = G(), i = g.items.indexOf(it); if (i >= 0) g.items.splice(i, 1); if (it.mesh) { it.mesh.parent && it.mesh.parent.remove(it.mesh); it.mesh.traverse(o => o.geometry && o.geometry.dispose()); } };
  K.manualPickup = f => {
    let best = null, bd = 2.2 * 2.2;
    for (const it of G().items) { const d = U.d2(f.x, f.z, it.x, it.z); if (d < bd) { bd = d; best = it; } }
    if (!best) return;
    const r = take(f, best, true);
    if (r === true) { K.removeItem(best); if (!f.bot) { LZ.A.play('pick'); K.say(f, K.itemName(best) + ' 획득'); } }
    else if (r === 'partial' && !f.bot) { LZ.A.play('pick'); K.say(f, '상자에서 챙겼어요'); }
  };
  // 지나가며 자동으로 줍기 (탄약·회복·더 좋은 조끼·빈 칸 무기). 무기 바꾸기와 상자는 버튼(F)
  K.autoPickup = f => {
    const g = G(), human = !f.bot && !g.autopilot; if (human) g.prompt = null;
    for (let i = g.items.length - 1; i >= 0; i--) {
      const it = g.items[i]; if (U.d2(f.x, f.z, it.x, it.z) > 1.6 * 1.6) continue;
      const full = f.guns[0] && f.guns[1];
      if (it.t === 'box' || (it.t === 'gun' && full)) {
        if (human) { g.prompt = it; continue; }
        if (it.t === 'box') { if (take(f, it, true) === true) K.removeItem(it); }
        else { const worst = C.GUN_RANK[f.guns[0].type] <= C.GUN_RANK[f.guns[1].type] ? 0 : 1; if (C.GUN_RANK[it.gun] > C.GUN_RANK[f.guns[worst].type]) { const old = f.guns[worst]; f.guns[worst] = { type: it.gun, mag: it.mag ?? C.GUNS[it.gun].mag }; K.removeItem(it); K.addItem(f.x, f.z + 1, { t: 'gun', gun: old.type, mag: old.mag }); } }
        continue;
      }
      if (take(f, it, false) === true) { K.removeItem(it); if (!f.bot) { LZ.A.play('pick'); K.say(f, K.itemName(it) + ' 획득'); } }
    }
  };
  // 사격: 총구 높이에서 바라보는 방향으로. 움직이면 퍼짐 1.5배
  K.fire = f => {
    const g = K.curGun(f); if (!g) return;
    const S = C.GUNS[g.type];
    if (g.mag <= 0) { K.startReload(f); f.cool = .2; return; }
    g.mag--; f.cool = S.rate * (f.bot && f.skill && f.skill.rate ? f.skill.rate : 1); f.use = null;
    const moving = Math.hypot(f.vx, f.vz) > 1 ? 1.5 : 1, mx = f.x + Math.cos(f.ang) * (f.r + .55), mz = f.z + Math.sin(f.ang) * (f.r + .55), my = f.y + 1.3;
    for (let i = 0; i < S.pellets; i++) {
      const a = f.ang + (U.R() - .5) * 2 * S.spread * moving, sp = S.speed * (S.pellets > 1 ? U.rr(.85, 1.1) : 1);
      G().bullets.push({ x: mx, z: mz, y: my, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, left: S.range, dmg: S.dmg, owner: f, type: g.type });
    }
    if (f.model) { f.model.kick = Math.min(1, f.model.kick + S.kick * 1.6 + .25); LZ.FX.flash(f.model); }
    LZ.FX.shell(f.x + Math.cos(f.ang) * .3, my, f.z + Math.sin(f.ang) * .3, f.ang);
    LZ.game.sound(g.type, f);
    if (!f.bot) LZ.game.shake = Math.max(LZ.game.shake, S.kick);
    if (g.mag <= 0) K.startReload(f);
  };
  K.hurt = (v, dmg, by, kind) => {
    if (!v.alive) return;
    let d = dmg;
    if (v.armor && kind !== 'zone') { const a = C.ARMOR[v.armor], blocked = Math.min(v.armorHp, d * a.red); v.armorHp -= blocked * 1.2; d -= blocked; if (v.armorHp <= 0) { v.armor = 0; v.armorHp = 0; K.say(v, '방탄조끼가 부서졌어요!'); } }
    v.hp -= d; v.use = null;
    if (v.model && kind !== 'zone') v.model.flinch = 1;
    const g = G();
    if (by && by !== v) { by.dmg += d; v.lastHit = by; if (!by.bot) { g.hitMark = .18; g.nums.push({ x: v.x, y: v.y + 2.1, z: v.z, t: .8, v: Math.round(d), big: dmg >= 60 }); LZ.A.play('hit'); } }
    if (!v.bot) { g.shake = Math.max(g.shake, .35); if (by && by !== v) { v.hurtDir = Math.atan2(by.z - v.z, by.x - v.x); v.hurtT = 1; } }
    if (v.bot && by && by !== v && (!v.target || !v.target.alive || U.R() < .5)) { v.target = by; v.react = Math.min(v.react, .15); }
    if (kind !== 'zone') LZ.FX.burst(v.x, v.y + 1.2, v.z, 6, 'blood');
    if (v.hp <= 0) K.die(v, kind === 'zone' ? (v.lastHit || null) : by, kind);
  };
  K.die = (v, by, kind) => {
    const g = G(); if (v.car && LZ.V) LZ.V.release(v); v.alive = false; v.hp = 0; v.place = g.alive; g.alive--;
    const c = { guns: v.guns.filter(Boolean), ammo: { ...v.ammo }, meds: { ...v.meds }, armor: v.armor, armorHp: v.armorHp };
    if (c.guns.length || c.armor || Object.values(c.ammo).some(Boolean) || Object.values(c.meds).some(Boolean)) K.addItem(v.x + .8, v.z + .8, { t: 'box', c, owner: v.name });
    if (by && by !== v && by.alive) by.kills++;
    const why = { zone: '자기장에', bomb: '폭격에', car: '차 폭발에', fall: '사고로' }[kind] || '알 수 없는 이유로';
    const msg = (kind === 'zone' && (!by || !by.alive || by === v)) || !by || by === v ? `${v.name} — ${why} 쓰러짐` : `${by.name} ▸ ${v.name}`;
    LZ.H.feed(msg, (by && !by.bot) || !v.bot);
    LZ.FX.burst(v.x, v.y + 1, v.z, 18, 'blood');
    if (by && !by.bot && v !== by) { LZ.H.toast(`${v.name} 처치! (${by.kills}킬)`); LZ.A.play('kill'); LZ.H.announce(`${v.name} 처치. 남은 사람 ${g.alive}명`); }
    if (!v.bot) { LZ.A.play('down'); g.endAt = g.t + 1.4; g.endWin = false; }
    else if (g.alive === 1 && g.me.alive) { g.me.place = 1; g.endAt = g.t + 1; g.endWin = true; }
  };
  K.move = (f, mx, mz, dt) => {
    const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
    let sp = C.SPEED; if (f.use) sp *= .45; if (f.reload > 0) sp *= .8;
    const g = K.curGun(f); if (g && g.type === 'sniper') sp *= .92;
    if (!W.onIsland(f.x, f.z, -4)) sp *= .5; if (f.boost > 60) sp *= 1.08;
    f.vx = mx * sp; f.vz = mz * sp; f.x += f.vx * dt; f.z += f.vz * dt; W.pushOut(f); if (LZ.V) LZ.V.pushFighter(f);
    f.y = W.height(f.x, f.z); if (f.y < -.2) f.y = -.2 + (f.y + .2) * .1;
  };
  // 총알: 이번 프레임 이동 구간에서 벽·나무·사람과 처음 닿는 곳을 찾는다
  K.updateBullets = dt => {
    const B = G().bullets, fs = G().fighters;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i], dx = b.vx * dt, dz = b.vz * dt;
      let t = W.blockT(b.x, b.z, b.x + dx, b.z + dz), hit = null;
      for (const f of fs) { if (f === b.owner || !f.alive || f.state !== 'ground' || Math.abs(f.x - b.x) > 6 || Math.abs(f.z - b.z) > 6) continue; const th = U.segCircle(b.x, b.z, dx, dz, f.x, f.z, f.r); if (th < t) { t = th; hit = f; } }
      const vh = LZ.V ? LZ.V.bulletHit(b, dx, dz) : null; let car = null; if (vh && vh.t < t) { t = vh.t; hit = null; car = vh.v; }
      const step = Math.min(1, t), hx = b.x + dx * step, hz = b.z + dz * step;
      LZ.FX.tracer(b.x, b.y, b.z, hx, b.y, hz, b.owner.isMe);
      if (t <= 1) {
        if (hit) { const S = C.GUNS[b.type], far = 1 - Math.max(0, (S.range - b.left) / S.range - .6); K.hurt(hit, b.dmg * Math.max(.55, far), b.owner, 'gun'); }
        else if (car) { b.x = hx; b.z = hz; LZ.V.onBullet(car, b, b.dmg); }
        else { LZ.FX.burst(hx, b.y, hz, 4, 'spark'); LZ.FX.burst(hx, b.y - .2, hz, 3, 'dust'); if (b.owner.isMe) LZ.A.play('impact', .3); }
        B.splice(i, 1); continue;
      }
      b.x += dx; b.z += dz; b.left -= Math.hypot(dx, dz);
      if (b.left <= 0) B.splice(i, 1);
    }
  };
})();
