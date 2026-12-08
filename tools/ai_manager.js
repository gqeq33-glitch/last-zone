// AI 매니저: 게임을 실제로 실행해 ① 오류를 점검하고 ② AI가 직접 여러 판을 플레이한 기록으로 ③ 재미 지표를 분석해 보고서를 만든다.
// 실행: node tools/ai_manager.js [--matches 3] [--out reports] [--skip-tests]
//   --matches  난이도마다 AI가 플레이할 판 수 (기본 30 → 쉬움·보통·어려움 합 90판. 적으면 우연에 크게 흔들린다)
//   --skip-tests  기능 시험(tools/play_test.js)을 건너뛴다
// 결과: <out>/ai-manager-latest.html · .md · .json 과 날짜별 사본. 오류가 있으면 종료 코드 1.
// 주의: "재미"는 사람이 아니라 AI 플레이 기록에서 계산한 추정치다. 실제 사람의 느낌은 직접 해 봐야 안다.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const B = require('./lib/browser');
const root = path.join(__dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const PER = Math.max(1, +arg('matches', 30) || 30), OUT = path.resolve(root, String(arg('out', 'reports'))), SKIP = !!arg('skip-tests', false);
const DIFF_NAME = ['쉬움', '보통', '어려움'];
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(...a);

/* ---------- 1) 오류 점검: 기능 시험 실행 ---------- */
function runFunctionalTests() {
  if (SKIP) return { skipped: true, pass: 0, fail: 0, failures: [], log: '' };
  log('▶ 1단계 오류 점검: 기능 시험(tools/play_test.js) 실행 중…');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'play_test.js'), path.join(OUT, 'shots')], { encoding: 'utf8', timeout: 20 * 60 * 1000, maxBuffer: 32 * 1024 * 1024 });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = (out.match(/^✅/gm) || []).length, failures = out.split('\n').filter(l => l.startsWith('❌'));
  log(`  기능 시험: 통과 ${pass} / 실패 ${failures.length}`);
  for (const l of out.split('\n').filter(l => l.startsWith('❌') || l.includes('⚠'))) log('    ' + l);
  return { skipped: false, pass, fail: failures.length, failures, log: out.slice(-6000) };
}

/* ---------- 2) AI 자동 플레이 (페이지 안에서 실행) ---------- */
// 전투 함수에 기록 장치를 단다 (게임 코드는 바꾸지 않는다)
const INSTR = `(()=>{ if (window.__instr) return 1; window.__instr = 1; const K = LZ.K;
  const wrap = (n, pre) => { const o = K[n]; K[n] = function (...a) { try { pre(...a); } catch (e) {} return o.apply(this, a); }; };
  wrap('fire', f => { const M = window.__M, g = LZ.game; if (!M || f !== g.me) return; const gun = K.curGun(f); if (!gun || gun.mag <= 0) return; M.shots++; M.pellets += LZ.CFG.GUNS[gun.type].pellets; M.lastCombat = g.t; M.wShots[gun.type] = (M.wShots[gun.type] || 0) + 1; });
  wrap('hurt', (v, dmg, by, kind) => { const M = window.__M, g = LZ.game; if (!M || !v.alive) return; if (v === g.me) { if (kind === 'zone') M.zoneDmg += dmg; else { M.dmgTaken += dmg; M.lastCombat = g.t; if (M.firstFight == null && M.landT != null) M.firstFight = g.t - M.landT; } } if (by === g.me && v !== by) { M.hits++; M.lastCombat = g.t; if (M.firstFight == null && M.landT != null) M.firstFight = g.t - M.landT; } });
  wrap('die', (v, by, kind) => { const M = window.__M, g = LZ.game; if (!M) return; const zone = kind === 'zone' && (!by || !by.alive || by === v); const w = by && by.guns && by.guns[by.cur] ? by.guns[by.cur].type : null; M.deaths.push({ t: Math.round(g.t), me: v === g.me, zone, weapon: zone ? null : w, byMe: by === g.me });
    if (v === g.me) M.meDeath = { t: Math.round(g.t), zone, seen: by && by !== v ? LZ.W.canSee(by, v) : null, dist: by && by !== v ? Math.round(Math.hypot(by.x - v.x, by.z - v.z)) : null, weapon: zone ? null : w, by: by ? by.name : null }; });
  wrap('removeItem', it => { const M = window.__M, g = LZ.game; if (M && Math.hypot(it.x - g.me.x, it.z - g.me.z) < 3) M.pickups++; });
  return 1; })()`;
