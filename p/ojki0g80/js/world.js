// 1단계 회색 상자 맵 — 광안리 해변가 한 블록. 나중에 Blender 로 만든 GLB 로 바꾼다.
//
// 좌표 (m): +z = 바다 쪽(남), -z = 시내 쪽(북), x = 해변을 따라 동서
//   z  31 … 물에 못 들어가게 막는 벽 (발목 정도 물까지는 들어감)
//   z  14 ~ 44  모래사장 (바다 쪽으로 살짝 내려감)
//   z   6 ~ 14  해변 산책로 (인도 높이 0.12)
//   z  -8 ~ 6   4차선 도로
//   z -12 ~ -8  건물 앞 인도
//   z -30 ~ -12 해변 앞 건물 줄 (건물 사이사이 골목 4.5m)
//   z -36 ~ -30 뒷골목 술집 거리 (간판 · 줄 조명)
//   z -58 ~ -36 뒷줄 건물
//   x 18 ~ 32   시내로 들어가는 옆길
// 광안대교는 바다 쪽 z ≈ 520 에 보이기만 한다
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { dressFacades, sunsetBackdrop, sunsetDome } from "./facades.js?v=20261130130503";
import { makeBridgeLights } from "./bridgeLights.js?v=20261130130503";
import { makeCityLights } from "./cityLights.js?v=20261130130503";

// 해 방향 (해 쪽을 가리킴). 남서쪽 바다 위로 지는 해, 높이 2.2도
export const SUN_DIR = new THREE.Vector3(-0.55, Math.sin(THREE.MathUtils.degToRad(2.2)), 0.83).normalize();
export const SPAWN = { x: -6, y: 0.12, z: 9, face: 0 };   // 산책로, 바다를 보고 시작 (x 0 에는 가로등이 있음)

const X0 = -150, X1 = 150;
const CROSS0 = 18, CROSS1 = 32;

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 건물 벽 그림: 4m x 3.5m(한 층) 칸마다 창문 하나. 불 켜진 창은 따로 빛 그림에
function facadeTextures(rand, style) {
  const W = 256, H = 224, cols = 4, rows = 4;
  const cw = W / cols, ch = H / rows;
  const base = document.createElement("canvas"); base.width = W; base.height = H;
  const glow = document.createElement("canvas"); glow.width = W; glow.height = H;
  const b = base.getContext("2d"), g = glow.getContext("2d");
  b.fillStyle = "#ffffff"; b.fillRect(0, 0, W, H);
  g.fillStyle = "#000000"; g.fillRect(0, 0, W, H);
  // 벽에 살짝 얼룩
  for (let i = 0; i < 60; i++) {
    b.fillStyle = `rgba(0,0,0,${0.02 + rand() * 0.03})`;
    b.fillRect(rand() * W, rand() * H, 4 + rand() * 30, 2 + rand() * 12);
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * cw, y = r * ch;
    let wx, wy, ww, wh;
    if (style === "glass") { wx = x + 2; wy = y + 6; ww = cw - 4; wh = ch - 12; }       // 띠 유리창 (해변 앞 높은 건물)
    else { wx = x + 12; wy = y + 12; ww = cw - 24; wh = ch - 22; }
    const grad = b.createLinearGradient(0, wy, 0, wy + wh);
    grad.addColorStop(0, "#5b6f86"); grad.addColorStop(1, "#1f2833");
    b.fillStyle = grad; b.fillRect(wx, wy, ww, wh);
    b.fillStyle = "rgba(0,0,0,0.35)"; b.fillRect(wx, wy + wh, ww, 3);   // 창틀 그림자
    if (rand() < (style === "glass" ? 0.3 : 0.38)) {
      const warm = ["#ffcf8a", "#ffe2b0", "#ffd59a", "#f6f2e0", "#ffbf73"][Math.floor(rand() * 5)];
      g.fillStyle = warm; g.globalAlpha = 0.55 + rand() * 0.45;
      g.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      g.globalAlpha = 1;
      b.fillStyle = warm; b.globalAlpha = 0.5; b.fillRect(wx + 1, wy + 1, ww - 2, wh - 2); b.globalAlpha = 1;
    }
  }
  const mk = (cv, srgb) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: mk(base, true), emissiveMap: mk(glow, true) };
}

// 상자 UV 를 실제 크기에 맞춘다 (창문 하나 = 4m x 3.5m). 지붕 · 바닥 면은 벽 색 한 점만
function buildingGeo(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [0.01, 0.01], [0.01, 0.01], [w, h], [w, h]];   // +x -x +y -y +z -z
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    if (f === 2 || f === 3) { uv.setXY(k, 0.005, 0.995); continue; }
    uv.setXY(k, uv.getX(k) * dims[f][0] / 4, uv.getY(k) * dims[f][1] / 3.5);
  }
  return geo;
}

