// 건물 정면 · 외벽 · 노을 하늘 그림 (2026-11-26 사용자가 GPT 이미지로 만든 그림, tools/prep_map_images.py → assets/textures/gpt/)
// 만들어 낸 느낌이던 캔버스 간판 · 가게 불빛판 대신 실제 사진 같은 건물 정면을 건물 앞뒤 면에 통째로 붙인다.
//  - 해변 앞 줄 앞면(도로 쪽): 해변 상가 3종 (1층 가게 · 층마다 간판). 그림보다 높은 건물은 그 위로 호텔 층 그림을 반복
//  - 뒷골목을 보는 면(앞 줄 뒷면 · 뒷줄 앞면) · 뒷길을 보는 면: 골목 술집 2종 · 골목 주택. 위로 남는 부분은 호텔 층 반복
//  - 옆벽 · 지붕(건물 덩어리 자체): 외벽 4종 (베이지 석재 · 벽돌 · 콘크리트 · 흰 타일)
//  - 그림의 실제 크기(m)를 정해 두고 층 높이가 실제처럼 보이게: 좁은 건물은 그림 왼쪽만 잘라 쓰고, 넓은 건물은 옆으로 반복
// 같은 그림끼리 한 덩어리로 합쳐서 그린다 (그림 7장 = 7번만 그림)
import * as THREE from "three";

const T = "assets/textures/gpt/";
// 그림 한 장의 실제 크기 (m): 층 3.5m 기준으로 잼
const FRONTS = {
  shop_1: { w: 12.5, h: 20 },   // 광안비즈사무소 · 광안펍 · 노래방 · 카페 · 횟집 (6층)
  shop_2: { w: 11.5, h: 17.5 }, // 통닭펍 · PC카페 · 조개구이 (5층)
  shop_3: { w: 11.7, h: 19 },   // 광안루호텔 · 바다카페 (6층)
  pub_1: { w: 16.6, h: 10.5 },  // 바다마루 포차 · 금샘호프 (3층 두 채)
  pub_2: { w: 15.3, h: 10.5 },  // 해운곱창집 · 달맞이막걸리 (3층)
  house: { w: 17.5, h: 12 },    // 필로티 빌라 (4층)
  hotel: { w: 11.4, h: 17.5 },  // 호텔 층 5개 — 위아래로 반복
};
const WALLS = [["wall_beige", 1.8], ["wall_brick", 2.4], ["wall_concrete", 3.0], ["wall_whitetile", 3.6], ["wall_beige", 1.8], ["wall_concrete", 3.0]];

