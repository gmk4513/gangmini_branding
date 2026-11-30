// 도로 · 걷는 구역을 '길 따라 거리(s) · 옆으로 떨어진 거리(d)' 로 다루는 도우미.
// 새 맵(assets/map/map.json)은 바다 가운데 한 점을 중심으로 휜 원호, 예전 회색 상자 맵(?oldmap)은 x 축 직선.
//
// 도로: s = 가운데 노란선을 따라 간 거리(m), d = 노란선에서 옆으로 (+ = s 가 커지는 쪽으로 갈 때 오른쪽 = 바다 쪽)
//   오른쪽 통행 → s 가 커지는 쪽(dir +1)으로 가는 차는 d = +drive, 반대는 d = -drive. 세워 둔 차는 ±park
//   heading(s) = s 가 커지는 쪽으로 갈 때 차의 방향 (앞 = (sin h, cos h))
import * as THREE from "three";

export function makeRoad(map) {
  if (map && map.road.path) return pathRoad(map);
  if (map) {
    const [cx, cz] = map.center, R = map.road.rc;
    const toLocal = (x, z) => {
      const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz), a = Math.atan2(dx, -dz);
      return { s: a * R, d: R - r };
    };
    const toWorld = (s, d) => {
      const a = s / R, r = R - d;
      return new THREE.Vector3(cx + r * Math.sin(a), 0, cz - r * Math.cos(a));
    };
    const heading = (s) => { const a = s / R; return Math.atan2(Math.cos(a), Math.sin(a)); };
    const sEnd = (map.road.a1 - 0.025) * R;
    return { toLocal, toWorld, heading, sMin: -sEnd, sMax: sEnd, drive: map.road.drive, park: map.road.park };
  }
  // 예전 직선 맵: 노란선 z = -1, s = x
  return {
    toLocal: (x, z) => ({ s: x, d: z + 1 }),
    toWorld: (s, d) => new THREE.Vector3(s, 0, d - 1),
    heading: () => Math.PI / 2,
    sMin: -150, sMax: 150, drive: 1.75, park: 5.5,
  };
}

// NPC 가 걷는 구역. 새 맵은 원호 띠 { r0, r1, a0, a1, y }, 예전 맵은 [x0, x1, z0, z1, y]
//   sample(): 구역 안 아무 곳 · at(s): 구역 가운데 줄에서 s 만큼 간 곳 근처 · step(p, dist): p 에서 구역을 따라 dist 만큼 간 곳
export function makeZone(spec, center) {
  const rnd = Math.random;
  if (Array.isArray(spec)) {
    const [x0, x1, z0, z1, y] = spec;
    const zr = () => z0 + 0.4 + rnd() * (z1 - z0 - 0.8);
    return {
      y,
      sample: () => new THREE.Vector3(x0 + rnd() * (x1 - x0), y, zr()),
      at: (s) => new THREE.Vector3(Math.max(x0, Math.min(x1, s)), y, (z0 + z1) / 2 + (rnd() - 0.5) * (z1 - z0) * 0.6),
      step: (p, dist) => new THREE.Vector3(Math.max(x0, Math.min(x1, p.x + dist)), y, zr()),
    };
  }
  const [cx, cz] = center, { r0, r1, a0, a1, y } = spec, rm = (r0 + r1) / 2;
  const pt = (r, a) => new THREE.Vector3(cx + r * Math.sin(a), y, cz - r * Math.cos(a));
  const rr = () => r0 + 0.4 + rnd() * (r1 - r0 - 0.8);
  const clampA = (a) => Math.max(a0, Math.min(a1, a));
  return {
    y,
    sample: () => pt(rr(), a0 + rnd() * (a1 - a0)),
    at: (s) => pt(rm + (rnd() - 0.5) * (r1 - r0) * 0.6, clampA(s / rm)),
    step: (p, dist) => pt(rr(), clampA(Math.atan2(p.x - cx, -(p.z - cz)) + dist / rm)),
  };
}

// 점 목록 도로 (map.json road.path = [[x, y, z, s], ...], 2m 마다, s 가 커지는 순서).
// 다리 끝(s 가장 작음) → 광안대교 → 진입로 → 해변 서쪽 끝 → 해변 동쪽 끝. y = 노면 높이 (다리 위 24m)
function pathRoad(map) {
  const P = map.road.path, n = P.length;
  const sAt = (i) => P[i][3];
  // s 로 점 찾기 (이분 탐색) → 앞뒤 점 사이 비율
  function seg(s) {
    let lo = 0, hi = n - 1;
    if (s <= sAt(0)) return [0, 0];
    if (s >= sAt(n - 1)) return [n - 2, 1];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sAt(m) <= s) lo = m; else hi = m; }
    return [lo, (s - sAt(lo)) / Math.max(1e-6, sAt(lo + 1) - sAt(lo))];
  }
  const tangent = (i) => {
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };
  function toWorld(s, d) {
    const [i, t] = seg(s), a = P[i], b = P[i + 1], [tx, tz] = tangent(i);
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
    return new THREE.Vector3(x - tz * d, y, z + tx * d);   // 오른쪽 = (-tz, tx)
  }
  const heading = (s) => { const [i] = seg(s), [tx, tz] = tangent(i); return Math.atan2(tx, tz); };
  // 가장 가까운 구간 찾기: 대충(8칸 마다) 찾고 그 근처를 자세히. 높이(y)도 조금 봐서 다리 밑 땅과 다리 위를 가른다
  function toLocal(x, z, y = null) {
    let best = 1e18, bi = 0;
    const score = (i) => { const q = P[i], dy = y == null ? 0 : (q[1] - y) * 3; return (q[0] - x) ** 2 + (q[2] - z) ** 2 + dy * dy; };
    for (let i = 0; i < n; i += 8) { const d2 = score(i); if (d2 < best) { best = d2; bi = i; } }
    let bs = 1e18, bseg = 0, bt = 0;
    for (let i = Math.max(0, bi - 10); i < Math.min(n - 1, bi + 10); i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / l2));
      const qx = a[0] + dx * t, qz = a[2] + dz * t, qy = a[1] + (b[1] - a[1]) * t;
      const d2 = (x - qx) ** 2 + (z - qz) ** 2 + (y == null ? 0 : ((qy - y) * 3) ** 2);
      if (d2 < bs) { bs = d2; bseg = i; bt = t; }
    }
    const a = P[bseg], b = P[bseg + 1], [tx, tz] = tangent(bseg);
    const qx = a[0] + (b[0] - a[0]) * bt, qz = a[2] + (b[2] - a[2]) * bt;
    return { s: sAt(bseg) + (sAt(bseg + 1) - sAt(bseg)) * bt, d: (x - qx) * -tz + (z - qz) * tx, y: a[1] + (b[1] - a[1]) * bt };
  }
  // sMax: 해변 동쪽 끝 조금 지나서 (회전 교차로가 있으면 NPC 차는 여기서 교차로를 돌기 시작)
  return { toLocal, toWorld, heading, sMin: sAt(0) + 14, sMax: map.turn ? map.road.a1 * map.road.rc - 2 : (map.road.a1 - 0.025) * map.road.rc, drive: map.road.drive, park: map.road.park };
}