// 한글 간판 그림 (가로 · 세로)
const signCache = new Map();
function signTexture(text, bg, fg, vertical) {
  const key = text + bg + fg + vertical;
  if (signCache.has(key)) return signCache.get(key);
  const cv = document.createElement("canvas");
  const n = [...text].length;
  if (vertical) { cv.width = 96; cv.height = 96 * n + 32; } else { cv.width = 96 * n + 64; cv.height = 112; }
  const c = cv.getContext("2d");
  c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height);
  c.strokeStyle = fg; c.lineWidth = 6; c.globalAlpha = 0.6; c.strokeRect(6, 6, cv.width - 12, cv.height - 12); c.globalAlpha = 1;
  c.fillStyle = fg; c.font = "900 76px 'Noto Sans KR', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
  if (vertical) [...text].forEach((ch, i) => c.fillText(ch, cv.width / 2, 16 + 96 * i + 50));
  else c.fillText(text, cv.width / 2, cv.height / 2 + 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const out = { tex: t, aspect: cv.width / cv.height };
  signCache.set(key, out);
  return out;
}

// 바다 물결 (반복되는 사인파를 합친 노멀맵)
function waveNormals() {
  const N = 256, data = new Uint8Array(N * N * 4);
  const h = (x, y) => {
    const k = (Math.PI * 2) / N;
    return Math.sin(k * (3 * x + y)) + 0.6 * Math.sin(k * (-2 * x + 5 * y) + 1) + 0.35 * Math.sin(k * (7 * x - 4 * y) + 2) + 0.2 * Math.sin(k * (11 * x + 9 * y) + 0.5) + 0.12 * Math.sin(k * (-17 * x + 13 * y) + 3);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
    const n = new THREE.Vector3(-dx * 2.5, -dy * 2.5, 1).normalize();
    const i = (y * N + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255; data[i + 1] = (n.y * 0.5 + 0.5) * 255; data[i + 2] = (n.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// map = { scene: Blender 로 만든 맵(GLB), data: map.json } 이면 새 광안리 맵 (2026-11-25~), 없으면 예전 회색 상자 맵
export function buildWorld(scene, renderer, map = null) {
  const rand = rng(20261124);
  const col = new THREE.Group();     // 충돌용 상자 (그리지 않음)
  const camSolids = [];              // 3인칭 카메라가 피할 것 (건물 · 벽)
  const lit = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o });

  // 보이는 상자 + 같은 크기 충돌 상자. y0 = 바닥 높이
  function block(w, h, d, x, y0, z, mat, { collide = true, cam = false, cast = true, receive = true, geo = null } = {}) {
    const m = new THREE.Mesh(geo || new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y0 + h / 2, z);
    m.castShadow = cast; m.receiveShadow = receive;
    scene.add(m);
    if (collide) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
      c.position.copy(m.position);
      col.add(c);
      if (cam) camSolids.push(c);
    }
    return m;
  }
  function wall(w, h, d, x, y0, z) {   // 안 보이는 벽
    const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
    c.position.set(x, y0 + h / 2, z);
    col.add(c);
  }

  // ── 하늘 · 빛 ──
  const sky = new Sky();
  sky.scale.setScalar(10000);
  const su = sky.material.uniforms;
  su.turbidity.value = 10; su.rayleigh.value = 3.2; su.mieCoefficient.value = 0.008; su.mieDirectionalG.value = 0.9;
  su.sunPosition.value.copy(SUN_DIR);
  scene.add(sky);
  // 새 맵: 노을 하늘 사진(바다 쪽) + 사진 색으로 칠한 하늘 반구 (2026-11-26 사용자 GPT 그림). 원래 하늘 셰이더는 주변 빛(환경맵)에만
  if (map) { sky.visible = false; sunsetDome(scene, SUN_DIR); sunsetBackdrop(scene, SUN_DIR); }
  {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const s2 = new Sky(); s2.scale.setScalar(10000);
    for (const k in su) s2.material.uniforms[k].value = su[k].value;
    envScene.add(s2);
    scene.environment = pm.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.55;
    pm.dispose();
  }
  scene.fog = new THREE.Fog(map ? 0xb86e68 : 0xc99482, 160, 2600);   // 새 맵은 노을 사진 수평선 색에 맞춤
  const hemi = new THREE.HemisphereLight(0xffd0b0, 0x4a3a50, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffa868, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // ── 땅 ── (예전 맵만)
  if (!map) {
  const asphalt = lit(0x2e2d31, { roughness: 0.95 });
  const pave = lit(0x8f857a);
  const pave2 = lit(0x7d746c);
  const sand = lit(0xd9bb8c, { roughness: 1 });
  block(X1 - X0 + 40, 1, 72, 0, -1, -26, asphalt, { cast: false });                 // 도로 · 골목 바닥 (z -62 ~ 10)
  block(X1 - X0 + 40, 0.3, 8, 0, -0.18, 10, pave, { cast: false });                 // 해변 산책로
  block(X1 - X0 + 40, 0.3, 4, 0, -0.18, -10, pave2, { cast: false });               // 건물 앞 인도
  {
    // 모래사장: z 14 에서 0 높이 → z 44 에서 -0.5 로 바다 쪽으로 살짝 내려감
    const len = 30.2, a = -Math.atan(0.5 / 30);
    const m = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 40, 0.4, len), sand);
    m.position.set(0, -0.25 - 0.2, 29); m.rotation.x = a; m.receiveShadow = true;
    scene.add(m);
    const c = new THREE.Mesh(m.geometry); c.position.copy(m.position); c.rotation.copy(m.rotation); col.add(c);
  }
  // 뒷골목 바닥은 조금 밝은 시멘트색 (충돌은 아스팔트 바닥이 맡음)
  const alleyFloor = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, 6), lit(0x58524d));
  alleyFloor.rotation.x = -Math.PI / 2; alleyFloor.position.set(0, 0.005, -33); alleyFloor.receiveShadow = true;
  scene.add(alleyFloor);
  // 차선: 가운데 노란 두 줄, 흰 점선
  {
    const yellow = new THREE.MeshBasicMaterial({ color: 0xd8b23a });
    const white = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.7 });
    for (const dz of [-0.12, 0.12]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 40, 0.12), yellow);
      m.rotation.x = -Math.PI / 2; m.position.set(0, 0.01, -1 + dz); scene.add(m);
    }
    const dash = new THREE.PlaneGeometry(3, 0.14);
    const n = Math.floor((X1 - X0 + 40) / 8);
    const inst = new THREE.InstancedMesh(dash, white, n * 2);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), s = new THREE.Vector3(1, 1, 1);
    let k = 0;
    for (const z of [-4.5, 2.5]) for (let i = 0; i < n; i++) inst.setMatrixAt(k++, M.compose(new THREE.Vector3(X0 - 20 + i * 8 + 4, 0.01, z), q, s));
    inst.receiveShadow = true;
    scene.add(inst);
  }

  }

  // ── 바다 ──
  const waves = waveNormals();
  waves.repeat.set(220, 150);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 4000), new THREE.MeshStandardMaterial({
    color: 0x1f3a55, roughness: 0.1, metalness: 0.1, normalMap: waves, normalScale: new THREE.Vector2(0.35, 0.35),
  }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, map && map.data.seaY != null ? map.data.seaY : -0.25, 2028);   // 새 맵은 모래가 산책로보다 1m 낮아서 바다도 낮게
  sea.receiveShadow = true;
  scene.add(sea);
  // 바다에 비친 햇빛 줄기 세기 (2026-11-27 사용자: 쨍한 햇빛 줄기 조금 약하게 + 직접 조절). 해 반사(직접 반사광)만 곱함. 멈춤 화면 막대
  const seaGlare = { value: 0.45 };
  sea.material.onBeforeCompile = (sh) => {
    sh.uniforms.uGlare = seaGlare;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGlare;")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= uGlare;");
  };
  // 파도 거품 줄 (모래와 물이 만나는 곳)
  if (!map) {
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 40, 1.2), new THREE.MeshBasicMaterial({ color: 0xf3e9da, transparent: true, opacity: 0.55, depthWrite: false }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(0, -0.235, 29.2);
  scene.add(foam);
  }

  // ── 막는 벽 · 건물 · 골목 조명 · 가로등 (예전 맵만. 새 맵은 GLB 에 다 있다) ──
  if (!map) {
  wall(X1 - X0 + 40, 6, 1, 0, -1, 31.5);       // 바다
  wall(1, 12, 100, X0 - 2, -1, -12);           // 동 · 서 끝
  wall(1, 12, 100, X1 + 2, -1, -12);
  wall(X1 - X0 + 40, 12, 1, 0, -1, -59);       // 뒷줄 건물 뒤

  // ── 건물 ──
  const palette = [0xd9cfc1, 0xc9b8a6, 0xb5a89a, 0xe3d9c9, 0x9aa3a8, 0xc2b0a0, 0xd1c4b0, 0xa9b2b8, 0xcab9a5];
  const facades = [facadeTextures(rand, "win"), facadeTextures(rand, "win"), facadeTextures(rand, "glass")];
  const shopNames = ["횟집", "포차", "노래방", "치킨", "호프", "카페", "편의점", "국밥", "조개구이", "PC방", "해장국", "곱창", "소주방", "회센터", "밀면", "돼지국밥"];
  const pubNames = ["포차", "호프", "소주", "곱창", "이자카야", "실내포차", "노가리", "막걸리", "꼼장어", "치킨", "노래빠", "닭발"];
  const signColors = [["#d8262f", "#fff4dc"], ["#1d58c9", "#ffffff"], ["#ffcf2e", "#2a1a10"], ["#1a1a1a", "#ffd25a"], ["#e85a1c", "#ffffff"], ["#0f8a5f", "#fff7e0"], ["#7c2bd1", "#ffe9ff"]];
  const glowMats = new Map();
  const shopGlow = (c) => {
    if (!glowMats.has(c)) glowMats.set(c, new THREE.MeshStandardMaterial({ color: 0x222222, emissive: c, emissiveIntensity: 0.9, roughness: 0.3 }));
    return glowMats.get(c);
  };
  const signs = [];
  function sign(text, x, y, z, w, facing, vertical) {
    const [bg, fg] = signColors[Math.floor(rand() * signColors.length)];
    const { tex, aspect } = signTexture(text, bg, fg, vertical);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    if (vertical) {
      // 골목 세로 간판: 벽에서 튀어나온 판 (양면에 글자)
      const h = w / aspect;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, w), [mat, mat, lit(0x222222), lit(0x222222), lit(0x222222), lit(0x222222)]);
      m.position.set(x, y + h / 2, z);
      scene.add(m); signs.push(m);
    } else {
      const h = w / aspect;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.25), [lit(0x222222), lit(0x222222), lit(0x222222), lit(0x222222), mat, mat]);
      m.position.set(x, y + h / 2, z + facing * 0.15);
      scene.add(m); signs.push(m);
    }
  }

  // 건물 한 채. zf = 앞면(+z 쪽), zb = 뒷면
  function building(x0, x1, zb, zf, h, row) {
    const w = x1 - x0, d = zf - zb, cx = (x0 + x1) / 2, cz = (zb + zf) / 2;
    const tall = h > 26;
    const f = tall ? facades[2] : facades[Math.floor(rand() * 2)];
    const mat = new THREE.MeshStandardMaterial({
      color: palette[Math.floor(rand() * palette.length)], map: f.map, emissiveMap: f.emissiveMap,
      emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.85,
    });
    block(w, h, d, cx, 0, cz, mat, { cam: true, geo: buildingGeo(w, h, d) });
    // 1층 가게: 불 켜진 유리 띠 + 가로 간판 (해변 쪽 줄의 앞면)
    if (row === 1) {
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.2, 2.6), shopGlow([0xffd9a0, 0xffe6c0, 0xfff0d8, 0xffc890][Math.floor(rand() * 4)]));
      glass.position.set(cx, 1.5, zf + 0.02); scene.add(glass);
      sign(shopNames[Math.floor(rand() * shopNames.length)], cx, 3.3, zf, Math.min(w * 0.75, 7.5), 1, false);
    }
    // 뒷골목 쪽 면: 세로 간판 1~2개 + 불 켜진 가게 문
    const alleyZ = row === 1 ? zb : zf, out = row === 1 ? -1 : 1;
    const nSign = 1 + (rand() < 0.5 ? 1 : 0);
    for (let i = 0; i < nSign; i++) {
      const sx = x0 + w * (0.25 + 0.5 * i) + (rand() - 0.5);
      sign(pubNames[Math.floor(rand() * pubNames.length)], sx, 2.8 + rand() * 0.8, alleyZ + out * 0.45, 0.7, out, true);
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(4, w - 2), 2.4), shopGlow([0xff9a5a, 0xffc070, 0xff6a6a, 0xffd28a][Math.floor(rand() * 4)]));
    door.position.set(cx, 1.3, alleyZ + out * 0.02);
    if (out < 0) door.rotation.y = Math.PI;
    scene.add(door);
  }
  function row(zb, zf, hMin, hMax, rowNo) {
    let x = X0, count = 0;
    while (x < X1 - 3) {
      if (x >= CROSS0 - 0.01 && x < CROSS1) { x = CROSS1; continue; }
      let w = 9 + rand() * 9;
      if (x < CROSS0 && x + w > CROSS0) w = CROSS0 - x;
      if (x + w > X1) w = X1 - x;
      if (w < 5) { x += w; continue; }
      let h = hMin + rand() * (hMax - hMin);
      if (rowNo === 1 && rand() < 0.22) h = 30 + rand() * 18;   // 해변 앞 고층
      const set = rowNo === 1 ? rand() * 1.2 : 0;               // 앞면이 조금씩 들쭉날쭉
      building(x, x + w, zb, zf - set, h, rowNo);
      x += w; count++;
      if (count % (2 + Math.floor(rand() * 2)) === 0) x += 4.5;  // 골목
    }
  }
  row(-30, -12, 10, 24, 1);
  row(-58, -36, 8, 18, 2);

  // ── 뒷골목 줄 조명 (지그재그로 건너가며 처짐) ──
  {
    const pts = [];
    for (let x = X0 + 1, i = 0; x < X1 - 1; x += 3, i++) {
      const a = new THREE.Vector3(x, 4.6, i % 2 ? -30.4 : -35.6), b = new THREE.Vector3(x + 3, 4.6, i % 2 ? -35.6 : -30.4);
      const n = 10;
      for (let k = 0; k < n; k++) {
        const t = k / n, p = a.clone().lerp(b, t);
        p.y -= Math.sin(Math.PI * t) * 0.5;
        pts.push(p);
      }
    }
    const bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd27a }), pts.length);
    const M = new THREE.Matrix4();
    pts.forEach((p, i) => bulb.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)));
    scene.add(bulb);
  }

  // ── 가로등 (산책로 · 건물 앞 인도) ──
  {
    const spots = [];
    for (let x = X0 + 6; x < X1; x += 16) { spots.push([x, 6.6, -1]); spots.push([x + 8, -8.6, 1]); }
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 6, 8), lit(0x3a3c40, { roughness: 0.5, metalness: 0.6 }), spots.length);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.08, 1.2), lit(0x3a3c40, { roughness: 0.5, metalness: 0.6 }), spots.length);
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.12, 0.6), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), spots.length);
    const M = new THREE.Matrix4();
    spots.forEach(([x, z, dir], i) => {
      pole.setMatrixAt(i, M.makeTranslation(x, 3.12, z));
      arm.setMatrixAt(i, M.makeTranslation(x, 6.05, z + dir * 0.6));
      head.setMatrixAt(i, M.makeTranslation(x, 5.95, z + dir * 1.1));
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6, 0.25)); c.position.set(x, 3.12, z); col.add(c);
    });
    pole.castShadow = true;
    scene.add(pole, arm, head);
  }

  }

  // ── 새 맵 (Blender GLB): 보이는 모양 + 충돌(collide) + 카메라가 피할 건물(cam) + 안 보이는 벽(hidden) ──
  if (map) {
    map.scene.updateMatrixWorld(true);
    map.scene.traverse((o) => {
      if (!o.isMesh) return;
      const u = o.userData;
      if (u.hidden) o.visible = false;
      o.receiveShadow = true;
      o.castShadow = u.kind === "building" || /pole/.test(o.name);
      if (u.collide) { const c = new THREE.Mesh(o.geometry); c.applyMatrix4(o.matrixWorld); col.add(c); }
      if (u.cam) camSolids.push(o);
    });
    scene.add(map.scene);
    dressMap(scene, map, rand, lit);
    lampLights = makeLampLights(scene, map);
    if (map.lit) applyLightmaps(map);   // 구운 빛 (2026-11-27 조명 굽기 3단계)
  }

  // ── 광안대교 ── 새 맵은 Blender 가 지은 다리(차 · 사람이 다님)에 조명만 단다. 예전 맵은 보이기만 하는 다리
  const bridge = new THREE.Group();
  if (map && map.data.bridge) {
    // 야경 조명 (2026-11-26 사용자 사진처럼: 케이블 · 행어 LED, 거더 지그재그 빛 띠, 하얀 주탑, 바다에 비친 빛) — js/bridgeLights.js
    bridgeLights = makeBridgeLights(scene, map);
    cityLights = makeCityLights(scene, map);   // 멀리서 본 건물 창 불빛 (2026-11-27) — js/cityLights.js
  } else {
    const gray = lit(0xb9bcc4, { roughness: 0.6 });
    const deckY = 24, L = 2600, towerX = [-260, 260], towerH = 116, half = 13;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(L, 5, 28), gray);
    deck.position.y = deckY; bridge.add(deck);
    for (let x = -L / 2 + 80; x < L / 2; x += 110) {   // 다리 기둥
      if (towerX.some((t) => Math.abs(t - x) < 40)) continue;
      const p = new THREE.Mesh(new THREE.BoxGeometry(6, deckY + 2, 10), gray);
      p.position.set(x, (deckY - 2) / 2, 0); bridge.add(p);
    }
    for (const tx of towerX) {
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(5, towerH, 5), gray);
        leg.position.set(tx, towerH / 2 - 2, s * half); bridge.add(leg);
      }
      for (const y of [deckY + 30, towerH - 6]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(4, 5, half * 2), gray);
        beam.position.set(tx, y, 0); bridge.add(beam);
      }
    }
    // 주 케이블: 다리 끝 → 주탑 꼭대기 → 가운데로 처졌다가 → 반대쪽
    const anchor = 700;
    const cableY = (x) => {
      const ax = Math.abs(x), T = towerX[1];
      if (ax <= T) return deckY + 6 + (towerH - deckY - 8) * (ax / T) ** 2;
      const t = (ax - T) / (anchor - T);
      return towerH - 2 - (towerH - deckY - 4) * Math.sqrt(t) * (2 - Math.sqrt(t)) * 0.95;
    };
    const lights = [];
    const hangerGeo = new THREE.BoxGeometry(0.4, 1, 0.4);
    const hangers = [];
    for (const s of [-1, 1]) {
      const pts = [];
      for (let x = -anchor; x <= anchor; x += 10) pts.push(new THREE.Vector3(x, cableY(x), s * half));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 280, 0.9, 6), gray);
      bridge.add(tube);
      for (let x = -anchor; x <= anchor; x += 8) {
        lights.push(new THREE.Vector3(x, cableY(x) + 0.9, s * half));
        if (x % 16 === 0) hangers.push([x, s * half, cableY(x)]);
      }
    }
    const hang = new THREE.InstancedMesh(hangerGeo, gray, hangers.length);
    const M = new THREE.Matrix4();
    hangers.forEach(([x, z, top], i) => {
      const h = top - deckY - 2.5;
      hang.setMatrixAt(i, M.compose(new THREE.Vector3(x, deckY + 2.5 + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, Math.max(0.1, h), 1)));
    });
    bridge.add(hang);
    // 다리 조명 (케이블을 따라 점점이, 색이 천천히 바뀐다)
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), lights.length + 240);
    lights.forEach((p, i) => bulbs.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)));
    for (let i = 0; i < 240; i++) {   // 상판 옆 조명 줄
      const x = -L / 2 + 100 + i * ((L - 200) / 240);
      bulbs.setMatrixAt(lights.length + i, M.makeTranslation(x, deckY - 1.5, (i % 2 ? 1 : -1) * 14.5));
    }
    bridge.userData.bulbs = bulbs;
    bridge.userData.nCable = lights.length;
    bridge.add(bulbs);
    bridge.position.set(-120, 0, 560);
    bridge.rotation.y = 0.14;
  }
  scene.add(bridge);

  // ── 바다 건너 (다리 너머): 낮은 능선 + 해운대 · 마린시티 같은 고층 건물 실루엣 ──
  {
    const ridge = new THREE.MeshBasicMaterial({ color: 0x5a4660 });
    for (const [x, z, w, h] of [[-1800, 1500, 1400, 70], [-500, 1700, 1600, 95], [900, 1600, 1500, 80], [2200, 1400, 1200, 60]]) {
      const g = new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      const m = new THREE.Mesh(g, ridge);
      m.scale.set(w / 2, h, 160); m.position.set(x, -5, z); scene.add(m);
    }
    const tower = new THREE.MeshBasicMaterial({ color: 0x4a3a52 });
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const n = 70, inst = new THREE.InstancedMesh(geo, tower, n), M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const cluster = i < 40 ? 600 : -900;               // 오른쪽 = 마린시티처럼 촘촘하고 높게
      const x = cluster + (rand() - 0.5) * (i < 40 ? 700 : 900);
      const h = i < 40 ? 60 + rand() * 170 : 25 + rand() * 70;
      M.compose(new THREE.Vector3(x, -2, 1150 + rand() * 250), new THREE.Quaternion(), new THREE.Vector3(18 + rand() * 30, h, 18 + rand() * 30));
      inst.setMatrixAt(i, M);
    }
    scene.add(inst);
  }

  // ── 산책로 벤치 (바다를 보고 앉음, NPC 가 앉는 자리) ──
  const benches = map ? map.data.benches : [[-16, 12.6, 0], [5, 12.6, 0], [22, 12.6, 0], [-38, 12.6, 0], [40, 12.6, 0]];   // [x, z, 보는 방향]
  if (!map) {
    const wood = lit(0x8a5a36, { roughness: 0.8 }), iron = lit(0x2c2c30, { roughness: 0.5, metalness: 0.6 });
    for (const [x, z] of benches) {
      block(1.8, 0.07, 0.45, x, 0.52, z, wood, { collide: false });
      block(1.8, 0.35, 0.06, x, 0.62, z - 0.24, wood, { collide: false });     // 등받이 (시내 쪽)
      for (const dx of [-0.8, 0.8]) block(0.06, 0.4, 0.42, x + dx, 0.12, z, iron, { collide: false });
      wall(1.8, 0.95, 0.5, x, 0.12, z - 0.02);   // 앉는 자리 전체를 하나의 충돌 상자로
    }
  }

  col.updateMatrixWorld(true);

  const tmp = new THREE.Color();
  let t = 0;
  return {
    col, camSolids, sun, bridge, seaGlare,
    benches,
    // NPC 가 돌아다니는 구역 [x0, x1, z0, z1, 바닥 높이]
    zones: map ? map.data.zones : {
      promenade: [-70, 60, 7.2, 13.4, 0.12],
      sidewalk: [-70, 60, -11.4, -8.6, 0.12],
      alley: [-70, 60, -35.4, -30.6, 0],
    },
    center: map ? map.data.center : null,
    spawn: map ? map.data.spawn : SPAWN,
    streets: map && map.data.streets ? map.data.streets : null,
    turn: map && map.data.turn ? map.data.turn : null,
    steps: map && map.data.steps ? { c: map.data.center, ...map.data.steps } : null,
    update(dt, p) {
      t += dt;
      // 그림자 상자가 정상수를 따라다닌다
      sun.target.position.set(p.x, 0, p.z);
      sun.position.set(p.x + SUN_DIR.x * 150, SUN_DIR.y * 150 + 25, p.z + SUN_DIR.z * 150);
      waves.offset.set(t * 0.006, t * 0.004);
      // 광안대교 조명 색: 케이블은 파랑 → 보라 → 분홍으로 천천히 흐른다
      const b = bridge.userData.bulbs, n = bridge.userData.nCable;
      if (bridgeLights) bridgeLights.update(dt);
      if (cityLights) cityLights.update(dt);
      if (b && Math.floor(t * 10) !== Math.floor((t - dt) * 10)) {
        for (let i = 0; i < n; i++) {
          const hue = 0.6 + 0.25 * Math.sin(t * 0.4 + i * 0.03);
          b.setColorAt(i, tmp.setHSL(hue % 1, 0.8, 0.7));
        }
        for (let i = n; i < b.count; i++) b.setColorAt(i, tmp.setHSL(0.11, 0.9, 0.75));
        b.instanceColor.needsUpdate = true;
      }
      if (lampLights) lampLights.update(dt, p);
    },
  };
}

