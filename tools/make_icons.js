// 앱 아이콘 만들기: 화면 없는 크롬에서 캔버스로 그려 PNG로 저장. 실행: node tools/make_icons.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { spawn } = require('node:child_process');
const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const draw = `(size, maskable) => { const c=document.createElement('canvas'); c.width=c.height=size; const g=c.getContext('2d'), s=size/512;
  g.scale(s,s); g.fillStyle='#16201B'; g.fillRect(0,0,512,512);
  const k = maskable ? .78 : 1; g.translate(256,256); g.scale(k,k); g.translate(-256,-256);
  const gr=g.createRadialGradient(256,256,40,256,256,250); gr.addColorStop(0,'#5E8C4A'); gr.addColorStop(1,'#2E5A3A'); g.fillStyle=gr; g.beginPath(); g.arc(256,256,230,0,7); g.fill();
  g.strokeStyle='rgba(120,170,255,.95)'; g.lineWidth=18; g.beginPath(); g.arc(256,256,200,0,7); g.stroke();
  g.strokeStyle='#fff'; g.setLineDash([26,18]); g.lineWidth=10; g.beginPath(); g.arc(280,236,110,0,7); g.stroke(); g.setLineDash([]);
  g.strokeStyle='#F2B84B'; g.lineWidth=22; g.lineCap='round'; g.beginPath(); g.arc(256,256,62,0,7); g.stroke();
  for (const [x1,y1,x2,y2] of [[256,150,256,200],[256,312,256,362],[150,256,200,256],[312,256,362,256]]) { g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2); g.stroke(); }
  g.fillStyle='#F2B84B'; g.beginPath(); g.arc(256,256,14,0,7); g.fill();
  return c.toDataURL('image/png').split(',')[1]; }`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lzicon-')), port = 9411;
  const p = spawn(chrome, ['--headless=new', '--no-sandbox', `--user-data-dir=${dir}`, '--remote-debugging-port=' + port, 'about:blank'], { stdio: 'ignore' });
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.find(t => t.type === 'page')) break; } catch (e) {} await sleep(200); }
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const w = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
  const ev = x => new Promise(r => { const i = ++id; w.set(i, m => r(m.result.result.value)); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: x, returnByValue: true } })); });
  for (const [n, size, mask] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['maskable-512.png', 512, true], ['apple-touch-icon.png', 180, false]])
    fs.writeFileSync(path.join(__dirname, '..', 'icons', n), Buffer.from(await ev(`(${draw})(${size}, ${mask})`), 'base64'));
  ws.close(); p.kill(); console.log('아이콘 4개 저장'); setTimeout(() => process.exit(0), 500);
})();
