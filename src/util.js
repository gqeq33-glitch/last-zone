'use strict';
// 공용 도구: 수학, 난수, 2D 충돌(XZ 평면). 게임 판정은 모두 XZ 평면에서 하고 높이는 그리기에만 쓴다
(() => {
  const TAU = Math.PI * 2;
  const U = LZ.U = {
    TAU,
    clamp: (v, a, b) => v < a ? a : v > b ? b : v,
    lerp: (a, b, t) => a + (b - a) * t,
    d2: (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz),
    angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; },
    rngOf(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
    R: Math.random,
    rr: (a, b) => a + U.R() * (b - a),
    ri: (a, b) => Math.floor(a + U.R() * (b - a + 1)),
    pickW(list) { let s = 0; for (const x of list) s += x[1]; let v = U.R() * s; for (const x of list) { v -= x[1]; if (v <= 0) return x[0]; } return list[0][0]; },
    // 선분과 사각형(벽): 처음 닿는 비율 t, 없으면 2
    segRect(x1, z1, dx, dz, o) {
      let t0 = 0, t1 = 1;
      const P = [-dx, dx, -dz, dz], Q = [x1 - o.x, o.x + o.w - x1, z1 - o.z, o.z + o.d - z1];
      for (let i = 0; i < 4; i++) {
        const p = P[i], q = Q[i];
        if (p === 0) { if (q < 0) return 2; continue; }
        const t = q / p; if (p < 0) { if (t > t1) return 2; if (t > t0) t0 = t; } else { if (t < t0) return 2; if (t < t1) t1 = t; }
      }
      return t0;
    },
    segCircle(x1, z1, dx, dz, cx, cz, r) {
      const fx = x1 - cx, fz = z1 - cz, a = dx * dx + dz * dz, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - r * r;
      if (c < 0) return 0;
      const disc = b * b - 4 * a * c; if (disc < 0 || a === 0) return 2;
      const t = (-b - Math.sqrt(disc)) / (2 * a); return t >= 0 && t <= 1 ? t : 2;
    }
  };
})();