// ── 새 맵 꾸미기 (2026-11-25): 건물 창문 그림 · 1층 가게 불빛 · 한글 간판 · 뒷골목 줄 조명 ──
// map.json 의 facades(건물 앞 · 뒷면 자리)를 보고 붙인다. 예전 직선 맵과 같은 그림 · 이름을 쓴다
function dressMap(scene, map, rand, lit) {
  const D = map.data;
  // 건물: 외벽 그림 + 앞뒤 면에 실제 사진 같은 건물 정면 (2026-11-26 사용자 GPT 그림, js/facades.js).
  // 예전 캔버스 간판 · 가게 불빛판 · 창문 그림은 새 맵에서 안 씀 (사용자: 만들어 낸 느낌이라 바꾸고 싶다)
  dressFacades(scene, map, rand);

  // 뒷골목(원호 r 360~366) 줄 조명: 3m 마다 양쪽 벽을 지그재그로 건너가며 처진다. 가운데 쪽만 (a ±0.45)
  {
    const [cx, cz] = D.center, A = 0.45, r0 = 360.4, r1 = 365.6, rm = 363;
    const P = (r, a, y) => new THREE.Vector3(cx + r * Math.sin(a), y, cz - r * Math.cos(a));
    const pts = [];
    for (let s = -A * rm, i = 0; s < A * rm; s += 3, i++) {
      const a0 = s / rm, a1 = (s + 3) / rm;
      const p0 = P(i % 2 ? r0 : r1, a0, 4.6), p1 = P(i % 2 ? r1 : r0, a1, 4.6);
      for (let k = 0; k < 10; k++) { const t = k / 10, q = p0.clone().lerp(p1, t); q.y -= Math.sin(Math.PI * t) * 0.5; pts.push(q); }
    }
    const bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd27a }), pts.length);
    const M = new THREE.Matrix4();
    pts.forEach((q, i) => bulb.setMatrixAt(i, M.makeTranslation(q.x, q.y, q.z)));
    scene.add(bulb);
  }
}

