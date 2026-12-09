'use strict';
// 맵: 섬 지형(높낮이·길), 건물(벽·입구·창문·지붕), 엄폐물, 나무·바위·덤불, 물·하늘·빛, 충돌 판정
(() => {
  const T = window.THREE, C = LZ.CFG, U = LZ.U, W = LZ.W = {};
  const CX = C.WORLD / 2, CZ = C.WORLD / 2;
  W.CX = CX; W.CZ = CZ;
  W.walls = []; W.posts = []; W.buildings = []; W.bushes = []; W.roads = [];
  let grid = new Map(), qid = 0;
  const GC = 12, gk = (i, j) => i * 1000 + j;
  function gridAdd(o, x0, z0, x1, z1) { for (let i = Math.floor(x0 / GC); i <= Math.floor(x1 / GC); i++) for (let j = Math.floor(z0 / GC); j <= Math.floor(z1 / GC); j++) { const k = gk(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); } }
  W.query = (x0, z0, x1, z1, out) => {
    out.length = 0; qid++;
    for (let i = Math.floor(Math.min(x0, x1) / GC); i <= Math.floor(Math.max(x0, x1) / GC); i++) for (let j = Math.floor(Math.min(z0, z1) / GC); j <= Math.floor(Math.max(z0, z1) / GC); j++) {
      const c = grid.get(gk(i, j)); if (!c) continue; for (const o of c) if (o.q !== qid) { o.q = qid; out.push(o); }
    }
    return out;
  };
  W.onIsland = (x, z, pad = 0) => U.d2(x, z, CX, CZ) < (C.ISLAND - pad) ** 2;
  // 지형 높이: 섬 안은 완만한 언덕, 해변에서 바다로 내려간다. 건물 바닥은 평평하게
  function rawHeight(x, z) {
    const d = Math.sqrt(U.d2(x, z, CX, CZ)), edge = U.clamp((C.ISLAND - d) / 18, -1, 1);
    const hills = 1.4 * Math.sin(x * .031) * Math.cos(z * .027) + .9 * Math.sin((x + z) * .052) + .5 * Math.cos((x - z) * .09) + 1.6 * Math.max(0, Math.sin(x * .012 + 1) * Math.sin(z * .014 + 2));
    return edge >= 1 ? 1.6 + hills : edge > 0 ? U.lerp(.25, 1.6 + hills, edge) : U.lerp(.25, -3, -edge);
  }
  W.terrainHeight = (x, z) => { const b = W.inBuilding(x, z); return b ? b.y - .25 : W.height(x, z); };
  W.height = (x, z) => {
    for (const b of W.buildings) { const m = 2.5; if (x > b.x - m && x < b.x + b.w + m && z > b.z - m && z < b.z + b.d + m) { const inside = x > b.x && x < b.x + b.w && z > b.z && z < b.z + b.d; if (inside) return b.y + .15; const dx = Math.max(b.x - x, 0, x - b.x - b.w), dz = Math.max(b.z - z, 0, z - b.z - b.d), k = Math.max(dx, dz) / m; return U.lerp(b.y, rawHeight(x, z), k * k); } }
    return rawHeight(x, z);
  };
  W.inBuilding = (x, z) => W.buildings.find(b => x > b.x && x < b.x + b.w && z > b.z && z < b.z + b.d) || null;

  /* ---------- 맵 만들기 ---------- */
  W.build = (scene, seed) => {
    U.R = U.rngOf(seed);
    const R = U.rr, RI = U.ri;
    W.walls = []; W.posts = []; W.buildings = []; W.bushes = []; W.roads = []; grid = new Map();
    const TH = .3, WH = 3.2, overlaps = (x, z, w, d, m) => W.buildings.some(b => x < b.x + b.w + m && x + w + m > b.x && z < b.z + b.d + m && z + d + m > b.z);
    const towns = [[CX + R(-70, -45), CZ + R(-70, -45), '북서 마을'], [CX + R(45, 75), CZ + R(-25, 25), '동쪽 항구'], [CX + R(-35, 25), CZ + R(55, 80), '남쪽 농장']];
    W.towns = towns;
    for (let n = 0, tries = 0; n < 20 && tries < 3000; tries++) {
      const t = n < 14 ? towns[n % 3] : null, w = RI(9, 17), d = RI(8, 14);
      const x = t ? t[0] + R(-30, 30) - w / 2 : CX + R(-130, 130) - w / 2, z = t ? t[1] + R(-30, 30) - d / 2 : CZ + R(-130, 130) - d / 2;
      if (![[x, z], [x + w, z], [x, z + d], [x + w, z + d]].every(p => W.onIsland(p[0], p[1], 16)) || overlaps(x, z, w, d, 7)) continue;
      const b = { x, z, w, d, y: rawHeight(x + w / 2, z + d / 2), roofCol: [0x8c4a36, 0x4e5e70, 0x6f5a3e, 0x5e4a6e, 0x3f6a5a][n % 5], wallCol: [0xf0e6d2, 0xe2d9c6, 0xd9cdb5, 0xe9e1d0][n % 4], walls: [] };
      W.buildings.push(b); n++;
      const doors = new Set([RI(0, 3)]); if (U.R() < .6) doors.add(RI(0, 3));
      const side = (s, ax, az, len, horiz) => {
        const push = r => { r.b = b; r.kind = 'wall'; W.walls.push(r); b.walls.push(r); };
        if (!doors.has(s)) return push(horiz ? { x: ax, z: az, w: len, d: TH } : { x: ax, z: az, w: TH, d: len });
        const dw = 1.7, a = R(.25, .75) * (len - dw);
        if (horiz) { push({ x: ax, z: az, w: a, d: TH }); push({ x: ax + a + dw, z: az, w: len - a - dw, d: TH }); b.doorsAt = (b.doorsAt || []).concat([[ax + a + dw / 2, az + TH / 2]]); }
        else { push({ x: ax, z: az, w: TH, d: a }); push({ x: ax, z: az + a + dw, w: TH, d: len - a - dw }); b.doorsAt = (b.doorsAt || []).concat([[ax + TH / 2, az + a + dw / 2]]); }
      };
      side(0, x, z, w, true); side(1, x, z + d - TH, w, true); side(2, x, z, d, false); side(3, x + w - TH, z, d, false);
      if (w > 12 && U.R() < .7) { const px = x + w * R(.4, .6); const r = { x: px, z, w: TH, d: d * .55, b, kind: 'wall' }; W.walls.push(r); b.walls.push(r); }
    }
    for (const wl of W.walls) gridAdd(wl, wl.x, wl.z, wl.x + wl.w, wl.z + wl.d);
    // 길: 마을끼리, 마을과 섬 가운데를 잇는 띠 (지형 색으로 칠한다)
    W.roads = [[towns[0], towns[1]], [towns[1], towns[2]], [towns[2], towns[0]], [towns[0], [CX, CZ]]].map(([a, b2]) => ({ x1: a[0], z1: a[1], x2: b2[0], z2: b2[1] }));
    const nearRoad = (x, z) => { let best = 1e9; for (const r of W.roads) { const dx = r.x2 - r.x1, dz = r.z2 - r.z1, t = U.clamp(((x - r.x1) * dx + (z - r.z1) * dz) / (dx * dx + dz * dz), 0, 1); best = Math.min(best, Math.hypot(x - r.x1 - dx * t, z - r.z1 - dz * t)); } return best; };
    const nearB = (x, z, m) => W.buildings.some(b => x > b.x - m && x < b.x + b.w + m && z > b.z - m && z < b.z + b.d + m);
    // 엄폐물: 마을 근처 나무 상자·모래주머니
    W.covers = [];
    for (let n = 0, tries = 0; n < 46 && tries < 3000; tries++) {
      const t = towns[n % 3], x = t[0] + R(-45, 45), z = t[1] + R(-45, 45);
      if (!W.onIsland(x, z, 14) || nearB(x, z, 2.5) || W.covers.some(c => U.d2(c.x, c.z, x, z) < 9)) continue;
      const kind = U.R() < .55 ? 'crate' : 'sandbag', rot = U.R() < .5 ? 0 : Math.PI / 2;
      const c = kind === 'crate' ? { x: x - .55, z: z - .55, w: 1.1, d: 1.1, h: 1.1, kind: 'wall', cover: 'crate', cx: x, cz: z } : (rot ? { x: x - .45, z: z - 1.4, w: .9, d: 2.8, h: .9, kind: 'wall', cover: 'sandbag', cx: x, cz: z, rot } : { x: x - 1.4, z: z - .45, w: 2.8, d: .9, h: .9, kind: 'wall', cover: 'sandbag', cx: x, cz: z, rot });
      W.covers.push(c); W.walls.push(c); gridAdd(c, c.x, c.z, c.x + c.w, c.z + c.d); n++;
    }
    for (let n = 0, tries = 0; n < 170 && tries < 6000; tries++) {
      const x = R(0, C.WORLD), z = R(0, C.WORLD), r = R(.3, .45);
      if (!W.onIsland(x, z, 10) || nearB(x, z, 4) || nearRoad(x, z) < 4 || W.posts.some(t => U.d2(t.x, t.z, x, z) < 25)) continue;
      W.posts.push({ x, z, r, kind: 'tree', s: R(.8, 1.35), v: U.R() }); n++;
    }
    for (let n = 0, tries = 0; n < 50 && tries < 3000; tries++) {
      const x = R(0, C.WORLD), z = R(0, C.WORLD), r = R(.9, 1.8);
      if (!W.onIsland(x, z, 8) || nearB(x, z, 4) || W.posts.some(t => U.d2(t.x, t.z, x, z) < (t.r + r + 2) ** 2)) continue;
      W.posts.push({ x, z, r, kind: 'rock', s: r, v: U.R() }); n++;
    }
    for (const t of W.posts) gridAdd(t, t.x - t.r, t.z - t.r, t.x + t.r, t.z + t.r);
    for (let n = 0, tries = 0; n < 70 && tries < 3000; tries++) { const x = R(0, C.WORLD), z = R(0, C.WORLD); if (!W.onIsland(x, z, 10) || nearB(x, z, 2)) continue; W.bushes.push({ x, z, r: R(1, 1.6) }); n++; }
    makeScene(scene, nearRoad);
  };

  /* ---------- 장면 만들기: 같은 재질은 하나로 합쳐 그리기 횟수를 줄인다 ---------- */
  function merge(parts) {
    let n = 0; const geos = parts.map(p => { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo; g.applyMatrix4(p.m); n += g.attributes.position.count; return [g, p.c]; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const [g, c] of geos) {
      const cnt = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      const cc = new T.Color(c); for (let i = 0; i < cnt; i++) { col[(o + i) * 3] = cc.r; col[(o + i) * 3 + 1] = cc.g; col[(o + i) * 3 + 2] = cc.b; }
      o += cnt; g.dispose();
    }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('normal', new T.BufferAttribute(nor, 3)); out.setAttribute('color', new T.BufferAttribute(col, 3)); out.setAttribute('uv', new T.BufferAttribute(uv, 2));
    out.computeBoundingSphere(); return out;
  }
  const mtx = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(sx, sy, sz));
  function boxUV(w, h, d, scale) { const g = new T.BoxGeometry(w, h, d); const uv = g.attributes.uv, p = g.attributes.position, nr = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const ax = Math.abs(nr.getX(i)) > .5 ? 'zy' : Math.abs(nr.getY(i)) > .5 ? 'xz' : 'xy'; const a = p['get' + ax[0].toUpperCase()](i) + 0, b = p['get' + ax[1].toUpperCase()](i); uv.setXY(i, a / scale, b / scale); } return g; }
  W.root = null; W.roofs = [];
  function makeScene(scene, nearRoad) {
    if (W.root) { scene.remove(W.root); W.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const root = W.root = new T.Group(); scene.add(root);
    const M = LZ.M, sh = !!LZ.M.shadowOn;
    // 지형: 높이와 색(모래·풀·흙길·어두운 풀)
    const S = C.WORLD, SEG = sh ? 180 : 120, tg = new T.PlaneGeometry(S, S, SEG, SEG); tg.rotateX(-Math.PI / 2);
    const tp = tg.attributes.position, tc = new Float32Array(tp.count * 3), cSand = new T.Color(0xd9c58e), cGrass = new T.Color(0x5f8a43), cGrass2 = new T.Color(0x4b7536), cRoad = new T.Color(0x9b8466), cDeep = new T.Color(0x8a7a55), tmp = new T.Color();
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i) + S / 2, z = tp.getZ(i) + S / 2, h = W.terrainHeight(x, z); tp.setY(i, h);
      const d = Math.sqrt(U.d2(x, z, CX, CZ)), sand = U.clamp((d - (C.ISLAND - 14)) / 8, 0, 1);
      tmp.copy(cGrass).lerp(cGrass2, U.clamp(.5 + .5 * Math.sin(x * .07) * Math.cos(z * .06), 0, 1));
      if (nearRoad(x, z) < 2.6 && sand < .5) tmp.lerp(cRoad, .85);
      tmp.lerp(cSand, sand); if (h < 0) tmp.lerp(cDeep, U.clamp(-h / 3, 0, 1));
      tc[i * 3] = tmp.r; tc[i * 3 + 1] = tmp.g; tc[i * 3 + 2] = tmp.b;
    }
    tg.setAttribute('color', new T.BufferAttribute(tc, 3)); tg.computeVertexNormals();
    const terrain = new T.Mesh(tg, M.mat(0xffffff, { vc: true, map: M.tex.ground, flat: false, rough: .95 })); terrain.position.set(S / 2, 0, S / 2); terrain.receiveShadow = sh; root.add(terrain);
    // 물
    const water = new T.Mesh(new T.PlaneGeometry(S * 3, S * 3), new T.MeshLambertMaterial({ color: 0x2f7fa3, transparent: true, opacity: .88 })); water.rotation.x = -Math.PI / 2; water.position.set(S / 2, 0, S / 2); root.add(water); W.water = water;
    // 건물: 벽(입구 틈은 이미 벽 목록에서 비어 있음)·창문·문틀·바닥·지붕
    const wallParts = [], trimParts = [], floorParts = [];
    W.roofs = [];
    for (const b of W.buildings) {
      const WH = 3.2;
      for (const r of b.walls) { wallParts.push({ geo: boxUV(r.w, WH, r.d, 3.2), m: mtx(r.x + r.w / 2, b.y + WH / 2, r.z + r.d / 2), c: b.wallCol }); trimParts.push({ geo: new T.BoxGeometry(r.w + .06, .25, r.d + .06), m: mtx(r.x + r.w / 2, b.y + .12, r.z + r.d / 2), c: 0x7a6a58 }); trimParts.push({ geo: new T.BoxGeometry(r.w + .08, .14, r.d + .08), m: mtx(r.x + r.w / 2, b.y + WH, r.z + r.d / 2), c: 0x8a7a68 });
        // 창문: 긴 벽에 일정 간격으로 (안팎 양쪽)
        const len = Math.max(r.w, r.d), horiz = r.w > r.d;
        for (let s = 2; s < len - 1.5; s += 3.2) { for (const sgn of [-1, 1]) { const off = sgn * (TH_HALF + .02); const wx = horiz ? r.x + s : r.x + r.w / 2 + off, wz = horiz ? r.z + r.d / 2 + off : r.z + s; trimParts.push({ geo: new T.BoxGeometry(horiz ? 1.1 : .04, .9, horiz ? .04 : 1.1), m: mtx(wx, b.y + 1.75, wz), c: 0x34404a }); trimParts.push({ geo: new T.BoxGeometry(horiz ? 1.3 : .06, .1, horiz ? .06 : 1.3), m: mtx(wx, b.y + 1.25, wz), c: 0xd8cbb2 }); } }
      }
      for (const [dx, dz] of b.doorsAt || []) trimParts.push({ geo: new T.BoxGeometry(.5, .5, .5), m: mtx(dx, b.y + .02, dz, 0, 3.6, .06, 3.6), c: 0x8a7458 });
      floorParts.push({ geo: boxUV(b.w, .3, b.d, 2.5), m: mtx(b.x + b.w / 2, b.y, b.z + b.d / 2), c: 0xffffff });
      // 지붕: 박공 지붕 두 장. 안에 들어가면 숨긴다
      const roof = new T.Group(), rm = M.mat(b.roofCol, { map: M.tex.roof, flat: false, rough: .8, transparent: true });
      const along = b.w >= b.d, L = (along ? b.w : b.d) + .8, half = (along ? b.d : b.w) / 2 + .5, ang = .42, slab = half / Math.cos(ang);
      for (const s of [-1, 1]) { const p = new T.Mesh(boxUV(along ? L : slab, .18, along ? slab : L, 2), rm); if (along) { p.rotation.x = s * ang; p.position.set(0, Math.sin(ang) * half / 2, s * half / 2); } else { p.rotation.z = -s * ang; p.position.set(s * half / 2, Math.sin(ang) * half / 2, 0); } p.castShadow = sh; roof.add(p); }
      roof.position.set(b.x + b.w / 2, b.y + 3.25, b.z + b.d / 2); root.add(roof); b.roof = roof; b.roofMat = rm; W.roofs.push(roof);
    }
    const wallMesh = new T.Mesh(merge(wallParts), M.mat(0xffffff, { vc: true, map: M.tex.wall, flat: false, transparent: true })); wallMesh.castShadow = wallMesh.receiveShadow = sh; root.add(wallMesh); W.wallMat = wallMesh.material;
    const trimMesh = new T.Mesh(merge(trimParts), M.mat(0xffffff, { vc: true, transparent: true })); trimMesh.castShadow = trimMesh.receiveShadow = sh; root.add(trimMesh); W.trimMat = trimMesh.material;
    const floor = new T.Mesh(merge(floorParts), M.mat(0xffffff, { vc: true, map: M.tex.floor, flat: false })); floor.receiveShadow = sh; root.add(floor);
    // 엄폐물
    const crateParts = [], bagParts = [];
    for (const c of W.covers) { const y = W.height(c.cx, c.cz); if (c.cover === 'crate') { crateParts.push({ geo: boxUV(1.1, 1.1, 1.1, 1.1), m: mtx(c.cx, y + .55, c.cz), c: 0xffffff }); if (U.R() < .35) crateParts.push({ geo: boxUV(.8, .8, .8, .8), m: mtx(c.cx + .1, y + 1.5, c.cz - .05, .4), c: 0xe8dcc8 }); } else { for (let k = 0; k < 2; k++) for (let i = -1; i <= 1; i++) { const g = new T.CylinderGeometry(.24, .26, .85, 7); g.rotateZ(Math.PI / 2); const ox = c.rot ? 0 : i * .88, oz = c.rot ? i * .88 : 0; bagParts.push({ geo: g, m: mtx(c.cx + ox, y + .24 + k * .42, c.cz + oz, c.rot ? Math.PI / 2 : 0), c: k ? 0xb9a57a : 0xa89468 }); } } }
    if (crateParts.length) root.add(Object.assign(new T.Mesh(merge(crateParts), M.mat(0xffffff, { vc: true, map: M.tex.wood, flat: false })), { castShadow: sh, receiveShadow: sh }));
    if (bagParts.length) root.add(Object.assign(new T.Mesh(merge(bagParts), M.mat(0xffffff, { vc: true })), { castShadow: sh, receiveShadow: sh }));
    // 나무·바위·덤불: 같은 모양을 여러 개 그리는 Instanced 방식
    const trees = W.posts.filter(p => p.kind === 'tree'), rocks = W.posts.filter(p => p.kind === 'rock');
    const trunk = new T.InstancedMesh(new T.CylinderGeometry(.22, .34, 3, 6), M.mat(0x6b4f35), trees.length);
    const leafA = new T.InstancedMesh(new T.IcosahedronGeometry(2.1, 0), M.mat(0xffffff), trees.length), leafB = new T.InstancedMesh(new T.IcosahedronGeometry(1.5, 0), M.mat(0xffffff), trees.length);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3(), col = new T.Color();
    trees.forEach((t, i) => {
      const y = W.height(t.x, t.z), s = t.s;
      m4.compose(v.set(t.x, y + 1.5 * s, t.z), q.identity(), sc.set(s, s, s)); trunk.setMatrixAt(i, m4);
      m4.compose(v.set(t.x, y + 3.6 * s, t.z), q.setFromEuler(e.set(0, t.v * 6, 0)), sc.set(s, s * .9, s)); leafA.setMatrixAt(i, m4);
      m4.compose(v.set(t.x + .3, y + 5 * s, t.z - .2), q.setFromEuler(e.set(.3, t.v * 4, .2)), sc.set(s, s, s)); leafB.setMatrixAt(i, m4);
      col.setHSL(.27 + t.v * .06, .45, .3 + t.v * .08); leafA.setColorAt(i, col); col.offsetHSL(0, 0, .06); leafB.setColorAt(i, col);
    });
    for (const im of [trunk, leafA, leafB]) { im.castShadow = sh; im.receiveShadow = sh; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; root.add(im); }
    W.leaves = [leafA, leafB];
    const rockM = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), M.mat(0xffffff, { rough: .9 }), rocks.length);
    rocks.forEach((r, i) => { const y = W.height(r.x, r.z); m4.compose(v.set(r.x, y + r.s * .35, r.z), q.setFromEuler(e.set(r.v, r.v * 7, r.v * 2)), sc.set(r.s, r.s * .7, r.s * 1.1)); rockM.setMatrixAt(i, m4); col.setHSL(.08, .05, .45 + r.v * .15); rockM.setColorAt(i, col); });
    rockM.castShadow = rockM.receiveShadow = sh; rockM.instanceMatrix.needsUpdate = true; if (rockM.instanceColor) rockM.instanceColor.needsUpdate = true; root.add(rockM);
    const bush = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), M.mat(0x4c7a38), W.bushes.length * 2);
    W.bushes.forEach((b, i) => { const y = W.height(b.x, b.z); for (let k = 0; k < 2; k++) { m4.compose(v.set(b.x + (k ? .5 : -.4) * b.r, y + .5 * b.r, b.z + (k ? -.3 : .3) * b.r), q.setFromEuler(e.set(k, k * 2, 0)), sc.set(b.r, b.r * .75, b.r)); bush.setMatrixAt(i * 2 + k, m4); } });
    bush.receiveShadow = sh; bush.instanceMatrix.needsUpdate = true; root.add(bush);
    // 풀 덤불: 가는 잎 5장짜리 모양을 수천 개 (화질 낮음은 적게). 바람에 흔들리게 정점 셰이더를 조금 고친다
    {
      const N = sh ? 5200 : 1600, blades = 5, gp = new Float32Array(blades * 18), gc = new Float32Array(blades * 18);
      for (let k = 0; k < blades; k++) {
        const a = k / blades * Math.PI + (k % 2) * .4, w = .14, h = .55 + (k % 3) * .14, lx = Math.cos(a + 1.2) * .12, lz = Math.sin(a + 1.2) * .12, cx = Math.cos(a) * w, cz = Math.sin(a) * w, ox = Math.cos(a * 2.3) * .1, oz = Math.sin(a * 1.7) * .1;
        // 앞면·뒷면을 따로 만들어(감는 순서 반대) 양쪽 모두 위를 향한 법선으로 같은 밝기가 되게 한다
        gp.set([ox - cx, 0, oz - cz, ox + cx, 0, oz + cz, ox + lx, h, oz + lz, ox + cx, 0, oz + cz, ox - cx, 0, oz - cz, ox + lx, h, oz + lz], k * 18);
        gc.set([.78, .82, .7, .78, .82, .7, 1.15, 1.18, .95, .78, .82, .7, .78, .82, .7, 1.15, 1.18, .95], k * 18);
      }
      const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(gp, 3)); gg.setAttribute('color', new T.BufferAttribute(gc, 3)); gg.computeVertexNormals();
      const nrm = gg.attributes.normal; for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);   // 위를 향한 법선: 양면이 같은 밝기
      const gm = M.mat(0xffffff, { vc: true, flat: false, rough: 1 });
      W.windTime = { value: 0 };
      gm.onBeforeCompile = s => { s.uniforms.uWind = W.windTime; s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float hh = max(position.y, 0.0); vec4 ip = instanceMatrix[3];
        transformed.x += sin(uWind * 1.9 + ip.x * .31 + ip.z * .17) * .16 * hh;
        transformed.z += cos(uWind * 1.4 + ip.z * .27 + ip.x * .11) * .1 * hh;
        #endif`); };
      const grass = new T.InstancedMesh(gg, gm, N); let n = 0;
      for (let tries = 0; n < N && tries < N * 6; tries++) {
        // 덤불끼리 모이도록: 가끔 새 중심을 고르고 그 주변에 뿌린다
        const x = (tries % 7 === 0 || !grass.__c) ? (grass.__c = [U.rr(0, S), U.rr(0, S)])[0] : grass.__c[0] + U.rr(-5, 5), z = tries % 7 === 0 ? grass.__c[1] : grass.__c[1] + U.rr(-5, 5);
        if (!W.onIsland(x, z, 16) || nearRoad(x, z) < 2.4 || W.inBuilding(x, z) || W.terrainHeight(x, z) < .05) continue;
        const s = U.rr(.7, 1.35); m4.compose(v.set(x, W.height(x, z) - .02, z), q.setFromEuler(e.set(0, U.rr(0, 6.3), 0)), sc.set(s, s * U.rr(.8, 1.3), s)); grass.setMatrixAt(n, m4);
        col.setHSL(.25 + U.R() * .06, .55, .4 + U.R() * .08); grass.setColorAt(n, col); n++;
      }
      grass.count = n; grass.receiveShadow = sh; grass.instanceMatrix.needsUpdate = true; if (grass.instanceColor) grass.instanceColor.needsUpdate = true; grass.frustumCulled = false; root.add(grass); W.grass = grass;
    }
    // 자기장 벽(푸른 막)과 다음 안전지대 표시
    W.zoneWall = new T.Mesh(new T.CylinderGeometry(1, 1, 60, 96, 1, true), new T.MeshBasicMaterial({ color: 0x4a7dff, transparent: true, opacity: .28, side: T.DoubleSide, depthWrite: false }));
    W.zoneWall.position.y = 20; root.add(W.zoneWall);
    W.zoneNext = new T.Mesh(new T.CylinderGeometry(1, 1, 1.2, 128, 1, true), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .2, side: T.DoubleSide, depthWrite: false }));
    root.add(W.zoneNext);
  }
  const TH_HALF = .15;
  // 건물 안에 있으면 그 건물 지붕을 숨기고 벽을 비친다
  W.updateRoofs = (px, pz) => {
    const inB = W.inBuilding(px, pz);
    for (const b of W.buildings) { const target = b === inB ? 0 : 1; b.roofMat.opacity += (target - b.roofMat.opacity) * .25; b.roof.visible = b.roofMat.opacity > .03; }
    for (const m of [W.wallMat, W.trimMat]) if (m) { const t = inB ? .5 : 1; m.opacity += (t - m.opacity) * .2; m.depthWrite = m.opacity > .95; }
  };

  /* ---------- 충돌·시야 ---------- */
  const tmp = [], tmp2 = [];
  W.pushOut = (c) => {
    W.query(c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r, tmp); c.hitWall = false;
    for (const o of tmp) {
      if (o.kind === 'wall') {
        const nx = U.clamp(c.x, o.x, o.x + o.w), nz = U.clamp(c.z, o.z, o.z + o.d), dx = c.x - nx, dz = c.z - nz, d = dx * dx + dz * dz;
        if (d < c.r * c.r) {
          if (d > 1e-8) { const s = Math.sqrt(d), p = (c.r - s) / s; c.x += dx * p; c.z += dz * p; }
          else { const l = c.x - o.x, rt = o.x + o.w - c.x, t = c.z - o.z, bt = o.z + o.d - c.z, m = Math.min(l, rt, t, bt); if (m === l) c.x = o.x - c.r; else if (m === rt) c.x = o.x + o.w + c.r; else if (m === t) c.z = o.z - c.r; else c.z = o.z + o.d + c.r; }
          c.hitWall = true;
        }
      } else {
        const rr = o.r + c.r, d = U.d2(c.x, c.z, o.x, o.z);
        if (d < rr * rr && d > 1e-8) { const s = Math.sqrt(d), p = (rr - s) / s; c.x += (c.x - o.x) * p; c.z += (c.z - o.z) * p; c.hitWall = true; }
      }
    }
    c.x = U.clamp(c.x, 2, C.WORLD - 2); c.z = U.clamp(c.z, 2, C.WORLD - 2);
  };
  // 막히는 지점까지의 비율. 나무는 줄기, 바위는 전체, 상자·모래주머니는 낮은 엄폐물이라 총알을 막는다
  W.blockT = (x1, z1, x2, z2) => {
    const dx = x2 - x1, dz = z2 - z1; let best = 2;
    W.query(x1, z1, x2, z2, tmp2);
    for (const o of tmp2) { const t = o.kind === 'wall' ? U.segRect(x1, z1, dx, dz, o) : U.segCircle(x1, z1, dx, dz, o.x, o.z, o.kind === 'rock' ? o.r : o.r * 1.4); if (t < best) best = t; }
    return best;
  };
  W.canSee = (a, b) => W.blockT(a.x, a.z, b.x, b.z) > 1;
})();
