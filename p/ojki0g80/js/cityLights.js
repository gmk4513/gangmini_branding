// 멀리서 본 건물 불빛 (2026-11-27 사용자: 광안대교에서 건물들을 보면 빛이 안 나서 부자연스러움 → 번쩍번쩍하게)
// 바다 쪽을 보는 건물 앞면마다 창문 자리(옆 2.4m · 층 3.5m)에 불 켜진 창 점을 찍는다. 반쯤만 켜고, 몇 개는 천천히 깜빡임.
// 가까이(약 70m 안)에서는 사라짐 — 가까이서는 건물 정면 사진의 창문 · 간판이 보이니까. 높은 건물 지붕엔 빨간 항공 장애등이 깜빡임.
// 화면에서 늘 같은 크기(픽셀)의 점이라 멀리서는 촘촘한 도시 불빛, 블룸으로 살짝 번짐. map.json facades 로 계산 (맵 다시 안 만듦)
import * as THREE from "three";

export function makeCityLights(scene, map) {
  const D = map.data;
  if (!D.facades) return null;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;   // 맵 꾸미기 rand 를 건드리지 않게 따로
  const [cx, cz] = D.center;
  const pos = [], col = [], blink = [];
  const add = (x, y, z, c, k, b) => { pos.push(x, y, z); col.push(c[0] * k, c[1] * k, c[2] * k); blink.push(b); };
  const WARM = [[1, 0.78, 0.5], [1, 0.86, 0.62], [1, 0.93, 0.8], [0.82, 0.9, 1], [1, 0.7, 0.42]];
  const NEON = [[1, 0.3, 0.6], [0.3, 0.85, 1], [0.6, 0.4, 1], [1, 0.45, 0.25]];
  for (const f of D.facades) {
    const [x, z, face] = f.front, w = f.w, h = f.h;
    const r = Math.hypot(x - cx, z - cz), out = r * (1 - Math.cos(w / (2 * r))) * 1.15 + 0.35;
    const tx = Math.cos(face), tz = -Math.sin(face), nx = Math.sin(face), nz = Math.cos(face);
    const cols = Math.max(1, Math.floor((w - 1.5) / 2.4)), step = (w - 1.5) / cols;
    const lit = 0.5 + rnd() * 0.35;   // 건물마다 켜진 창 비율이 다름
    for (let y = 1.8; y < h - 0.8; y += 3.5) {
      for (let i = 0; i < cols; i++) {
        if (rnd() > lit) continue;
        const s = -w / 2 + 0.75 + step * (i + 0.5);
        // 원호 위 평평한 면: 가운데가 원호보다 앞 → 가장자리일수록 덜 나오게
        const o = out - (out - 0.35) * (2 * s / w) ** 2;
        const neon = y < 6 && rnd() < 0.35;   // 1층 가게 · 간판
        const c = neon ? NEON[Math.floor(rnd() * NEON.length)] : WARM[Math.floor(rnd() * WARM.length)];
        add(x + tx * s + nx * o, y, z + tz * s + nz * o, c, neon ? 4 : 2.4 + rnd() * 1.4, rnd() < 0.1 ? 1 + rnd() * 3 : 0);
      }
    }
    // 높은 건물 지붕 모서리에 빨간 항공 장애등 (1.2초마다 깜빡)
    if (h > 24) for (const s of [-w / 2 + 0.6, w / 2 - 0.6]) add(x + tx * s + nx * out, h + 0.4, z + tz * s + nz * out, [1, 0.12, 0.08], 4, -1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("blink", new THREE.Float32BufferAttribute(blink, 1));
  const uni = { uTime: { value: 0 }, uSize: { value: 4.2 * Math.min(2, window.devicePixelRatio || 1) }, uNear: { value: 70 }, uFar: { value: 140 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 color; attribute float blink;
      uniform float uTime, uSize, uNear, uFar;
      varying vec3 vC; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        float a = smoothstep(uNear, uFar, d);                         // 가까우면 안 보임
        if (blink > 0.0) a *= 0.35 + 0.65 * step(0.0, sin(uTime * blink + position.x * 3.1));   // 깜빡이는 창
        if (blink < 0.0) a *= step(0.55, fract(uTime / 1.2 + position.z * 0.01));            // 항공 장애등
        vC = color; vA = a;
        gl_PointSize = uSize * (blink < 0.0 ? 1.4 : 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main() {
        vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0;
        float m = (1.0 - smoothstep(0.35, 1.0, r)) * vA;
        if (m < 0.01) discard;
        gl_FragColor = vec4(vC * m, m);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 1;
  scene.add(pts);
  return {
    count: pos.length / 3,
    uniforms: uni,
    update(dt) { uni.uTime.value += dt; },
  };
}
