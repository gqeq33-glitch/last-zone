'use strict';
// 입력: 키보드(WASD·숫자·R·F·Space·Esc), 마우스(조준점·누르고 있으면 사격), 휴대폰(왼쪽 끌기 이동, 오른쪽 끌기 조준·사격, 버튼)
(() => {
  const I = LZ.I = { keys: new Set(), mouse: { x: 0, y: 0, down: false, inside: false }, touch: { move: null, aim: null }, isTouch: false };
  I.isTouch = matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer:fine)').matches);
  let bound = false;
  I.bind = (cv, press) => {
    if (bound) return; bound = true;   // 다시 시작해도 리스너는 한 번만
    const lim = 60;
    cv.addEventListener('pointerdown', e => {
      LZ.A.unlock();
      const g = LZ.game; if (!g || g.paused || g.over) return;
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      if (e.pointerType === 'mouse') { I.isTouch = false; if (g.me.state === 'plane') return press('jump'); if (e.button === 0) I.mouse.down = true; return; }
      I.isTouch = true; LZ.H.touchMode(true);
      if (g.me.state === 'plane') return press('jump');
      const x = e.clientX, y = e.clientY;
      if (x < innerWidth * .45 && !I.touch.move) I.touch.move = { id: e.pointerId, ox: x, oy: y, x, y };
      else if (!I.touch.aim) I.touch.aim = { id: e.pointerId, ox: x, oy: y, x, y };
    });
    cv.addEventListener('pointermove', e => {
      I.mouse.x = e.clientX; I.mouse.y = e.clientY; if (e.pointerType === 'mouse') I.mouse.inside = true;
      for (const k of ['move', 'aim']) { const t = I.touch[k]; if (t && t.id === e.pointerId) { t.x = e.clientX; t.y = e.clientY; const dx = t.x - t.ox, dy = t.y - t.oy, d = Math.hypot(dx, dy); if (d > lim * 1.6) { t.ox = t.x - dx / d * lim * 1.6; t.oy = t.y - dy / d * lim * 1.6; } } }
    });
    const end = e => { for (const k of ['move', 'aim']) if (I.touch[k] && I.touch[k].id === e.pointerId) I.touch[k] = null; if (e.pointerType === 'mouse') I.mouse.down = false; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('mouseleave', () => { I.mouse.inside = false; });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      LZ.A.unlock();
      if (e.code === 'Escape') { press('pause'); return; }
      const g = LZ.game; if (!g || g.paused || g.over) return;
      if (e.repeat && !/^Key[WASD]$|^Arrow/.test(e.code)) return;
      I.keys.add(e.code); if (I.isTouch) { I.isTouch = false; LZ.H.touchMode(false); }
      const map = { KeyR: 'reload', KeyQ: 'swap', Digit1: 'g0', Digit2: 'g1', Digit3: 'band', Digit4: 'kit', Digit5: 'drink', KeyF: 'pick', Space: 'jump' };
      if (map[e.code]) { e.preventDefault(); press(map[e.code]); }
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', e => I.keys.delete(e.code));
    window.addEventListener('blur', I.reset);
  };
  I.reset = () => { I.keys.clear(); I.mouse.down = false; I.touch.move = I.touch.aim = null; };
  I.moveVec = () => {
    let mx = 0, mz = 0; const k = I.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1; if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1; if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    const t = I.touch.move; if (t) { const dx = t.x - t.ox, dy = t.y - t.oy, d = Math.hypot(dx, dy); if (d > 6) { const s = Math.min(1, d / 60); mx = dx / d * s; mz = dy / d * s; } }
    return [mx, mz];
  };
})();