// 골목 벽 가로등 불빛 (2026-11-26 사용자: 골목이 어두워 잘 안 보임).
//  - 모든 등 아래 바닥에 따뜻한 빛 웅덩이 (더하기 섞기 원판 — 가벼움)
//  - 진짜 빛(PointLight)은 6개만: 정상수 가까운 등(골목 등 + 길 가로등)으로 0.3초마다 옮겨 붙임 (등마다 빛을 두면 무거워서)
let lampLights = null;
function makeLampLights(scene, map) {
  const D = map.data, spots = [];
  for (const q of D.alleyLamps || []) spots.push(new THREE.Vector3(q[0], q[1] - 0.25, q[2]));
  for (const l of D.lamps || []) if (l.length >= 3) spots.push(new THREE.Vector3(l[0] + Math.sin(l[2]) * 1.05, (l[3] || 0) + 5.6, l[1] + Math.cos(l[2]) * 1.05));
  if (!spots.length) return null;
  // 빛 웅덩이 그림 (가운데 밝고 가장자리 0)
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,210,150,0.9)"); gr.addColorStop(0.45, "rgba(255,190,120,0.35)"); gr.addColorStop(1, "rgba(255,180,110,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, fog: true,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), spots.length);
  const M = new THREE.Matrix4(), S = new THREE.Vector3();
  spots.forEach((p, i) => {
    const alley = i < (D.alleyLamps || []).length, size = alley ? 7.5 : 9;
    M.compose(new THREE.Vector3(p.x, alley ? 0.03 : 0.15, p.z), new THREE.Quaternion(), S.set(size, 1, size));
    pools.setMatrixAt(i, M);
  });
  pools.renderOrder = 1;
  scene.add(pools);
  const lights = [];
  for (let i = 0; i < 6; i++) { const L = new THREE.PointLight(0xffc27a, 0, 18, 2); scene.add(L); lights.push(L); }
  let t = 0;
  return {
    update(dt, p) {
      if ((t -= dt) > 0) return;
      t = 0.3;
      const near = spots.map((q, i) => [q.distanceToSquared(p), i]).sort((a, b) => a[0] - b[0]).slice(0, lights.length);
      near.forEach(([d2, i], k) => { lights[k].position.copy(spots[i]); lights[k].intensity = d2 < 60 * 60 ? 38 : 0; });
    },
  };
}

