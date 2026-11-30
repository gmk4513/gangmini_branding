// 광안대교 야경 조명 (2026-11-26 사용자가 실제 사진 3장을 보여 줌: 멀리서 봐도 예쁘게).
// 사진처럼: 주 케이블 · 행어(세로 줄)를 따라 촘촘한 LED 점, 상판 바깥 옆면(거더)에 지그재그 빛 띠, 하얗게 비춘 주탑,
// 바다에 비친 색 빛. 색은 파랑 → 보라 → 분홍으로 천천히 바뀌며 다리를 따라 물결처럼 흐른다.
// 모두 Blender 가 넣어 둔 map.json (bridge.cables · bridge.deckLights · road.path) 에서 계산 — 맵을 다시 안 만들어도 됨
import * as THREE from "three";

const CD = 7.0 + 2.2 + 0.4 + 1.0;   // 케이블이 도로 가운데에서 떨어진 거리 (build_map.py 와 같게)
const BW = 7.0 + 2.2 + 0.4;          // 상판 바깥 끝
const GIRDER = 2.5;

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.18, "rgba(255,255,255,0.95)");
  gr.addColorStop(0.45, "rgba(255,255,255,0.3)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 거더 옆면 지그재그 (트러스처럼): 위 · 아래 선 + V 자 줄
function trussTexture() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(0,0,0,0)"; g.fillRect(0, 0, 256, 64);
  g.strokeStyle = "rgba(255,255,255,1)"; g.lineCap = "round";
  g.shadowColor = "rgba(255,255,255,0.9)"; g.shadowBlur = 8;
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, 6); g.lineTo(256, 6); g.moveTo(0, 58); g.lineTo(256, 58); g.stroke();
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 58); g.lineTo(64, 6); g.lineTo(128, 58); g.lineTo(192, 6); g.lineTo(256, 58); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function waterTexture() {   // 바다에 비친 빛: 가운데 밝고 옆으로 사라짐 (가로 = 다리 따라, 세로 = 다리에서 멀어짐)
  const c = document.createElement("canvas"); c.width = 8; c.height = 128;
  const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.42, "rgba(255,255,255,0.55)"); gr.addColorStop(0.5, "rgba(255,255,255,0.9)");
  gr.addColorStop(0.58, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeBridgeLights(scene, map) {
  const D = map.data, B = D.bridge;
  if (!B || !D.road || !D.road.path) return null;
  const group = new THREE.Group();
  scene.add(group);
  const seaY = D.seaY != null ? D.seaY : -1.3;

  // 다리 구간 길 (높이 8m 넘는 곳) — 가운데 · 오른쪽 방향 · 길 따라 간 거리
  const P = D.road.path.filter((q) => q[1] > 8);
  const fr = P.map((q, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    const tx = b[0] - a[0], tz = b[2] - a[2], l = Math.hypot(tx, tz) || 1;
    return { x: q[0], y: q[1], z: q[2], rx: -tz / l, rz: tx / l, s: q[3] };
  });
  const nearestDeck = (x, z) => {
    let best = fr[0], bd = 1e18;
    for (const f of fr) { const d = (f.x - x) ** 2 + (f.z - z) ** 2; if (d < bd) { bd = d; best = f; } }
    return best;
  };

  // ── 점 조명 (케이블 · 행어 · 상판 난간 등) ──
  const pos = [], along = [], kind = [];   // kind 0 = 케이블 · 행어(색이 흐름), 1 = 상판 등(흰빛)
  const add = (x, y, z, s, k) => { pos.push(x, y, z); along.push(s); kind.push(k); };
  // 케이블 점 목록은 한쪽 케이블 다음 다른 쪽 — 크게 튀는 곳에서 나눔
  const runs = [[]];
  B.cables.forEach((q, i) => {
    if (i && Math.hypot(q[0] - B.cables[i - 1][0], q[2] - B.cables[i - 1][2]) > 30) runs.push([]);
    runs[runs.length - 1].push(q);
  });
  for (const run of runs) {
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i], b = run[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.6));
      const deck = nearestDeck(a[0], a[2]);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        add(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.4, a[2] + (b[2] - a[2]) * t, deck.s, 0);
      }
      // 행어: 케이블에서 상판까지 세로 LED 줄 (사진처럼 촘촘한 세로선)
      const top = a[1], bottom = deck.y + 1.4;
      if (top - bottom > 4 && i % 1 === 0) {
        const m = Math.round((top - bottom) / 3.4);
        for (let k = 1; k < m; k++) add(a[0], bottom + (top - bottom) * k / m, a[2], deck.s, 0);
      }
    }
  }
  for (const q of B.deckLights) add(q[0], q[1] + 0.6, q[2], nearestDeck(q[0], q[2]).s, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const col = new Float32Array(pos.length);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  // 화면에서 늘 같은 크기(픽셀)의 LED 점 — 멀리서 보면 점들이 이어져 빛줄로, 가까이서는 작은 전구로 (노을 하늘에서도 보이게 보통 섞기 + 밝은 색)
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 5 * Math.min(2, window.devicePixelRatio || 1), map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false,
    alphaTest: 0.02, sizeAttenuation: false, fog: false }));
  pts.frustumCulled = false;
  group.add(pts);

  // ── 거더 옆면 지그재그 빛 띠 (양쪽) + 바다에 비친 빛 ──
  const bandMat = new THREE.MeshBasicMaterial({ map: trussTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, color: 0x6f8cff,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const waterMat = new THREE.MeshBasicMaterial({ map: waterTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, fog: false, color: 0x6f8cff });
  for (const sg of [1, -1]) {
    const v = [], uv = [], idx = [];
    fr.forEach((f, i) => {
      const ox = f.x + f.rx * sg * (BW + 0.08), oz = f.z + f.rz * sg * (BW + 0.08);
      v.push(ox, f.y - GIRDER + 0.15, oz, ox, f.y + 0.1, oz);
      uv.push(f.s / 9, 0, f.s / 9, 1);
      if (i) { const a = 2 * (i - 1); idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const bg = new THREE.BufferGeometry();
    bg.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    bg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    bg.setIndex(idx);
    const band = new THREE.Mesh(bg, bandMat); band.frustumCulled = false; group.add(band);
  }
  {
    const v = [], uv = [], idx = [], W = 55;
    fr.forEach((f, i) => {
      v.push(f.x - f.rx * W, seaY + 0.06, f.z - f.rz * W, f.x + f.rx * W, seaY + 0.06, f.z + f.rz * W);
      uv.push(0, 0, 0, 1);
      if (i) { const a = 2 * (i - 1); idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    wg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    wg.setIndex(idx);
    const water = new THREE.Mesh(wg, waterMat); water.frustumCulled = false; water.renderOrder = 2; group.add(water);
  }

  // ── 주탑 · 교각을 하얗게 비춤 (스스로 빛나게) ──
  map.scene.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.name) return;
    if (o.material.name === "bridge_tower") { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xdfe6ff); o.material.emissiveIntensity = 0.32; }
  });

  // 색: 파랑(0.62) → 보라(0.76) → 분홍(0.88) 사이를 오가며, 다리를 따라 물결처럼 흐름
  const tmp = new THREE.Color();
  const hueAt = (t, s) => 0.62 + 0.125 * (1 + Math.sin(t * 0.25 + s * 0.004));
  let t = 0, acc = 1;
  return {
    update(dt) {
      t += dt; acc += dt;
      if (acc < 0.1) return;
      acc = 0;
      for (let i = 0; i < along.length; i++) {
        if (kind[i] === 1) tmp.setRGB(1.0, 0.92, 0.8);
        else tmp.setHSL(hueAt(t, along[i]) % 1, 0.9, 0.66);
        tmp.multiplyScalar(kind[i] === 1 ? 3.2 : 1.9);   // 블룸으로 번지게 (2026-11-27). 케이블 · 행어는 덜 (멀리서 하얗게 뭉개져서)
        col[3 * i] = tmp.r; col[3 * i + 1] = tmp.g; col[3 * i + 2] = tmp.b;
      }
      g.attributes.color.needsUpdate = true;
      const h = hueAt(t, 0) % 1;
      bandMat.color.setHSL(h, 0.95, 0.6).multiplyScalar(2.6);
      waterMat.color.setHSL(h, 0.85, 0.5);
    },
  };
}