const MATCH = d => `(()=>{ LZ.test.setDiff(${d}); LZ.test.startGame(); LZ.test.setAutopilot(true, 1); LZ.game.me.skill = { aim: .09, react: [.3, .55], see: 50 };   /* AI 플레이어는 봇보다 조금 잘 쏘는 '숙련 플레이어'로 고정: 난이도는 상대 봇만 바꾼다 */
  const g = LZ.game, me = g.me, dt = 1 / 30;
  const M = window.__M = { shots: 0, pellets: 0, hits: 0, dmgTaken: 0, zoneDmg: 0, firstFight: null, lastCombat: -99, wShots: {}, deaths: [], meDeath: null, pickups: 0, landT: null, firstGun: null, firstContact: null, combat: 0, quiet: 0, maxQuiet: 0, curve: [], stuck: 0 };
  let step = 0; const last = new Map(), still = new Map(), t0 = performance.now();
  while (!g.over && g.t < 480) {
    LZ.test.update(dt); step++;
    if (me.state === 'ground' && M.landT == null) M.landT = g.t;
    if (M.landT != null && me.alive) {
      if (M.firstGun == null && me.guns.some(Boolean)) M.firstGun = g.t - M.landT;
      if (g.t - M.lastCombat < 3) { M.combat += dt; M.quiet = 0; } else { M.quiet += dt; if (M.quiet > M.maxQuiet) M.maxQuiet = M.quiet; }
      if (step % 15 === 0 && M.firstContact == null) for (const o of g.fighters) if (o !== me && o.alive && o.state === 'ground' && Math.hypot(o.x - me.x, o.z - me.z) < 40 && LZ.W.canSee(me, o)) { M.firstContact = g.t - M.landT; break; }
    }
    if (step % 300 === 0) {
      M.curve.push([Math.round(g.t), g.alive]);
      for (const f of g.fighters) { if (!f.bot || !f.alive || f.state !== 'ground' || (f.style && f.style.hold)) continue; const p = last.get(f); if (p && Math.hypot(p[0] - f.x, p[1] - f.z) < 1 && !f.target) { const n = (still.get(f) || 0) + 1; still.set(f, n); if (n === 2) M.stuck++; } else still.set(f, 0); last.set(f, [f.x, f.z]); }
    }
  }
  M.curve.push([Math.round(g.t), g.alive]);
  const aliveSpan = Math.max(1, (me.alive ? g.t : (M.meDeath ? M.meDeath.t : g.t)) - (M.landT || 0));
  return { d: ${d}, won: !!(me.alive && g.alive === 1), over: g.over, place: me.place || g.alive, kills: me.kills, dmg: Math.round(me.dmg), dmgTaken: Math.round(M.dmgTaken), zoneDmg: Math.round(M.zoneDmg),
    dur: Math.round(g.t), landT: M.landT == null ? null : +M.landT.toFixed(1), firstGun: M.firstGun == null ? null : +M.firstGun.toFixed(1), firstContact: M.firstContact == null ? null : +M.firstContact.toFixed(1), firstFight: M.firstFight == null ? null : +M.firstFight.toFixed(1),
    maxQuiet: Math.round(M.maxQuiet), combatShare: +(M.combat / aliveSpan).toFixed(3), shots: M.shots, pellets: M.pellets, hits: M.hits, wShots: M.wShots, pickups: M.pickups, deaths: M.deaths, meDeath: M.meDeath, curve: M.curve, stuck: M.stuck, simMs: Math.round(performance.now() - t0) };
})()`;