export function dressFacades(scene, map, rand) {
  const D = map.data, loader = new THREE.TextureLoader();
  const tex = (name, rep) => {
    const t = loader.load(T + name + ".jpg");
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };

  // ── 건물 덩어리 = 외벽 그림 (Blender 가 벽면 UV 를 16m × 14m 한 장으로 넣어 둠) ──
  let wi = 0;
  map.scene.traverse((o) => {
    if (!o.isMesh || o.userData.kind !== "building") return;
    const [name, size] = WALLS[wi++ % WALLS.length];
    const t = tex(name, true);
    t.repeat.set(16 / size, 14 / size);
    o.material = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, color: 0xf2ece6 });
  });

  // ── 정면 그림: 그림마다 점 · UV 를 모아 한 덩어리로 ──
  const bins = {};
  const bin = (k) => bins[k] || (bins[k] = { p: [], uv: [], idx: [] });
  // 벽면 가운데 (x, z), 바라보는 방향 face, 옆 s0~s1, 높이 y0~y1, 그림 u0~u1 · v0~v1. 벽에서 out m 앞
  function quad(k, x, z, face, s0, s1, y0, y1, u0, u1, v0, v1, out = 0.05) {
    const b = bin(k), n = b.p.length / 3;
    const tx = Math.cos(face), tz = -Math.sin(face), ox = Math.sin(face) * out, oz = Math.cos(face) * out;
    const P = (s, y) => b.p.push(x + tx * s + ox, y, z + tz * s + oz);
    P(s0, y0); P(s1, y0); P(s1, y1); P(s0, y1);
    b.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    b.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  // 한 면을 덮기 (2026-11-26 사용자: 건물 폭과 그림 폭이 달라 간판이 잘림 → 그림은 항상 가로 전체를 씀).
  // 넓은 면은 여러 그림을 나란히(서로 다른 것으로), 좁은 면은 그림을 줄여서: 가로 sx 만큼, 세로는 √sx 만큼(층이 너무 낮아지지 않게).
  // 그림보다 높은 건물은 그 위로 호텔 층 그림 반복
  const avgW = (ks) => ks.reduce((a, k) => a + FRONTS[k].w, 0) / ks.length;
  function cover(x, z, face, w, h, choices) {
    // 원호 위에 지은 건물의 앞면은 평평한 면이라 가운데가 원호보다 안쪽(앞)에 있다 → 그만큼 더 앞으로 (카메라 각도에 따라 벽이 그림을 덮던 것)
    const [cx, cz] = D.center, r = Math.hypot(x - cx, z - cz);
    const inward = Math.sin(face) * (cx - x) + Math.cos(face) * (cz - z) > 0;
    const out = 0.06 + (inward ? r * (1 - Math.cos(w / (2 * r))) * 1.15 : 0.02);
    const n = Math.max(1, Math.round(w / avgW(choices))), tw = w / n;
    let last = null;
    for (let i = 0; i < n; i++) {
      let k = choices[Math.floor(rand() * choices.length)];
      if (k === last && choices.length > 1) k = choices[(choices.indexOf(k) + 1) % choices.length];
      last = k;
      const F = FRONTS[k], sx = tw / F.w, sy = sx < 1 ? Math.sqrt(sx) : 1, ih = F.h * sy;
      const s0 = -w / 2 + i * tw, s1 = s0 + tw, hh = Math.min(h, ih);
      quad(k, x, z, face, s0, s1, 0, hh, 0, 1, 0, hh / ih, out);
      if (h > hh + 0.3) {
        const H = FRONTS.hotel, m = Math.max(1, Math.round(tw / H.w)), th = H.h * (tw / m) / H.w;
        quad("hotel", x, z, face, s0, s1, hh, h, 0, m, 0, (h - hh) / th, out);
      }
    }
  }
  for (const f of D.facades) {
    if (f.row === "front") {
      cover(f.front[0], f.front[1], f.front[2], f.w, f.h, ["shop_1", "shop_2", "shop_3"]);
      cover(f.back[0], f.back[1], f.back[2], f.w * 1.05, f.h, ["pub_1", "pub_2", "house"]);
    } else if (f.row === "back") {
      cover(f.front[0], f.front[1], f.front[2], f.w, f.h, ["pub_1", "pub_2", "house", "pub_1", "pub_2"]);
      cover(f.back[0], f.back[1], f.back[2], f.w * 1.05, f.h, ["house", "pub_2", "house"]);
    } else if (f.row === "outer") {
      cover(f.front[0], f.front[1], f.front[2], f.w, f.h, ["house", "pub_1", "house"]);
    }
  }
  for (const k in bins) {
    const b = bins[k];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
    g.setIndex(b.idx);
    g.computeVertexNormals();
    const t = tex("front_" + k, true);
    // 노을 무렵이라 간판 · 창문 불빛이 살게 그림 자체를 조금 빛나게
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: k === "hotel" ? 0.22 : 0.32, roughness: 0.8,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // 멀리서 보면(광안대교 등) 그림의 밝은 곳(창문 불빛 · 간판)만 더 세게 빛나게 (2026-11-27 사용자: 건물에서 빛이 안 나 부자연스러움)
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        {
          float far = smoothstep(60.0, 220.0, length(vViewPosition));
          float lum = dot(emissiveColor.rgb, vec3(0.299, 0.587, 0.114));   // 그림 밝기 (emissivemap_fragment 의 그림 색)
          totalEmissiveRadiance *= 1.0 + far * 5.0 * smoothstep(0.3, 0.7, lum);
        }`);
    };
    m.customProgramCacheKey = () => "facade-far";
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

// 노을 하늘 사진: 360도 둘레 원통 (2026-11-26 사용자: 하늘이 두 색으로 갈라져 보임 → 사진 하늘로 다 맞춤).
// sky_pano = [사진 | 좌우 뒤집은 사진(해는 지움)] → 이음매가 거울처럼 이어짐. 사진의 해(왼쪽 5.5%)를 게임 해 방향에 맞춤. 높이 0 ~ 48도, 위쪽은 반구 색으로 녹아듦
export function sunsetBackdrop(scene, sunDir) {
  const t = new THREE.TextureLoader().load(T + "sky_pano.jpg");
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  const R = 2400, span = Math.PI * 2, top = THREE.MathUtils.degToRad(48), bottom = THREE.MathUtils.degToRad(-2.5);
  const sunAz = Math.atan2(sunDir.x, sunDir.z), left = sunAz + 0.055 * span;
  const HZ = 0.049;   // 사진 수평선 = 아래에서 4.9%
  const cols = 128, rows = 10, p = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, el = bottom + (top - bottom) * v;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, az = left - u * span;   // 바다를 보고 섰을 때 오른쪽으로 갈수록 방위각이 줄어듦
      p.push(R * Math.sin(az), R * Math.tan(el), R * Math.cos(az));
      uv.push(u, HZ + (1 - HZ) * el / top);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + cols + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ map: t, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      diffuseColor.a *= smoothstep(1.0, 0.8, vMapUv.y);`);
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

// 하늘 반구: 노을 사진에서 잰 색으로 높이마다 그라데이션 (사진 양옆 · 위가 자연스럽게 이어지게). 해 쪽 수평선은 주황으로 더 밝게
export function sunsetDome(scene, sunDir) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: sunDir.clone().setY(0).normalize() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 sun;
      vec3 srgb(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
        float e = degrees(asin(clamp(vDir.y, -1.0, 1.0)));
        vec3 hor = srgb(vec3(0.78, 0.31, 0.27)), low = srgb(vec3(0.71, 0.28, 0.41)), mid = srgb(vec3(0.36, 0.18, 0.39)), high = srgb(vec3(0.10, 0.09, 0.31)), zen = srgb(vec3(0.07, 0.08, 0.29));
        vec3 c = mix(hor, low, smoothstep(0.0, 6.0, e));
        c = mix(c, mid, smoothstep(6.0, 15.0, e));
        c = mix(c, high, smoothstep(15.0, 30.0, e));
        c = mix(c, zen, smoothstep(26.0, 70.0, e));
        float s = max(0.0, dot(normalize(vec3(vDir.x, 0.0, vDir.z)), sun));
        c += srgb(vec3(0.98, 0.45, 0.08)) * pow(s, 6.0) * (1.0 - smoothstep(0.0, 14.0, e)) * 0.9;   // 해 쪽 주황
        if (e < 0.0) c = hor;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 24), m);
  mesh.renderOrder = -2;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
