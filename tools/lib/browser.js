// 공용: 게임 폴더를 내 컴퓨터 서버로 열고, 화면 없는 크롬을 CDP(개발자 도구 연결)로 조작한다
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
exports.sleep = sleep;
exports.findChrome = () => process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
exports.serve = dir => new Promise(res => {
  const root = path.resolve(dir);
  const srv = http.createServer((q, s) => {
    const rel = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^[/]+/, '') || 'index.html', f = path.join(root, rel);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
  });
  srv.listen(0, '127.0.0.1', () => res(srv));
});
// 크롬 하나를 띄운다. errors 배열에 페이지 예외·console.error를 모은다
exports.open = async (chrome, w, h, errors) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lz-mgr-')), port = 9500 + Math.floor(Math.random() * 400);
  const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', `--user-data-dir=${dir}`, `--window-size=${w},${h}`, '--remote-debugging-port=' + port, 'about:blank'], { stdio: 'ignore' });
  let list = [];
  for (let i = 0; i < 75; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (Array.isArray(l) && l.find(t => t.type === 'page')) { list = l; break; } } catch (e) {} await sleep(200); }
  if (!list.length) { proc.kill(); throw new Error('크롬 디버그 포트 ' + port + '에 연결하지 못함'); }
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const wait = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(`${w}x${h} 예외: ${(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300)}`);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(`${w}x${h} console.error: ${m.params.args.map(a => a.value || a.description).join(' ').slice(0, 300)}`);
    if (m.method === 'Network.loadingFailed' && !m.params.canceled) errors.push(`${w}x${h} 불러오기 실패: ${m.params.errorText}`);
  });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, timeout: 600000 }); if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description || 'eval').slice(0, 500)); return r.result.result.value; };
  const shot = async file => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };
  return { send, ev, shot, close: () => { try { ws.close(); } catch (e) {} proc.kill(); setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }, 1500); } };
};
