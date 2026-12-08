// 배그 비교 매니저: 배틀그라운드(공개 자료 기준표 reference/battlegrounds_reference.json)와 라스트 존을 비교하고, 고칠 수 있는 것은 자동으로 고친다.
// 실행: node tools/bg_manager.js [--apply] [--matches 20] [--rounds 4] [--skip-tests]
//   (기본)    ① 체계 비교: 배그에 있는 체계 중 우리 게임에 있는 것/없는 것을 실제 게임을 띄워 확인
//            ② 품질 비교: 그림자·색 처리·하늘·장면 정밀도·식물 밀도·질감·3D 소리 등을 실제 장면에서 측정
//            ③ 재미 지표: AI 매니저(tools/ai_manager.js)로 AI가 직접 플레이한 기록을 함께 본다
//   --apply   ④ 자동 수정: 재미 지표 중 숫자로 고칠 수 있는 것(자기장 시간·피해, 섬 크기, 총 퍼짐·피해, 난이도 조준)을
//               한 번에 하나씩 조금 바꿔 → 다시 플레이해 점수가 좋아질 때만 남기고 → 마지막에 기능 시험을 통과해야 확정한다.
//               (커밋·올리기는 하지 않는다. 바뀐 파일은 src/config.js 하나)
//   빠진 체계·품질은 숫자로 고칠 수 없어 '만들 순서 목록'(reports/bg-backlog.md)으로 남긴다. 자동 구현 담당(tools/bg_builder_prompt.md)이 이 목록을 위에서부터 만든다.
// 결과: reports/bg-compare.html · .md · .json, reports/bg-backlog.md, (적용 때) reports/bg-tune-log.json
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const B = require('./lib/browser');
const root = path.join(__dirname, '..'), OUT = path.join(root, 'reports');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const APPLY = !!arg('apply', false), PER = Math.max(3, +arg('matches', 20) || 20), ROUNDS = Math.max(1, +arg('rounds', 4) || 4), SKIP = !!arg('skip-tests', false);
const REF = JSON.parse(fs.readFileSync(path.join(root, 'reference', 'battlegrounds_reference.json'), 'utf8'));
const CFG_FILE = path.join(root, 'src', 'config.js');
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(...a);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------- ①② 체계·품질: 실제 게임을 띄워 확인 ---------- */
function grepHit([files, re]) { return files.split('|').some(f => { try { return new RegExp(re, 'i').test(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { return false; } }); }
async function inspect(chrome) {
  const errors = [], srv = await B.serve(root), b = await B.open(chrome, 1280, 800, errors);
  const res = { features: [], quality: [], stats: null, errors };
  try {
    await b.send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/index.html?test` }); await B.sleep(2500);
    await b.ev(`document.querySelector('[data-q=high]').click(); 1`);
    await b.ev(`(()=>{ LZ.test.startGame(); LZ.test.setAutopilot(true, 1); for (let i = 0; i < 30 * 40 && !LZ.game.over; i++) LZ.test.update(1/30); return 1; })()`);
    await b.ev(`new Promise(r => { let n = 0; (function f() { if (++n < 20) requestAnimationFrame(f); else r(1); })(); })`);
    for (const f of REF.features) {
      let have = false;
      if (f.detect.probe) have = await b.ev(`(()=>{ try { const C = LZ.CFG; return !!(${f.detect.probe}); } catch (e) { return false; } })()`);
      else if (f.detect.grep) have = grepHit(f.detect.grep);
      res.features.push({ ...f, have });
    }
    for (const q of REF.quality) {
      let have = false;
      if (q.grep) have = grepHit(q.grep);
      else have = await b.ev(`(()=>{ try { const R = LZ.test.renderer, S = LZ.test.scene, I = R.info; return !!(${q.detect}); } catch (e) { return false; } })()`);
      res.quality.push({ ...q, have });
    }
    res.stats = await b.ev(`(()=>{ const R = LZ.test.renderer, S = LZ.test.scene; let inst = 0, mesh = 0; const tex = new Set(), mats = new Set(); S.traverse(o => { if (o.isInstancedMesh) inst += o.count; if (o.isMesh) mesh++; const a = Array.isArray(o.material) ? o.material : [o.material]; for (const x of a) if (x) { mats.add(x); if (x.map) tex.add(x); } });
      return { triangles: R.info.render.triangles, calls: R.info.render.calls, meshes: mesh, instances: inst, materials: mats.size, textured: tex.size, shadow: R.shadowMap.enabled, toneMapping: R.toneMapping }; })()`);
    await b.shot(path.join(OUT, 'bg-scene.png'));
  } catch (e) { errors.push('점검 중 오류: ' + e.message); }
  b.close(); srv.close();
  return res;
}

/* ---------- ③ 재미 지표: AI 매니저 실행 ---------- */
function measure(tag) {
  const out = path.join(OUT, 'bg-run');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'ai_manager.js'), '--skip-tests', '--matches', String(PER), '--out', out], { encoding: 'utf8', timeout: 30 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
  let j = null; try { j = JSON.parse(fs.readFileSync(path.join(out, 'ai-manager-latest.json'), 'utf8')); } catch (e) {}
  if (!j || j.pageErrors.length) { log(`  [${tag}] 측정 실패 ${j ? '페이지 오류 ' + j.pageErrors.join(' / ') : (r.stderr || '').slice(-300)}`); return null; }
  const rows = Object.fromEntries(j.rows.map(x => [x.name, x]));
  // '오류' 줄은 기능 시험을 건너뛰어 늘 '보통'이므로 비교 점수에서 뺀다
  const play = j.rows.filter(x => x.name !== '오류'), score = Math.round(play.reduce((s, x) => s + x.score, 0) / play.length);
  log(`  [${tag}] 재미 점수 ${score} — ${j.rows.filter(x => x.grade !== '좋음' && x.name !== '오류').map(x => `${x.name} ${x.value}`).join(' · ') || '모두 좋음'}`);
  return { score, rows, json: j };
}

/* ---------- ④ 자동 수정: config.js 숫자만, 조금씩, 좋아질 때만 ---------- */
const readCfg = txt => { const box = {}; box.window = box; vm.runInNewContext(txt, box); return box.LZ.CFG; };
const fmt = v => { const s = String(+(+v).toFixed(3)); return s.startsWith('0.') ? s.slice(1) : s; };
const setZones = (txt, Z) => txt.replace(/ZONES: \[\[[^\n]*?\]\],/, `ZONES: [${Z.map(z => `[${z.map(fmt).join(', ')}]`).join(', ')}],`);
const setGun = (txt, gun, field, v) => txt.replace(new RegExp(`(${gun}:\\s*\\{[^}\\n]*?\\b${field}: )([\\d.]+)`), (m, a) => a + fmt(v));
const setDiffAim = (txt, i, v) => { let k = -1; return txt.replace(/(DIFF: \[[^\n]*)/, line => line.replace(/aim: ([\d.]+)/g, (m) => ++k === i ? 'aim: ' + fmt(v) : m)); };
// 지표 이름 → 바꿀 방법. 값이 한계에 닿으면 null(더 못 바꿈)
const FIXES = {
  '첫 교전까지 시간': (txt, C) => { const Z = C.ZONES.map(z => z.slice()); if (Z[0][0] <= 16) return null; Z[0][0] = Math.max(16, Z[0][0] - 4); return { txt: setZones(txt, Z), what: `첫 자기장 대기 ${C.ZONES[0][0]}→${Z[0][0]}초` }; },
  '가장 긴 조용한 구간': (txt, C) => { const Z = C.ZONES.map(z => z.slice()); if (Z.every(z => z[0] <= 10)) return null; Z.forEach(z => z[0] = Math.max(10, Math.round(z[0] * .88))); return { txt: setZones(txt, Z), what: `자기장 대기 시간 모두 12% 줄임 (${C.ZONES.map(z => z[0]).join('/')}→${Z.map(z => z[0]).join('/')})` }; },
  '한 판 길이': (txt, C, row) => { const m = /(\d+)/.exec(row.value), d = m ? +m[1] : 0, k = d > 360 ? .9 : d < 120 ? 1.1 : 0; if (!k) return null; const Z = C.ZONES.map(z => [Math.max(8, Math.round(z[0] * k)), Math.max(8, Math.round(z[1] * k)), z[2], z[3]]); return { txt: setZones(txt, Z), what: `자기장 대기·축소 시간 ×${k}` }; },
  '자기장으로 쓰러진 비율': (txt, C) => { const Z = C.ZONES.map(z => z.slice()); if (Z[0][3] <= .3) return null; Z.forEach(z => z[3] = Math.max(.3, +(z[3] * .85).toFixed(2))); return { txt: setZones(txt, Z), what: `자기장 피해 ×0.85 (${C.ZONES.map(z => z[3]).join('/')}→${Z.map(z => z[3]).join('/')})` }; },
  '명중률': (txt, C, row) => { const m = /(\d+)%/.exec(row.value), a = m ? +m[1] / 100 : null; if (a == null) return null; const k = a < .15 ? .9 : a > .6 ? 1.1 : 0; if (!k) return null; let t = txt; for (const g of Object.keys(C.GUNS)) t = setGun(t, g, 'spread', C.GUNS[g].spread * k); return { txt: t, what: `총 퍼짐 모두 ×${k}` }; },
  '난이도 곡선': (txt, C) => { const e = C.DIFF[0].aim, h = C.DIFF[2].aim; if (e >= .45 && h <= .04) return null; let t = setDiffAim(txt, 0, Math.min(.45, e + .03)); t = setDiffAim(t, 2, Math.max(.04, h - .01)); return { txt: t, what: `쉬움 조준 흔들림 ${e}→${fmt(Math.min(.45, e + .03))}, 어려움 ${h}→${fmt(Math.max(.04, h - .01))}` }; },
  '교전 비율': (txt, C, row) => { const m = /(\d+)%/.exec(row.value), a = m ? +m[1] / 100 : null; if (a == null) return null; const n = a < .15 ? C.ISLAND - 8 : a > .5 ? C.ISLAND + 8 : C.ISLAND; if (n === C.ISLAND || n < 120 || n > 170) return null; return { txt: txt.replace(/ISLAND: \d+/, 'ISLAND: ' + n), what: `섬 크기 ${C.ISLAND}→${n}` }; },
  '무기 다양성': (txt, C, row, j) => { const w = Object.entries(j.weaponKills || {}); if (w.length < 2) return null; w.sort((a, b) => b[1] - a[1]); const [hi] = w[0], [lo] = w[w.length - 1]; if (!C.GUNS[hi] || !C.GUNS[lo]) return null; let t = setGun(txt, hi, 'dmg', Math.round(C.GUNS[hi].dmg * .95)); t = setGun(t, lo, 'dmg', Math.round(C.GUNS[lo].dmg * 1.06)); return { txt: t, what: `${hi} 피해 ${C.GUNS[hi].dmg}→${Math.round(C.GUNS[hi].dmg * .95)}, ${lo} ${C.GUNS[lo].dmg}→${Math.round(C.GUNS[lo].dmg * 1.06)}` }; }
};
const NOT_AUTO = { '첫 무기까지 시간': 'game.js spawnLoot 의 물건 배치(코드 수정)', '안 보이는 적에게 당한 비율': 'hud.js 피격 표시·world.js 차폐(코드 수정)', '멈춰 있는 봇': 'bots.js 막힘 처리(코드 수정)', '오류': '오류 목록을 먼저 고침' };

function runTests() {
  if (SKIP) return { ok: true, note: '기능 시험 건너뜀' };
  const r = spawnSync(process.execPath, [path.join(__dirname, 'play_test.js')], { encoding: 'utf8', timeout: 20 * 60 * 1000, maxBuffer: 32 * 1024 * 1024 });
  const out = (r.stdout || '') + (r.stderr || ''), pass = (out.match(/^✅/gm) || []).length, fail = out.split('\n').filter(l => l.startsWith('❌'));
  return { ok: pass > 0 && !fail.length, note: `기능 시험 통과 ${pass} / 실패 ${fail.length}`, fail };
}

async function tune() {
  const original = fs.readFileSync(CFG_FILE, 'utf8'), steps = [];
  log(`▶ 4단계 자동 수정: 최대 ${ROUNDS}번, 한 번에 하나씩 (난이도마다 ${PER}판으로 측정)`);
  let base = measure('시작'); if (!base) return { steps, applied: false, note: '처음 측정 실패' };
  const startScore = base.score, tried = new Set();
  for (let r = 0; r < ROUNDS; r++) {
    const txt = fs.readFileSync(CFG_FILE, 'utf8'), C = readCfg(txt);
    const cand = Object.values(base.rows).filter(x => x.grade !== '좋음' && FIXES[x.name] && !tried.has(x.name)).sort((a, b) => a.score - b.score);
    let fix = null, row = null;
    for (const x of cand) { tried.add(x.name); const f = FIXES[x.name](txt, C, x, base.json); if (f && f.txt !== txt) { fix = f; row = x; break; } }
    if (!fix) { log('  더 바꿀 수 있는 숫자 지표가 없습니다.'); break; }
    try { readCfg(fix.txt); } catch (e) { steps.push({ target: row.name, what: fix.what, kept: false, why: '설정 파일 문법 오류: ' + e.message }); continue; }
    fs.writeFileSync(CFG_FILE, fix.txt);
    log(`  시도 ${r + 1}: [${row.name} ${row.value}] → ${fix.what}`);
    const now = measure('시도 ' + (r + 1));
    const nr = now && now.rows[row.name];
    const better = now && (now.score >= base.score + 2 || (now.score >= base.score && nr && nr.score > row.score));
    steps.push({ target: row.name, before: row.value, after: nr ? nr.value : '-', what: fix.what, scoreBefore: base.score, scoreAfter: now ? now.score : null, kept: !!better });
    if (better) { log(`    ✔ 남김 (점수 ${base.score}→${now.score})`); base = now; }
    else { log(`    ✖ 되돌림 (점수 ${base.score}→${now ? now.score : '측정 실패'})`); fs.writeFileSync(CFG_FILE, txt); }
  }
  const changed = fs.readFileSync(CFG_FILE, 'utf8') !== original;
  let tests = null;
  if (changed) {
    log('▶ 바뀐 값으로 기능 시험 실행…'); tests = runTests(); log('  ' + tests.note);
    if (!tests.ok) { fs.writeFileSync(CFG_FILE, original); log('  ✖ 기능 시험 실패 → 모든 수정을 되돌렸습니다'); }
    else { spawnSync(process.execPath, [path.join(__dirname, 'make_onefile.js')]); spawnSync(process.execPath, [path.join(__dirname, 'make_code_page.js')]); }
  }
  const log2 = { when: new Date().toISOString(), per: PER, startScore, endScore: base.score, applied: changed && (!tests || tests.ok), tests, steps };
  fs.writeFileSync(path.join(OUT, 'bg-tune-log.json'), JSON.stringify(log2, null, 1));
  return { ...log2, final: base };
}

/* ---------- 보고서 ---------- */
function writeReports(ins, play, tuned) {
  const sumW = a => a.reduce((s, x) => s + x.w, 0);
  const fScore = Math.round(100 * sumW(ins.features.filter(x => x.have)) / sumW(ins.features));
  const qScore = Math.round(100 * sumW(ins.quality.filter(x => x.have)) / sumW(ins.quality));
  const fun = play ? play.score : null;
  const backlog = [...ins.features.filter(x => !x.have).map(x => ({ kind: '체계', ...x })), ...ins.quality.filter(x => !x.have).map(x => ({ kind: '품질', cat: '품질', ...x }))].sort((a, b) => b.w - a.w);
  const notAuto = play ? Object.values(play.rows).filter(x => x.grade !== '좋음' && NOT_AUTO[x.name]).map(x => ({ name: x.name, value: x.value, how: NOT_AUTO[x.name] })) : [];
  const json = { when: new Date().toISOString(), reference: REF.sources, scaleNote: REF.scale_note, featureScore: fScore, qualityScore: qScore, funScore: fun, stats: ins.stats, features: ins.features.map(({ id, cat, name, w, kind, have }) => ({ id, cat, name, w, kind, have })), quality: ins.quality.map(({ id, name, w, have }) => ({ id, name, w, have })), backlog: backlog.map(({ kind, id, name, w, plan }) => ({ kind, id, name, w, plan })), notAuto, tune: tuned ? { applied: tuned.applied, startScore: tuned.startScore, endScore: tuned.endScore, steps: tuned.steps, tests: tuned.tests && tuned.tests.note } : null, errors: ins.errors };
  fs.writeFileSync(path.join(OUT, 'bg-compare.json'), JSON.stringify(json, null, 1));
  const cond = x => x.detect && x.detect.probe ? `게임 안에서 \`${x.detect.probe}\` 가 참 (C = LZ.CFG)` : x.detect && x.detect.grep ? `\`${x.detect.grep[0]}\` 에 \`${x.detect.grep[1]}\` 가 있음` : x.grep ? `\`${x.grep[0]}\` 에 \`${x.grep[1]}\` 가 있음` : `장면 검사 \`${x.detect}\` 가 참 (R = 렌더러, S = 장면)`;
  const kindTxt = k =>k === 'wiki' ? '배그 공개 자료' : k === 'devletter' ? '배그 개발자 글' : '장르 공통(출처 없음)';
  const bl = ['# 만들 순서 목록 (배그 비교 매니저가 자동으로 만듦)', '', `- 만든 때: ${new Date().toLocaleString('ko-KR')}`, '- 규칙: 위에서부터 하나씩. 이름·모양·소리·UI는 배그 것을 쓰지 않고 직접 만든다. 각 항목의 "완료 조건"이 참이 되면 다음 비교 때 자동으로 목록에서 빠진다.', '',
    ...backlog.map((x, i) => `${i + 1}. **${x.name}** (${x.kind}·중요도 ${x.w}) \`id: ${x.id}\`\n   - 만드는 방법: ${x.plan || '-'}\n   - 완료 조건: ${cond(x)}`), '',
    ...(notAuto.length ? ['## 숫자로 못 고치는 재미 지표 (코드 수정 필요)', ...notAuto.map(x => `- ${x.name} (${x.value}): ${x.how}`)] : [])].join('\n');
  fs.writeFileSync(path.join(OUT, 'bg-backlog.md'), bl);
  const md = [`# 배그 비교 매니저 보고서 — 라스트 존`, '', `- 실행: ${new Date().toLocaleString('ko-KR')}`, `- **체계 충족도 ${fScore}%** · **품질 충족도 ${qScore}%** · 재미 추정 점수 ${fun ?? '-'}`, `- 규모 차이: ${REF.scale_note}`, '',
    '## 체계 비교', '| 묶음 | 체계 | 근거 | 우리 게임 |', '|---|---|---|---|', ...ins.features.map(f => `| ${f.cat} | ${f.name} | ${kindTxt(f.kind)} | ${f.have ? '있음' : '**없음**'} |`), '',
    '## 품질 비교', `측정값: 삼각형 ${ins.stats ? ins.stats.triangles.toLocaleString() : '-'}개 · 그리기 ${ins.stats ? ins.stats.calls : '-'}번 · 반복 물체 ${ins.stats ? ins.stats.instances : '-'}개 · 질감 재질 ${ins.stats ? ins.stats.textured : '-'}종`, '', '| 품질 항목 | 우리 게임 |', '|---|---|', ...ins.quality.map(q => `| ${q.name} | ${q.have ? '있음' : '**없음**'} |`), '',
    ...(tuned ? ['## 자동 수정 결과', `- ${tuned.applied ? '수정 확정' : '확정된 수정 없음'} (재미 점수 ${tuned.startScore}→${tuned.endScore}${tuned.tests ? ', ' + tuned.tests.note : ''})`, ...tuned.steps.map(s => `- ${s.kept ? '✔ 남김' : '✖ 되돌림'} [${s.target}] ${s.what} (${s.before ?? ''}→${s.after ?? ''}, 점수 ${s.scoreBefore}→${s.scoreAfter ?? '-'})`), ''] : []),
    '## 다음에 만들 것 (상위 5개)', ...backlog.slice(0, 5).map((x, i) => `${i + 1}. ${x.name} — ${x.plan || ''}`), '', '> 배그의 숫자(100명·64㎢·30분)는 휴대폰 짧은 판 목표와 달라 맞추지 않습니다. "체계가 있는가"와 "품질 측정값"만 비교하며, 재미 점수는 AI 플레이 추정치입니다.', '', `기준 자료: ${Object.values(REF.sources).join(' · ')}`].join('\n');
  fs.writeFileSync(path.join(OUT, 'bg-compare.md'), md);
  const bar = (label, v) => `<div class="card"><span class="dim">${label}</span><b>${v ?? '-'}${v == null ? '' : label.includes('점수') ? '' : '%'}</b><div class="bar"><i style="width:${v || 0}%"></i></div></div>`;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>배그 비교 매니저 보고서</title><style>
body{margin:0;font:15px/1.6 system-ui,"Malgun Gothic",sans-serif;background:#f6f5f1;color:#1d2420}main{max-width:1000px;margin:auto;padding:16px}h1{font-size:22px}h2{font-size:18px;margin-top:26px}
.top{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.card{background:#fff;border:1px solid #e2e0da;border-radius:12px;padding:12px}.card b{display:block;font-size:26px}.dim{color:#5b6660;font-size:13px}
.bar{height:8px;background:#eee;border-radius:4px;overflow:hidden}.bar i{display:block;height:100%;background:#b8860b}table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden}td,th{padding:7px 10px;border-bottom:1px solid #eee;text-align:left;font-size:14px}.no{color:#b23b2a;font-weight:700}.yes{color:#1f7a4a}
img{max-width:100%;border-radius:12px;border:1px solid #e2e0da}ol li{margin:6px 0}</style></head><body><main>
<h1>배그 비교 매니저 보고서 — 라스트 존</h1><p class="dim">${new Date().toLocaleString('ko-KR')} · 기준: ${Object.values(REF.sources).map(esc).join(' · ')}</p>
<div class="top">${bar('체계 충족도', fScore)}${bar('품질 충족도', qScore)}<div class="card"><span class="dim">재미 추정 점수</span><b>${fun ?? '-'} / 100</b><span class="dim">AI 플레이 ${PER * 3}판 기준</span></div></div>
<p class="dim">${esc(REF.scale_note)}</p>
<h2>체계 비교</h2><table><tr><th>묶음</th><th>체계</th><th>근거</th><th>우리 게임</th></tr>${ins.features.map(f => `<tr><td>${esc(f.cat)}</td><td>${esc(f.name)}</td><td class="dim">${kindTxt(f.kind)}</td><td class="${f.have ? 'yes' : 'no'}">${f.have ? '있음' : '없음'}</td></tr>`).join('')}</table>
<h2>품질 비교</h2><p class="dim">삼각형 ${ins.stats ? ins.stats.triangles.toLocaleString() : '-'}개 · 그리기 ${ins.stats ? ins.stats.calls : '-'}번 · 반복 물체 ${ins.stats ? ins.stats.instances : '-'}개 · 질감 재질 ${ins.stats ? ins.stats.textured : '-'}종 (화질 높음, 1280×800)</p>
<table><tr><th>품질 항목</th><th>우리 게임</th><th>없을 때 만드는 방법</th></tr>${ins.quality.map(q => `<tr><td>${esc(q.name)}</td><td class="${q.have ? 'yes' : 'no'}">${q.have ? '있음' : '없음'}</td><td class="dim">${q.have ? '' : esc(q.plan)}</td></tr>`).join('')}</table>
${tuned ? `<h2>자동 수정 결과</h2><p>${tuned.applied ? '<b class="yes">수정 확정</b>' : '확정된 수정 없음'} — 재미 점수 ${tuned.startScore} → ${tuned.endScore}${tuned.tests ? ' · ' + esc(tuned.tests.note) : ''}</p><table><tr><th>결과</th><th>지표</th><th>바꾼 값</th><th>지표 변화</th><th>점수</th></tr>${tuned.steps.map(s => `<tr><td class="${s.kept ? 'yes' : 'no'}">${s.kept ? '남김' : '되돌림'}</td><td>${esc(s.target)}</td><td>${esc(s.what)}</td><td>${esc((s.before ?? '') + ' → ' + (s.after ?? ''))}</td><td>${s.scoreBefore} → ${s.scoreAfter ?? '-'}</td></tr>`).join('')}</table>` : ''}
<h2>다음에 만들 것</h2><ol>${backlog.slice(0, 10).map(x => `<li><b>${esc(x.name)}</b> <span class="dim">(${x.kind}·중요도 ${x.w})</span><br><span class="dim">${esc(x.plan || '')}</span></li>`).join('')}</ol>
${notAuto.length ? `<h2>숫자로 못 고치는 재미 지표</h2><ul>${notAuto.map(x => `<li>${esc(x.name)} (${esc(x.value)}): ${esc(x.how)}</li>`).join('')}</ul>` : ''}
<h2>측정한 장면</h2><img src="bg-scene.png" alt="측정 때 장면">
<p class="dim">배그의 이름·캐릭터·지도·UI·소리·코드는 쓰지 않습니다. 체계가 있는지와 품질 측정값만 비교합니다. 재미 점수는 AI 플레이 추정치입니다.</p></main></body></html>`;
  fs.writeFileSync(path.join(OUT, 'bg-compare.html'), html);
  return { fScore, qScore, fun, backlog };
}

(async () => {
  const chrome = B.findChrome(); if (!chrome) { console.error('크롬을 찾지 못했습니다 (환경변수 CHROME 으로 경로 지정)'); process.exit(1); }
  log('▶ 1·2단계 배그 기준 체계·품질 점검 (게임을 실제로 띄워 확인)');
  const ins = await inspect(chrome);
  log(`  체계 ${ins.features.filter(x => x.have).length}/${ins.features.length} · 품질 ${ins.quality.filter(x => x.have).length}/${ins.quality.length} · 페이지 오류 ${ins.errors.length}건`);
  let play = null, tuned = null;
  if (APPLY) { tuned = await tune(); play = tuned.final || null; }
  else { log(`▶ 3단계 재미 지표 (난이도마다 ${PER}판)`); play = measure('현재'); }
  const r = writeReports(ins, play, tuned);
  log(`\n체계 충족도 ${r.fScore}% · 품질 충족도 ${r.qScore}% · 재미 점수 ${r.fun ?? '-'}`);
  log(`다음에 만들 것: ${r.backlog.slice(0, 3).map(x => x.name).join(' → ')}`);
  log(`보고서: ${path.join(OUT, 'bg-compare.html')}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, fs.readFileSync(path.join(OUT, 'bg-compare.md'), 'utf8') + '\n');
  process.exit(ins.errors.length ? 1 : 0);
})().catch(e => { console.error('배그 비교 매니저 실패:', e); process.exit(1); });
