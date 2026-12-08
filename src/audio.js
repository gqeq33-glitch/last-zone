'use strict';
// 소리: Web Audio로 실시간 합성한 임시 효과음 (실제 녹음 아님).
// 교체 방법: 이용 조건을 확인한 음향 파일을 sounds/ 폴더에 넣고 LZ.A.play의 해당 이름에서 AudioBuffer를 재생하도록 바꾼다. CREDITS.md에 출처를 적는다.
(() => {
  const A = LZ.A = {}; let AC = null, noise = null, master = null;
  A.unlock = () => {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = .55; master.connect(AC.destination); const n = AC.sampleRate * .6; noise = AC.createBuffer(1, n, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } catch (e) { AC = null; } }
    if (AC && AC.state === 'suspended') AC.resume();
  };
  A.setVolume = v => { if (master) master.gain.value = v; };
  // vol: 0~1 (거리에 따라 게임 쪽에서 줄여서 넘긴다)
  A.play = (kind, vol = 1) => {
    if (!AC || AC.state !== 'running' || vol <= .01) return;
    const t = AC.currentTime, out = AC.createGain(); out.gain.value = vol; out.connect(master);
    const nz = (dur, f, q, g0, type = 'lowpass') => { const s = AC.createBufferSource(); s.buffer = noise; const bf = AC.createBiquadFilter(); bf.type = type; bf.frequency.value = f; bf.Q.value = q; const g = AC.createGain(); g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(bf); bf.connect(g); g.connect(out); s.start(t); s.stop(t + dur); };
    const tn = (f1, f2, dur, type = 'sine', g0 = .4, d = 0) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f1, t + d); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d + dur); g.gain.setValueAtTime(g0, t + d); g.gain.exponentialRampToValueAtTime(.001, t + d + dur); o.connect(g); g.connect(out); o.start(t + d); o.stop(t + d + dur); };
    switch (kind) {
      case 'pistol': nz(.13, 3200, 1, .9); tn(170, 55, .1, 'triangle', .45); break;
      case 'smg': nz(.07, 3800, 1, .7); tn(210, 85, .06, 'triangle', .28); break;
      case 'shotgun': nz(.34, 1300, .7, 1); tn(105, 38, .26, 'triangle', .7); break;
      case 'rifle': nz(.15, 2300, 1, 1); tn(140, 48, .12, 'triangle', .55); break;
      case 'sniper': nz(.55, 1700, .8, 1); nz(.9, 400, .5, .35); tn(85, 28, .45, 'triangle', .8); break;
      case 'hit': tn(1250, 950, .05, 'square', .12); break;
      case 'impact': nz(.06, 5000, 2, .25, 'bandpass'); break;
      case 'kill': tn(660, 660, .08, 'square', .14); tn(990, 990, .12, 'square', .14, .08); break;
      case 'pick': tn(700, 1150, .08, 'sine', .2); break;
      case 'reload': tn(380, 300, .05, 'square', .1); nz(.05, 2500, 3, .3, 'bandpass'); tn(520, 680, .05, 'square', .1, .3); break;
      case 'swap': tn(300, 520, .06, 'square', .1); break;
      case 'med': tn(480, 720, .25, 'sine', .14); break;
      case 'jump': nz(1.2, 700, .4, .35); break;
      case 'land': nz(.18, 450, .5, .6); break;
      case 'zone': tn(220, 180, .9, 'sawtooth', .1); tn(165, 140, .9, 'sawtooth', .08, .12); break;
      case 'down': tn(300, 70, .9, 'sawtooth', .22); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => tn(f, f, .28, 'triangle', .25, i * .14)); break;
      case 'step': nz(.05, 900, .8, .08); break;
    }
  };
})();
