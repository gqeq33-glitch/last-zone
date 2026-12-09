// 코드 복사 페이지 만들기: 직접 만든 모든 파일을 한 페이지에 모아, 파일마다 복사·다운로드할 수 있게 한다.
// 실행: node tools/make_code_page.js  →  code.html (웹 주소: https://gqeq33-glitch.github.io/last-zone/code.html)
// 남이 만든 three.js 본체(vendor/three.min.js)와 그림 파일(icons/)은 넣지 않는다.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { execSync } = require('node:child_process');
const root = path.join(__dirname, '..');
// [묶음, 파일, 설명]
const FILES = [
  ['게임 화면', 'index.html', '게임 첫 화면. 메뉴·HUD·휴대폰 버튼을 담고 스크립트를 순서대로 불러온다'],
  ['게임 화면', 'src/style.css', '화면 꾸밈(메뉴·HUD·버튼·휴대폰 배치)'],
  ['게임 화면', 'manifest.webmanifest', '홈 화면에 추가할 때의 이름·아이콘·전체 화면 설정'],
  ['게임 화면', 'sw.js', '오프라인 실행: 첫 접속 때 파일을 저장해 둔다'],
  ['게임 코드', 'src/config.js', '모든 조정 값: 무기 5종, 조끼, 회복, 자기장, 난이도, 봇 성격, 화질, 카메라'],
  ['게임 코드', 'src/util.js', '수학·난수·평면 충돌 계산'],
  ['게임 코드', 'src/audio.js', 'Web Audio로 합성한 임시 효과음'],
  ['게임 코드', 'src/input.js', '키보드·마우스·터치 입력'],
  ['게임 코드', 'src/models.js', '코드로 만든 저폴리곤 사람·총·비행기·낙하산·바닥 물건과 동작'],
  ['게임 코드', 'src/world.js', '섬 지형·길·건물·엄폐물·나무·바위·물·자기장 벽, 충돌과 시야'],
  ['게임 코드', 'src/fx.js', '총알 궤적·총구 불꽃·불꽃·먼지·피·탄피 효과'],
  ['게임 코드', 'src/combat.js', '사격·명중·피해·조끼·장전·교체·회복·줍기·사망 상자'],
  ['게임 코드', 'src/vehicles.js', '탈것(사륜 버기): 직접 만든 모양, 타기·내리기, 운전, 충돌, 치이기, 총알 피해, 폭발'],
  ['게임 코드', 'src/events.js', '판 중간 사건: 보급 상자 투하(붉은 연기)·폭격 구역(경고 후 폭발, 건물 안은 안전)'],
  ['게임 코드', 'src/bots.js', '봇 판단(돌격형·균형형·잠복형)'],
  ['게임 코드', 'src/hud.js', '체력·탄약·미니맵·알림·피해 숫자·조준점'],
  ['게임 코드', 'src/game.js', '장면·빛·카메라, 한 판 진행, 자기장, 승패·재시작, 기록, AI 조종 모드'],
  ['도구', 'tools/ai_manager.js', 'AI 매니저: 오류 점검 + AI 자동 플레이 90판 + 재미 지표 분석·보고서'],
  ['도구', 'tools/bg_manager.js', '배그 비교 매니저: 배그 기준표와 체계·품질·재미 비교, 숫자 자동 수정(--apply), 만들 순서 목록'],
  ['도구', 'tools/bg_builder_prompt.md', '배그 비교 매니저의 자동 구현 담당 지시서 (목록 맨 위 1개를 만들어 ai-builder 브랜치에 커밋)'],
  ['도구', 'reference/battlegrounds_reference.json', '배그 비교 기준표 (공개 자료 출처·체계 목록·품질 기준·완료 조건)'],
  ['도구', 'tools/lib/browser.js', '화면 없는 크롬을 띄우고 조작하는 공용 코드'],
  ['도구', 'tools/play_test.js', '3D 판 기능 시험 37항목'],
  ['도구', 'tools/serve.js', '내 컴퓨터에서 게임을 여는 작은 서버 (http://127.0.0.1:8090)'],
  ['도구', 'tools/make_icons.js', '앱 아이콘 그리기'],
  ['도구', 'tools/make_code_page.js', '이 코드 복사 페이지를 만드는 도구'],
  ['도구', 'tools/make_onefile.js', '게임 전체를 HTML 파일 하나로 묶는 도구 (last-zone-onefile.html)'],
  ['도구', 'tools/play_test_2d.js', '예전 2D 판 시험'],
  ['자동 실행·설정', '.github/workflows/ai-manager.yml', 'GitHub에 올릴 때마다·매주 월요일 AI 매니저 자동 실행'],
  ['자동 실행·설정', 'package.json', '실행 명령 모음 (npm run manager 등)'],
  ['자동 실행·설정', '.gitignore', 'GitHub에 올리지 않을 파일'],
  ['문서', 'README.md', '실행 방법·조작·파일 구조·AI 매니저·한계'],
  ['문서', 'CREDITS.md', '쓴 외부 파일과 라이선스'],
  ['문서', 'ASSETS.md', '교체 후보 무료 에셋 (아직 내려받지 않음)'],
  ['문서', 'vendor/THREE-LICENSE.txt', 'three.js 라이선스(MIT) 원문'],
  ['보관', 'legacy-2d.html', '예전 2D 판 (파일 하나로 된 게임)']
];
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let commit = ''; try { commit = execSync('git rev-parse --short HEAD', { cwd: root, encoding: 'utf8' }).trim(); } catch (e) {}
const items = FILES.filter(([, f]) => fs.existsSync(path.join(root, f))).map(([group, f, desc], i) => {
  const text = fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
  return { i, group, f, desc, text, lines: text.split('\n').length, kb: (Buffer.byteLength(text) / 1024).toFixed(1) };
});
const missing = FILES.filter(([, f]) => !fs.existsSync(path.join(root, f))).map(x => x[1]);
const total = items.reduce((s, x) => s + x.lines, 0);
const groups = [...new Set(items.map(x => x.group))];
const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>라스트 존 전체 코드</title>
<style>
:root{--bg:#f6f5f1;--fg:#1d2420;--dim:#5b6660;--card:#fff;--line:#e2e0da;--code:#fbfaf7;--accent:#b8860b;--btn:#2c3a33;--btnfg:#fff;--ok:#1f7a4a}
@media (prefers-color-scheme:dark){:root{--bg:#121614;--fg:#eef1ec;--dim:#a3aea7;--card:#1b211e;--line:#2c3430;--code:#151a17;--accent:#f2b84b;--btn:#3e5a4a;--btnfg:#fff;--ok:#6fd39a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 system-ui,"Malgun Gothic",sans-serif}
header{position:sticky;top:0;z-index:5;background:var(--bg);border-bottom:1px solid var(--line);padding:10px 16px}
.wrap{max-width:1100px;margin:auto}.hrow{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
h1{font-size:20px;margin:0}h1 span{color:var(--accent)}.dim{color:var(--dim);font-size:13px}
input[type=search]{flex:1;min-width:180px;min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--fg);font:inherit}
button,.btn{font:inherit;font-size:14px;font-weight:700;min-height:36px;padding:6px 12px;border:0;border-radius:9px;background:var(--btn);color:var(--btnfg);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
button.ghost{background:transparent;color:var(--fg);box-shadow:inset 0 0 0 1px var(--line)}button.done{background:var(--ok)}
main{padding:12px 16px 60px}.toc{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px 16px;margin:8px 0 18px;font-size:14px}
.toc a{color:var(--fg);text-decoration:none}.toc a:hover{text-decoration:underline}.toc b{display:block;margin-top:6px;color:var(--accent);font-size:13px}
.file{background:var(--card);border:1px solid var(--line);border-radius:12px;margin:12px 0;overflow:hidden}
.fhead{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 12px;border-bottom:1px solid var(--line)}
.fname{font-family:ui-monospace,Consolas,monospace;font-weight:700;font-size:15px}.fdesc{flex:1 1 100%;color:var(--dim);font-size:13px;margin:0}
.fbtns{margin-left:auto;display:flex;gap:6px}
pre{margin:0;padding:10px 0;background:var(--code);overflow:auto;max-height:70vh;font:13px/1.5 ui-monospace,Consolas,"D2Coding",monospace;counter-reset:ln;tab-size:2}
pre.fold{max-height:260px}code{display:block}code span{display:block;padding:0 14px 0 0;white-space:pre}
code span::before{counter-increment:ln;content:counter(ln);display:inline-block;width:3.6em;margin-right:12px;padding-right:8px;text-align:right;color:var(--dim);border-right:1px solid var(--line);user-select:none;-webkit-user-select:none}
.hide{display:none}.note{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px;font-size:14px}
#toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:var(--btn);color:#fff;padding:8px 16px;border-radius:10px;font-weight:700;opacity:0;transition:opacity .2s;pointer-events:none}
</style></head><body>
<header><div class="wrap"><div class="hrow"><h1><span>라스트 존</span> 전체 코드</h1><input type="search" id="q" placeholder="파일 이름이나 코드 내용 검색" aria-label="검색"><button id="copyAll">전체 한번에 복사</button><button class="ghost" id="dlAll">전체 받기</button><button class="ghost" id="foldAll">모두 접기/펼치기</button></div>
<div class="dim">파일 ${items.length}개 · ${total.toLocaleString('ko-KR')}줄${commit ? ` · 커밋 ${commit}` : ''} · ${new Date().toLocaleDateString('ko-KR')} 생성 · 각 파일의 <b>복사</b>를 누르면 그 파일 전체가 복사돼요</div></div></header>
<main class="wrap">
<div class="note"><b>한 번에 받기</b> · <a href="last-zone-onefile.html" download>한 파일 게임 받기 (last-zone-onefile.html)</a> — three.js까지 모두 들어 있어 이 파일 하나만 더블클릭하면 인터넷 없이 실행돼요. · 위의 <b>전체 한번에 복사</b>는 아래 파일 ${items.length}개를 파일 이름 표시와 함께 하나로 이어 붙여 복사해요.</div>
<div class="note" style="margin-top:8px">게임 실행: <a href="./">./ (라스트 존)</a> · 저장소: <a href="https://github.com/gqeq33-glitch/last-zone">github.com/gqeq33-glitch/last-zone</a><br>
three.js 본체(<code style="display:inline">vendor/three.min.js</code>, r128, MIT)는 남이 만든 600KB 파일이라 여기 넣지 않았어요. 필요하면 <a href="vendor/three.min.js" download>파일 받기</a> 또는 저장소에서 받으세요. 아이콘 그림 파일도 빠져 있어요(<code style="display:inline">tools/make_icons.js</code>로 다시 만들 수 있음).${missing.length ? `<br>없는 파일: ${missing.map(esc).join(', ')}` : ''}</div>
<nav class="toc" aria-label="파일 목록">${groups.map(g => `<div><b>${esc(g)}</b>${items.filter(x => x.group === g).map(x => `<div><a href="#f${x.i}">${esc(x.f)}</a> <span class="dim">${x.lines}줄</span></div>`).join('')}</div>`).join('')}</nav>
${items.map(x => `<section class="file" id="f${x.i}" data-name="${esc(x.f.toLowerCase())}">
<div class="fhead"><span class="fname">${esc(x.f)}</span><span class="dim">${x.lines}줄 · ${x.kb}KB · ${esc(x.group)}</span>
<span class="fbtns"><button data-copy="${x.i}" aria-label="${esc(x.f)} 복사">복사</button><button class="ghost" data-dl="${x.i}" aria-label="${esc(x.f)} 파일로 받기">받기</button><button class="ghost" data-fold="${x.i}" aria-label="${esc(x.f)} 접기">접기</button></span>
<p class="fdesc">${esc(x.desc)}</p></div>
<pre id="p${x.i}"><code id="c${x.i}">${x.text.split('\n').map(l => `<span>${esc(l) || ' '}</span>`).join('')}</code></pre></section>`).join('\n')}
</main>
<div id="toast" role="status" aria-live="polite"></div>
<script>
const FILES = ${JSON.stringify(items.map(x => x.f))};
const src = i => [...document.getElementById('c' + i).children].map(s => s.textContent === ' ' && s.childElementCount === 0 && s.innerHTML === ' ' ? '' : s.textContent).join('\\n');
const toast = t => { const e = document.getElementById('toast'); e.textContent = t; e.style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.opacity = 0, 1600); };
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (err) {} ta.remove(); return ok;
  }
}
document.addEventListener('click', async e => {
  const c = e.target.closest('[data-copy]'), d = e.target.closest('[data-dl]'), f = e.target.closest('[data-fold]');
  if (c) { const i = +c.dataset.copy, ok = await copy(src(i)); c.textContent = ok ? '복사됨 ✓' : '복사 실패'; c.classList.toggle('done', ok); toast(ok ? FILES[i] + ' 복사했어요' : '복사하지 못했어요. 코드를 직접 선택해 주세요'); setTimeout(() => { c.textContent = '복사'; c.classList.remove('done'); }, 1800); }
  if (d) { const i = +d.dataset.dl, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([src(i)], { type: 'text/plain;charset=utf-8' })); a.download = FILES[i].split('/').pop(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  if (f) { const p = document.getElementById('p' + f.dataset.fold); p.classList.toggle('fold'); f.textContent = p.classList.contains('fold') ? '펼치기' : '접기'; }
});
const all = () => FILES.map((f, i) => '/* ==================== ' + f + ' ==================== */\\n' + src(i)).join('\\n\\n');
document.getElementById('copyAll').addEventListener('click', async e => { const b = e.currentTarget, ok = await copy(all()); b.textContent = ok ? '전체 복사됨 ✓' : '복사 실패'; b.classList.toggle('done', ok); toast(ok ? '파일 ' + FILES.length + '개를 한번에 복사했어요' : '복사하지 못했어요'); setTimeout(() => { b.textContent = '전체 한번에 복사'; b.classList.remove('done'); }, 2000); });
document.getElementById('dlAll').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([all()], { type: 'text/plain;charset=utf-8' })); a.download = 'last-zone-all-code.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
let folded = false;
document.getElementById('foldAll').addEventListener('click', () => { folded = !folded; document.querySelectorAll('pre').forEach(p => p.classList.toggle('fold', folded)); document.querySelectorAll('[data-fold]').forEach(b => b.textContent = folded ? '펼치기' : '접기'); });
document.getElementById('q').addEventListener('input', e => { const q = e.target.value.trim().toLowerCase(); document.querySelectorAll('.file').forEach(s => { const hit = !q || s.dataset.name.includes(q) || s.querySelector('code').textContent.toLowerCase().includes(q); s.classList.toggle('hide', !hit); }); });
</script>
</body></html>`;
// 페이지 안 스크립트의 문법을 미리 검사한다 (깨진 채로 올라가면 복사 버튼이 모두 멈춘다)
const pageJs = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
try { new Function(pageJs); } catch (e) { console.error('code.html 스크립트 문법 오류: ' + e.message); process.exit(1); }
fs.writeFileSync(path.join(root, 'code.html'), html);
console.log(`code.html 만듦: 파일 ${items.length}개, ${total}줄, ${(Buffer.byteLength(html) / 1024).toFixed(0)}KB${missing.length ? ' (없는 파일: ' + missing.join(', ') + ')' : ''}`);
