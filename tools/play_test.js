// 라스트 존 3D 자동 시험: 화면 없는 크롬(소프트웨어 WebGL)을 CDP로 조작한다.
// 실행: node tools/play_test.js [스크린샷 폴더]
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const root = path.join(__dirname, '..'), shots = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'lastzone3d-shots'));
fs.mkdirSync(shots, { recursive: true });
const chrome = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
if (!chrome) { console.log('크롬을 찾지 못해 건너뜀 (CHROME=경로)'); process.exit(0); }
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, s) => { const rel = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^[/]+/, '') || 'index.html', f = path.join(root, rel); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TY[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [], errors = [];
const ok = (n, c, i = '') => { results.push(!!c); console.log(`${c ? '✅' : '❌'} ${n}${i ? ' — ' + i : ''}`); };
async function open(port, w, h) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lz3t-'));
  const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--user-data-dir=${dir}`, `--window-size=${w},${h}`, '--remote-debugging-port=' + port, 'about:blank'], { stdio: 'ignore' });
  let list = []; for (let i = 0; i < 75; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (Array.isArray(l) && l.find(t => t.type === 'page')) { list = l; break; } } catch (e) {} await sleep(200); }
  if (!list.length) throw new Error('크롬 디버그 포트 ' + port + '에 연결하지 못함');
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const wait = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(`${w}x${h}: ${(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300)}`);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(`${w}x${h} console: ${m.params.args.map(a => a.value || a.description).join(' ').slice(0, 300)}`); });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
  if (w < 768) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description || 'eval').slice(0, 400)); return r.result.result.value; };
  const shot = async n => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shots, n + '.png'), Buffer.from(r.result.data, 'base64')); };
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const key = async (k, code) => { await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); };
  const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  return { send, ev, shot, mouse, key, touch, close: () => { try { ws.close(); } catch (e) {} proc.kill(); setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }, 1500); } };
}
const ff = (b, sec) => b.ev(`(()=>{ for (let i=0;i<${Math.round(sec * 30)};i++){ if(!LZ.game||LZ.game.over) break; LZ.test.update(1/30); } return 1; })()`);
// 탁 트인 곳 찾기 (앞쪽 20m에 벽·나무 없음)
const OPEN = `(()=>{ for(let k=0;k<900;k++){ const x=120+Math.random()*160,z=120+Math.random()*160; if(!LZ.W.onIsland(x,z,20)||LZ.W.inBuilding(x,z)) continue; let ok=true; for(const dz of [-1.5,0,1.5]) if(LZ.W.blockT(x-2,z+dz,x+20,z+dz)<=1) ok=false; if(ok) return {x,z}; } return {x:200,z:200}; })()`;
server.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${server.address().port}/index.html?test`;
  let port = 9431 + Math.floor(Math.random() * 400);
  try {
    for (const [w, h, q] of [[1280, 800, 'high'], [390, 844, 'low']]) {
      const tag = `${w}x${h}`, b = await open(port++, w, h);
      await b.send('Page.navigate', { url }); await sleep(1800);
      ok(`${tag} 메뉴 화면`, await b.ev(`!document.getElementById('menu').hidden`));
      await b.shot(`${tag}_0_메뉴`);
      await b.ev(`document.querySelector('[data-q=${q}]').click(); document.getElementById('play').click(); 1`); await sleep(800);
      const s0 = await b.ev(`({ n: LZ.game.fighters.length, st: LZ.game.me.state, items: LZ.game.items.length, gl: !!document.getElementById('gl'), shadow: LZ.test.renderer.shadowMap.enabled })`);
      ok(`${tag} 3D 장면과 한 판 시작 (화질 ${q})`, s0.gl && s0.n === 16 && s0.st === 'plane' && s0.items > 60 && s0.shadow === (q === 'high'), JSON.stringify(s0));
      await b.shot(`${tag}_1_비행기`);
      if (w >= 768) await b.key(' ', 'Space'); else { await b.touch('touchStart', [{ x: 200, y: 400, id: 1 }]); await b.touch('touchEnd', []); }
      await sleep(150);
      ok(`${tag} 강하 입력 → 낙하산`, (await b.ev('LZ.game.me.state')) === 'chute');
      await sleep(900); await b.shot(`${tag}_2_낙하산`);
      await ff(b, 6);
      ok(`${tag} 착지`, (await b.ev('LZ.game.me.state')) === 'ground');
      const got = await b.ev(`(()=>{ const G=LZ.game, me=G.me; const it=G.items.find(i=>i.t==='gun'&&i.gun==='rifle')||G.items.find(i=>i.t==='gun'); const want=it.gun; for(let i=0;i<8;i++){ me.x=it.x+.3; me.z=it.z; LZ.test.update(1/30);} return { want, has: me.guns.filter(Boolean).map(g=>g.type) }; })()`);
      ok(`${tag} 무기 줍기(자동)`, got.has.includes(got.want), JSON.stringify(got));
      await b.ev(`(()=>{ const me=LZ.game.me, i=me.guns.findIndex(g=>g&&g.type!=='pistol'&&g.type!=='shotgun'); if(i>=0) me.cur=i; me.ammo.light=me.ammo.heavy=me.ammo.shell=90; return 1; })()`);
      // 적을 앞(동쪽) 9m에 고정하고 조준·사격
      await b.ev(`(()=>{ const G=LZ.game, me=G.me, p=${OPEN}; me.x=p.x; me.z=p.z; const e=G.fighters.find(f=>f.bot&&f.alive); for(const f of G.fighters){ if(f.state!=='ground'){ f.state='ground'; f.chute=0; } if(f.bot&&f!==e){ f.x=30+Math.random()*10; f.z=30; } } e.x=me.x+9; e.z=me.z; e.hp=100; e.armor=0; e.guns=[null,null]; e.meds.band=2; e.target=null; window.__e=e; window.__p={x:e.x,z:e.z,mx:p.x,mz:p.z}; clearInterval(window.__pin); window.__pin=setInterval(()=>{ if(__e.alive){ __e.x=__p.x; __e.z=__p.z; } me.x=__p.mx; me.z=__p.mz; },4); for(let i=0;i<60;i++) LZ.test.update(1/30); return 1; })()`);
      await sleep(1800);
      if (w >= 768) {
        const proj = `(()=>{ const v=new THREE.Vector3(__e.x, __e.y+1.3, __e.z).project(LZ.test.camera); return { x:(v.x*.5+.5)*innerWidth, y:(-v.y*.5+.5)*innerHeight }; })()`;
        let p = await b.ev(proj); await b.mouse('mouseMoved', p.x, p.y); await b.mouse('mousePressed', p.x, p.y);
        for (let k = 0; k < 10; k++) { await sleep(110); p = await b.ev(proj); await b.mouse('mouseMoved', p.x, p.y); if (k === 4) await b.shot(`${tag}_3_사격`); }
        await b.mouse('mouseReleased', p.x, p.y);
        // 화면 없는 크롬은 첫 클릭 때 입력이 초기화될 때가 있어, 한 발도 안 나갔으면 한 번 더 누른다
        if ((await b.ev('LZ.game.me.guns[LZ.game.me.cur].mag')) >= 30) { p = await b.ev(proj); await b.mouse('mouseMoved', p.x, p.y); await b.mouse('mousePressed', p.x, p.y); for (let k = 0; k < 8; k++) { await sleep(110); p = await b.ev(proj); await b.mouse('mouseMoved', p.x, p.y); } await b.mouse('mouseReleased', p.x, p.y); }
      } else {
        await b.touch('touchStart', [{ x: 280, y: 520, id: 2 }]); await b.touch('touchMove', [{ x: 340, y: 520, id: 2 }]); await sleep(500); await b.shot(`${tag}_3_사격`); await sleep(600); await b.touch('touchEnd', []);
      }
      const hit = await b.ev(`(()=>{ clearInterval(window.__pin); return { hp: Math.round(__e.hp), alive: __e.alive, mag: LZ.game.me.guns[LZ.game.me.cur].mag, dmg: Math.round(LZ.game.me.dmg), kills: LZ.game.me.kills, box: LZ.game.items.some(i=>i.t==='box'&&i.owner===__e.name) }; })()`);
      ok(`${tag} 조준·사격 → 명중·피해${hit.alive ? '' : '·처치·상자'}`, hit.dmg > 0 && (hit.alive || (hit.kills === 1 && hit.box)), JSON.stringify(hit));
      const st = await b.ev(`JSON.stringify({ over: LZ.game.over, paused: LZ.game.paused, alive: LZ.game.me.alive, hp: Math.round(LZ.game.me.hp), endAt: +LZ.game.endAt.toFixed(1), t: +LZ.game.t.toFixed(1), by: LZ.game.me.lastHit && LZ.game.me.lastHit.name, hidden: document.hidden, pauseShown: !document.getElementById('pause').hidden, resultShown: !document.getElementById('result').hidden })`);
      if (/"over":true|"paused":true/.test(st)) console.log('   ⚠ 사격 시험 뒤 상태 ' + tag + ': ' + st);
      // 동작 구별: 달리기(무릎 굽힘), 조준(팔 앞으로), 장전(총 기울임)
      const pose = await b.ev(`(()=>{ const me=LZ.game.me, P=me.model; me.vx=5; me.vz=0; for(let i=0;i<8;i++) LZ.M.pose(P, me, 1/30); let run=0; for(let i=0;i<12;i++){ LZ.M.pose(P, me, 1/30); run=Math.max(run, Math.abs(P.L.hip.rotation.x)+Math.abs(P.R.hip.rotation.x)); } const aim=P.R.sh.rotation.x; me.reload=1; for(let i=0;i<3;i++) LZ.M.pose(P, me, 1/30); const rel=P.gunMount.rotation.z; me.reload=0; me.vx=0; return { run:+run.toFixed(2), aim:+aim.toFixed(2), rel:+rel.toFixed(2) }; })()`);
      ok(`${tag} 동작 구별 (달리기 다리·조준 팔·장전 총 기울임)`, pose.run > .2 && pose.aim < -1 && Math.abs(pose.rel) > .1, JSON.stringify(pose));
      const rl = await b.ev(`(()=>{ const me=LZ.game.me, g=me.guns[me.cur]; g.mag=1; LZ.test.press('reload'); for(let i=0;i<90;i++) LZ.test.update(1/30); return { mag: g.mag, full: LZ.CFG.GUNS[g.type].mag }; })()`);
      ok(`${tag} 장전`, rl.mag === rl.full, JSON.stringify(rl));
          const hl = await b.ev(`(()=>{ const me=LZ.game.me; me.hp=40; me.meds.band=2; LZ.test.press('band'); for(let i=0;i<100;i++) LZ.test.update(1/30); return { hp: Math.round(me.hp), band: me.meds.band }; })()`);
      ok(`${tag} 붕대 회복`, hl.hp >= 54 && hl.band === 1, JSON.stringify(hl));
      const sw = await b.ev(`(()=>{ const me=LZ.game.me; me.guns=[{type:'rifle',mag:30},{type:'shotgun',mag:5}]; me.cur=0; LZ.test.press('swap'); return me.cur; })()`);
      ok(`${tag} 무기 교체`, sw === 1);
      const car = await b.ev(`(()=>{ const G=LZ.game, me=G.me; const clear=v=>{ const tx=v.x+Math.cos(v.ang)*16, tz=v.z+Math.sin(v.ang)*16; return LZ.W.blockT(v.x,v.z,tx,tz)>1 && LZ.W.onIsland(tx,tz,8) && !LZ.V.list.some(o=>o!==v&&LZ.U.d2(o.x,o.z,tx,tz)<16); }; const v=LZ.V.list.find(v=>!v.dead&&!v.driver&&clear(v))||LZ.V.list.find(v=>!v.dead&&!v.driver); if(!v) return { n: LZ.V.list.length }; me.x=v.x+2.2; me.z=v.z; for(let i=0;i<2;i++) LZ.test.update(1/30); const pr=G.prompt&&G.prompt.t; LZ.test.press('pick'); const inCar=me.car===v; const x0=v.x, z0=v.z, c=Math.cos(v.ang), sn=Math.sin(v.ang), key=Math.abs(c)>Math.abs(sn)?(c>0?'KeyD':'KeyA'):(sn>0?'KeyS':'KeyW'); LZ.I.keys.add(key); for(let i=0;i<75;i++) LZ.test.update(1/30); LZ.I.keys.delete(key); const moved=Math.hypot(v.x-x0, v.z-z0); v.speed=0; for(let i=0;i<3;i++) LZ.test.update(1/30); LZ.test.press('pick'); return { n: LZ.V.list.length, pr, inCar, moved: +moved.toFixed(1), out: !me.car && !v.driver }; })()`);
      ok(`${tag} 탈것 타기·운전·내리기`, car.n >= 4 && car.pr === 'car' && car.inCar && car.moved > 5 && car.out, JSON.stringify(car));
      const ev = await b.ev(`(()=>{ const G=LZ.game, me=G.me; let p=null; for(let i=0;i<300&&!p;i++){ const x=LZ.W.CX+(Math.random()-.5)*120, z=LZ.W.CZ+(Math.random()-.5)*120; if(LZ.W.inBuilding(x,z)) continue; const c={x,z,r:2}; LZ.W.pushOut(c); if(!c.hitWall) p={x,z}; }
        const hp0=me.hp; me.hp=1e6; const d=LZ.E.dropAt(p.x,p.z); for(let i=0;i<30*30&&d.state!=='land';i++) LZ.test.update(1/30); me.x=d.x+1; me.z=d.z+.5; me.armor=0; for(let i=0;i<3;i++) LZ.test.update(1/30); const pr=!!(G.prompt&&G.prompt.drop); LZ.test.press('pick'); const armor=me.armor;
        const bIn=LZ.W.buildings[0], e=G.fighters.find(f=>f.bot&&f.alive&&f!==me); e.state='ground'; e.hp=100; e.armor=0; const sx=bIn.x+bIn.w/2, sz=bIn.z+bIn.d/2; LZ.E.redAt(sx, sz, 3); const o=G.fighters.find(f=>f.bot&&f.alive&&f!==e); o.state='ground'; o.hp=100; o.armor=0; let q=null; for(let i=0;i<300&&!q;i++){ const x=LZ.W.CX+(Math.random()-.5)*160, z=LZ.W.CZ+(Math.random()-.5)*160; if(LZ.W.inBuilding(x,z)||!LZ.W.onIsland(x,z,15)||Math.hypot(x-p.x,z-p.z)<15) continue; const c={x,z,r:1}; LZ.W.pushOut(c); if(!c.hitWall) q={x,z}; } LZ.E.redAt(q.x, q.z, 3); const ox=q.x, oz=q.z;
        for(let i=0;i<30*17;i++){ e.x=sx; e.z=sz; o.x=ox; o.z=oz; LZ.test.update(1/30); } me.hp=Math.min(100,hp0);
        return { landed: d.state==='land', pr, armor, inside: Math.round(e.hp), outside: o.alive ? Math.round(o.hp) : 0 }; })()`);
      ok(`${tag} 보급 상자 투하·열기 / 폭격(건물 안 안전)`, ev.landed && ev.pr && ev.armor === 3 && ev.inside === 100 && ev.outside < 100, JSON.stringify(ev));
      const ar = await b.ev(`(()=>{ const G=LZ.game, me=G.me, p=${OPEN}; me.x=p.x; me.z=p.z; me.hp=100; me.armor=2; me.armorHp=150; const e=G.fighters.find(f=>f.bot&&f.alive); e.state='ground'; e.skill=LZ.CFG.DIFF[2]; e.guns=[{type:'rifle',mag:30},null]; e.cur=0; e.x=me.x+10; e.z=me.z; e.target=me; e.react=0; for(let i=0;i<240&&me.hp>=100&&me.armorHp>=150;i++) LZ.test.update(1/30); const r={ hp: Math.round(me.hp), armor: Math.round(me.armorHp) }; e.guns=[null,null]; e.target=null; me.hp=100; return r; })()`);
      ok(`${tag} 적이 조준·사격 → 내 체력·조끼 감소`, ar.hp < 100 || ar.armor < 150, JSON.stringify(ar));
      // 끝까지: 나는 무적, 자기장·봇끼리 싸움으로 줄어드는지
      const mid = await b.ev(`(()=>{ const G=LZ.game, me=G.me; let maxPhase=0; for(let i=0;i<30*360;i++){ me.hp=1e9; if(G.over) break; LZ.test.update(1/30); me.x=G.zone.cx; me.z=G.zone.cz; maxPhase=Math.max(maxPhase,G.zone.phase); if(G.alive<=1) break; } me.hp=100; return { alive: G.alive, phase: maxPhase, r: Math.round(G.zone.r), t: Math.round(G.t) }; })()`);
      ok(`${tag} 자기장 단계별 축소·봇 감소`, mid.phase >= 2 && mid.alive < 16, JSON.stringify(mid));
      await ff(b, 2); await sleep(600);
      const res = await b.ev(`({ shown: !document.getElementById('result').hidden, title: document.getElementById('resTitle').textContent, place: document.getElementById('resPlace').textContent, rec: localStorage.getItem('lastzone3d-v1') })`);
      ok(`${tag} 우승 → 결과 화면·기록 저장`, res.shown && /#1/.test(res.place) && /"games":1/.test(res.rec), JSON.stringify(res));
      await b.shot(`${tag}_4_결과`);
      await b.ev(`document.getElementById('again').click(); 1`); await sleep(500);
      const again = await b.ev(`({ alive: LZ.game.alive, st: LZ.game.me.state, hidden: document.getElementById('result').hidden, hp: LZ.game.me.hp })`);
      ok(`${tag} 다시 하기 (새 판)`, again.alive === 16 && again.st === 'plane' && again.hidden && again.hp === 100, JSON.stringify(again));
      // 재시작 뒤 입력이 한 번만 처리되는지 (리스너 중복 없음): 장전 버튼 한 번 → 소리·동작 1회
      const dup = await b.ev(`(()=>{ const G=LZ.game; for(const f of G.fighters) if(f.state!=='ground'){ f.state='ground'; } const me=G.me; me.guns=[{type:'rifle',mag:3},{type:'smg',mag:30}]; me.cur=0; me.ammo.heavy=60; let n=0; const orig=LZ.K.startReload; LZ.K.startReload=f=>{ if(!f.bot) n++; return orig(f); }; window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR'})); window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyR'})); LZ.K.startReload=orig; return n; })()`);
      ok(`${tag} 재시작 뒤 입력 중복 없음`, dup === 1, '장전 호출 ' + dup + '번');
      // 탈락 흐름
      await b.ev(`(()=>{ const G=LZ.game, p=${OPEN}; G.me.x=p.x; G.me.z=p.z; G.me.hp=1; G.me.armor=0; const e=G.fighters[1]; e.state='ground'; e.skill=LZ.CFG.DIFF[2]; e.guns=[{type:'rifle',mag:30},null]; e.cur=0; e.x=G.me.x+8; e.z=G.me.z; e.target=G.me; e.react=0; for(let i=0;i<450&&G.me.alive;i++) LZ.test.update(1/30); for(let i=0;i<60;i++) LZ.test.update(1/30); return 1; })()`);
      await sleep(400);
      const lost = await b.ev(`({ shown: !document.getElementById('result').hidden, title: document.getElementById('resTitle').textContent, alive: LZ.game.me.alive })`);
      ok(`${tag} 탈락 → 결과 화면`, lost.shown && !lost.alive && /탈락|상위권/.test(lost.title), JSON.stringify(lost));
      // 일시정지, 화면 크기 변경
      await b.ev(`document.getElementById('again').click(); 1`); await sleep(300);
      if (w >= 768) await b.key('Escape', 'Escape'); else await b.ev(`document.querySelector('.pausebtn').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); 1`);
      await sleep(100);
      const pz = await b.ev(`({ p: LZ.game.paused, shown: !document.getElementById('pause').hidden })`);
      await b.ev(`document.getElementById('resume').click(); 1`);
      ok(`${tag} 일시정지·계속`, pz.p && pz.shown && !(await b.ev('LZ.game.paused')));
      await b.send('Emulation.setDeviceMetricsOverride', { width: h, height: w, deviceScaleFactor: 1, mobile: w < 768 });
      let rz; for (let k = 0; k < 15; k++) { await sleep(200); rz = await b.ev(`({ cw: LZ.test.renderer.domElement.clientWidth, iw: innerWidth, asp: +LZ.test.camera.aspect.toFixed(2) })`); if (rz.cw === rz.iw && rz.iw === h) break; }
      await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 }); await sleep(300);
      ok(`${tag} 화면 크기 변경 → 다시 맞춤`, rz.cw === rz.iw && Math.abs(rz.asp - h / w) < .05, JSON.stringify(rz));
      // 착지 후 실제 화면 + 가까이 본 모델
      if (w >= 768) await b.key(' ', 'Space'); else { await b.touch('touchStart', [{ x: 200, y: 400, id: 1 }]); await b.touch('touchEnd', []); }
      await ff(b, 6);
      await b.ev(`(()=>{ const G=LZ.game, me=G.me, p=${OPEN}; me.x=p.x; me.z=p.z; me.guns=[{type:'rifle',mag:30},null]; me.cur=0; me.armor=2; me.armorHp=150; const es=G.fighters.filter(f=>f.bot&&f.alive).slice(0,3); es.forEach((e,i)=>{ e.state='ground'; e.x=me.x+3+i*1.6; e.z=me.z-1+i; e.guns=[{type:['smg','shotgun','sniper'][i],mag:5},null]; e.cur=0; e.target=null; e.armor=i+1; e.ang=Math.PI; }); for(const f of G.fighters) if(f.bot&&!es.includes(f)){ f.x=30; f.z=30; } LZ.CFG.CAM.height=3.2; LZ.CFG.CAM.back=4.2; return 1; })()`);
      await sleep(1500); await b.shot(`${tag}_5_모델_근접`);
      await b.ev(`LZ.CFG.CAM.height=11.5; LZ.CFG.CAM.back=8.5; 1`); await sleep(900); await b.shot(`${tag}_6_플레이`);
      const info = await b.ev(`JSON.stringify(LZ.test.renderer.info.render)`);
      console.log(`   그리기 정보 ${tag}: ${info}`);
      b.close();
    }
  } catch (e) { ok('시험 중 오류', false, e.stack.slice(0, 600)); }
  ok('페이지 오류 없음', !errors.length, errors.slice(0, 4).join(' | '));
  console.log(`스크린샷: ${shots}`);
  server.close(); setTimeout(() => process.exit(results.every(Boolean) ? 0 : 1), 1800);
});
