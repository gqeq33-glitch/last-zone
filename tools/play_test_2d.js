// 라스트 존 자동 시험: 화면 없는 크롬을 CDP로 조작한다. 실행: node tools/play_test.js [스크린샷 폴더]
// 확인: 메뉴 → 시작 → 강하 → 착지 → 무기 줍기 → 적 조준·사격(피해) → 장전 → 회복 → 자기장 → 한 판 끝(결과 화면) → 다시 하기
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const root = path.join(__dirname, '..'), shots = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'lastzone-shots'));
fs.mkdirSync(shots, { recursive: true });
const chrome = process.env.CHROME || ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
if (!chrome) { console.log('크롬을 찾지 못해 건너뜀 (CHROME=경로)'); process.exit(0); }
const server = http.createServer((q, s) => { const rel = new URL(q.url, 'http://x').pathname.replace(/^[/]+/, '') || 'index.html', f = path.join(root, rel); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [], errors = [];
const ok = (n, c, i = '') => { results.push(c); console.log(`${c ? '✅' : '❌'} ${n}${i ? ' — ' + i : ''}`); };

async function open(port, w, h) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lz-'));
  const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', `--user-data-dir=${dir}`, `--window-size=${w},${h}`, '--remote-debugging-port=' + port, '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.find(t => t.type === 'page')) break; } catch (e) {} await sleep(200); }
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
  const mouse = (type, x, y, button = 'left') => send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse' });
  const key = async (k, code) => { await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); };
  const touchEv = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  return { send, ev, shot, mouse, key, touchEv, close: () => { try { ws.close(); } catch (e) {} proc.kill(); setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }, 1500); } };
}
// 게임 시간을 빠르게 흘린다 (실제 화면 갱신과 별개로 update를 직접 부른다)
const OPEN = `(()=>{ for(let k=0;k<800;k++){ const x=800+Math.random()*1400,y=800+Math.random()*1400; let ok=true; for(const dy of [-30,0,30]) if(LZ.blockT(x-40,y+dy,x+260,y+dy)<=1) ok=false; if(ok) return {x,y}; } return {x:1500,y:1500}; })()`;
const ff = (b, sec) => b.ev(`(()=>{ for (let i=0;i<${Math.round(sec * 30)};i++){ const G=LZ.G; if(!G||G.over) break; LZ.update(1/30); } return true; })()`);

