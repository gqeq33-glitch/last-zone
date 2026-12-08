// 한 파일짜리 게임 만들기: index.html + 화면 꾸밈 + 게임 코드 + three.js 를 HTML 파일 하나에 모두 넣는다.
// 실행: node tools/make_onefile.js  →  last-zone-onefile.html
// 이 파일 하나만 있으면 인터넷 없이 더블클릭으로도 실행된다 (기록은 브라우저에 저장).
'use strict';
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
// 스크립트 안의 </script 가 HTML 태그로 읽히지 않게 막는다
const safe = s => s.replace(/<\/script/gi, '<\\/script');

let html = read('index.html');
const must = (cond, what) => { if (!cond) { console.error('한 파일 만들기 실패: ' + what); process.exit(1); } };

// 1) 외부 파일 연결(앱 설정·아이콘)은 한 파일에서는 필요 없어 뺀다
html = html.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n?/g, '');
// 2) 화면 꾸밈을 안에 넣는다
must(html.includes('<link rel="stylesheet" href="src/style.css">'), 'style.css 연결을 못 찾음');
html = html.replace('<link rel="stylesheet" href="src/style.css">', () => `<style>\n${read('src/style.css')}\n</style>`);
// 3) 스크립트를 순서대로 안에 넣는다
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
must(scripts.length >= 12 && scripts[0] === 'vendor/three.min.js', '스크립트 목록이 예상과 다름: ' + scripts.join(', '));
for (const s of scripts) {
  let code = read(s);
  if (s === 'src/game.js') {
    const before = code;
    code = code.replace("'serviceWorker' in navigator &&", "false && 'serviceWorker' in navigator &&");   // 한 파일 판은 오프라인 저장 기능을 쓰지 않는다
    must(code !== before, 'game.js 의 서비스워커 등록 줄을 못 찾음');
  }
  const head = s === 'vendor/three.min.js' ? '/* three.js r128 — MIT License, Copyright 2010-2021 three.js authors (vendor/THREE-LICENSE.txt) */\n' : `/* ===== ${s} ===== */\n`;
  html = html.replace(`<script src="${s}"></script>`, () => `<script>\n${head}${safe(code)}\n</script>`);
}
// 4) 코드 페이지 링크는 웹 주소로 바꾼다 (한 파일 판에는 code.html 이 옆에 없으니까)
html = html.replace('href="code.html"', 'href="https://gqeq33-glitch.github.io/last-zone/code.html"');
html = html.replace('<title>라스트 존</title>', '<title>라스트 존 (한 파일 판)</title>');
must(!/<script src=|<link rel="stylesheet"/.test(html), '바깥 파일 연결이 남아 있음');

const out = path.join(root, 'last-zone-onefile.html');
fs.writeFileSync(out, html);
console.log(`last-zone-onefile.html 만듦: 스크립트 ${scripts.length}개 + 화면 꾸밈 포함, ${(Buffer.byteLength(html) / 1024).toFixed(0)}KB`);