async function runAiPlay(chrome) {
  log(`▶ 2단계 AI 자동 플레이: 난이도마다 ${PER}판 (총 ${PER * 3}판)`);
  const errors = [], srv = await B.serve(root), url = `http://127.0.0.1:${srv.address().port}/index.html?test`;
  const b = await B.open(chrome, 1280, 800, errors);
  const matches = []; let fps = null;
  try {
    await b.send('Page.navigate', { url }); await B.sleep(2000);
    await b.ev(`document.querySelector('[data-q=low]').click(); 1`);
    for (let d = 0; d < 3; d++) for (let i = 0; i < PER; i++) {
      await b.ev(INSTR);
      const m = await b.ev(MATCH(d));
      matches.push(m);
      log(`  ${DIFF_NAME[d]} ${i + 1}판: ${m.won ? '우승' : m.place + '위'} · ${m.kills}킬 · ${m.dur}초 · 첫 교전 ${m.firstFight ?? '-'}초 · 가장 긴 조용한 구간 ${m.maxQuiet}초 (계산 ${(m.simMs / 1000).toFixed(1)}초)`);
    }
    // 실제 화면 갱신 속도 참고값 (화면 없는 소프트웨어 렌더링이라 실제 기기보다 느림)
    await b.ev(`(()=>{ LZ.test.startGame(); LZ.test.setAutopilot(true, 1); for (let i = 0; i < 30 * 30; i++) LZ.test.update(1/30); return 1; })()`);
    fps = await b.ev(`new Promise(r => { let n = 0; const t0 = performance.now(); (function f() { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(Math.round(n / 3)); })(); })`);
    await b.shot(path.join(OUT, 'ai-play.png'));
  } catch (e) { errors.push('AI 플레이 중 오류: ' + e.message); }
  b.close(); srv.close();
  return { matches, errors, fps };
}