server.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${server.address().port}/legacy-2d.html?test`;
  let port = 9361;
  try {
    for (const [w, h] of [[1280, 800], [375, 812]]) {
      const tag = `${w}x${h}`, b = await open(port++, w, h);
      await b.send('Page.navigate', { url }); await sleep(1500);
      ok(`${tag} 메뉴 화면`, await b.ev(`!document.getElementById('menu').hidden && !!document.getElementById('play')`));
      await b.shot(`${tag}_0_메뉴`);
      await b.ev(`document.getElementById('play').click()`); await sleep(300);
      const s0 = await b.ev(`({ n: LZ.G.fighters.length, alive: LZ.G.alive, me: LZ.G.me.state, items: LZ.G.items.length })`);
      ok(`${tag} 한 판 시작: 24명·비행기 탑승·물건 배치`, s0.n === 24 && s0.alive === 24 && s0.me === 'plane' && s0.items > 80, JSON.stringify(s0));
      await sleep(400); await b.shot(`${tag}_1_비행기`);
      // 강하 (PC: Space, 휴대폰: 화면 누르기)
      if (w >= 768) await b.key(' ', 'Space'); else { await b.touchEv('touchStart', [{ x: 200, y: 300, id: 1 }]); await b.touchEv('touchEnd', []); }
      await sleep(100);
      ok(`${tag} 강하 입력 → 낙하산`, (await b.ev('LZ.G.me.state')) === 'chute');
      await ff(b, 5);
      const land = await b.ev(`({ st: LZ.G.me.state, bots: LZ.G.fighters.filter(f=>f.bot&&f.state==='ground').length })`);
      ok(`${tag} 착지`, land.st === 'ground', JSON.stringify(land));
      // 가까운 무기로 데려가 자동 줍기
      const got = await b.ev(`(()=>{ const G=LZ.G, me=G.me; const it=G.items.find(i=>i.t==='gun'&&i.gun==='rifle')||G.items.find(i=>i.t==='gun'); const name=it.gun; for(let i=0;i<10;i++){ me.x=it.x+8; me.y=it.y; LZ.update(1/30);} return { gun: me.guns[0]&&me.guns[0].type, want: name, mag: me.guns[0]&&me.guns[0].mag, ammo: JSON.stringify(me.ammo) }; })()`);
      const has = await b.ev(`LZ.G.me.guns.filter(Boolean).map(g=>g.type)`); ok(`${tag} 무기 줍기(자동)`, has.includes(got.want), JSON.stringify({ ...got, has }));
      await b.ev(`(()=>{ const me=LZ.G.me, i=me.guns.findIndex(g=>g&&g.type!=='pistol'&&g.type!=='shotgun'); if(i>=0) me.cur=i; return 1; })()`);
      // 적 하나를 앞에 세우고 조준·사격
      const before = await b.ev(`(()=>{ const G=LZ.G, me=G.me, p=${OPEN}; me.x=p.x; me.y=p.y; const e=G.fighters.find(f=>f.bot&&f.alive); for (const f of G.fighters) { if (f.state!=='ground') { f.state='ground'; f.chute=0; } if (f.bot&&f!==e) { f.x=100+Math.random()*50; f.y=100; } } e.x=me.x+180; e.y=me.y; window.__pin={x:e.x,y:e.y}; clearInterval(window.__pinT); window.__pinT=setInterval(()=>{ if(__e.alive){ __e.x=__pin.x; __e.y=__pin.y; } },4); for(let i=0;i<60;i++){ LZ.update(1/30); me.x=p.x; me.y=p.y; } e.armor=0; e.hp=100; e.guns=[null,null]; e.target=null; window.__e=e; return e.hp; })()`);
      await sleep(200);
      if (w >= 768) {
        const p = await b.ev(`(()=>{ const c=document.getElementById('c').getBoundingClientRect(); return { x: c.width/2+160, y: c.height/2 }; })()`);
        await b.mouse('mouseMoved', p.x, p.y); await b.mouse('mousePressed', p.x, p.y);
        await sleep(900); await b.shot(`${tag}_2_사격`);
        await b.mouse('mouseReleased', p.x, p.y);
      } else {
        // 휴대폰: 오른쪽 화면을 오른쪽으로 끌어 조준·사격
        await b.touchEv('touchStart', [{ x: 270, y: 560, id: 2 }]); await b.touchEv('touchMove', [{ x: 330, y: 560, id: 2 }]);
        await sleep(900); await b.shot(`${tag}_2_사격`);
        await b.touchEv('touchEnd', []);
      }
      await b.ev('clearInterval(window.__pinT)');
      const after = await b.ev(`({ hp: __e.hp, alive: __e.alive, mag: LZ.G.me.guns[LZ.G.me.cur].mag, dmg: Math.round(LZ.G.me.dmg) })`);
      ok(`${tag} 조준·사격으로 적에게 피해`, after.hp < before || !after.alive, JSON.stringify({ before, ...after }));
      // 장전
      await b.ev(`(()=>{ const me=LZ.G.me; me.guns[me.cur].mag=1; me.ammo.light=me.ammo.heavy=me.ammo.shell=60; LZ.pressBtn('reload'); for(let i=0;i<90;i++) LZ.update(1/30); return 1; })()`);
      const rl = await b.ev(`(()=>{ const me=LZ.G.me, g=me.guns[me.cur]; return { mag: g.mag, full: LZ.GUNS[g.type].mag }; })()`);
      ok(`${tag} 장전`, rl.mag === rl.full, JSON.stringify(rl));
      // 회복: 붕대
      const hl = await b.ev(`(()=>{ const me=LZ.G.me; me.hp=40; me.meds.band=2; LZ.pressBtn('band'); for(let i=0;i<100;i++) LZ.update(1/30); return { hp: Math.round(me.hp), band: me.meds.band }; })()`);
      ok(`${tag} 붕대 회복`, hl.hp >= 54 && hl.band === 1, JSON.stringify(hl));
      // 피격 → 체력 감소, 조끼가 피해를 줄임
      const ar = await b.ev(`(()=>{ const G=LZ.G, me=G.me, p=${OPEN}; me.x=p.x; me.y=p.y; me.hp=100; me.armor=2; me.armorHp=150; const e=G.fighters.find(f=>f.bot&&f.alive); e.guns=[{type:'rifle',mag:30},null]; e.cur=0; e.x=me.x+200; e.y=me.y; e.target=me; e.react=0; e.seeT=1; const s=me.hp; for(let i=0;i<90&&me.alive&&me.hp>=100&&me.armorHp>=150;i++) LZ.update(1/30); const r={ hp: Math.round(me.hp), armor: Math.round(me.armorHp) }; e.guns=[null,null]; e.target=null; me.hp=100; return r; })()`);
      ok(`${tag} 봇이 조준·사격 → 내 체력·조끼 감소`, ar.hp < 100 || ar.armor < 150, JSON.stringify(ar));
      // 끝까지 빨리 돌려 한 판 끝내기 (나는 무적으로 두고 봇끼리·자기장으로 줄어드는지 확인한 뒤, 무적을 풀어 결과 확인)
      const mid = await b.ev(`(()=>{ const G=LZ.G, me=G.me; me.x=G.zone.nx; me.y=G.zone.ny; let maxPhase=0; for(let i=0;i<30*420;i++){ me.hp=1e9; if(G.over) break; LZ.update(1/30); me.x=G.zone.cx; me.y=G.zone.cy; maxPhase=Math.max(maxPhase,G.zone.phase); if(G.alive<=1) break; } me.hp=100; return { alive: G.alive, phase: maxPhase, r: Math.round(G.zone.r), over: G.over, t: Math.round(G.t), kills: G.fighters.reduce((s,f)=>s+f.kills,0) }; })()`);
      ok(`${tag} 자기장이 단계별로 줄고 봇이 줄어듦`, mid.phase >= 2 && mid.alive < 24, JSON.stringify(mid));
      await sleep(1600);
      const res = await b.ev(`({ shown: !document.getElementById('result').hidden, title: document.getElementById('resTitle').textContent, place: document.getElementById('resPlace').textContent, rec: localStorage.getItem('lastzone-v1') })`);
      ok(`${tag} 한 판 끝 → 결과 화면·기록 저장`, res.shown && /#1/.test(res.place) && /"games":1/.test(res.rec), JSON.stringify(res));
      await b.shot(`${tag}_3_결과`);
      // 다시 하기 → 새 판, 그리고 탈락 흐름
      await b.ev(`document.getElementById('again').click()`); await sleep(300);
      const again = await b.ev(`({ alive: LZ.G.alive, st: LZ.G.me.state, hidden: document.getElementById('result').hidden })`);
      ok(`${tag} 다시 하기`, again.alive === 24 && again.st === 'plane' && again.hidden, JSON.stringify(again));
      await b.ev(`(()=>{ const G=LZ.G; for(const f of G.fighters) f.state==='plane' && (f.state='ground', f.x=1500+Math.random()*200, f.y=1500); const p=${OPEN}; G.me.x=p.x; G.me.y=p.y; G.me.hp=1; G.me.armor=0; const e=G.fighters[1]; e.guns=[{type:'rifle',mag:30},null]; e.x=G.me.x+150; e.y=G.me.y; e.target=G.me; e.react=0; for(let i=0;i<90;i++) LZ.update(1/30); return 1; })()`);
      await sleep(1700);
      const lost = await b.ev(`({ shown: !document.getElementById('result').hidden, title: document.getElementById('resTitle').textContent, alive: LZ.G.me.alive })`);
      ok(`${tag} 탈락 → 결과 화면`, lost.shown && !lost.alive && /탈락|상위권/.test(lost.title), JSON.stringify(lost));
      // 일시정지
      await b.ev(`document.getElementById('again').click()`); await sleep(200);
      if (w >= 768) await b.key('Escape', 'Escape'); else await b.ev('LZ.togglePause()'); await sleep(100);
      const pz = await b.ev(`({ paused: LZ.paused, shown: !document.getElementById('pause').hidden })`);
      await b.ev(`document.getElementById('resume').click()`);
      ok(`${tag} Esc 일시정지·계속`, pz.paused && pz.shown && !(await b.ev('LZ.paused')));
      // 실제 시간으로 몇 초 돌려 화면 갱신 오류·속도 확인
      if (w >= 768) await b.key(' ', 'Space'); else { await b.touchEv('touchStart', [{ x: 200, y: 300, id: 1 }]); await b.touchEv('touchEnd', []); } await sleep(5500);
      if (w < 768) { await b.touchEv('touchStart', [{ x: 80, y: 600, id: 3 }]); await b.touchEv('touchMove', [{ x: 80, y: 540, id: 3 }]); await sleep(600); }
      const fps = await b.ev(`new Promise(r=>{ let n=0; const t0=performance.now(); (function f(){ n++; if(performance.now()-t0<2000) requestAnimationFrame(f); else r(Math.round(n/2)); })(); })`);
      await b.shot(`${tag}_4_착지후`); if (w < 768) await b.touchEv('touchEnd', []);
      ok(`${tag} 실제 화면 갱신 (헤드리스 FPS 참고값)`, fps > 15, fps + ' fps');
      b.close();
    }
  } catch (e) { ok('시험 중 오류', false, e.stack.slice(0, 500)); }
  ok('페이지 오류 없음', !errors.length, errors.slice(0, 4).join(' | '));
  console.log(`스크린샷: ${shots}`);
  server.close(); setTimeout(() => process.exit(results.every(Boolean) ? 0 : 1), 1800);
});