let bridgeLights = null, cityLights = null;
export const getCityLights = () => cityLights;

// ── 구운 빛 붙이기 (2026-11-27 조명 굽기 3단계) ──
// Blender 가 구운 빛(해 · 노을 하늘 · 벽등 · 신호등 빛, 직접 + 간접)을 맵 덩어리마다 lightMap 으로 붙이고,
// 그 덩어리는 실시간 해 · 하늘 빛 대신 구운 빛으로 밝힌다 (먼 건물 그늘 · 골목 구석 · 벽등 빛 웅덩이가 살아남).
// 움직이는 것(사람 · 차)의 그림자는 실시간 해 그림자를 구운 빛이 밝은 곳에만 더해서 그대로 보이게.
// 구울 때 8비트에 안 넘치게 절반 세기로 구웠으므로 BAKE_K 배로 (화면 보고 맞춤)
export const BAKE = { k: 3.0 };
const bakeUniform = { value: BAKE.k };
const bakeMin = { value: new THREE.Vector3(0.035, 0.03, 0.042) };   // 구운 빛 바닥 (분홍빛 도는 어스름)
if (typeof window !== "undefined") { window.__bake = bakeUniform; window.__bakeMin = bakeMin; }   // 시험용: 콘솔에서 밝기 맞추기
function applyLightmaps(map) {
  fetch("assets/map/lightmaps/index.json").then((r) => r.json()).then((names) => {
    const have = new Set(names), loader = new THREE.TextureLoader();
    map.scene.traverse((o) => {
      if (!o.isMesh || !have.has(o.name) || !o.material) return;
      const t = loader.load(`assets/map/lightmaps/${o.name}.jpg`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;   // glTF UV 와 같은 방향
      t.channel = o.geometry.attributes.uv1 ? 1 : 0;   // 원래 그림 UV 가 있으면 두 번째, 없으면 첫 번째가 'lightmap'
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const out = mats.map((m0) => {
        const m = m0.clone();
        m.lightMap = t; m.lightMapIntensity = 1;
        const prev = m.onBeforeCompile;
        m.onBeforeCompile = (sh, r) => {
          if (prev) prev.call(m, sh, r);
          sh.uniforms.uBakeK = bakeUniform; sh.uniforms.uBakeMin = bakeMin;
          sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uBakeK;\nuniform vec3 uBakeMin;")
            .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
            #ifdef USE_LIGHTMAP
            {
              float sunSh = 1.0;
              #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
                DirectionalLightShadow dls0 = directionalLightShadows[ 0 ];
                sunSh = getShadow( directionalShadowMap[ 0 ], dls0.shadowMapSize, dls0.shadowIntensity, dls0.shadowBias, dls0.shadowRadius, vDirectionalShadowCoord[ 0 ] );
              #endif
              vec3 bake = lightMapTexel.rgb;
              float bl = dot( bake, vec3( 0.299, 0.587, 0.114 ) );
              float dyn = mix( 1.0, mix( 0.45, 1.0, sunSh ), smoothstep( 0.1, 0.25, bl ) );   // 사람 · 차 그림자 (구운 빛이 밝은 곳만)
              bake += uBakeMin;   // 골목 구석이 새까맣지 않게 바닥 밝기
              // 정상수 가까운 골목 등 실시간 빛(PointLight 6개)은 그대로 더함 — 해 · 하늘 실시간 빛만 구운 빛으로 바꿈
              vec3 pointSum = vec3( 0.0 );
              #if NUM_POINT_LIGHTS > 0
                PointLight plB; IncidentLight dlB;
                #pragma unroll_loop_start
                for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
                  plB = pointLights[ i ];
                  getPointLightInfo( plB, geometryPosition, dlB );
                  pointSum += saturate( dot( geometryNormal, dlB.direction ) ) * dlB.color;
                }
                #pragma unroll_loop_end
              #endif
              reflectedLight.directDiffuse = diffuseColor.rgb * pointSum * RECIPROCAL_PI;
              reflectedLight.indirectDiffuse = diffuseColor.rgb * bake * uBakeK * dyn;
            }
            #endif`);
        };
        m.customProgramCacheKey = () => (m0.customProgramCacheKey ? m0.customProgramCacheKey() : "") + "|baked";
        return m;
      });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
  }).catch((e) => console.warn("[lightmap] 못 붙임", e));
}
