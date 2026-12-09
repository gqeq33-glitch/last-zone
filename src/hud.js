'use strict';
// HUD: 체력·조끼·부스트, 무기 칸과 탄약, 회복 개수, 남은 인원·처치·자기장 시간, 미니맵, 처치 알림, 피해 숫자, 명중·피격 표시, 휴대폰 버튼
(() => {
  const C = LZ.CFG, U = LZ.U, H = LZ.H = {};
  const $ = id => document.getElementById(id);
  let ov, oc, mm, mc, mmBase = null, toastT = 0, feedList = [];
  const v3 = new THREE.Vector3();
  H.init = () => {
    ov = $('overlay'); oc = ov.getContext('2d'); mm = $('minimap'); mc = mm.getContext('2d');
    // 휴대폰 버튼: 누르면 바로 동작 (pointerdown)
    document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); LZ.A.unlock(); LZ.game && LZ.game.press(b.dataset.act); }));
    H.touchMode(LZ.I.isTouch);
  };
  H.touchMode = on => { document.body.classList.toggle('touch', !!on); };
  H.resize = () => { const d = Math.min(2, devicePixelRatio || 1); ov.width = innerWidth * d; ov.height = innerHeight * d; oc.setTransform(d, 0, 0, d, 0, 0); };
  // 미니맵 바탕: 지형·건물·길을 한 번만 그려 둔다
  H.bakeMinimap = () => {
    const S = 200, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), k = S / C.WORLD;
    g.fillStyle = '#2f7fa3'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#d9c58e'; g.beginPath(); g.arc(LZ.W.CX * k, LZ.W.CZ * k, C.ISLAND * k, 0, U.TAU); g.fill();
    g.fillStyle = '#6f9a4e'; g.beginPath(); g.arc(LZ.W.CX * k, LZ.W.CZ * k, (C.ISLAND - 12) * k, 0, U.TAU); g.fill();
    g.strokeStyle = '#a58d6c'; g.lineWidth = 3; for (const r of LZ.W.roads) { g.beginPath(); g.moveTo(r.x1 * k, r.z1 * k); g.lineTo(r.x2 * k, r.z2 * k); g.stroke(); }
    g.fillStyle = '#3f6a32'; for (const t of LZ.W.posts) if (t.kind === 'tree') { g.beginPath(); g.arc(t.x * k, t.z * k, 1.3, 0, U.TAU); g.fill(); }
    for (const b of LZ.W.buildings) { g.fillStyle = '#' + b.roofCol.toString(16).padStart(6, '0'); g.fillRect(b.x * k, b.z * k, b.w * k, b.d * k); }
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 9px system-ui'; g.textAlign = 'center'; for (const t of LZ.W.towns) g.fillText(t[2], t[0] * k, t[1] * k - 8);
    mmBase = c;
  };
  H.toast = t => { const el = $('toast'); el.textContent = t; el.style.opacity = 1; toastT = 2.2; };
  H.announce = t => { $('live').textContent = t; };
  H.feed = (msg, me) => { feedList.unshift({ msg, me, t: 5 }); if (feedList.length > 5) feedList.pop(); };
  H.clear = () => { feedList = []; toastT = 0; $('toast').style.opacity = 0; };
  let last = {};
  const set = (id, val, prop = 'textContent') => { if (last[id + prop] === val) return; last[id + prop] = val; $(id)[prop] = val; };
  H.update = (g, cam, dt) => {
    const me = g.me, z = g.zone;
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
    // 숫자 정보 (바뀔 때만 DOM 갱신)
    $('hpFill').style.width = Math.max(0, me.hp) + '%'; $('hpFill').classList.toggle('low', me.hp < 30);
    $('boostFill').style.width = me.boost + '%';
    set('hpTxt', String(Math.ceil(Math.max(0, me.hp))));
    set('armorTxt', me.armor ? `🦺 ${me.armor}단계 ${Math.ceil(me.armorHp)}` : '조끼 없음');
    set('alive', `${g.alive}명 남음`); set('kills', `${me.kills}킬`);
    set('zoneTxt', z.timer > 999 ? '마지막 안전지대' : `${z.shrinking ? '축소 중' : '다음 축소'} ${Math.max(0, Math.ceil(z.timer))}초`);
    $('zoneTxt').classList.toggle('shrink', z.shrinking);
    for (let i = 0; i < 2; i++) {
      const gun = me.guns[i], el = $('slot' + i);
      el.classList.toggle('on', i === me.cur); el.classList.toggle('empty', !gun);
      const name = gun ? C.GUNS[gun.type].name : `${i + 1}번 칸 비어 있음`, ammo = gun ? `${gun.mag} / ${me.ammo[C.GUNS[gun.type].ammo]}` : '';
      set('slotName' + i, name); set('slotAmmo' + i, ammo);
      $('slotAmmo' + i).classList.toggle('zero', !!gun && gun.mag === 0);
    }
    set('medBand', String(me.meds.band)); set('medKit', String(me.meds.kit)); set('medDrink', String(me.meds.drink));
    const status = me.reload > 0 ? '장전 중…' : me.use ? `${C.MEDS[me.use.k].name} 사용 중…` : '';
    set('status', status);
    const F = LZ.I.isTouch ? '' : 'F: ', P = g.prompt;
    const pr = P && me.alive && me.state === 'ground' ? (P.t === 'box' ? (P.drop ? `${F}보급 상자 열기 (좋은 장비!)` : `${F}${P.owner}의 상자 열기`) : P.t === 'car' ? `${F}버기 타기 (내구도 ${Math.ceil(P.v.hp / C.VEHICLES.hp * 100)}%)` : P.t === 'drive' ? `${F}내리기 · 내구도 ${Math.ceil(P.v.hp / C.VEHICLES.hp * 100)}% · ${Math.round(Math.abs(P.v.speed) * 3.6)}km/h` : `${F}${C.GUNS[P.gun].name}(으)로 바꾸기`) : '';
    set('prompt', pr); $('prompt').hidden = !pr; $('btnPick').hidden = !pr;
    set('btnPick', P && P.t === 'car' ? '타기' : P && P.t === 'drive' ? '내리기' : '줍기·열기');
    $('prompt').classList.toggle('drive', !!P && P.t === 'drive');
    $('btnJump').hidden = me.state !== 'plane';
    document.body.classList.toggle('ground', me.alive && me.state === 'ground');
    const outside = me.alive && me.state === 'ground' && U.d2(me.x, me.z, z.cx, z.cz) > z.r * z.r;
    $('warn').hidden = !outside;
    $('planeTip').hidden = me.state !== 'plane';
    if (me.state === 'plane') set('planeLeft', `자동 강하까지 ${Math.max(0, Math.ceil(C.PLANE.dur - g.plane.t))}초`);
    // 겹쳐 그리기: 피해 숫자, 명중 표시, 피격 방향, 휴대폰 조이스틱, 처치 알림
    const W2 = innerWidth, H2 = innerHeight; oc.clearRect(0, 0, W2, H2);
    oc.textAlign = 'center'; oc.textBaseline = 'middle';
    for (const n of g.nums) { v3.set(n.x, n.y + (1 - n.t) * .8, n.z).project(cam); if (v3.z > 1) continue; const sx = (v3.x * .5 + .5) * W2, sy = (-v3.y * .5 + .5) * H2; oc.globalAlpha = Math.min(1, n.t * 2); oc.font = `900 ${n.big ? 24 : 18}px system-ui`; oc.lineWidth = 4; oc.strokeStyle = 'rgba(0,0,0,.75)'; oc.strokeText(n.v, sx, sy); oc.fillStyle = n.big ? '#ffd166' : '#fff'; oc.fillText(n.v, sx, sy); }
    oc.globalAlpha = 1;
    if (me.hurtT > 0 && me.hurtDir !== null) { const s = Math.min(W2, H2); oc.save(); oc.translate(W2 / 2, H2 / 2); oc.rotate(me.hurtDir); oc.strokeStyle = `rgba(255,60,50,${me.hurtT * .85})`; oc.lineWidth = 10; oc.beginPath(); oc.arc(0, 0, s * .2, -.35, .35); oc.stroke(); oc.restore(); }
    if (me.alive && me.hp < 30 && me.state === 'ground') { const s = Math.min(W2, H2), gr = oc.createRadialGradient(W2 / 2, H2 / 2, s * .3, W2 / 2, H2 / 2, s * .8); gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(1, `rgba(200,0,0,${.28 + Math.sin(g.t * 6) * .08})`); oc.fillStyle = gr; oc.fillRect(0, 0, W2, H2); }
    // 조준점 (PC: 마우스 위치, 휴대폰: 조준 방향 앞쪽)
    if (me.alive && me.state === 'ground') {
      let cx, cy;
      if (!LZ.I.isTouch && LZ.I.mouse.inside) { cx = LZ.I.mouse.x; cy = LZ.I.mouse.y; }
      else { const gun = me.guns[me.cur], dist = gun ? Math.min(14, C.GUNS[gun.type].range * .35) : 6; v3.set(me.x + Math.cos(me.ang) * dist, me.y + 1.3, me.z + Math.sin(me.ang) * dist).project(cam); cx = (v3.x * .5 + .5) * W2; cy = (-v3.y * .5 + .5) * H2; }
      const hit = g.hitMark > 0, gun = me.guns[me.cur], gap = 5 + (gun ? C.GUNS[gun.type].spread * 60 : 4) * (Math.hypot(me.vx, me.vz) > 1 ? 1.5 : 1);
      oc.strokeStyle = hit ? '#ff5b4b' : 'rgba(255,255,255,.95)'; oc.lineWidth = 2; oc.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { oc.moveTo(cx + dx * gap, cy + dy * gap); oc.lineTo(cx + dx * (gap + 8), cy + dy * (gap + 8)); }
      oc.stroke();
      if (hit) { oc.lineWidth = 3; oc.beginPath(); for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { oc.moveTo(cx + dx * 6, cy + dy * 6); oc.lineTo(cx + dx * 13, cy + dy * 13); } oc.stroke(); }
    }
    for (const k of ['move', 'aim']) { const t = LZ.I.touch[k]; if (!t) continue; oc.fillStyle = 'rgba(255,255,255,.1)'; oc.strokeStyle = 'rgba(255,255,255,.35)'; oc.lineWidth = 2; oc.beginPath(); oc.arc(t.ox, t.oy, 56, 0, U.TAU); oc.fill(); oc.stroke(); const dx = t.x - t.ox, dy = t.y - t.oy, d = Math.hypot(dx, dy), m = Math.min(d, 56); oc.fillStyle = k === 'aim' && d > 24 ? 'rgba(255,107,91,.8)' : 'rgba(255,255,255,.55)'; oc.beginPath(); oc.arc(t.ox + (d ? dx / d * m : 0), t.oy + (d ? dy / d * m : 0), 22, 0, U.TAU); oc.fill(); }
    oc.textAlign = 'left'; oc.font = '700 13px system-ui';
    feedList.forEach((f, i) => { f.t -= dt; oc.globalAlpha = Math.max(0, Math.min(1, f.t)); const w = oc.measureText(f.msg).width + 14, y = 64 + i * 24; oc.fillStyle = 'rgba(0,0,0,.5)'; oc.fillRect(12, y - 10, w, 21); oc.fillStyle = f.me ? '#f2b84b' : '#fff'; oc.fillText(f.msg, 19, y + 1); });
    feedList = feedList.filter(f => f.t > 0); oc.globalAlpha = 1;
    // 미니맵
    if (mmBase) {
      const S = mm.width, k = S / C.WORLD; mc.drawImage(mmBase, 0, 0, S, S);
      mc.fillStyle = 'rgba(60,110,255,.35)'; mc.beginPath(); mc.rect(0, 0, S, S); mc.arc(z.cx * k, z.cz * k, Math.max(.5, z.r * k), 0, U.TAU, true); mc.fill('evenodd');
      mc.strokeStyle = 'rgba(120,170,255,1)'; mc.lineWidth = 2; mc.beginPath(); mc.arc(z.cx * k, z.cz * k, Math.max(.5, z.r * k), 0, U.TAU); mc.stroke();
      if (z.nr > 0) { mc.strokeStyle = '#fff'; mc.setLineDash([4, 3]); mc.beginPath(); mc.arc(z.nx * k, z.nz * k, z.nr * k, 0, U.TAU); mc.stroke(); mc.setLineDash([]); }
      for (const r of g.reds || []) { mc.fillStyle = r.warn > 0 ? 'rgba(255,60,40,.25)' : 'rgba(255,40,30,.45)'; mc.strokeStyle = '#ff4a3a'; mc.lineWidth = 1.5; mc.beginPath(); mc.arc(r.x * k, r.z * k, r.r * k, 0, U.TAU); mc.fill(); mc.stroke(); }
      for (const d of g.drops || []) { if (d.opened) continue; const x = d.x * k, y = d.z * k, pulse = 4 + Math.sin(g.t * 6) * 1.5; mc.fillStyle = '#ff3b2f'; mc.strokeStyle = '#fff'; mc.lineWidth = 1.5; mc.fillRect(x - pulse / 2, y - pulse / 2, pulse, pulse); mc.strokeRect(x - pulse / 2 - 1, y - pulse / 2 - 1, pulse + 2, pulse + 2); }
      for (const v of LZ.V.list) { if (v.dead || v.driver === me) continue; mc.save(); mc.translate(v.x * k, v.z * k); mc.rotate(v.ang); mc.fillStyle = '#ffd34d'; mc.strokeStyle = 'rgba(0,0,0,.6)'; mc.lineWidth = 1; mc.fillRect(-3, -2, 6, 4); mc.strokeRect(-3, -2, 6, 4); mc.restore(); }
      const P = g.plane; if (P.t < C.PLANE.dur) { mc.strokeStyle = 'rgba(255,255,255,.7)'; mc.setLineDash([3, 3]); mc.beginPath(); mc.moveTo(P.sx * k, P.sz * k); mc.lineTo(P.ex * k, P.ez * k); mc.stroke(); mc.setLineDash([]); }
      const px = me.state === 'plane' ? P.x : me.x, pz = me.state === 'plane' ? P.z : me.z;
      mc.save(); mc.translate(px * k, pz * k); mc.rotate(me.ang); mc.fillStyle = '#f2b84b'; mc.strokeStyle = '#000'; mc.lineWidth = 1.2; mc.beginPath(); mc.moveTo(6, 0); mc.lineTo(-4, -4); mc.lineTo(-2, 0); mc.lineTo(-4, 4); mc.closePath(); mc.fill(); mc.stroke(); mc.restore();
    }
  };
})();
