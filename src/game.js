'use strict';
// 게임 진행: 장면·빛·카메라, 한 판 시작·갱신·끝, 비행기·낙하산, 자기장, 조준, 화면 전환, 기록
(() => {
  const T = window.THREE, C = LZ.CFG, U = LZ.U, W = LZ.W, K = LZ.K, M = LZ.M;
  const $ = id => document.getElementById(id);
  let renderer, scene, camera, sun, hemi, planeMesh, quality = 'high', last = performance.now(), raf = 0;
  const ray = new T.Raycaster(), ndc = new T.Vector2(), aimPlane = new T.Plane(new T.Vector3(0, 1, 0), 0), hitP = new T.Vector3();
  const camPos = new T.Vector3(), camLook = new T.Vector3(), seat = new T.Vector3(), lead = { x: 0, z: 0 };

  /* ---------- 기록 ---------- */
  const SAVE = 'lastzone3d-v1';
  const loadRec = () => { try { const r = JSON.parse(localStorage.getItem(SAVE) || '{}'); return { games: r.games | 0, wins: r.wins | 0, best: r.best | 0, kills: r.kills | 0, maxKills: r.maxKills | 0, diff: [0, 1, 2].includes(r.diff) ? r.diff : 1, quality: r.quality === 'low' || r.quality === 'high' ? r.quality : null }; } catch (e) { return { games: 0, wins: 0, best: 0, kills: 0, maxKills: 0, diff: 1, quality: null }; } };
  const saveRec = r => { try { localStorage.setItem(SAVE, JSON.stringify(r)); } catch (e) {} };
  let rec = loadRec();
  quality = rec.quality || (LZ.I.isTouch && (navigator.hardwareConcurrency || 4) <= 6 ? 'low' : 'high');

  /* ---------- 렌더러·장면 (화질이 바뀌면 다시 만든다) ---------- */
  function setupRenderer() {
    const Q = C.QUALITY[quality];
    if (renderer) { renderer.dispose(); renderer.domElement.remove(); }
    renderer = new T.WebGLRenderer({ antialias: Q.aa, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(Q.pixel, devicePixelRatio || 1));
    renderer.shadowMap.enabled = !!Q.shadow; renderer.shadowMap.type = T.PCFSoftShadowMap;
    // 영화식 톤 매핑(ACES)은 비교 촬영(12-09)에서 저폴리곤의 밝은 색을 바래게 해 끈다. C.LOOK.tone 을 켜면 다시 쓸 수 있다
    renderer.toneMapping = C.LOOK.tone ? T.ACESFilmicToneMapping : T.NoToneMapping; renderer.toneMappingExposure = C.LOOK.exposure;
    renderer.domElement.id = 'gl'; renderer.domElement.setAttribute('aria-label', '라스트 존 게임 화면');
    document.body.prepend(renderer.domElement);
    M.setQuality(Q); M.shadowOn = !!Q.shadow;
    LZ.I.bind(document.getElementById('overlay'), press);
    resize();
  }
  function setupScene() {
    scene = new T.Scene();
    scene.background = new T.Color(C.LOOK.fog); scene.fog = new T.Fog(C.LOOK.fog, 60, 190);
    camera = new T.PerspectiveCamera(50, innerWidth / innerHeight, .5, 600);
    hemi = new T.HemisphereLight(0xcfe6ff, 0x4a5a32, .5 * C.LOOK.light); scene.add(hemi);
    makeSky();
    sun = new T.DirectionalLight(0xfff1d6, .78 * C.LOOK.light); sun.position.set(60, 90, 40); scene.add(sun); scene.add(sun.target);
    const Q = C.QUALITY[quality];
    if (Q.shadow) { sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); const s = sun.shadow.camera; s.left = -38; s.right = 38; s.top = 38; s.bottom = -38; s.near = 10; s.far = 220; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; }
    scene.add(new T.AmbientLight(0xffffff, .08));
  }
  // 하늘: 큰 구 안쪽에 위는 짙은 파랑, 지평선은 안개색으로 이어지는 그라데이션과 해 빛무리. 구름은 낮은 다면체 뭉치
  let sky = null, clouds = null;
  function makeSky() {
    const L = C.LOOK, sunDir = new T.Vector3(60, 90, 40).normalize();
    const mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { top: { value: new T.Color(L.skyTop) }, mid: { value: new T.Color(L.skyMid) }, hor: { value: new T.Color(L.fog) }, sunDir: { value: sunDir } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunDir; varying vec3 vDir; void main(){ float h = clamp(vDir.y, -1.0, 1.0); vec3 c = h > 0.0 ? mix(mix(hor, mid, smoothstep(0.0, .25, h)), top, smoothstep(.25, .9, h)) : hor; float s = max(dot(normalize(vDir), sunDir), 0.0); c += vec3(1.0, .92, .75) * (pow(s, 600.0) * 1.6 + pow(s, 12.0) * .18); gl_FragColor = vec4(c, 1.0); }' });
    sky = new T.Mesh(new T.SphereGeometry(520, 24, 14), mat); sky.userData.sky = true; sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
    // 구름: 여러 개의 다면체를 납작하게 모은 뭉치. 높이 떠서 천천히 흐른다
    // 한 번에 그리는 반복 물체(InstancedMesh) 하나로 모든 구름 조각을 그린다
    const cm = new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8a96a6, flatShading: true, fog: false });
    const blobs = []; for (let i = 0; i < 16; i++) { const n = 3 + (i % 4), cx = U.rr(-150, C.WORLD + 150), cy = U.rr(105, 135), cz = U.rr(-150, C.WORLD + 150), ry = U.rr(0, 6.3); for (let k = 0; k < n; k++) { const lx = (k - n / 2) * 5.5 + U.rr(-1.5, 1.5), lz = U.rr(-3, 3); blobs.push({ x: cx + Math.cos(ry) * lx - Math.sin(ry) * lz, y: cy + U.rr(-1, 1.5), z: cz + Math.sin(ry) * lx + Math.cos(ry) * lz, s: [U.rr(5, 8), U.rr(2.5, 3.8), U.rr(4, 6)], r: ry }); } }
    clouds = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), cm, blobs.length); clouds.userData.sky = true; clouds.userData.blobs = blobs; clouds.frustumCulled = false;
    scene.add(clouds); placeClouds(0);
  }
  const cM = new T.Matrix4(), cQ = new T.Quaternion(), cE = new T.Euler(), cV = new T.Vector3(), cS = new T.Vector3();
  function placeClouds(dt) {
    const bl = clouds.userData.blobs;
    bl.forEach((b, i) => { b.x += dt * 1.6; if (b.x > C.WORLD + 170) b.x -= C.WORLD + 340; cM.compose(cV.set(b.x, b.y, b.z), cQ.setFromEuler(cE.set(0, b.r, 0)), cS.set(b.s[0], b.s[1], b.s[2])); clouds.setMatrixAt(i, cM); });
    clouds.instanceMatrix.needsUpdate = true;
  }
  function resize() {
    if (!renderer) return;
    renderer.setSize(innerWidth, innerHeight); if (camera) { camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 62 : 50; camera.updateProjectionMatrix(); }
    LZ.H.resize();
  }
  window.addEventListener('resize', resize);
  document.addEventListener('fullscreenchange', () => setTimeout(resize, 60));

  /* ---------- 한 판 시작 ---------- */
  function newGame() {
    setupScene();
    M.makeTextures();
    const seed = (Math.random() * 2 ** 31) | 0;
    W.build(scene, seed);
    U.R = Math.random;
    LZ.FX.init(scene, C.QUALITY[quality].fx);
    const g = LZ.game = {
      t: 0, fighters: [], bullets: [], items: [], nums: [], alive: C.PLAYERS, over: false, paused: false, shake: 0, hitMark: 0, prompt: null, endAt: 0, endWin: false, aliveTime: 0,
      zone: { cx: W.CX, cz: W.CZ, r: C.ZONE_START, nx: W.CX, nz: W.CZ, nr: 0, ox: 0, oz: 0, or: 0, phase: 0, timer: 0, shrinking: false, dps: 0, total: 1 },
      press, sound
    };
    const me = K.newFighter('나', 0x3f6f8f, false, true); g.me = me; g.fighters.push(me);
    const names = C.NAMES.slice().sort(() => U.R() - .5);
    for (let i = 1; i < C.PLAYERS; i++) { const f = K.newFighter(names[i % names.length], C.UNIFORMS[i % C.UNIFORMS.length], true, false); f.skill = C.DIFF[diff]; f.style = C.STYLES[U.pickW([['rush', 3], ['balanced', 5], ['camper', 2]])]; f.jumpAt = U.rr(.18, .85); g.fighters.push(f); }
    for (const f of g.fighters) { f.model = M.person(f.uniform, f.isMe); f.model.root.visible = false; scene.add(f.model.root); f.chuteMesh = M.chute(); f.chuteMesh.visible = false; scene.add(f.chuteMesh); }
    const a = U.rr(0, U.TAU), R0 = 190;
    g.plane = { sx: W.CX + Math.cos(a) * R0, sz: W.CZ + Math.sin(a) * R0, ex: W.CX - Math.cos(a + U.rr(-.4, .4)) * R0, ez: W.CZ - Math.sin(a + U.rr(-.4, .4)) * R0, t: 0, x: 0, z: 0 };
    g.plane.x = g.plane.sx; g.plane.z = g.plane.sz;
    planeMesh = M.plane(); scene.add(planeMesh);
    g.zone.timer = C.ZONES[0][0] + 15; g.zone.dps = C.ZONES[0][3]; nextCircle();
    spawnLoot();
    LZ.V.spawn(scene);
    LZ.E.init(scene);
    camPos.set(g.plane.x, C.PLANE.alt + 20, g.plane.z + 20);
    LZ.H.bakeMinimap(); LZ.H.clear();
  }
  function nextCircle() {
    const z = LZ.game.zone, nr = C.ZONES[z.phase][2], ang = U.rr(0, U.TAU), d = U.R() * Math.max(0, (z.r - nr) * .8);
    z.nx = z.cx + Math.cos(ang) * d; z.nz = z.cz + Math.sin(ang) * d; z.nr = nr;
    const k = Math.sqrt(U.d2(z.nx, z.nz, W.CX, W.CZ)), lim = C.ISLAND - nr * .5;
    if (k > lim) { z.nx = W.CX + (z.nx - W.CX) * lim / k; z.nz = W.CZ + (z.nz - W.CZ) * lim / k; }
  }
  function randomLoot() {
    const k = U.pickW([['gun', 42], ['ammo', 24], ['armor', 15], ['band', 14], ['kit', 5], ['drink', 8]]);
    if (k === 'gun') return { t: 'gun', gun: U.pickW([['pistol', 24], ['smg', 16], ['shotgun', 14], ['rifle', 13], ['sniper', 4]]) };
    if (k === 'ammo') { const am = U.pickW([['light', 5], ['heavy', 4], ['shell', 2]]); return { t: 'ammo', ammo: am, n: am === 'shell' ? 10 : 30 }; }
    if (k === 'armor') return { t: 'armor', lv: U.pickW([[1, 10], [2, 5], [3, 1.5]]) };
    return { t: k, n: k === 'band' ? 3 : 1 };
  }
  function spawnLoot() {
    for (const b of W.buildings) { const n = U.ri(4, 7); for (let i = 0; i < n; i++) K.addItem(b.x + U.rr(1.2, b.w - 1.2), b.z + U.rr(1.2, b.d - 1.2), randomLoot()); }
    for (let i = 0, tries = 0; i < 60 && tries < 2000; tries++) { const x = U.rr(0, C.WORLD), z = U.rr(0, C.WORLD); if (!W.onIsland(x, z, 10)) continue; K.addItem(x, z, randomLoot()); i++; }
  }
  // 바닥 물건의 3D 모양: 새로 생긴 것만 만든다
  function syncItems(dt) {
    const g = LZ.game;
    for (const it of g.items) {
      if (!it.mesh) { it.mesh = M.item(it); it.mesh.position.set(it.x, W.height(it.x, it.z), it.z); scene.add(it.mesh); }
      // 멀리 있는 물건은 그리지 않는다 (안개 속이라 어차피 잘 안 보임)
      const near = U.d2(it.x, it.z, g.me.x, g.me.z) < 75 * 75 || g.me.state !== 'ground'; it.mesh.visible = near; if (!near) continue;
      const s = it.mesh.userData.spin; s.rotation.y += dt * 1.6; s.position.y = .55 + Math.sin(g.t * 2.5 + it.id * 9) * .08;
    }
  }

  /* ---------- 입력 동작 ---------- */
  function press(id) {
    const g = LZ.game; if (!g) return;
    if (id === 'pause') return togglePause();
    if (g.paused || g.over) return;
    const me = g.me; if (!me.alive) return;
    if (id === 'jump') { if (me.state === 'plane') jumpOut(me); return; }
    if (me.state !== 'ground') return;
    if (id === 'reload') K.startReload(me);
    else if (id === 'swap') K.switchGun(me, 1 - me.cur);
    else if (id === 'g0' || id === 'g1') K.switchGun(me, +id[1]);
    else if (id === 'band' || id === 'kit' || id === 'drink') { if (me.car) LZ.H.toast('운전 중에는 쓸 수 없어요. 내린 뒤 사용하세요'); else K.useMed(me, id); }
    else if (id === 'pick') { if (me.car) LZ.V.exit(me); else if (g.prompt && g.prompt.t === 'car') LZ.V.enter(me, g.prompt.v); else K.manualPickup(me); }
  }
  function sound(kind, from) {
    const me = LZ.game.me; let v = 1;
    if (from && from !== me) { const d = Math.sqrt(U.d2(from.x, from.z, me.x, me.z)); if (d > 110) return; v = Math.max(.05, 1 - d / 110) * .7; }
    LZ.A.play(kind, v);
  }
  function jumpOut(f) {
    const P = LZ.game.plane; f.state = 'chute'; f.chute = C.CHUTE; f.x = P.x + U.rr(-2, 2); f.z = P.z + U.rr(-2, 2); f.y = C.PLANE.alt;
    if (!f.bot) { LZ.A.play('jump'); LZ.H.toast('낙하산 펼침! 이동해서 내릴 곳을 고르세요'); }
  }

  /* ---------- 갱신 ---------- */
  function updateFighter(f, dt) {
    const g = LZ.game;
    if (!f.alive) { M.pose(f.model, f, dt); return; }
    const ai = f.bot || g.autopilot;
    if (f.state === 'plane') { if (ai && g.plane.t / C.PLANE.dur > f.jumpAt) jumpOut(f); if (g.plane.t >= C.PLANE.dur) jumpOut(f); return; }
    if (f.state === 'chute') {
      f.chute -= dt; let mx = 0, mz = 0;
      if (ai) { if (!f.wander) f.wander = LZ.B.landingSpot(f); mx = f.wander.x - f.x; mz = f.wander.z - f.z; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } else mx = mz = 0; }
      else [mx, mz] = LZ.I.moveVec();
      f.x = U.clamp(f.x + mx * 14 * dt, 5, C.WORLD - 5); f.z = U.clamp(f.z + mz * 14 * dt, 5, C.WORLD - 5);
      const gy = W.height(f.x, f.z), k = Math.max(0, f.chute / C.CHUTE); f.y = U.lerp(gy, C.PLANE.alt, k * k);
      f.vx = mx; f.vz = mz; if (Math.hypot(mx, mz) > .1) f.ang = Math.atan2(mz, mx);
      if (f.chute <= 0) { f.state = 'ground'; W.pushOut(f); f.y = W.height(f.x, f.z); f.wander = null; if (!f.bot) { LZ.H.toast('착지! 무기를 주우세요'); LZ.A.play('land'); } }
      return;
    }
    const z = g.zone;
    if (U.d2(f.x, f.z, z.cx, z.cz) > z.r * z.r) { f.zoneAcc += z.dps * dt; if (f.zoneAcc >= 1) { const d = Math.floor(f.zoneAcc); f.zoneAcc -= d; K.hurt(f, d, null, 'zone'); if (!f.alive) return; } }
    if (f.boost > 0) { f.boost = Math.max(0, f.boost - 2.2 * dt); f.hp = Math.min(100, f.hp + (f.boost > 60 ? 1.6 : 1) * dt); }
    f.cool -= dt; f.hurtT -= dt * 1.5;
    if (f.reload > 0) { f.reload -= dt; if (f.reload <= 0) { const gun = K.curGun(f), S = C.GUNS[gun.type], n = Math.min(S.mag - gun.mag, f.ammo[S.ammo]); gun.mag += n; f.ammo[S.ammo] -= n; f.reload = 0; } }
    if (f.use) { f.use.t -= dt; if (f.use.t <= 0) { const Md = C.MEDS[f.use.k]; f.meds[f.use.k]--; if (Md.boost) f.boost = Math.min(100, f.boost + Md.boost); else f.hp = Math.min(100, Math.max(f.hp, Math.min(Md.cap, f.hp + Md.heal))); if (!f.bot) { LZ.H.toast(`${Md.name} 사용 완료`); LZ.A.play('pick'); } f.use = null; } }
    if (ai) LZ.B.think(f, dt); else playerControl(f, dt);
    const human = !f.bot && !g.autopilot;
    if (f.car) { if (human) g.prompt = { t: 'drive', v: f.car }; }
    else { K.autoPickup(f); if (human && !g.prompt) { const v = LZ.V.near(f); if (v) g.prompt = { t: 'car', v }; } }
    if (!f.bot && !f.car && Math.hypot(f.vx, f.vz) > 1) { f.stepT -= dt; if (f.stepT <= 0) { f.stepT = .33; LZ.A.play('step', .5); } }
  }
  function playerControl(f, dt) {
    const I = LZ.I, [mx, mz] = I.moveVec();
    if (f.car) { LZ.V.drive(f, mx, mz); return; }
    K.move(f, mx, mz, dt);
    let fire = false;
    if (I.touch.aim) {
      const dx = I.touch.aim.x - I.touch.aim.ox, dy = I.touch.aim.y - I.touch.aim.oy, d = Math.hypot(dx, dy);
      if (d > 10) { let a = Math.atan2(dy, dx); a = assist(f, a); f.ang = a; fire = d > 24; }
    } else if (!I.isTouch && I.mouse.inside) {
      // 마우스 조준: 화면 좌표를 캐릭터 가슴 높이의 평면에 비춰 바라볼 곳을 찾는다
      ndc.set(I.mouse.x / innerWidth * 2 - 1, -(I.mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
      aimPlane.constant = -(f.y + 1.3); if (ray.ray.intersectPlane(aimPlane, hitP)) f.ang = Math.atan2(hitP.z - f.z, hitP.x - f.x);
      // 마우스가 적의 몸 가까이(화면 30px 안)에 있으면 그 적을 정확히 겨눈다 (언덕 위·아래 높이 차로 빗나가지 않게)
      const t = mouseTarget(f); if (t) f.ang = Math.atan2(t.z - f.z, t.x - f.x);
      fire = I.mouse.down;
    } else if (Math.hypot(mx, mz) > .2) f.ang = Math.atan2(mz, mx);
    if (fire && f.cool <= 0 && f.reload <= 0 && K.curGun(f)) K.fire(f);
  }
  const chest = new T.Vector3();
  function mouseTarget(f) {
    let best = null, bd = 30 * 30;
    for (const o of LZ.game.fighters) {
      if (o === f || !o.alive || o.state !== 'ground' || U.d2(f.x, f.z, o.x, o.z) > 90 * 90) continue;
      chest.set(o.x, o.y + 1.1, o.z).project(camera); if (chest.z > 1) continue;
      const sx = (chest.x * .5 + .5) * innerWidth, sy = (-chest.y * .5 + .5) * innerHeight, d = (sx - LZ.I.mouse.x) ** 2 + (sy - LZ.I.mouse.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  // 휴대폰 조준 보정: 조준 방향 12도 안의 보이는 적에게 살짝 붙는다
  function assist(f, a) {
    let best = null, bd = .21;
    for (const o of LZ.game.fighters) { if (o === f || !o.alive || o.state !== 'ground' || U.d2(f.x, f.z, o.x, o.z) > 60 * 60) continue; const da = Math.abs(U.angDiff(a, Math.atan2(o.z - f.z, o.x - f.x))); if (da < bd && W.canSee(f, o)) { bd = da; best = o; } }
    return best ? a + U.angDiff(a, Math.atan2(best.z - f.z, best.x - f.x)) * .6 : a;
  }
  function updateZone(dt) {
    const z = LZ.game.zone; z.timer -= dt;
    if (!z.shrinking && z.timer <= 0) { z.shrinking = true; z.timer = C.ZONES[z.phase][1]; z.total = z.timer; z.ox = z.cx; z.oz = z.cz; z.or = z.r; LZ.H.toast('자기장이 좁아집니다!'); LZ.A.play('zone'); }
    else if (z.shrinking) {
      const k = 1 - Math.max(0, z.timer) / z.total; z.cx = U.lerp(z.ox, z.nx, k); z.cz = U.lerp(z.oz, z.nz, k); z.r = U.lerp(z.or, z.nr, k);
      if (z.timer <= 0) { z.shrinking = false; if (z.phase < C.ZONES.length - 1) { z.phase++; z.timer = C.ZONES[z.phase][0]; z.dps = C.ZONES[z.phase][3]; nextCircle(); LZ.H.toast('다음 안전지대가 표시됐어요'); } else z.timer = 9999; }
    }
  }
  function update(dt) {
    const g = LZ.game; g.t += dt;
    const P = g.plane;
    if (P.t < C.PLANE.dur + 3) { P.t += dt; const k = P.t / C.PLANE.dur; P.x = U.lerp(P.sx, P.ex, k); P.z = U.lerp(P.sz, P.ez, k); }
    if (g.fighters.every(f => f.state !== 'plane')) updateZone(dt);
    for (const f of g.fighters) updateFighter(f, dt);
    LZ.V.update(dt);
    LZ.E.update(dt);
    K.updateBullets(dt);
    for (let i = g.nums.length - 1; i >= 0; i--) { g.nums[i].t -= dt; if (g.nums[i].t <= 0) g.nums.splice(i, 1); }
    g.hitMark -= dt; g.shake *= Math.pow(.01, dt);
    if (g.me.alive) g.aliveTime = g.t;
    if (g.endAt && g.t >= g.endAt) endGame(g.endWin);
  }
  // 그리기 준비: 모델 위치·자세, 카메라, 자기장 벽, 그림자 범위
  function syncScene(dt) {
    const g = LZ.game, me = g.me, P = g.plane;
    planeMesh.visible = P.t < C.PLANE.dur + 3;
    planeMesh.position.set(P.x, C.PLANE.alt + 3, P.z); planeMesh.rotation.y = Math.atan2(P.ex - P.sx, P.ez - P.sz);
    for (const f of g.fighters) {
      const Mo = f.model, show = f.state !== 'plane';
      Mo.root.visible = show && (f.alive || Mo.deadT < 1 || true);
      if (!show) continue;
      if (f.alive && f.state === 'ground') { const want = f.car ? null : K.curGun(f); M.setGun(Mo, want ? want.type : null); M.setArmor(Mo, f.armor); }
      if (f.car) { seat.set(-.36, .55, -.12); f.car.mesh.localToWorld(seat); Mo.root.position.copy(seat); } else Mo.root.position.set(f.x, f.y, f.z);
      Mo.yaw.rotation.y = Math.PI / 2 - f.ang;
      M.pose(Mo, f, dt);
      f.chuteMesh.visible = f.alive && f.state === 'chute'; if (f.chuteMesh.visible) { f.chuteMesh.position.set(f.x, f.y, f.z); f.chuteMesh.rotation.y = Math.PI / 2 - f.ang; }
    }
    syncItems(dt);
    LZ.V.sync();
    const z = g.zone; W.zoneWall.scale.set(Math.max(.1, z.r), 1, Math.max(.1, z.r)); W.zoneWall.position.set(z.cx, 20, z.cz);
    W.zoneNext.visible = z.nr > 0; W.zoneNext.scale.set(Math.max(.1, z.nr), 1, Math.max(.1, z.nr)); W.zoneNext.position.set(z.nx, 2.6, z.nz);
    W.updateRoofs(me.alive && me.state === 'ground' ? me.x : -999, me.z);
    // 카메라: 위에서 비스듬히 따라간다. 하늘에서는 멀리, 저격소총이면 조금 멀리
    let tx = me.state === 'plane' ? P.x : me.x, tz = me.state === 'plane' ? P.z : me.z; const ty = me.state === 'plane' ? C.PLANE.alt : me.y;
    if (me.car) { lead.x = U.lerp(lead.x, me.car.speed * Math.cos(me.car.ang) * .55, Math.min(1, dt * 3)); lead.z = U.lerp(lead.z, me.car.speed * Math.sin(me.car.ang) * .55, Math.min(1, dt * 3)); } else { lead.x *= Math.max(0, 1 - dt * 3); lead.z *= Math.max(0, 1 - dt * 3); }
    tx += lead.x; tz += lead.z;   // 운전 중에는 달리는 쪽을 더 넓게 보이게 앞을 본다
    const gun = K.curGun(me), mul = me.state !== 'ground' ? C.CAM.airMul : me.car ? C.CAM.carMul : gun && gun.type === 'sniper' ? C.CAM.sniperMul : 1;
    const portrait = innerWidth < innerHeight ? .9 : 1;
    camPos.lerp(new T.Vector3(tx, ty + C.CAM.height * mul * portrait, tz + C.CAM.back * mul * portrait), Math.min(1, dt * (me.car ? 8 : 5)));
    camLook.lerp(new T.Vector3(tx, ty + 1, tz), Math.min(1, dt * 8));
    camera.position.copy(camPos); if (g.shake > .01) camera.position.add(new T.Vector3((Math.random() - .5) * g.shake, (Math.random() - .5) * g.shake, (Math.random() - .5) * g.shake));
    camera.lookAt(camLook);
    sun.position.set(tx + 40, ty + 80, tz + 30); sun.target.position.set(tx, ty, tz);
    if (sky) sky.position.copy(camera.position);
    if (clouds && dt > 0) placeClouds(dt);
    if (W.windTime) W.windTime.value += dt;
    LZ.FX.update(dt, W.height);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const g = LZ.game; if (!g) return;
    if (!g.paused && !g.over) update(dt);
    syncScene(g.paused ? 0 : dt);
    renderer.render(scene, camera);
    LZ.H.update(g, camera, g.paused ? 0 : dt);
  }

  /* ---------- 화면 전환 ---------- */
  let diff = rec.diff;
  function showMenu() {
    $('stats').innerHTML = `<div><b>${rec.games}</b>판</div><div><b>${rec.wins}</b>번 우승</div><div><b>${rec.best ? '#' + rec.best : '-'}</b>최고 순위</div><div><b>${rec.maxKills}</b>한 판 최다 킬</div>`;
    document.querySelectorAll('[data-diff]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.diff === diff)));
    document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === quality)));
  }
  function startGame() {
    LZ.A.unlock();
    rec.diff = diff; rec.quality = quality; saveRec(rec);
    if (LZ.I.isTouch && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    if (!renderer || renderer.__q !== quality) { setupRenderer(); renderer.__q = quality; }
    if (LZ.game) disposeGame();
    newGame(); LZ.I.reset();
    ['menu', 'result', 'pause'].forEach(id => { $(id).hidden = true; });
    $('hud').hidden = false;
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function disposeGame() {
    LZ.V.clearSound();
    if (scene) scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map && !Object.values(M.tex).includes(m.map)) m.map.dispose(); m.dispose(); }); });
    for (const t of Object.values(M.tex)) t.dispose();
    LZ.game = null;
  }
  function endGame(won) {
    const g = LZ.game; if (!g || g.over) return; g.over = true; LZ.V.clearSound();
    const me = g.me; if (won) me.place = 1;
    rec.games++; if (won) rec.wins++; if (!rec.best || me.place < rec.best) rec.best = me.place; rec.kills += me.kills; rec.maxKills = Math.max(rec.maxKills, me.kills); saveRec(rec);
    if (won) LZ.A.play('win');
    $('resTitle').textContent = won ? '최후의 1인! 우승!' : me.place <= 4 ? '아깝다! 상위권' : '탈락';
    $('resPlace').innerHTML = `#${me.place}<small> / ${C.PLAYERS}</small>`;
    const m = Math.floor(g.aliveTime / 60), s = Math.floor(g.aliveTime % 60);
    $('resStats').innerHTML = `<div><b>${me.kills}</b>처치</div><div><b>${Math.round(me.dmg)}</b>준 피해</div><div><b>${m}:${String(s).padStart(2, '0')}</b>생존 시간</div><div><b>${C.DIFF[diff].name}</b>난이도</div>`;
    LZ.I.reset(); $('result').hidden = false; $('again').focus();
    LZ.H.announce(won ? '우승했습니다' : `${me.place}위로 탈락했습니다`);
  }
  function togglePause() {
    const g = LZ.game; if (!g || g.over) return;
    g.paused = !g.paused; $('pause').hidden = !g.paused; LZ.I.reset(); if (g.paused) LZ.V.clearSound();
    if (g.paused) $('resume').focus();
  }
  function toMenu() { LZ.V.clearSound(); if (LZ.game) LZ.game.over = true; ['result', 'pause'].forEach(id => { $(id).hidden = true; }); $('hud').hidden = true; $('menu').hidden = false; showMenu(); $('play').focus(); }
  LZ.boot = () => {
    LZ.H.init();
    $('play').addEventListener('click', startGame); $('again').addEventListener('click', startGame);
    $('toMenu').addEventListener('click', toMenu); $('resume').addEventListener('click', togglePause); $('quit').addEventListener('click', toMenu);
    document.querySelectorAll('[data-diff]').forEach(b => b.addEventListener('click', () => { diff = +b.dataset.diff; showMenu(); }));
    document.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => { quality = b.dataset.q; showMenu(); }));
    document.addEventListener('visibilitychange', () => { const g = LZ.game; if (document.hidden && g && !g.over && !g.paused) togglePause(); });
    showMenu(); $('play').focus();
    if ('serviceWorker' in navigator && !/[?&]test\b/.test(location.search) && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    if (/[?&]test\b/.test(location.search)) LZ.test = { setAutopilot(on, d = 1) { const g = LZ.game; g.autopilot = !!on; const me = g.me; me.skill = C.DIFF[d]; me.style = C.STYLES.balanced; me.jumpAt = U.rr(.2, .8); }, startGame, update, press, endGame, togglePause, get camera() { return camera; }, get renderer() { return renderer; }, get scene() { return scene; }, setQuality: q => { quality = q; }, setDiff: d => { diff = d; } };
  };
})();