/* ---------- 3) 재미 분석: 게임 디자인에서 흔히 쓰는 지표를 기준과 비교 ---------- */
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const num = v => v == null || Number.isNaN(v) ? null : v;
function analyze(matches, tests, errors) {
  const ok = matches.filter(m => m.over);
  const byD = [0, 1, 2].map(d => ok.filter(m => m.d === d));
  const winRate = byD.map(a => a.length ? a.filter(m => m.won).length / a.length : null);
  const allDeaths = ok.flatMap(m => m.deaths);
  const gunKills = allDeaths.filter(x => !x.zone && x.weapon);
  const wDist = {}; for (const x of gunKills) wDist[x.weapon] = (wDist[x.weapon] || 0) + 1;
  const meGunDeaths = ok.map(m => m.meDeath).filter(x => x && !x.zone);
  const M = {
    firstGun: avg(ok.map(m => m.firstGun).filter(v => v != null)),
    firstFight: avg(ok.map(m => m.firstFight ?? (m.dur - (m.landT || 0))).filter(v => v != null)),
    maxQuiet: avg(ok.map(m => m.maxQuiet)),
    combatShare: avg(ok.map(m => m.combatShare)),
    dur: avg(ok.map(m => m.dur)),
    zoneDeath: allDeaths.length ? allDeaths.filter(x => x.zone).length / allDeaths.length : null,
    unseen: meGunDeaths.length ? meGunDeaths.filter(x => x.seen === false).length / meGunDeaths.length : null,
    accuracy: (() => { const p = ok.reduce((s, m) => s + m.pellets, 0); return p ? ok.reduce((s, m) => s + m.hits, 0) / p : null; })(),
    weapons: Object.keys(wDist).length,
    stuck: avg(ok.map(m => m.stuck)),
    winRate,
    place: byD.map(a => avg(a.map(m => m.place))),
    // 난이도 곡선은 '교전 승률' = 처치 ÷ (처치 + 총에 쓰러짐)으로 판정한다.
    // 우승률은 판마다 1명만 우승해 우연에 흔들리고, 순위는 배틀로얄 특성상(어려운 봇끼리 빨리 줄어듦) 난이도와 거꾸로 갈 수 있다
    duel: byD.map(a => { const k = a.reduce((s, m) => s + m.kills, 0), d = a.filter(m => m.meDeath && !m.meDeath.zone).length; return k + d ? k / (k + d) : null; }),
    curveOk: null, curveMid: null
  };
  if (M.duel.every(v => v != null)) { const [e, n, h] = M.duel; M.curveOk = e >= n - .03 && n >= h - .03 && e - h >= .15; M.curveMid = e > h; }
  const pct = v => v == null ? '-' : Math.round(v * 100) + '%', sec = v => v == null ? '-' : Math.round(v) + '초';
  // 판정 규칙: [이름, 묶음, 값 표시, 좋음 조건, 보통 조건, 기준 설명, 왜 중요한가, 나쁠 때 바꿀 값]
  const R = [
    ['첫 무기까지 시간', '속도감', sec(M.firstGun), M.firstGun != null && M.firstGun <= 20, M.firstGun != null && M.firstGun <= 40, '착지 후 20초 이내 좋음, 40초 이내 보통', '빈손으로 오래 헤매면 시작부터 지루하다', 'config.js가 아니라 game.js의 spawnLoot()에서 건물당 물건 수(3~6)를 늘리거나 무기 비율(randomLoot의 gun 34)을 올린다'],
    ['첫 교전까지 시간', '속도감', sec(M.firstFight), M.firstFight != null && M.firstFight <= 50, M.firstFight != null && M.firstFight <= 100, '착지 후 50초 이내 좋음, 100초 이내 보통', '첫 총격전이 늦으면 긴장감이 생기기 전에 흥미가 떨어진다', 'CFG.ISLAND(섬 크기)를 줄이거나 ZONES[0][0](첫 대기 시간)을 줄인다'],
    ['가장 긴 조용한 구간', '속도감', sec(M.maxQuiet), M.maxQuiet != null && M.maxQuiet <= 70, M.maxQuiet != null && M.maxQuiet <= 110, '70초 이하 좋음, 110초 이하 보통', '아무 일도 없는 시간이 길면 지루함의 가장 큰 원인이 된다', 'ZONES 대기 시간을 줄이고 PLAYERS(인원)를 늘리거나 봇 시야 DIFF.see를 넓힌다'],
    ['교전 비율', '긴장감', pct(M.combatShare), M.combatShare != null && M.combatShare >= .15 && M.combatShare <= .5, M.combatShare != null && M.combatShare >= .08 && M.combatShare <= .65, '살아 있는 시간의 15~50% 좋음', '너무 적으면 심심하고, 너무 많으면 쉴 틈이 없어 지친다', '낮으면 인원·시야를 늘리고, 높으면 봇 공격성(STYLES.rush 비율)을 낮춘다'],
    ['한 판 길이', '긴장감', sec(M.dur), M.dur != null && M.dur >= 120 && M.dur <= 360, M.dur != null && M.dur >= 70 && M.dur <= 480, '2~6분 좋음 (휴대폰 짧은 판 기준)', '짧은 판은 다시 하기 쉬워 몰입이 이어진다', 'ZONES 시간 합계를 조정한다'],
    ['자기장으로 쓰러진 비율', '공정성', pct(M.zoneDeath), M.zoneDeath != null && M.zoneDeath <= .2, M.zoneDeath != null && M.zoneDeath <= .35, '전체 사망의 20% 이하 좋음', '싸워서가 아니라 자기장에 죽는 경우가 많으면 허무하다', 'ZONES 피해(4번째 값)를 낮추거나 축소 시간을 늘리고, 봇의 안전지대 이동을 더 일찍 시작한다(bots.js의 z.timer < 15)'],
    ['안 보이는 적에게 당한 비율', '공정성', pct(M.unseen), M.unseen != null && M.unseen <= .3, M.unseen != null && M.unseen <= .5, 'AI 플레이어가 총에 쓰러질 때 상대가 보이지 않은 경우 30% 이하 좋음', '어디서 맞았는지 모르고 죽으면 억울하다', '나무·덤불 차폐를 줄이거나 피격 방향 표시(hud.js)를 더 크게 한다'],
    ['난이도 곡선', '난이도', M.duel.map((v, i) => `${DIFF_NAME[i]} ${pct(v)}`).join(' · ') + ` (우승률 ${winRate.map(pct).join('/')})`, M.curveOk === true, M.curveMid === true, 'AI 플레이어 교전 승률(처치 ÷ (처치+총에 쓰러짐))이 쉬움 ≥ 보통 ≥ 어려움이고, 쉬움과 어려움 차이 15%p 이상', '난이도를 올리면 실제로 어려워져야 선택에 의미가 있다', 'DIFF의 aim(흔들림)·react(반응 시간)를 단계 사이 차이가 크게 조정한다'],
    ['무기 다양성', '재미 요소', `${M.weapons}종 (${Object.entries(wDist).map(([k, v]) => `${k} ${v}`).join(', ') || '-'})`, M.weapons >= 4, M.weapons >= 3, '처치에 쓰인 무기 4종 이상 좋음', '한 무기만 쓰이면 고르는 재미가 없다', '많이 쓰인 무기의 dmg·rate를 조금 낮추고 덜 쓰인 무기를 올린다(config.js GUNS)'],
    ['명중률', '조작감', pct(M.accuracy), M.accuracy != null && M.accuracy >= .15 && M.accuracy <= .6, M.accuracy != null && M.accuracy >= .08 && M.accuracy <= .75, '15~60% 좋음', '너무 안 맞으면 답답하고 너무 잘 맞으면 쉽다', 'GUNS의 spread(퍼짐)를 조정한다'],
    ['멈춰 있는 봇', '안정성', M.stuck == null ? '-' : M.stuck.toFixed(1) + '명/판', M.stuck != null && M.stuck <= 1, M.stuck != null && M.stuck <= 3, '목표 없이 20초 넘게 같은 자리인 봇(잠복형 제외) 1명 이하 좋음', '봇이 벽에 끼면 판이 늘어지고 어색하다', 'bots.js의 막힘 처리(stuck)를 손본다'],
    ['오류', '안정성', `${tests.skipped ? '기능 시험 건너뜀' : `기능 시험 실패 ${tests.fail}건`} · 페이지 오류 ${errors.length}건`, !tests.skipped && tests.fail === 0 && errors.length === 0, tests.skipped && errors.length === 0, '0건이어야 함', '오류는 재미 이전의 문제다', '보고서의 오류 목록을 먼저 고친다']
  ];
  const rows = R.map(([name, group, value, good, mid, rule, why, fix]) => ({ name, group, value, grade: good ? '좋음' : mid ? '보통' : '개선 필요', score: good ? 100 : mid ? 60 : 25, rule, why, fix }));
  const score = Math.round(avg(rows.map(r => r.score)));
  return { metrics: M, rows, score, byD: byD.map((a, d) => ({ d, n: a.length, win: winRate[d], place: avg(a.map(m => m.place)), kills: avg(a.map(m => m.kills)) })), wDist };
}

