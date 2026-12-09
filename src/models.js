'use strict';
// 모델: 코드로 만드는 저폴리곤 사람·총·소품과 재질·질감. 외부 파일 없음
(() => {
  const T = window.THREE, M = LZ.M = {};
  let Q = LZ.CFG.QUALITY.high;
  M.setQuality = q => { Q = q; };
  // 재질: 높은 화질은 Standard(빛 반사), 낮은 화질은 Lambert(가벼움). 저폴리곤 느낌을 위해 면을 나눠 칠한다
  M.mat = (color, o = {}) => {
    const base = { color, flatShading: o.flat !== false, map: o.map || null, vertexColors: !!o.vc, transparent: !!o.transparent, opacity: o.opacity ?? 1, side: o.side || T.FrontSide };
    return Q.shadow ? new T.MeshStandardMaterial(Object.assign(base, { roughness: o.rough ?? .85, metalness: o.metal ?? 0, emissive: o.emissive || 0 })) : new T.MeshLambertMaterial(Object.assign(base, { emissive: o.emissive || 0 }));
  };
  // 캔버스로 만드는 질감
  function canvasTex(size, draw, repeat = 1) {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4; return t;
  }
  const noise = (g, s, n, cols, rmin, rmax) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const r = rmin + Math.random() * (rmax - rmin); g.fillRect(Math.random() * s, Math.random() * s, r, r); } };
  M.tex = {};
  M.makeTextures = () => {
    M.tex.ground = canvasTex(256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); noise(g, s, 2600, ['rgba(0,0,0,.07)', 'rgba(255,255,255,.12)', 'rgba(0,0,0,.04)'], 1, 3); for (let i = 0; i < 70; i++) { g.strokeStyle = 'rgba(0,0,0,.06)'; g.beginPath(); const x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); g.lineTo(x + Math.random() * 6 - 3, y - 4 - Math.random() * 5); g.stroke(); } }, 70);
    M.tex.wall = canvasTex(128, (g, s) => { g.fillStyle = '#efe9dc'; g.fillRect(0, 0, s, s); noise(g, s, 900, ['rgba(0,0,0,.05)', 'rgba(255,255,255,.2)'], 1, 2); g.fillStyle = 'rgba(80,60,40,.18)'; g.fillRect(0, s - 14, s, 14); g.fillStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < s; y += 32) g.fillRect(0, y, s, 1); });
    M.tex.wood = canvasTex(128, (g, s) => { g.fillStyle = '#b68a57'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 16) { g.fillStyle = `rgba(60,35,15,${.25 + Math.random() * .15})`; g.fillRect(0, y, s, 2); for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(90,55,25,.12)'; g.fillRect(Math.random() * s, y + 3 + Math.random() * 10, 20 + Math.random() * 30, 1); } } g.strokeStyle = 'rgba(50,30,10,.55)'; g.lineWidth = 6; g.strokeRect(3, 3, s - 6, s - 6); g.beginPath(); g.moveTo(6, 6); g.lineTo(s - 6, s - 6); g.stroke(); });
    M.tex.floor = canvasTex(128, (g, s) => { g.fillStyle = '#a7855f'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 21) { g.fillStyle = 'rgba(40,25,10,.35)'; g.fillRect(0, y, s, 2); g.fillRect(((y / 21) % 2) * 64 + 20, y, 2, 21); } noise(g, s, 500, ['rgba(0,0,0,.05)'], 1, 2); }, 1);
    M.tex.roof = canvasTex(128, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 16) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y + 13, s, 3); for (let x = (y / 16 % 2) * 16; x < s; x += 32) { g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x, y, 2, 16); } } });
  };
  // 형태 도우미: 메시를 만들고 위치를 둔다
  const box = (w, h, d, m) => new T.Mesh(new T.BoxGeometry(w, h, d), m);
  const cyl = (rt, rb, h, m, seg = 7) => new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), m);
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const shadowAll = (g, cast = true) => g.traverse(o => { if (o.isMesh) { o.castShadow = cast && !!Q.shadow; o.receiveShadow = !!Q.shadow; } });
  M.shadowAll = shadowAll;

  /* ---------- 총: 몸체·손잡이·개머리판·총열·탄창·조준부를 무기마다 다르게. 앞쪽이 +Z ---------- */
  const SPEC = {
    pistol:  { body: [.05, .08, .2], barrel: .06, bl: .04, stock: 0, mag: [.035, .1, .045], sight: 'iron', grip: [.04, .1, .05] },
    smg:     { body: [.07, .1, .36], barrel: .14, bl: .05, stock: .16, mag: [.04, .2, .05], sight: 'red', grip: [.045, .11, .05] },
    shotgun: { body: [.07, .09, .5], barrel: .32, bl: .06, stock: .26, mag: 0, sight: 'iron', grip: [.045, .11, .05], pump: true },
    rifle:   { body: [.07, .11, .52], barrel: .3, bl: .045, stock: .28, mag: [.045, .2, .07], sight: 'red', grip: [.045, .12, .05] },
    sniper:  { body: [.07, .1, .62], barrel: .5, bl: .04, stock: .32, mag: [.045, .1, .08], sight: 'scope', grip: [.045, .12, .05] }
  };
  M.gun = (type) => {
    const S = SPEC[type], C = LZ.CFG.GUNS[type], g = new T.Group();
    const metal = M.mat(0x2b2e31, { rough: .5, metal: .4 }), accent = M.mat(C.color, { rough: .7 }), dark = M.mat(0x1a1b1c, { rough: .6, metal: .3 });
    const [bw, bh, bd] = S.body;
    g.add(at(box(bw, bh, bd, accent), 0, 0, 0));                                   // 몸체
    g.add(at(box(bw * .8, bh * .35, bd * .9, metal), 0, bh * .55, -bd * .02));     // 윗덮개
    const br = cyl(S.bl * .5, S.bl * .5, S.barrel, metal, 6); br.rotation.x = Math.PI / 2; g.add(at(br, 0, bh * .15, bd / 2 + S.barrel / 2)); // 총열
    g.add(at(box(S.bl * 1.6, S.bl * 1.4, .05, dark), 0, bh * .15, bd / 2 + S.barrel)); // 총구
    const gp = box(S.grip[0], S.grip[1], S.grip[2], dark); gp.rotation.x = .3; g.add(at(gp, 0, -bh * .5 - S.grip[1] * .4, -bd * .15)); // 손잡이
    if (S.mag) { const mg = box(S.mag[0], S.mag[1], S.mag[2], dark); mg.rotation.x = -.15; g.add(at(mg, 0, -bh * .5 - S.mag[1] * .45, bd * .14)); g.userData.mag = mg; }
    if (S.stock) { g.add(at(box(bw * .8, bh * 1.1, S.stock, accent), 0, -bh * .1, -bd / 2 - S.stock / 2)); g.add(at(box(bw * .9, bh * 1.4, .04, dark), 0, -bh * .15, -bd / 2 - S.stock)); }
    if (S.pump) g.add(at(box(bw * 1.2, bh * .7, .14, dark), 0, -bh * .2, bd / 2 + .08));
    if (S.sight === 'red') g.add(at(box(.04, .05, .07, dark), 0, bh * .85, .02));
    if (S.sight === 'iron') g.add(at(box(.015, .03, .015, dark), 0, bh * .8, bd * .4));
    if (S.sight === 'scope') { const sc = cyl(.03, .03, .26, dark, 8); sc.rotation.x = Math.PI / 2; g.add(at(sc, 0, bh * 1.05, 0)); for (const z of [-.13, .13]) { const lens = cyl(.038, .038, .03, metal, 8); lens.rotation.x = Math.PI / 2; g.add(at(lens, 0, bh * 1.05, z)); } }
    const muzzle = new T.Object3D(); muzzle.position.set(0, bh * .15, bd / 2 + S.barrel + .05); g.add(muzzle); g.userData.muzzle = muzzle;
    g.userData.len = bd / 2 + S.barrel;
    return g;
  };

  /* ---------- 사람: 골반·허리·몸통·조끼·배낭·머리·헬멧·팔(어깨·팔꿈치)·다리(엉덩이·무릎)·군화 ---------- */
  M.person = (uniform, isMe) => {
    const skin = M.mat(isMe ? 0xe8bf98 : [0xe0b48c, 0xc99872, 0xa8754f, 0xf0c9a5][Math.floor(Math.random() * 4)]);
    const cloth = M.mat(uniform), clothDark = M.mat(new T.Color(uniform).multiplyScalar(.7).getHex());
    const vest = M.mat(isMe ? 0x3d4a3a : 0x3b3f45), gear = M.mat(0x2a2c2e, { rough: .6 }), boot = M.mat(0x2c241e);
    const helmetMat = M.mat(isMe ? 0xf2b84b : new T.Color(uniform).multiplyScalar(.82).getHex(), { rough: .55 });
    const plate = M.mat(0x7fb6e6, { rough: .4, metal: .2 });
    const root = new T.Group(), yaw = new T.Group(); root.add(yaw);
    const hips = at(new T.Group(), 0, .95, 0); yaw.add(hips);
    hips.add(at(box(.34, .2, .22, clothDark), 0, 0, 0));
    hips.add(at(box(.36, .06, .24, gear), 0, .07, 0));                                    // 허리띠
    for (const x of [-.12, .12]) hips.add(at(box(.07, .09, .06, gear), x, .02, .14));   // 탄창 주머니
    const spine = at(new T.Group(), 0, .1, 0); hips.add(spine);
    spine.add(at(box(.38, .44, .22, cloth), 0, .24, 0));                                  // 몸통
    spine.add(at(box(.42, .34, .27, vest), 0, .26, 0));                                   // 조끼
    for (const x of [-.11, 0, .11]) spine.add(at(box(.08, .1, .04, gear), x, .17, .15)); // 조끼 앞 주머니
    const plateF = at(box(.3, .24, .03, plate), 0, .3, .15); spine.add(plateF);           // 방탄판 (조끼 단계 색)
    spine.add(at(box(.3, .34, .14, gear), 0, .28, -.19));                                 // 배낭
    spine.add(at(box(.26, .08, .16, clothDark), 0, .47, -.19));                           // 배낭 덮개
    spine.add(at(box(.16, .07, .14, skin), 0, .48, 0));                                   // 목
    const head = at(new T.Group(), 0, .6, 0); spine.add(head);
    const skull = new T.Mesh(new T.IcosahedronGeometry(.13, 1), skin); skull.scale.set(1, 1.08, 1.02); head.add(skull);
    const hel = new T.Mesh(new T.SphereGeometry(.155, 9, 6, 0, Math.PI * 2, 0, Math.PI * .55), helmetMat); hel.position.y = .02; head.add(hel);
    head.add(at(box(.3, .025, .3, helmetMat), 0, .015, 0));                               // 헬멧 챙
    head.add(at(box(.17, .045, .03, M.mat(0x1d2226, { rough: .3 })), 0, -.01, .125));     // 눈가리개
    head.add(at(box(.06, .04, .04, skin), 0, -.07, .12));                                 // 코·턱
    const limb = (side) => {
      const sh = at(new T.Group(), side * .25, .42, 0); spine.add(sh);
      sh.add(at(new T.Mesh(new T.IcosahedronGeometry(.075, 0), vest), 0, 0, 0));          // 어깨 보호대
      sh.add(at(cyl(.06, .055, .28, cloth), 0, -.14, 0));
      const el = at(new T.Group(), 0, -.28, 0); sh.add(el);
      el.add(at(cyl(.055, .045, .26, cloth), 0, -.13, 0));
      el.add(at(box(.07, .06, .07, gear), 0, -.24, 0));                                   // 장갑
      const hip = at(new T.Group(), side * .11, -.04, 0); hips.add(hip);
      hip.add(at(cyl(.085, .07, .42, clothDark), 0, -.21, 0));
      hip.add(at(box(.1, .1, .05, gear), side * .02, -.18, .07));                         // 무릎 위 주머니
      const kn = at(new T.Group(), 0, -.42, 0); hip.add(kn);
      kn.add(at(box(.1, .08, .05, gear), 0, 0, .06));                                     // 무릎 보호대
      kn.add(at(cyl(.065, .055, .42, clothDark), 0, -.21, 0));
      kn.add(at(box(.12, .1, .24, boot), 0, -.44, .04));
      return { sh, el, hip, kn };
    };
    const L = limb(-1), Rt = limb(1);
    const gunMount = at(new T.Group(), .1, .3, .3); spine.add(gunMount);
    shadowAll(root);
    const mats = [skin, cloth, clothDark, vest, helmetMat];
    return { root, yaw, hips, spine, head, L, R: Rt, gunMount, plateF, plate, mats, gunObj: null, gunType: null, run: 0, flinch: 0, kick: 0, flash: 0, deadT: 0 };
  };
  // 손에 든 총을 바꾼다 (같은 총이면 그대로)
  M.setGun = (P, type) => {
    if (P.gunType === type) return;
    if (P.gunObj) { P.gunMount.remove(P.gunObj); P.gunObj.traverse(o => o.geometry && o.geometry.dispose()); }
    P.gunType = type; P.gunObj = null;
    if (!type) return;
    P.gunObj = M.gun(type); shadowAll(P.gunObj); P.gunMount.add(P.gunObj);
  };
  M.setArmor = (P, lv) => { P.plateF.visible = lv > 0; if (lv) P.plate.color.setHex(LZ.CFG.ARMOR_COLOR[lv]); };
  // 피격 때 잠깐 붉게
  M.tint = (P, k) => { for (const m of P.mats) m.emissive && m.emissive.setRGB(k * .6, 0, 0); };
  /* 동작: 걷기·달리기(다리·무릎·엉덩이 흔들림), 조준(양팔로 총을 앞으로), 발사 반동, 장전(총 기울이고 왼손이 탄창으로), 회복(총 내리고 양손 앞), 맨손 달리기(팔 흔들기), 피격 움찔, 쓰러짐 */
  M.pose = (P, f, dt) => {
    const sp = Math.min(1, Math.hypot(f.vx, f.vz) / LZ.CFG.SPEED);
    P.run += dt * (5 + sp * 7) * (sp > .05 ? 1 : 0);
    const s = Math.sin(P.run), c = Math.cos(P.run), A = .75 * sp;
    if (!f.alive) { P.deadT = Math.min(1, P.deadT + dt * 2.5); P.yaw.rotation.z = P.deadT * 1.45; P.yaw.position.y = -P.deadT * .25; P.hips.position.y = .95 - P.deadT * .5; return; }
    P.deadT = 0; P.yaw.rotation.z = 0; P.yaw.position.y = 0;
    P.hips.position.y = .95 + Math.abs(c) * .05 * sp;
    P.L.hip.rotation.x = s * A; P.R.hip.rotation.x = -s * A;
    P.L.kn.rotation.x = Math.max(0, -c) * 1.1 * sp + .05; P.R.kn.rotation.x = Math.max(0, c) * 1.1 * sp + .05;
    P.flinch = Math.max(0, P.flinch - dt * 4); P.kick = Math.max(0, P.kick - dt * 9); P.flash = Math.max(0, P.flash - dt);
    P.spine.rotation.set(-.05 * sp - P.kick * .25 + P.flinch * -.3, 0, P.flinch * .35);
    P.head.rotation.x = P.kick * .1;
    const hasGun = !!P.gunObj;
    if (f.use) {               // 회복: 총 내리고 양손 모음
      P.L.sh.rotation.set(-.9, 0, .35); P.L.el.rotation.x = -1.2; P.R.sh.rotation.set(-.9, 0, -.35); P.R.el.rotation.x = -1.2;
      P.gunMount.rotation.set(1.1, 0, 0); P.gunMount.position.set(.18, .1, .18);
    } else if (hasGun && f.reload > 0) { // 장전: 총을 기울이고 왼손이 탄창 쪽으로
      const k = Math.sin((1 - f.reload / LZ.CFG.GUNS[f.guns[f.cur].type].rel) * Math.PI);
      P.R.sh.rotation.set(-1.0, 0, -.1); P.R.el.rotation.x = -.7;
      P.L.sh.rotation.set(-.6 - k * .4, 0, .5); P.L.el.rotation.x = -1.3 + k * .3;
      P.gunMount.rotation.set(.35, 0, -.6 * k - .2); P.gunMount.position.set(.12, .22, .26);
      if (P.gunObj.userData.mag) P.gunObj.userData.mag.position.y = -LZ.CFG.GUNS[f.guns[f.cur].type].mag * 0 - .1 - k * .12;
    } else if (hasGun) {        // 조준: 양팔을 앞으로, 쏠 때 반동
      P.R.sh.rotation.set(-1.25 + P.kick * .25, 0, -.1); P.R.el.rotation.x = -.55;
      P.L.sh.rotation.set(-1.4 + P.kick * .25, 0, .55); P.L.el.rotation.x = -.35;
      P.gunMount.rotation.set(-P.kick * .35, 0, 0); P.gunMount.position.set(.1, .3, .3 - P.kick * .07);
      if (P.gunObj.userData.mag) P.gunObj.userData.mag.position.y = -.1;
    } else {                    // 맨손 달리기: 팔 흔들기
      P.L.sh.rotation.set(-s * A * .9, 0, .08); P.R.sh.rotation.set(s * A * .9, 0, -.08);
      P.L.el.rotation.x = -.3 - sp * .6; P.R.el.rotation.x = -.3 - sp * .6;
    }
    if (f.car) {               // 운전: 앉아서 두 손으로 운전대
      P.hips.position.y = .55; P.L.hip.rotation.x = -1.45; P.R.hip.rotation.x = -1.45; P.L.kn.rotation.x = 1.35; P.R.kn.rotation.x = 1.35;
      const st = (f.car.steerVis || 0) * .25; P.L.sh.rotation.set(-1.05, 0, .3 + st); P.R.sh.rotation.set(-1.05, 0, -.3 + st); P.L.el.rotation.x = -.5; P.R.el.rotation.x = -.5;
      P.spine.rotation.set(-.08, 0, 0);
    }
    if (f.state === 'chute') { P.L.hip.rotation.x = .3; P.R.hip.rotation.x = -.2; P.L.kn.rotation.x = .6; P.R.kn.rotation.x = .4; P.L.sh.rotation.set(-2.6, 0, .3); P.R.sh.rotation.set(-2.6, 0, -.3); P.L.el.rotation.x = 0; P.R.el.rotation.x = 0; }
    M.tint(P, P.flinch);
  };

  /* ---------- 소품 ---------- */
  M.crate = () => { const m = box(1.1, 1.1, 1.1, M.mat(0xffffff, { map: M.tex.wood, flat: false })); return m; };
  M.plane = () => {
    const g = new T.Group(), body = M.mat(0xd9dee2, { rough: .4, metal: .3 }), stripe = M.mat(0xc96a3d);
    const f = cyl(1.3, 1.1, 16, body, 10); f.rotation.x = Math.PI / 2; g.add(f);
    const nose = new T.Mesh(new T.ConeGeometry(1.1, 2.6, 10), body); nose.rotation.x = Math.PI / 2; g.add(at(nose, 0, 0, 9.3));
    g.add(at(box(22, .35, 3.2, body), 0, .3, 1)); g.add(at(box(22.2, .37, .5, stripe), 0, .3, 1.6));
    g.add(at(box(7, .3, 1.8, body), 0, .5, -7.4)); const fin = box(.3, 3, 2, stripe); g.add(at(fin, 0, 1.8, -7.4));
    for (const x of [-5.5, 5.5]) { const e = cyl(.6, .6, 2.4, M.mat(0x3c4043), 8); e.rotation.x = Math.PI / 2; g.add(at(e, x, -.3, 1.8)); }
    shadowAll(g); return g;
  };
  M.chute = () => { const g = new T.Group(); const cm = M.mat(0xe0d6c4, { side: T.DoubleSide }); const can = new T.Mesh(new T.SphereGeometry(1.6, 10, 5, 0, Math.PI * 2, 0, Math.PI * .4), cm); can.position.y = 3.6; g.add(can); for (const x of [-1, 1]) for (const z of [-1, 1]) { const l = cyl(.01, .01, 2.6, M.mat(0x333333), 3); l.position.set(x * .55, 2.3, z * .55); l.rotation.set(z * .35, 0, -x * .35); g.add(l); } g.userData.canopy = cm; return g; };
  // 바닥 물건: 총은 실제 모양, 조끼·회복·탄약은 상자 모양 + 바닥 고리
  // 여러 조각을 색 정보와 함께 한 덩어리로 합친다 (차 한 대를 몇 번 만에 그리게 해서 휴대폰에서도 가볍게)
  M.collapse = (group, mat) => {
    group.updateMatrixWorld(true); const inv = new T.Matrix4().copy(group.matrixWorld).invert(), parts = [];
    group.traverse(o => { if (!o.isMesh) return; const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld)); parts.push([g, o.material.color, o.material.emissive]); });
    let n = 0; for (const [g] of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let k = 0;
    for (const [g, c, em] of parts) { const cnt = g.attributes.position.count; pos.set(g.attributes.position.array, k * 3); nor.set(g.attributes.normal.array, k * 3); const r = Math.min(1, c.r + (em ? em.r : 0)), gg = Math.min(1, c.g + (em ? em.g : 0)), b = Math.min(1, c.b + (em ? em.b : 0)); for (let i = 0; i < cnt; i++) { col[(k + i) * 3] = r; col[(k + i) * 3 + 1] = gg; col[(k + i) * 3 + 2] = b; } k += cnt; g.dispose(); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.computeBoundingSphere();
    return new T.Mesh(geo, mat);
  };
  let itemMat = null;
  M.item = (it) => {
    const g = new T.Group(), spin = new T.Group(); g.add(spin);
    if (it.drop) { const ring = new T.Mesh(new T.RingGeometry(1.1, 1.3, 28), new T.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: .6, side: T.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .05; g.add(ring); g.userData.spin = spin; return g; }   // 보급 상자는 events.js 가 큰 상자를 따로 그린다
    let col = 0xffffff;
    if (it.t === 'gun') { const gun = M.gun(it.gun); gun.scale.setScalar(1.7); gun.rotation.y = Math.PI / 2; spin.add(gun); col = LZ.CFG.GUNS[it.gun].color; }
    else if (it.t === 'armor') { col = LZ.CFG.ARMOR_COLOR[it.lv]; spin.add(box(.42, .5, .16, M.mat(col, { rough: .5 }))); spin.add(at(box(.3, .3, .05, M.mat(0x2a2c2e)), 0, .02, .1)); }
    else if (it.t === 'ammo') { col = 0xe8d9a8; spin.add(box(.34, .22, .22, M.mat(0x5b6b3c))); spin.add(at(box(.3, .04, .2, M.mat(0xe0c060, { metal: .5, rough: .4 })), 0, .13, 0)); }
    else if (it.t === 'box') { col = 0xffd166; const b = box(.8, .55, .55, M.mat(0xc9a14a, { rough: .6 })); spin.add(b); spin.add(at(box(.82, .08, .57, M.mat(0x6b4a12)), 0, .1, 0)); }
    else { col = it.t === 'drink' ? 0x7fd8ff : 0xff7a7a; spin.add(box(.32, it.t === 'kit' ? .26 : .18, it.t === 'drink' ? .14 : .24, M.mat(it.t === 'drink' ? 0x3a8fd9 : 0xf4f1e8))); const cr = M.mat(it.t === 'drink' ? 0xffffff : 0xd94a4a); spin.add(at(box(.18, .05, .01, cr), 0, 0, (it.t === 'drink' ? .07 : .12) + .006)); spin.add(at(box(.05, .18, .01, cr), 0, 0, (it.t === 'drink' ? .07 : .12) + .006)); }
    // 조각을 한 덩어리로 합쳐 물건 하나를 한 번에 그린다 (바닥 물건이 수백 개라 그리기 횟수가 크게 준다)
    if (!itemMat || itemMat.__q !== Q) { itemMat = M.mat(0xffffff, { vc: true, rough: .55, metal: .1 }); itemMat.__q = Q; }
    const one = M.collapse(spin, itemMat); while (spin.children.length) spin.remove(spin.children[0]); spin.add(one);
    spin.position.y = .55;
    const ring = new T.Mesh(new T.RingGeometry(.42, .55, 20), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .55, side: T.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .04; g.add(ring);
    shadowAll(spin); g.userData.spin = spin;
    return g;
  };
})();
