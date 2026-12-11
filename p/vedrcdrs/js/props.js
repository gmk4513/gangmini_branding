// 필살기 소품 (6단계, 2026-12-08): 꿀벌 · '응석' 돌
//   Tripo 모델 (2026-12-08 사용자: 진짜처럼 — GPT 그림 → Tripo HD 2K, 원본 stage_src/props/<이름>_orig.glb)
//   → tools/blender/prep_props.py 로 면 줄이고 텍스처 작게 → assets/props/bee.glb (4천 삼각형 · 512) · rock.glb (8천 · 1K)
//   못 불러오면 아래 직접 만든 임시 모양
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const MODELS = { bee: null, rock: null };
export function loadProps(base = "assets/props/") {
  const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const one = (n) => L.loadAsync(base + n + ".glb").then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = false; if (o.material.map) o.material.map.anisotropy = 4; } });
    MODELS[n] = g.scene;
  }).catch((e) => console.warn("소품 못 불러옴 — 임시 모양", n, e));
  return Promise.all([one("bee"), one("rock")]);
}

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 부드러운 빛 점 (꿀벌 꼬리 빛)
export function glowDot() {
  return canvasTex(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.35, "rgba(255,255,255,0.55)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  });
}

// ── 꿀벌: 노랑 · 검정 줄무늬 몸 + 검은 머리 + 침 + 날개 두 장 (머리가 +z) ──
let beeParts = null;
function parts() {
  if (beeParts) return beeParts;
  const stripe = canvasTex(8, 64, (g, w, h) => {
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? "#18140c" : "#f5c518"; g.fillRect(0, (i * h) / 7, w, h / 7 + 1); }
  });
  beeParts = {
    body: new THREE.SphereGeometry(1, 14, 10).rotateX(Math.PI / 2),
    head: new THREE.SphereGeometry(1, 10, 8),
    sting: new THREE.ConeGeometry(0.022, 0.08, 6).rotateX(-Math.PI / 2),
    wing: new THREE.CircleGeometry(1, 10),
    bodyMat: new THREE.MeshStandardMaterial({ map: stripe, emissive: 0xffffff, emissiveMap: stripe, emissiveIntensity: 0.45, roughness: 0.5, flatShading: true }),
    darkMat: new THREE.MeshStandardMaterial({ color: 0x141210, emissive: 0x221a10, roughness: 0.4, flatShading: true }),
    wingMat: new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  };
  return beeParts;
}
// 꿀벌 하나 (머리가 +z, 가운데가 원점, 길이 약 0.26 — 게임에서 BEE_SIZE 배)
//   Tripo 꿀벌은 머리가 +x 에서 +z 쪽으로 11° → y 축으로 -79° 돌림. 원점이 발밑이라 높이 반만큼 내림
//   날개는 모델에 붙어 있어 못 펄럭이니, 몸 전체를 빠르게 떨어 붕붕 나는 느낌
export function makeBee() {
  if (MODELS.bee) {
    const g = new THREE.Group();
    const m = MODELS.bee.clone();
    m.scale.setScalar(0.26);
    m.rotation.y = -1.38;
    m.position.y = -0.42 * 0.26;
    const wob = new THREE.Group(); wob.add(m); g.add(wob);
    g.flap = (t) => { wob.rotation.set(Math.sin(t * 53) * 0.07, 0, Math.sin(t * 41) * 0.09); wob.position.y = Math.sin(t * 61) * 0.004; };
    return g;
  }
  const P = parts();
  const g = new THREE.Group();
  const body = new THREE.Mesh(P.body, P.bodyMat); body.scale.set(0.075, 0.07, 0.12); g.add(body);
  const head = new THREE.Mesh(P.head, P.darkMat); head.scale.setScalar(0.058); head.position.z = 0.125; g.add(head);
  const sting = new THREE.Mesh(P.sting, P.darkMat); sting.position.z = -0.15; g.add(sting);
  g.wings = [-1, 1].map((s) => {
    const piv = new THREE.Group(); piv.position.set(s * 0.02, 0.06, 0.02);
    const w = new THREE.Mesh(P.wing, P.wingMat); w.scale.set(0.075, 0.04, 1); w.rotation.x = -Math.PI / 2; w.position.x = s * 0.07;
    piv.add(w); g.add(piv); piv.side = s;
    return piv;
  });
  g.flap = (t) => { for (const w of g.wings) w.rotation.z = w.side * (0.25 + Math.sin(t * 70) * 0.65); };
  return g;
}

// ── '응석' 이라 적힌 거대한 돌 (폭 약 1.8m). 글자는 +z(카메라 쪽) 면에, 돌은 z 축으로 굴러서 글자가 늘 보임 ──
//   Tripo 돌: 폭 1 · 높이 0.71 · 두께 0.6, 글자 면이 +z, 원점이 바닥 → 가운데로 올리고 폭 2R 로 키움
export function makeRock(R = 0.9) {
  if (MODELS.rock) {
    const g = new THREE.Group();
    const m = MODELS.rock.clone();
    m.scale.setScalar(2 * R);
    m.position.y = -0.356 * 2 * R;
    g.add(m);
    g.dispose = () => {};                          // 모양 · 재질은 원본과 같이 씀
    return g;
  }
  let geo = new THREE.IcosahedronGeometry(R, 1);
  geo.deleteAttribute("normal"); geo.deleteAttribute("uv");
  geo = mergeVertices(geo);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const h = Math.sin(v.x * 7.1 + v.y * 3.3) * 0.5 + Math.sin(v.y * 5.7 - v.z * 4.9) * 0.5;
    v.multiplyScalar(1 + h * 0.13 + (i % 5) * 0.012);
    v.z *= 0.82;                                  // 앞뒤로 살짝 납작 (글자 면)
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo = geo.toNonIndexed(); geo.computeVertexNormals();
  const g = new THREE.Group();
  const rock = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x8b8274, emissive: 0x2a241c, roughness: 0.95, flatShading: true }));
  rock.castShadow = true;
  g.add(rock);
  const tex = canvasTex(512, 256, (c, w, h) => {
    c.font = "900 170px 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
    c.textAlign = "center"; c.textBaseline = "middle";
    c.lineJoin = "round";
    c.lineWidth = 22; c.strokeStyle = "rgba(255,236,200,0.95)"; c.strokeText("응석", w / 2, h / 2 + 8);
    c.fillStyle = "#8e1a10"; c.fillText("응석", w / 2, h / 2 + 8);
    c.lineWidth = 4; c.strokeStyle = "#3a0804"; c.strokeText("응석", w / 2, h / 2 + 8);
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.55, R * 0.78), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  label.position.z = R * 0.86;
  g.add(label);
  g.dispose = () => { geo.dispose(); rock.material.dispose(); tex.dispose(); label.geometry.dispose(); label.material.dispose(); };
  return g;
}