/* ---------- 4) 보고서 ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function report(tests, play, A, started) {
  const stamp = new Date(started).toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const errs = [...tests.failures, ...play.errors];
  const verdict = errs.length ? '오류가 있어 먼저 고쳐야 합니다' : A.score >= 80 ? '재미 지표가 대체로 좋습니다' : A.score >= 60 ? '재미 지표가 보통입니다 — 개선 제안을 확인하세요' : '재미 지표가 낮습니다 — 개선 제안을 우선 적용하세요';
  const json = { when: new Date(started).toISOString(), matchesPerDifficulty: PER, tests: { pass: tests.pass, fail: tests.fail, skipped: tests.skipped, failures: tests.failures }, pageErrors: play.errors, fps: play.fps, score: A.score, verdict, rows: A.rows, byDifficulty: A.byD, weaponKills: A.wDist, matches: play.matches };
  fs.writeFileSync(path.join(OUT, 'ai-manager-latest.json'), JSON.stringify(json, null, 1));
  const md = [`# AI 매니저 보고서 — 라스트 존`, ``, `- 실행: ${new Date(started).toLocaleString('ko-KR')}`, `- 판정: **${verdict}** (재미 추정 점수 ${A.score}/100)`, `- 오류 점검: 기능 시험 ${tests.skipped ? '건너뜀' : `통과 ${tests.pass} / 실패 ${tests.fail}`}, 페이지 오류 ${play.errors.length}건`, `- AI 자동 플레이: ${play.matches.length}판 (난이도마다 ${PER}판)`, ``, `| 지표 | 묶음 | 값 | 판정 | 기준 |`, `|---|---|---|---|---|`, ...A.rows.map(r => `| ${r.name} | ${r.group} | ${r.value} | ${r.grade} | ${r.rule} |`), ``, `## 개선 제안`, ...(A.rows.filter(r => r.grade !== '좋음').map(r => `- **${r.name}** (${r.value}): ${r.why}. → ${r.fix}`)), ...(A.rows.every(r => r.grade === '좋음') ? ['- 모든 지표가 기준 안에 있습니다.'] : []), ``, errs.length ? `## 오류\n${errs.map(e => '- ' + e).join('\n')}` : '', ``, `> "재미"는 AI가 플레이한 기록으로 계산한 추정치입니다. 실제 사람의 느낌은 직접 해 보고 판단해야 합니다.`].join('\n');
  fs.writeFileSync(path.join(OUT, 'ai-manager-latest.md'), md);
  const gradeCls = g => g === '좋음' ? 'good' : g === '보통' ? 'mid' : 'bad';
  const curves = play.matches.map((m, i) => { const pts = m.curve.map(([t, a]) => `${(t / 480 * 300).toFixed(1)},${(120 - a / 16 * 110).toFixed(1)}`).join(' '); return `<polyline points="${pts}" fill="none" stroke="var(--c${m.d})" stroke-width="1.6" opacity=".75"><title>${DIFF_NAME[m.d]} ${i + 1}판</title></polyline>`; }).join('');
  const wMax = Math.max(1, ...Object.values(A.wDist));
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI 매니저 보고서</title><style>
:root{--bg:#f6f5f1;--fg:#1d2420;--dim:#5b6660;--card:#fff;--line:#e2e0da;--good:#1f7a4a;--mid:#9a6a00;--bad:#b3261e;--c0:#2e7d32;--c1:#1565c0;--c2:#c62828}
@media (prefers-color-scheme:dark){:root{--bg:#121614;--fg:#eef1ec;--dim:#a3aea7;--card:#1b211e;--line:#2c3430;--good:#6fd39a;--mid:#e2b54a;--bad:#ff8a80;--c0:#81c784;--c1:#64b5f6;--c2:#ef9a9a}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 system-ui,"Malgun Gothic",sans-serif}main{max-width:980px;margin:auto;padding:20px 16px 60px}
h1{font-size:24px;margin:0 0 4px}h2{font-size:18px;margin:28px 0 10px}.dim{color:var(--dim)}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:10px 0}
.top{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.top b{display:block;font-size:26px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--dim);font-weight:600}
td.good,td.mid,td.bad,th{white-space:nowrap}.good{color:var(--good);font-weight:700}.mid{color:var(--mid);font-weight:700}.bad{color:var(--bad);font-weight:700}
.bar{height:10px;background:var(--c1);border-radius:5px}.wrap{overflow-x:auto}svg{width:100%;max-width:640px;height:auto}
</style></head><body><main>
<h1>AI 매니저 보고서 — 라스트 존</h1><p class="dim">${esc(new Date(started).toLocaleString('ko-KR'))} 실행 · AI가 난이도마다 ${PER}판, 총 ${play.matches.length}판을 직접 플레이한 기록</p>
<div class="top"><div class="card"><span class="dim">재미 추정 점수</span><b>${A.score} / 100</b></div><div class="card"><span class="dim">오류 점검</span><b class="${errs.length ? 'bad' : 'good'}">${errs.length ? errs.length + '건' : '이상 없음'}</b></div><div class="card"><span class="dim">기능 시험</span><b>${tests.skipped ? '건너뜀' : `${tests.pass} 통과 / ${tests.fail} 실패`}</b></div><div class="card"><span class="dim">화면 갱신 참고값</span><b>${play.fps ?? '-'} fps</b><span class="dim">화면 없는 소프트웨어 렌더링 기준</span></div></div>
<div class="card"><b>${esc(verdict)}</b></div>
<h2>재미·품질 지표</h2><div class="card wrap"><table><tr><th>지표</th><th>묶음</th><th>값</th><th>판정</th><th>기준</th></tr>${A.rows.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.group)}</td><td>${esc(r.value)}</td><td class="${gradeCls(r.grade)}">${r.grade}</td><td class="dim">${esc(r.rule)}</td></tr>`).join('')}</table></div>
<h2>개선 제안</h2><div class="card">${A.rows.filter(r => r.grade !== '좋음').map(r => `<p><b>${esc(r.name)}</b> (${esc(r.value)}) — ${esc(r.why)}.<br><span class="dim">바꿀 곳: ${esc(r.fix)}</span></p>`).join('') || '<p>모든 지표가 기준 안에 있습니다.</p>'}</div>
<h2>난이도별 결과</h2><div class="card wrap"><table><tr><th>난이도</th><th>판</th><th>AI 우승률</th><th>평균 순위</th><th>평균 처치</th></tr>${A.byD.map(r => `<tr><td>${DIFF_NAME[r.d]}</td><td>${r.n}</td><td>${r.win == null ? '-' : Math.round(r.win * 100) + '%'}</td><td>${r.place == null ? '-' : r.place.toFixed(1) + '위'}</td><td>${r.kills == null ? '-' : r.kills.toFixed(1)}</td></tr>`).join('')}</table></div>
<h2>남은 인원 곡선</h2><div class="card"><svg viewBox="0 0 300 125" role="img" aria-label="판마다 시간에 따른 남은 인원"><line x1="0" y1="120" x2="300" y2="120" stroke="var(--line)"/>${curves}</svg><p class="dim">가로: 시간(0~8분), 세로: 남은 인원(0~16명). 색: <span style="color:var(--c0)">쉬움</span> · <span style="color:var(--c1)">보통</span> · <span style="color:var(--c2)">어려움</span>. 곡선이 한 번에 뚝 떨어지기보다 꾸준히 내려가야 긴장감이 고르게 유지된다.</p></div>
<h2>처치에 쓰인 무기</h2><div class="card">${Object.entries(A.wDist).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div style="display:flex;gap:8px;align-items:center;margin:4px 0"><span style="width:70px">${esc(k)}</span><div class="bar" style="width:${v / wMax * 70}%"></div><span>${v}</span></div>`).join('') || '<p class="dim">기록 없음</p>'}</div>
<h2>판별 기록</h2><div class="card wrap"><table><tr><th>#</th><th>난이도</th><th>결과</th><th>처치</th><th>판 길이</th><th>첫 무기</th><th>첫 교전</th><th>가장 긴 조용한 구간</th><th>교전 비율</th><th>쓰러진 이유</th></tr>${play.matches.map((m, i) => `<tr><td>${i + 1}</td><td>${DIFF_NAME[m.d]}</td><td>${m.won ? '우승' : m.place + '위'}</td><td>${m.kills}</td><td>${m.dur}초</td><td>${m.firstGun ?? '-'}초</td><td>${m.firstFight ?? '-'}초</td><td>${m.maxQuiet}초</td><td>${Math.round(m.combatShare * 100)}%</td><td>${m.won ? '-' : m.meDeath ? (m.meDeath.zone ? '자기장' : `${esc(m.meDeath.by || '?')}의 ${esc(m.meDeath.weapon || '?')} (${m.meDeath.dist}m, ${m.meDeath.seen ? '보이는 적' : '안 보이는 적'})`) : '-'}</td></tr>`).join('')}</table></div>
${errs.length ? `<h2>오류</h2><div class="card">${errs.map(e => `<p class="bad">${esc(e)}</p>`).join('')}</div>` : ''}
<h2>이 보고서를 읽는 법</h2><div class="card dim"><p>AI 매니저는 게임을 실제 브라우저(화면 없는 크롬)에서 실행해 오류를 점검하고, 내 캐릭터를 AI가 조종해 끝까지 플레이한 기록으로 지표를 계산합니다. 기준값은 짧은 판 슈팅 게임에서 흔히 쓰는 속도감·긴장감·공정성 지표를 이 게임 규모에 맞춰 정한 것입니다.</p><p>"재미"는 사람이 아니라 AI 플레이에서 나온 <b>추정치</b>입니다. 조작감·화면의 멋·소리처럼 숫자로 잡히지 않는 부분은 직접 해 보고 판단해야 합니다.</p></div>
</main></body></html>`;
  fs.writeFileSync(path.join(OUT, 'ai-manager-latest.html'), html);
  fs.copyFileSync(path.join(OUT, 'ai-manager-latest.html'), path.join(OUT, `ai-manager-${stamp}.html`));
  return { verdict, md, errs };
}

(async () => {
  const started = Date.now(), chrome = B.findChrome();
  if (!chrome) { console.error('크롬을 찾지 못했어요. CHROME=크롬경로 로 지정해 주세요.'); process.exit(2); }
  const tests = runFunctionalTests();
  const play = await runAiPlay(chrome);
  log('▶ 3단계 재미 분석');
  const A = analyze(play.matches, tests, play.errors);
  const r = report(tests, play, A, started);
  log('');
  for (const row of A.rows) log(`  [${row.grade}] ${row.name}: ${row.value}`);
  log(`\n판정: ${r.verdict} (재미 추정 점수 ${A.score}/100)`);
  log(`보고서: ${path.join(OUT, 'ai-manager-latest.html')}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, r.md + '\n');
  log(`걸린 시간: ${Math.round((Date.now() - started) / 1000)}초`);
  setTimeout(() => process.exit(r.errs.length ? 1 : 0), 500);
})();
