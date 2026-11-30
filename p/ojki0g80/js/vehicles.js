// 3단계: 차 · 오토바이 (지금은 회색 상자 모양 — 3면도가 오면 Tripo 모델로 바꾼다)
//
// - 세워진 빈 차 · 오토바이: 문 옆에서 F 로 탄다
// - NPC 가 운전하는 차: 도로 안쪽 차선을 돈다. 앞을 막으면 멈추고, 멈춘 차 문 옆에서 F → 운전자를 끌어내고 뺏어 탄다
// - 운전: W 가속 · S 브레이크/후진 · A D 방향 · Space 급브레이크 · F 내리기(느릴 때) · R 라디오
// - 차에 치인 사람은 밀려나며 도망가고, 빠르면 쓰러진다
//
// 좌표 (world.js): 도로 z -8 ~ 6, 가운데 노란선 z -1. 한국은 오른쪽 통행 → 동쪽(+x)으로 가는 차는 남쪽 차선(z > -1)
//   안쪽 차선 = NPC 차가 달림 (동쪽 z 0.75, 서쪽 z -2.75), 바깥 차선 = 세워진 차 (z 4.6 · z -6.4)
// 차의 앞 = 자기 +z (몸 방향 h: 앞쪽 = (sin h, 0, cos h)), 운전석 = 왼쪽 = 자기 +x
import * as THREE from "three";
import { seatLegs } from "./avatar.js?v=20261130132820";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as sfx from "./sound.js?v=20261130132820";

// ── Tripo 차량 모델 (2026-11-25): 세단 · 택시 · 경찰차 · 배달 스쿠터. 받기 전에는 회색 상자 ──
// 모델 좌표: 길이(z) 0.978, 바닥 y = 0. 게임에서는 실제 길이로 키운다
const VFILES = { sedan: 4.6, taxi: 4.6, policecar: 4.75, scooter: 2.15, supercar: 4.6 };   // 스쿠터 1.9 → 2.15 (2026-11-25 사용자: 너무 작아 보임)   // 이름: 실제 길이(m)
const VMODELS = {}, VLEN = {};   // VLEN = 모델 좌표 길이 (세단 · 택시 · 경찰차 0.978, 슈퍼카 1.0)
// 빨간 슈퍼카 (2026-11-27 사용자: 다른 차처럼 탈 수 있게). 모델 앞은 다른 차와 같은 +z (처음에 car_side 그림을 거꾸로 읽고 반 바퀴 돌렸다가
// 사용자: 반대로 앉고 운전도 반대 → 돌리지 않음. car_side.py 그림은 왼쪽이 차 앞 +z)
const FLIP = {};
export async function loadVehicleModels(onProgress) {
  const gl = new GLTFLoader(), keys = Object.keys(VFILES), got = keys.map(() => [0, 0]);
  const prog = (i) => (e) => { got[i] = [e.loaded, e.total || e.loaded]; if (onProgress) onProgress(got.reduce((s, g) => s + g[0], 0), got.reduce((s, g) => s + g[1], 0)); };
  await Promise.all(keys.map((k, i) => gl.loadAsync(`assets/vehicles/${k}.glb`, prog(i)).then((g) => { if (FLIP[k]) g.scene.traverse((o) => { if (o.isMesh) o.geometry.rotateY(Math.PI); }); VMODELS[k] = g.scene; VLEN[k] = new THREE.Box3().setFromObject(g.scene).getSize(new THREE.Vector3()).z || 0.978; if (DOOR[k]) splitDoor(g.scene, DOOR[k]); }).catch((e) => console.warn("[vehicles] 못 읽음", k, e))));
}
// 운전석 문 (2026-11-26 사용자: 문이 실제로 열리고 운전자를 끌어내게). Tripo 차는 한 덩어리라서 불러올 때 문 자리 삼각형만 떼어
// 따로 된 문을 만든다 (tools/blender/car_side.py 로 옆모습을 그려 잰 자리, 모델 좌표 — 차 길이 약 0.98).
// zf = 문 앞(경첩) · zr = 문 뒤, y0 = 문 아래, yTop = 창틀 위, yA = 앞 기둥 쪽 창틀 높이 (앞으로 갈수록 비스듬히 낮아짐)
const DOOR = {
  sedan: { zf: 0.2, zr: -0.035, y0: 0.066, yTop: 0.322, yA: 0.245 },
  taxi: { zf: 0.199, zr: -0.032, y0: 0.063, yTop: 0.317, yA: 0.23 },
  policecar: { zf: 0.19, zr: -0.027, y0: 0.086, yTop: 0.345, yA: 0.27 },
  supercar: { zf: 0.17, zr: -0.115, y0: 0.05, yTop: 0.245, yA: 0.19 },   // 2도어 (side_supercar.png — 그림 왼쪽이 +z)
};
function splitDoor(root, D) {
  let mesh = null;
  root.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) return;
  const g = mesh.geometry, P = g.attributes.position;
  const idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
  const body = [], door = { 1: [], [-1]: [] }, hx = { 1: 0, [-1]: 0 };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const upper = (z) => Math.min(D.yTop, D.yA + (D.zf - z) * (D.yTop - D.yA) / 0.1);
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(P, idx[i]); b.fromBufferAttribute(P, idx[i + 1]); c.fromBufferAttribute(P, idx[i + 2]);
    const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
    n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    const side = cx > 0 ? 1 : -1;   // 1 = 왼쪽(운전석), -1 = 오른쪽(조수석)
    const isDoor = cx * side > 0.09 && n.x * side > 0.3 && cz < D.zf && cz > D.zr && cy > D.y0 && cy < upper(cz);
    (isDoor ? door[side] : body).push(idx[i], idx[i + 1], idx[i + 2]);
    if (isDoor && Math.abs(cz - D.zf) < 0.03) hx[side] = Math.max(hx[side], cx * side);
  }
  if (door[1].length < 30) { console.warn("[vehicles] 문 자리를 못 찾음"); return; }
  g.setIndex(body);
  root.userData.door = { zr: D.zr, y0: D.y0, yTop: D.yTop, hinge: {} };
  for (const side of [1, -1]) {
    if (door[side].length < 30) continue;
    const dg = new THREE.BufferGeometry();
    for (const k in g.attributes) dg.setAttribute(k, g.attributes[k]);
    dg.setIndex(door[side]);
    dg.computeBoundingSphere();
    // 경첩 = 문 앞 끝 바깥쪽 세로 축. 문 조각은 원래 좌표 그대로 두고(유리 · 색 셰이더가 모델 좌표를 씀) 경첩 자리에서 돌린다
    const x = (hx[side] || 0.2) * side;
    const pivot = new THREE.Group(); pivot.name = side > 0 ? "doorPivot" : "doorPivotR";
    pivot.position.set(x, 0, D.zf);
    const dm = new THREE.Mesh(dg, mesh.material); dm.name = "door";
    dm.position.set(-x, 0, -D.zf);
    pivot.add(dm);
    mesh.add(pivot);
    root.userData.door.hinge[side] = [x, D.zf];
  }
}
// 세단 차체 색 바꾸기: 은색 도장(그림에서 잰 색 #b0b1b5)에 가까운 곳만, 바퀴 둘레는 빼고 (휠도 은색이라)
const PAINT = { key: 0xb0b1b5, tol: 0.13, wheels: [-0.274, 0.303], wheelY: 0.075, wheelR: 0.1 };   // 바퀴 중심 z (모델 좌표), 높이, 반지름
// 차 재질: 차체 색 바꾸기(세단, paint) + 유리창 반투명 (2026-11-25: 운전석에 앉힌 사람이 보이게).
// 유리 = 차 높이 55% 위에서 아주 어두운 곳 (Tripo 그림의 짙은 유리). glassY = 모델 좌표 높이 기준
function carMaterial(mat, color, glassY, grayGlass = false) {
  const m = mat.clone();
  m.side = THREE.DoubleSide;   // 문이 열리면 차 안쪽(껍데기 뒷면)이 보여서
  const paint = color != null;
  const to = new THREE.Color(paint ? color : 0xffffff), key = new THREE.Color(PAINT.key);
  m.transparent = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.pKey = { value: new THREE.Vector3((PAINT.key >> 16 & 255) / 255, (PAINT.key >> 8 & 255) / 255, (PAINT.key & 255) / 255) };
    sh.uniforms.pKeyL = { value: 0.299 * key.r + 0.587 * key.g + 0.114 * key.b };
    sh.uniforms.pTo = { value: new THREE.Vector3(to.r, to.g, to.b) };
    sh.uniforms.pW = { value: new THREE.Vector4(PAINT.wheels[0], PAINT.wheels[1], PAINT.wheelY, PAINT.wheelR) };
    sh.uniforms.pOn = { value: paint ? 1 : 0 };
    sh.uniforms.gY = { value: glassY };
    sh.uniforms.gGray = { value: grayGlass ? 1 : 0 };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
varying vec3 vModelPos;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vModelPos = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vModelPos;
uniform vec3 pKey; uniform vec3 pTo; uniform vec4 pW; uniform float pKeyL; uniform float pOn; uniform float gY; uniform float gGray;`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float lc = dot(c, vec3(0.299, 0.587, 0.114));
          if (pOn > 0.5) {
            vec3 cs = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
            float d = length(cs - pKey);
            float w = 1.0 - smoothstep(${(PAINT.tol * 0.6).toFixed(3)}, ${PAINT.tol.toFixed(3)}, d);
            float dw = min(length(vec2(vModelPos.z - pW.x, vModelPos.y - pW.z)), length(vec2(vModelPos.z - pW.y, vModelPos.y - pW.z)));
            w *= smoothstep(pW.w, pW.w * 1.15, dw);                       // 바퀴 둘레는 그대로
            diffuseColor.rgb = mix(c, pTo * clamp(lc / pKeyL, 0.3, 1.6), w);
          }
          // 유리: 높이 gY 위의 아주 어두운 곳 → 반투명 (안에 앉은 사람이 비침)
          float glass = step(gY, vModelPos.y) * (1.0 - smoothstep(0.03, 0.07, lc));
          // 슈퍼카 유리는 은회색 → 색이 거의 없는(채도 낮은) 곳을 유리로
          if (gGray > 0.5) { float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); glass = step(gY, vModelPos.y) * (1.0 - smoothstep(0.06, 0.14, sat)); }
          diffuseColor.a *= mix(1.0, 0.16, glass);   // 0.38 → 0.16 (2026-11-27 사용자: 차 안 사람이 어두워 잘 안 보임)
        }`);
  };
  m.customProgramCacheKey = () => "car-mat";
  return m;
}

// 차선 · 길 끝은 world.road (js/road.js): 길을 따라 간 거리 s, 노란선에서 옆으로 d. 길 끝(sMin · sMax)을 넘은 NPC 차는 반대쪽 끝에서 다시 나온다
// 새 맵은 해변 서쪽 끝에서 광안대교 진입로 → 다리 위(높이 24m)까지 이어진 한 길
// len · wid · ht = 몸(상자) 크기 — 사람은 이 상자 안으로 못 들어온다 (2026-11-25: 원 두 개로 막았더니 모서리로 통과했다)
const CAR = { len: 4.6, wid: 1.85, ht: 1.45, maxV: 22, accel: 9, rev: 6, steer: 0.55, wheelbase: 2.6, r: 1.0, enterR: 2.6, cam: 6.5, camH: 2.2 };
// 슈퍼카: 낮고 넓고 빠름 (최고 시속 약 108km, 계속 밟으면 1.6배)
const SUPER_CAR = { len: 4.6, wid: 2.05, ht: 1.2, maxV: 30, accel: 13, rev: 6, steer: 0.5, wheelbase: 2.7, r: 1.0, enterR: 2.6, cam: 6.3, camH: 2.0 };
const POLICE_CAR = { len: 4.75, wid: 1.95, ht: 1.8, maxV: 22, accel: 9, rev: 6, steer: 0.55, wheelbase: 2.8, r: 1.05, enterR: 2.7, cam: 6.8, camH: 2.4 };
// 오토바이 핸들 (2026-11-25 사용자): 처음 0.75 는 너무 예민 → 0.34 는 너무 둔함 → 중간 0.45, 핸들 돌아가는 빠르기 6. 시속 54km 에서 A 1초 약 135도
const BIKE = { len: 2.15, wid: 0.82, ht: 1.45, maxV: 20, accel: 10, rev: 3, steer: 0.45, steerRate: 6, wheelbase: 1.55, r: 0.62, enterR: 1.9, cam: 4.9, camH: 2.0 };
// 무게 (부딪힐 때 주고받는 힘). 오토바이는 가벼워서 잘 날아간다
const MASS = { car: 1.0, police: 1.25, bike: 0.25 };
const COLORS = [0xd8d8dc, 0x2a2d33, 0x8c1c1c, 0x1f3a6b, 0xb9b2a6, 0x42464d, 0xe6e2d6];

const _v = new THREE.Vector3(), _ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function carMesh(color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.1, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(1.8, 0.6, 4.4), paint, 0, 0.62, 0);            // 차체
  add(new THREE.BoxGeometry(1.6, 0.5, 2.2), glass, 0, 1.17, -0.2);         // 유리 (지붕 아래)
  add(new THREE.BoxGeometry(1.62, 0.08, 2.0), paint, 0, 1.45, -0.25);      // 지붕
  for (const [x, z] of [[0.85, 1.4], [-0.85, 1.4], [0.85, -1.4], [-0.85, -1.4]]) {
    const w = add(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16), dark, x, 0.34, z);
    w.rotation.z = Math.PI / 2;
  }
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff3d6 }), tail = new THREE.MeshBasicMaterial({ color: 0xb01818 });
  for (const x of [0.6, -0.6]) { add(new THREE.BoxGeometry(0.4, 0.14, 0.05), lamp, x, 0.72, 2.2); add(new THREE.BoxGeometry(0.4, 0.14, 0.05), tail, x, 0.72, -2.2); }
  return g;
}
// 경찰차: 흰 차체 + 파란 띠 + 지붕 경광등(빨강 · 파랑이 번갈아 깜빡임 — lights 를 police.js 가 켜고 끈다)
function policeMesh() {
  const g = carMesh(0xf2f2f2);
  const blue = new THREE.MeshStandardMaterial({ color: 0x1d4fbf, roughness: 0.5 });
  for (const x of [0.91, -0.91]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 4.2), blue); s.position.set(x, 0.62, 0); g.add(s); }
  const red = new THREE.MeshBasicMaterial({ color: 0xff2020 }), blu = new THREE.MeshBasicMaterial({ color: 0x2050ff });
  const bar = new THREE.Group(); bar.position.set(0, 1.55, -0.2);
  const r = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.25), red); r.position.x = 0.32;
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.25), blu); b.position.x = -0.32;
  bar.add(r, b); g.add(bar);
  g.userData.lights = [r, b];
  return g;
}
function bikeMesh(color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  for (const z of [0.7, -0.7]) { const w = add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 16), dark, 0, 0.3, z); w.rotation.z = Math.PI / 2; }
  add(new THREE.BoxGeometry(0.35, 0.3, 1.3), paint, 0, 0.5, -0.05);        // 몸통
  add(new THREE.BoxGeometry(0.32, 0.12, 0.6), dark, 0, 0.72, -0.25);       // 안장
  add(new THREE.BoxGeometry(0.3, 0.55, 0.15), paint, 0, 0.75, 0.6);        // 앞 가림판
  add(new THREE.BoxGeometry(0.7, 0.05, 0.05), dark, 0, 1.05, 0.55);        // 핸들
  add(new THREE.BoxGeometry(0.4, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: 0x8a1c1c, roughness: 0.6 }), 0, 0.85, -0.75);   // 배달통
  return g;
}

class Vehicle {
  constructor(scene, kind, x, z, h, color, look) {
    this.kind = kind;
    this.look = look || (kind === "bike" ? { model: "scooter" } : kind === "police" ? { model: "policecar" } : { model: "sedan" });
    this.S = kind === "bike" ? BIKE : kind === "police" ? POLICE_CAR : this.look.model === "supercar" ? SUPER_CAR : CAR;
    // 운전석 자리 (차 기준 m): 옆 x · 앞뒤 z · 엉덩이 높이 y · 핸들 높이 hy · 핸들 앞뒤 hz (player.js placeSeat)
    this.seat = this.look.model === "supercar" ? { x: 0.42, z: -0.3, y: 0.36, hy: 0.7, hz: 0.12, hold: 4.0 }   // hold: 앉기 동작 4초 장면(앞으로 숙임)에 멈춤 — 허리를 펴면 머리가 지붕 위로 나옴 (2026-11-27 사용자)
      : kind === "police" ? { x: 0.38, z: -0.15, y: 0.72, hy: 1.08, hz: 0.3 } : { x: 0.38, z: -0.15, y: 0.62, hy: 0.98, hz: 0.3 };
    this.crashAt = 0;
    this.obj = kind === "bike" ? bikeMesh(color) : kind === "police" ? policeMesh() : carMesh(color);
    scene.add(this.obj);
    this.pos = new THREE.Vector3(x, 0, z);
    this.h = h; this.v = 0; this.steer = 0; this.lean = 0;
    // 부딪혀 밀려나는 움직임 (2026-11-25 사용자: 세워진 차 · 오토바이를 박아도 땅에 고정돼 있었다)
    this.slide = new THREE.Vector3();   // 옆으로 미끄러지는 빠르기 (m/s, 월드)
    this.spin = 0;                      // 도는 빠르기 (라디안/초)
    this.vy = 0; this.air = false;      // 공중으로 튐 (오토바이)
    this.fallen = 0;                    // 오토바이가 넘어진 정도 (0 = 서 있음, 1 = 누움)
    this.fallSide = 1;
    this.mass = MASS[kind] || 1;
    // 서스펜션 (2026-11-25 사용자: 턱 · 계단을 오르내릴 때 기울고 덜컹거리게): 차체 높이 · 앞뒤 기울기 · 옆 기울기를 스프링으로
    this.sus = { y: null, vy: 0, p: 0, vp: 0, r: 0, vr: 0, lastV: 0, lastH: h };
    this.driver = null;      // "npc" | "player" | "police" | "jack"(문 열고 타는 중) | null
    this.doorA = 0; this.doorTo = 0; this.doorSpd = 5; this.doorCloseIn = 0;   // 운전석 문 열린 각도 (라디안)
    this.ai = null;          // NPC 운전: { lane, dir }
    this.place();
  }
  // Tripo 모델로 바꿔 끼우기 (받았으면). 경찰차 경광등(깜빡이는 상자)은 지붕 위로 옮겨 남긴다
  useModel() {
    const src = VMODELS[this.look.model];
    if (!src || this.hasModel) return;
    const m = src.clone(true);
    m.scale.setScalar(VFILES[this.look.model] / (VLEN[this.look.model] || 0.978));
    m.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      if (this.kind !== "bike") o.material = carMaterial(o.material, this.look.paint, (this.look.model === "policecar" ? 0.415 : this.look.model === "supercar" ? 0.266 : 0.35) * 0.55, this.look.model === "supercar");
    });
    // 운전석 문 (splitDoor). 게임 크기(m)로 경첩 · 손잡이 자리
    this.doorPivot = m.getObjectByName("doorPivot") || null;
    const D = src.userData.door;
    this.doors = {};
    if (this.doorPivot && D) {
      const k = VFILES[this.look.model] / (VLEN[this.look.model] || 0.978);
      for (const side of [1, -1]) {
        const pv = m.getObjectByName(side > 0 ? "doorPivot" : "doorPivotR"), H = D.hinge[side];
        if (!pv || !H) continue;
        // hinge = 경첩(m, 차 기준), handleM = 손잡이 자리 (문 조각 기준 = 모델 좌표 — 문이 열리면 같이 돈다)
        this.doors[side] = { pivot: pv, a: 0, to: 0, spd: 5, closeIn: 0,
          info: { hinge: [H[0] * k, H[1] * k], len: (H[1] - D.zr) * k, handleM: [H[0], (D.y0 + D.yTop) / 2, D.zr + 0.04] } };
      }
      this.doorInfo = this.doors[1] && this.doors[1].info;
    }
    const lights = this.obj.userData.lights;
    this.obj.clear();
    this.obj.add(m);
    if (this.seatBody) this.obj.add(this.seatBody.obj);
    if (lights) {
      const bar = lights[0].parent;
      const top = new THREE.Box3().setFromObject(m).max.y;
      bar.position.set(0, top - 0.02, -0.15);
      bar.scale.set(1.15, 0.6, 0.9);
      this.obj.add(bar);
    }
    this.hasModel = true;
  }
  forward() { return new THREE.Vector3(Math.sin(this.h), 0, Math.cos(this.h)); }
  ridden() { return this.driver === "player"; }
  // 지금 움직이는 빠르기 (앞뒤 + 미끄러짐, 월드)
  velocity() { const f = this.forward(); return new THREE.Vector3(f.x * this.v + this.slide.x, 0, f.z * this.v + this.slide.z); }
  // 부딪힌 힘 (jx, jz) 을 at(월드 점)에 받음: 앞뒤 성분은 속도로, 옆 성분은 미끄러짐으로, 중심에서 벗어난 만큼 돈다
  impulse(jx, jz, at) {
    const f = this.forward(), m = this.mass;
    const along = (jx * f.x + jz * f.z) / m;
    this.v += along;
    this.slide.x += jx / m - f.x * along; this.slide.z += jz / m - f.z * along;
    if (at) {
      const rx = at.x - this.pos.x, rz = at.z - this.pos.z;
      const I = m * (this.S.len * this.S.len) / 12;
      this.spin += Math.max(-3, Math.min(3, (rz * jx - rx * jz) / I * 0.6));
    }
  }
  // 문 열기 · 닫기 (to = 라디안, spd = 라디안/초). 열 때 딸깍, 닫힐 때 쾅 (update 에서)
  setDoor(to, spd = 5, side = 1) {
    const d = this.doors && this.doors[side];
    if (!d) return;
    if (to > d.a + 0.05 && d.a < 0.05) sfx.carDoor("open");
    d.to = to; d.spd = spd; d.closeIn = 0;
  }
  // 차 기준 자리(m) → 월드 (서스펜션 기울기까지)
  local(x, y, z) { this.obj.updateMatrixWorld(true); return this.obj.localToWorld(new THREE.Vector3(x, y, z)); }
  // 운전석 문 바깥 자리 (왼쪽), 막혔으면 오른쪽
  door(side = 1) {
    const f = this.forward(), left = new THREE.Vector3(f.z, 0, -f.x);   // 자기 +x = 왼쪽
    return this.pos.clone().addScaledVector(left, side * (this.S.wid / 2 + 0.6)).addScaledVector(f, this.kind === "bike" ? 0 : 0.3);
  }
  // 앞 · 뒤 두 원으로 본 몸 (충돌용)
  circles() {
    const f = this.forward(), d = this.kind === "bike" ? 0.5 : 1.25;
    return [this.pos.clone().addScaledVector(f, d), this.pos.clone().addScaledVector(f, -d)];
  }
  place() {
    this.obj.position.copy(this.pos);
    if (this.sus.y != null) this.obj.position.y = this.sus.y;
    this.obj.rotation.set(0, this.h, 0);
    this.obj.rotateX(-this.sus.p);   // + = 앞이 들림
    if (this.kind !== "bike") this.obj.rotateZ(this.sus.r);   // + = 왼쪽이 들림 (오토바이는 기울기를 따로)
    if (this.kind === "bike") this.obj.rotateZ(-this.lean - this.fallSide * this.fallen * 1.45);   // 도는 쪽으로 기울고, 넘어지면 옆으로 눕는다
  }
}

// 인트로 영상용 (js/intro.js, 2026-11-27): 길 위 차 목록(list)에 넣지 않는 보여주기 전용 오토바이 · 경찰차 — 충돌 · AI 없음.
// makeBody 를 주면 운전석에 경찰을 앉힌다 (attachDrivers 와 같은 방법)
export function makeShowVehicle(scene, kind, makeBody = null) {
  const v = new Vehicle(scene, kind, 0, 0, 0, kind === "bike" ? 0xd0d0d0 : 0xffffff);
  v.useModel();
  const b = makeBody && kind !== "bike" ? makeBody("police", {}) : null;
  if (b) {
    for (let i = 0; i < 20; i++) b.drive(1 / 30, { mv: "idle", v: 0, emote: { name: "sit", t: 0.5 } }, null);
    b.model.updateMatrixWorld(true);
    const st = v.seat, hips = b.B.Hips.getWorldPosition(new THREE.Vector3()).y - b.obj.position.y;
    b.obj.position.set(st.x, st.y - hips, st.z);
    b.model.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    v.obj.add(b.obj);
    v.obj.updateMatrixWorld(true);
    seatLegs(b.B, v.obj, st.x, st.z, st.y - 0.62);
  }
  return v;
}

export function makeVehicles(scene, world, octree) {
  const list = [];
  const road = world.road;
  const stepBand = world.steps || null;
  const turnInfo = world.turn || null;   // 동쪽 끝 회전 교차로 { o: [x, z], r } (map.json)   // 모래로 내려가는 나무 계단 띠 { c, r0, r1 } (map.json)
  // 길 위 자리: s(길 따라), side(+1 바다 쪽 · -1 시내 쪽), 옆 거리 d → 위치 · 방향 (그쪽 차선의 가는 방향을 봄)
  const onRoad = (s, d, dir) => { const p = road.toWorld(s, d); return [p.x, p.z, road.heading(s) + (dir < 0 ? Math.PI : 0), p.y]; };
  // 세워진 빈 차 (바깥 차선) · 오토바이 1대. 세단은 차체 색을 바꿔 여러 대로 (paint 없으면 원래 은색)
  const PARKED = [[-18, 1, 2, { model: "sedan", paint: 0xe8e8e6 }], [8, 1, 0, { model: "sedan" }],
    [-40, -1, 4, { model: "sedan", paint: 0x1b1d22 }], [26, -1, 1, { model: "sedan", paint: 0x23345c }],
    [17, 1, 2, { model: "supercar" }]];   // 빨간 슈퍼카: 시작 자리 앞 길가 (2026-11-27 사용자, 횡단보도는 피해서)
  for (const [s, side, c, look] of PARKED) { const [x, z, h] = onRoad(s, side * road.park, side); list.push(new Vehicle(scene, "car", x, z, h, COLORS[c], look)); }
  { const [x, z, h] = onRoad(-9, road.park + 0.3, 1); list.push(new Vehicle(scene, "bike", x, z, h, 0xe8e4d8)); }
  // NPC 가 운전하는 차 4대 (안쪽 차선을 돈다)
  // NPC 가 운전하는 차 (2026-11-25 사용자: 도로 · 광안대교에 차가 너무 없다 → 7 → 16대). 길을 따라 약 120m 마다 번갈아 방향
  const LOOKS = [{ model: "taxi" }, { model: "sedan", paint: 0x8c1c1c }, { model: "sedan" }, { model: "sedan", paint: 0x1b1d22 }, { model: "taxi" },
    { model: "sedan", paint: 0x5a6068 }, { model: "sedan", paint: 0xe8e8e6 }, { model: "sedan", paint: 0x23345c }];
  const DRIVING = [];
  const nCars = road.sMin < -600 ? 16 : 6, span = road.sMax - road.sMin - 40;
  for (let i = 0; i < nCars; i++) DRIVING.push([road.sMin + 20 + span * (i + 0.37) / nCars, i % 2 ? -1 : 1, 0, LOOKS[i % LOOKS.length]]);
  for (const [s, dir, c, look] of DRIVING) {
    const [x, z, h, y] = onRoad(s, dir * road.drive, dir);
    const v = new Vehicle(scene, "car", x, z, h, COLORS[c], look);
    v.pos.y = y || 0;
    v.driver = "npc"; v.ai = { d: dir * road.drive, dir, cruise: 9 + Math.random() * 3 };
    v.hasDriverSeat = true;   // 운전석에 사람이 앉아 있음 (attachDrivers)
    list.push(v);
  }

  // 바닥 높이 (차가 인도 턱에 올라가면 0.12)
  // 지금 높이에서 3m 위부터 아래로 쏴서 (다리 위에서는 다리 상판, 진입로 오르막도 따라감). 아래에 아무것도 없으면 지금 높이
  function groundY(p) {
    _ray.origin.set(p.x, p.y + 3, p.z);
    const hit = octree.rayIntersect(_ray);
    return hit && hit.distance < 8 ? p.y + 3 - hit.distance : p.y;
  }

  // 벽 · 건물에 부딪힘: 앞뒤 두 공으로 확인해서 밀어내고 속도를 죽인다
  function collideWorld(v) {
    const sphere = new THREE.Sphere(new THREE.Vector3(), v.S.r);
    // (2026-11-26 사용자: 벽에 부딪히면 여전히 낀 느낌) 예전엔 벽 쪽으로 가기만 하면 앞뒤 속도를 0.3배로 줄여서,
    // 벽을 비스듬히 긁어도 거의 섰다. 이제는 벽을 향한 성분만 없애고(세게 박으면 조금 튕김) 벽을 따라가는 성분은 거의 그대로 두고,
    // 비스듬히 닿았으면 차 머리를 벽 방향으로 조금씩 돌려서 미끄러지듯 빠져나가게
    const f = v.forward();
    let nx = 0, nz = 0, hit = false;
    for (const c of v.circles()) {
      sphere.center.set(c.x, v.pos.y + v.S.r + 0.25, c.z);
      const r = octree.sphereIntersect(sphere);
      if (!r || r.normal.y > 0.5) continue;
      const n = _v.set(r.normal.x, 0, r.normal.z).normalize();
      v.pos.addScaledVector(n, r.depth + 0.01);
      nx += n.x; nz += n.z; hit = true;
    }
    if (!hit) return false;
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    let Vx = f.x * v.v + v.slide.x, Vz = f.z * v.v + v.slide.z;
    const vn = Vx * nx + Vz * nz;
    if (vn >= -0.05) return false;   // 벽에서 멀어지는 중 (후진 등) → 그대로
    const impact = -vn;
    if (impact > 3) crash(v, impact);
    const bounce = impact > 4 ? 0.25 : 0;
    Vx -= nx * vn * (1 + bounce); Vz -= nz * vn * (1 + bounce);
    // 긁히는 마찰 (조금만)
    Vx *= 0.985; Vz *= 0.985;
    v.v = Vx * f.x + Vz * f.z;
    v.slide.set(Vx - f.x * v.v, 0, Vz - f.z * v.v);
    v.spin *= 0.6;
    // 비스듬히(60도 안쪽) 닿았으면 차 머리를 벽을 따라가는 쪽으로
    const along = Math.abs(f.x * -nz + f.z * nx);   // 앞 방향과 벽 접선의 정렬 정도
    if (Math.abs(v.v) > 1.5 && along > 0.5) {
      const tx = -nz, tz = nx, sgn = (f.x * tx + f.z * tz) * Math.sign(v.v) >= 0 ? 1 : -1;
      const want = Math.atan2(tx * sgn * Math.sign(v.v), tz * sgn * Math.sign(v.v));
      v.h += Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)) * 0.12;
    }
    return true;
  }

  // 두 차의 사각형(위에서 본)이 겹치면 { 밀 방향 n(A→B), 깊이, 맞닿은 점 }. 분리축(SAT): 두 차의 앞 · 옆 축 넷 중 가장 덜 겹친 축
  function boxContact(A, B) {
    const fa = A.forward(), fb = B.forward();
    const axes = [[fa.x, fa.z], [fa.z, -fa.x], [fb.x, fb.z], [fb.z, -fb.x]];
    const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z;
    const rad = (V, f, ax, az) => V.S.len / 2 * Math.abs(f.x * ax + f.z * az) + V.S.wid / 2 * Math.abs(f.z * ax - f.x * az);
    let best = 1e9, n = null;
    for (const [ax, az] of axes) {
      const dist = dx * ax + dz * az, over = rad(A, fa, ax, az) + rad(B, fb, ax, az) - Math.abs(dist);
      if (over <= 0) return null;
      if (over < best) { best = over; n = dist >= 0 ? [ax, az] : [-ax, -az]; }
    }
    // 맞닿은 점: B 의 네 모서리 중 A 쪽으로 가장 깊이 들어간 점과 A 의 모서리 중 B 쪽으로 깊은 점의 가운데쯤
    const corner = (V, f, sx, sz) => ({ x: V.pos.x + f.x * V.S.len / 2 * sx + f.z * V.S.wid / 2 * sz, z: V.pos.z + f.z * V.S.len / 2 * sx - f.x * V.S.wid / 2 * sz });
    let pb = null, pbv = 1e9, pa = null, pav = -1e9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const q = corner(B, fb, sx, sz), w = q.x * n[0] + q.z * n[1]; if (w < pbv) { pbv = w; pb = q; }
      const r = corner(A, fa, sx, sz), u = r.x * n[0] + r.z * n[1]; if (u > pav) { pav = u; pa = r; }
    }
    return { nx: n[0], nz: n[1], depth: best, px: (pa.x + pb.x) / 2, pz: (pa.z + pb.z) / 2 };
  }

  // 바퀴 자리 바닥 높이 (지금 높이 1.5m 위에서 아래로)
  function groundAt(x, z, y) {
    _ray.origin.set(x, y + 1.5, z);
    const hit = octree.rayIntersect(_ray);
    return hit && hit.distance < 4 ? y + 1.5 - hit.distance : y;
  }
  // 서스펜션: 네 바퀴 자리 바닥 높이로 차체 높이 · 기울기 목표를 정하고 스프링 · 댐퍼로 따라간다 (덜컹 · 출렁).
  // 가속 · 브레이크에 앞뒤로, 도는 쪽 반대로 옆으로 조금 쏠림 (관성)
  function suspension(v, dt) {
    const S = v.S, sus = v.sus, f = v.forward(), lx = f.z, lz = -f.x;   // 왼쪽 = 자기 +x
    const L = S.len * 0.36, W = S.wid * 0.42;
    const h = (a, b) => groundAt(v.pos.x + f.x * a + lx * b, v.pos.z + f.z * a + lz * b, v.pos.y);
    const fl = h(L, W), fr = h(L, -W), bl = h(-L, W), br = h(-L, -W);
    const yT = (fl + fr + bl + br) / 4;
    const acc = (v.v - sus.lastV) / Math.max(dt, 1e-3), yawRate = angDiff(v.h, sus.lastH) / Math.max(dt, 1e-3);
    sus.lastV = v.v; sus.lastH = v.h;
    const pT = Math.atan2((fl + fr - bl - br) / 2, 2 * L) + Math.max(-0.06, Math.min(0.05, acc * 0.004));   // 가속하면 앞이 들리고 브레이크면 숙임
    const rT = Math.atan2((fl + bl - fr - br) / 2, 2 * W) + Math.max(-0.06, Math.min(0.06, yawRate * v.v * 0.004));
    if (sus.y == null) sus.y = yT;
    // 덜컹: 바퀴 밑 높이가 갑자기 바뀌면(턱) 차체를 튕긴다. 앞바퀴 · 뒷바퀴 따로
    const w = [fl, fr, bl, br];
    if (sus.w && Math.abs(v.v) > 1) for (let k = 0; k < 4; k++) {
      const jump = w[k] - sus.w[k];
      if (Math.abs(jump) > 0.04) { sus.vy += jump * 7; sus.vp += (k < 2 ? 1 : -1) * jump * 10; sus.vr += (k % 2 ? -1 : 1) * jump * 8; }
    }
    sus.w = w;
    // 나무 계단(모래로 내려가는 4칸) 위를 지나면 칸마다 쿵쿵 (계단은 보기만 하고 바닥은 비탈이라 따로 흔든다)
    if (stepBand && Math.abs(v.v) > 1) {
      const r = Math.hypot(v.pos.x - stepBand.c[0], v.pos.z - stepBand.c[1]);
      if (r > stepBand.r0 && r < stepBand.r1) {
        sus.stepPh = (sus.stepPh || 0) + Math.abs(v.v) * dt / 0.6;
        if (Math.floor(sus.stepPh) !== Math.floor(sus.stepPh - Math.abs(v.v) * dt / 0.6)) { sus.vy -= 1.4; sus.vp += (Math.random() - 0.5) * 1.6; sus.vr += (Math.random() - 0.5) * 1.2; if (Math.abs(v.v) > 3) crash(v, 1.5); }
      }
    }
    const kY = 160, cY = 16, kA = 120, cA = 14;
    sus.vy += ((yT - sus.y) * kY - sus.vy * cY) * dt; sus.y += sus.vy * dt;
    sus.vp += ((pT - sus.p) * kA - sus.vp * cA) * dt; sus.p += sus.vp * dt;
    sus.vr += ((rT - sus.r) * kA - sus.vr * cA) * dt; sus.r += sus.vr * dt;
    if (Math.abs(sus.y - yT) > 1.5) { sus.y = yT; sus.vy = 0; }   // 순간이동(길 끝 · 리스폰)
  }

  // 부딪히는 소리: 세게 부딪힐수록 크게, 정상수에게서 멀면 작게. 같은 차는 0.35초에 한 번만
  function crash(v, speed) {
    const now = performance.now();
    if (now - v.crashAt < 350) return;
    v.crashAt = now;
    if (speed > 4) v.boost = 0;   // 세게 부딪히면 가속 끝
    const d = api.listener ? v.pos.distanceTo(api.listener()) : 0;
    const k = Math.min(1, speed / 16) * Math.max(0, 1 - d / 60);
    if (k > 0.03) sfx.crash(k);
  }
  // 차 상자(앞뒤 len · 옆 wid)와 사람(반지름 r)이 겹치면 밀어낼 방향 · 깊이
  function boxPush(v, p, r) {
    if (p.y > v.pos.y + v.S.ht || p.y < v.pos.y - 1.5) return null;
    const f = v.forward(), dx = p.x - v.pos.x, dz = p.z - v.pos.z;
    const a = dx * f.x + dz * f.z, b = dx * f.z - dz * f.x;          // a = 앞뒤, b = 옆 (왼쪽 +)
    const pa = v.S.len / 2 + r - Math.abs(a), pb = v.S.wid / 2 + r - Math.abs(b);
    if (pa <= 0 || pb <= 0) return null;
    if (pa < pb) return { nx: f.x * Math.sign(a || 1), nz: f.z * Math.sign(a || 1), depth: pa };
    return { nx: f.z * Math.sign(b || 1), nz: -f.x * Math.sign(b || 1), depth: pb };
  }

  function drive(v, dt, keys) {
    const S = v.S;
    const thr = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const st = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    if (keys.Space) v.v -= Math.sign(v.v) * Math.min(Math.abs(v.v), 18 * dt);           // 급브레이크
    // 어디에도 안 부딪히고 계속 밟으면 점점 빨라진다 (2026-11-25 사용자): 최고 속도 근처에서 6초 밟으면 boost 1 → 최고 속도 1.6배
    // (승용차 시속 79 → 127km). 부딪히거나 브레이크 · 발 떼면 줄어든다
    const top = S.maxV * (1 + 0.6 * (v.boost || 0));
    if (thr > 0 && v.v > S.maxV * 0.85) v.boost = Math.min(1, (v.boost || 0) + dt / 6);
    else if (thr <= 0) v.boost = Math.max(0, (v.boost || 0) - dt / 1.5);
    if (keys.Space) v.boost = 0;
    else if (thr > 0) v.v += (v.v < 0 ? 14 : S.accel * (1 - v.v / top)) * dt;     // 후진 중이면 먼저 세게 멈춤
    else if (thr < 0) v.v -= (v.v > 0 ? 14 : S.accel * 0.6) * dt;
    else v.v *= Math.exp(-0.7 * dt);
    v.v = Math.max(-S.rev, Math.min(top, v.v));
    // 빠를수록 핸들을 덜 꺾는다
    const want = st * S.steer / (1 + Math.abs(v.v) / 14);
    v.steer += (want - v.steer) * (1 - Math.exp(-(S.steerRate || 8) * dt));
    v.h += (v.v / S.wheelbase) * Math.tan(v.steer) * dt;
    if (v.kind === "bike") v.lean += (Math.max(-0.5, Math.min(0.5, v.steer * Math.abs(v.v) / 8)) - v.lean) * (1 - Math.exp(-6 * dt));
  }

  // NPC 운전: 차선을 따라 달리다 앞에 사람 · 차가 있으면 멈춘다
  // 경찰 운전: 멀면 도로를 따라 정상수 쪽으로, 가까우면 정상수에게 곧장. 걷는 정상수 STOP_R 안이면 선다
  function policeDrive(v, dt, player) {
    const p = player.feet(), dx = p.x - v.pos.x, dz = p.z - v.pos.z, d = Math.hypot(dx, dz);
    // 멀면 길을 따라 20m 앞 (정상수 쪽으로 가는 차선) 을 보고, 가까우면 정상수에게 곧장
    const Lv = road.toLocal(v.pos.x, v.pos.z, v.pos.y), ds = road.toLocal(p.x, p.z, p.y).s - Lv.s;
    let tx = p.x, tz = p.z;
    if (Math.abs(ds) > 8) { const dir = Math.sign(ds), t = road.toWorld(Lv.s + dir * Math.min(20, Math.abs(ds)), dir * road.drive); tx = t.x; tz = t.z; }   // 정상수 근처까지는 길을 따라 (건물로 돌진하지 않게)
    const wantH = Math.atan2(tx - v.pos.x, tz - v.pos.z);
    const turn = angDiff(wantH, v.h);
    // 정상수가 길에서 떨어진 곳(뒷골목 · 모래사장 등)에 있으면 길에서 가장 가까운 곳까지 와서 선다 (거기서 경찰이 내려 걸어감)
    const near = !player.vehicle && (d < v.stopR || Math.abs(ds) < 8);
    let target = near ? 0 : Math.min(17, 4 + d * 0.6) * (Math.abs(turn) > 1.6 ? 0.4 : 1);
    if (player.vehicle && d < 18) target = Math.min(target, Math.abs(player.vehicle.v) + 2);   // 내 차를 세게 들이받지 않게
    v.v += Math.max(-14 * dt, Math.min(7 * dt, target - v.v));
    if (Math.abs(v.v) > 0.5) v.h += Math.max(-1.6 * dt, Math.min(1.6 * dt, turn * 2 * dt));
    v.arrived = near && Math.abs(v.v) < 0.6;
  }

  function aiDrive(v, dt, player) {
    const a = v.ai, f = v.forward();
    let stop = false;
    const pf = player.feet();
    if (!player.vehicle) {
      const dx = pf.x - v.pos.x, dz = pf.z - v.pos.z, ahead = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x);
      if (ahead > 0 && ahead < 8 && side < 1.6) stop = true;
    }
    for (const o of list) {
      if (o === v) continue;
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, ahead = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x);
      if (ahead > 0 && ahead < 7.5 && side < 1.8) stop = true;
    }
    // 동쪽 끝 회전 교차로: 가운데 섬을 왼쪽에 두고 반지름 TURN.r 로 돌아 180도 돌면 반대 차선으로 (2026-11-25 사용자)
    if (a.orbit) {
      const T = turnInfo, dx = v.pos.x - T.o[0], dz = v.pos.z - T.o[1], phi = Math.atan2(dx, dz);
      const tp = phi + 0.6, tx = T.o[0] + T.r * Math.sin(tp), tz = T.o[1] + T.r * Math.cos(tp);
      const wantH = Math.atan2(tx - v.pos.x, tz - v.pos.z), dh = angDiff(wantH, v.h) * (1 - Math.exp(-3 * dt));
      v.h += dh; a.turned += Math.max(0, dh);
      v.v += Math.max(-12 * dt, Math.min(4 * dt, (stop ? 0 : 7) - v.v));
      if (a.turned > Math.PI * 0.95) { a.orbit = false; a.dir = -1; a.d = -road.drive; }
      return;
    }
    const target = stop ? 0 : a.cruise;
    v.v += Math.max(-12 * dt, Math.min(5 * dt, target - v.v));
    // 길 방향을 따라가며 차선(d)으로 돌아가기 (오른쪽으로 틀면 h 가 줄어든다)
    const L = road.toLocal(v.pos.x, v.pos.z, v.pos.y);
    const base = road.heading(L.s) + (a.dir < 0 ? Math.PI : 0);
    const wantH = base - a.dir * Math.max(-0.4, Math.min(0.4, (a.d - L.d) * 0.3));
    v.h += angDiff(wantH, v.h) * (1 - Math.exp(-2.5 * dt));
    if (a.dir > 0 && L.s > road.sMax) {
      if (turnInfo) { a.orbit = true; a.turned = 0; }            // 동쪽 끝: 회전 교차로로
      else { const q = road.toWorld(road.sMin, a.d); v.pos.set(q.x, q.y, q.z); v.h = road.heading(road.sMin); }
    } else if (a.dir < 0 && L.s < road.sMin) {
      // 다리 끝(바리케이드 앞): 돌 자리가 없어서, 정상수가 80m 밖이면 반대 차선으로 슬쩍 옮겨 되돌아감. 가까우면 멈춰 기다림
      if (v.pos.distanceTo(player.feet()) > 80) {
        const q = road.toWorld(road.sMin + 3, road.drive);
        v.pos.set(q.x, q.y, q.z); v.h = road.heading(road.sMin + 3); a.dir = 1; a.d = road.drive; v.slide.set(0, 0, 0);
      } else v.v = 0;
    }
  }

  const api = {
    list,
    road,
    others: () => [],   // 차에 치일 수 있는 다른 사람들 (경찰 — main.js 가 채운다)
    // 경찰차 하나 (police.js 가 부른다)
    addPolice(x, z, h) {
      const v = new Vehicle(scene, "police", x, z, h, 0xffffff);
      v.driver = "police"; v.stopR = 12; v.arrived = false;
      v.useModel();
      list.push(v);
      return v;
    },
    attachModels() { for (const v of list) v.useModel(); },
    // NPC 차 운전석에 사람 앉히기 (2026-11-25 사용자: 달리는 차 안에 사람이 타고 있어야 함). makeBody = people.js
    // 앉기 동작으로 한 번 자세를 잡고 차에 붙여 둔다 (매 프레임 동작 계산 안 함). 운전석 = 왼쪽 앞 (자기 +x)
    attachDrivers(makeBody) {
      const kinds = ["ajeossi", "youth", "youth", "ajeossi", "student"], tints = [null, 0x6b6845, 0x8a2626, 0x5c5c60, null, 0x2c4a70];
      let k = 0;
      for (const v of list) {
        if (!v.hasDriverSeat || v.seatBody || v.driver !== "npc") continue;
        const kind = kinds[k % kinds.length], tint = kind !== "student" ? tints[k % tints.length] : null, b = makeBody(kind, { tint });
        v.seatLook = { kind, tint };
        k++;
        if (!b) continue;
        for (let i = 0; i < 20; i++) b.drive(1 / 30, { mv: "idle", v: 0, emote: { name: "sit", t: 0.5 } }, null);
        b.model.updateMatrixWorld(true);
        const hips = b.B.Hips.getWorldPosition(new THREE.Vector3()).y - b.obj.position.y;
        // 운전석: 옆 0.38m · 앞뒤 -0.15m, 엉덩이 높이 0.62m (승용차 모델 기준)
        b.obj.position.set(0.38, 0.62 - hips, -0.15);
        b.obj.rotation.set(0, 0, 0);
        b.model.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
        v.obj.add(b.obj);
        b.obj.updateMatrixWorld(true);
        seatLegs(b.B, v.obj, 0.38, -0.15);   // 발이 차 밑으로 안 나오게 (2026-11-27)
        v.seatBody = b;
      }
    },
    // 운전자를 끌어내면 자리 비우기
    emptySeat(v) { if (v.seatBody) { v.obj.remove(v.seatBody.obj); v.seatBody = null; } v.hasDriverSeat = false; },
    // 차 지붕 위에 서 있을 수 있는지: 발이 차 위 (지붕 높이 근처) 면 { top, vx, vz } (2026-11-25 사용자: 차 위에 점프해서 올라가기)
    roofUnder(p, vy) {
      for (const v of list) {
        if (v.kind === "bike" || v.driver === "player") continue;
        const top = v.pos.y + v.S.ht;
        if (p.y < top - 0.45 || p.y > top + 0.35 || vy > 0.5) continue;
        const f = v.forward(), dx = p.x - v.pos.x, dz = p.z - v.pos.z;
        if (Math.abs(dx * f.x + dz * f.z) > v.S.len / 2 - 0.15 || Math.abs(dx * f.z - dz * f.x) > v.S.wid / 2 - 0.1) continue;
        const vel = v.velocity();
        return { top, vx: vel.x, vz: vel.z };
      }
      return null;
    },
    // 앞에 차가 있으면 그 차 (점프로 올라탈 때 · 주먹이 차에 맞았을 때)
    carNear(p, fw, reach) {
      for (const v of list) {
        if (v.driver === "player") continue;
        if (p.y > v.pos.y + v.S.ht + 0.2 || p.y < v.pos.y - 1) continue;
        const q = { x: p.x + fw.x * reach, z: p.z + fw.z * reach }, f = v.forward(), dx = q.x - v.pos.x, dz = q.z - v.pos.z;
        if (Math.abs(dx * f.x + dz * f.z) < v.S.len / 2 + 0.1 && Math.abs(dx * f.z - dz * f.x) < v.S.wid / 2 + 0.1) return v;
      }
      return null;
    },
    // 선분 a → b 가 차 몸(상자)을 지나가는지 (2026-11-27 사용자: 차 뒤에 숨어도 테이저건에 맞음). skip = 빼고 볼 차
    segBlocked(a, b, skip) {
      for (const v of list) {
        if (v === skip || v.driver === "player") continue;
        const f = v.forward(), hl = v.S.len / 2, hw = v.S.wid / 2, ht = v.S.ht;
        const loc = (p) => { const dx = p.x - v.pos.x, dz = p.z - v.pos.z; return [dx * f.x + dz * f.z, dx * f.z - dz * f.x, p.y - v.pos.y]; };
        const A = loc(a), B = loc(b), lo = [-hl, -hw, 0.15], hi = [hl, hw, ht];
        let t0 = 0, t1 = 1, ok = true;
        for (let k = 0; k < 3 && ok; k++) {
          const d = B[k] - A[k];
          if (Math.abs(d) < 1e-6) { if (A[k] < lo[k] || A[k] > hi[k]) ok = false; continue; }
          let ta = (lo[k] - A[k]) / d, tb = (hi[k] - A[k]) / d;
          if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
          if (t0 > t1) ok = false;
        }
        if (ok) return v;
      }
      return null;
    },
    // 걷는 사람 앞(look m 안)을 차가 막으면 돌아갈 방향 { ang, side } (2026-11-27 사용자: 행인이 차에 막히면 못 지나감)
    // 차 상자를 사람 반지름 + 여유만큼 키운 네 모서리 중, 사람이 보기에 양 끝(접선) 모서리 둘 → 원래 방향에 가까운 쪽 (side 를 주면 그쪽 유지)
    avoidDir(p, ang, look, r, side) {
      const ux = Math.sin(ang), uz = Math.cos(ang);
      let best = null, bt = 1e9;
      for (const v of list) {
        if (Math.abs(p.y - v.pos.y) > 1.5) continue;
        const f = v.forward(), hl = v.S.len / 2 + r + 0.1, hw = v.S.wid / 2 + r + 0.1;
        const dx = p.x - v.pos.x, dz = p.z - v.pos.z;
        if (dx * dx + dz * dz > (look + hl + 1) ** 2) continue;
        const A = [dx * f.x + dz * f.z, dx * f.z - dz * f.x], D = [ux * f.x + uz * f.z, ux * f.z - uz * f.x], H = [hl, hw];
        let t0 = 0, t1 = look, ok = true;
        for (let k = 0; k < 2 && ok; k++) {
          if (Math.abs(D[k]) < 1e-6) { if (Math.abs(A[k]) > H[k]) ok = false; continue; }
          let ta = (-H[k] - A[k]) / D[k], tb = (H[k] - A[k]) / D[k];
          if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
          if (t0 > t1) ok = false;
        }
        if (ok && t0 < bt) { bt = t0; best = v; }
      }
      if (!best) return null;
      const v = best, f = v.forward();
      let hl = v.S.len / 2 + r + 0.35, hw = v.S.wid / 2 + r + 0.35;
      // 차에 바짝 붙어 있으면 (여유 둔 상자 안) 사람이 밖에 있게 그 축만 줄임 — 안 그러면 모서리가 사방에 있어 뒤로 돌아 버림
      {
        const dx = p.x - v.pos.x, dz = p.z - v.pos.z, a = Math.abs(dx * f.x + dz * f.z), b = Math.abs(dx * f.z - dz * f.x);
        if (a < hl && b < hw) {
          if (a - v.S.len / 2 > b - v.S.wid / 2) hl = Math.max(v.S.len / 2, a - 0.05);
          else hw = Math.max(v.S.wid / 2, b - 0.05);
        }
      }
      let lo = null, hi = null;
      for (const [sa, sb] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        // 차 기준 (앞뒤 a, 옆 b) → 세계: b 축 = (f.z, -f.x)
        const cx = v.pos.x + f.x * hl * sa + f.z * hw * sb, cz = v.pos.z + f.z * hl * sa - f.x * hw * sb;
        const dev = Math.atan2(Math.sin(Math.atan2(cx - p.x, cz - p.z) - ang), Math.cos(Math.atan2(cx - p.x, cz - p.z) - ang));
        if (lo === null || dev < lo) lo = dev;
        if (hi === null || dev > hi) hi = dev;
      }
      const s = side || (Math.abs(hi) < Math.abs(lo) ? 1 : -1);
      return { ang: ang + (s > 0 ? hi : lo), side: s };
    },
    listener: null,   // 소리 크기 기준 위치 (main.js 가 정상수 위치로)
    remove(v) { scene.remove(v.obj); const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); },
    // 가장 가까운 탈 수 있는 차 (문 옆 enterR 안). NPC 차는 거의 멈췄을 때만
    nearest(p) {
      let best = null, bd = 1e9;
      for (const v of list) {
        if (v.driver === "player" || v.driver === "police" || v.driver === "jack") continue;   // 경찰이 타고 있는 차는 못 뺏음
        if (v.driver === "npc" && Math.abs(v.v) > 1.0) continue;
        if (!v.driver && Math.abs(v.v) > 3) continue;   // 굴러가는 빈 차
        const d = Math.min(p.distanceTo(v.door(1)), p.distanceTo(v.door(-1)), p.distanceTo(v.pos) - 0.8);
        if (d < v.S.enterR && d < bd) { bd = d; best = v; }
      }
      return best;
    },
    update(dt, player, keys, npcs) {
      for (const v of list) {
        if (v.driver === "player") drive(v, dt, keys);
        else if (v.driver === "npc") aiDrive(v, dt, player);
        else if (v.driver === "police") policeDrive(v, dt, player);
        else {
          // 아무도 안 탐 (2026-11-25 사용자: 달리다 내리면 가던 방향 · 속도대로 쭉 가다가 알아서 멈추게).
          // 구르는 저항으로 천천히 줄어든다 (시속 70km 에서 약 50m), 느려지면 브레이크처럼 멈춤. 핸들은 서서히 가운데로
          v.v *= Math.exp(-(Math.abs(v.v) > 3 ? 0.35 : 1.5) * dt);
          if (Math.abs(v.v) < 0.05) v.v = 0;
          v.steer *= Math.exp(-2 * dt);
          v.h += (v.v / v.S.wheelbase) * Math.tan(v.steer) * dt;
          if (v.kind === "bike" && v.fallen < 1 && (Math.abs(v.v) < 4 && v.wasRidden)) v.fallen = Math.min(1, v.fallen + dt * 1.6);   // 사람 없는 오토바이는 느려지면 넘어진다
        }
        if (v.kind === "bike" && v.fallen > 0) v.v *= Math.exp(-4 * v.fallen * dt);   // 넘어진 오토바이는 바닥에 끌려 금방 선다
        if (v.doors) for (const side of [1, -1]) {   // 앞문 움직이기 (열린 채 두면 closeIn 초 뒤 저절로 닫힘)
          const D = v.doors[side];
          if (!D) continue;
          if (D.closeIn > 0 && (D.closeIn -= dt) <= 0) v.setDoor(0, 6, side);
          const d = D.to - D.a;
          if (d !== 0) {
            const st = D.spd * dt, was = D.a;
            D.a += Math.max(-st, Math.min(st, d));
            if (D.a <= 0.001 && was > 0.3) { D.a = 0; sfx.carDoor("close"); }
            D.pivot.rotation.y = -D.a * side;   // 문 뒤쪽이 바깥으로
          }
          if (side === 1) v.doorA = D.a;
        }
        // 밀려남 · 돌기 · 공중 (부딪힌 힘). 타이어 마찰로 줄어든다
        const moving = Math.abs(v.v) > 0.01 || v.driver || v.slide.lengthSq() > 1e-4 || Math.abs(v.spin) > 1e-3 || v.air;
        if (moving) {
          v.pos.addScaledVector(v.forward(), v.v * dt);
          v.pos.addScaledVector(v.slide, dt);
          v.h += v.spin * dt;
          const fr = v.kind === "bike" && v.fallen > 0.5 ? 3.5 : 2.2;
          v.slide.multiplyScalar(Math.exp(-fr * dt));
          v.spin *= Math.exp(-2.5 * dt);
          collideWorld(v);
        }
        const gy = groundY(v.pos);
        if (v.air) {
          v.vy -= 20 * dt; v.pos.y += v.vy * dt;
          if (v.pos.y <= gy && v.vy < 0) { v.pos.y = gy; v.air = false; if (v.vy < -4) crash(v, -v.vy * 1.5); v.vy = 0; }
        } else v.pos.y += (gy - v.pos.y) * (1 - Math.exp(-15 * dt));
        if (!v.air && v.pos.distanceToSquared(player.feet()) < 70 * 70) suspension(v, dt);
        else { v.sus.y = v.pos.y; v.sus.vy = 0; }
      }
      // 차끼리 부딪힘: 차 모양 사각형끼리 (2026-11-25 사용자: 옆 · 앞뒤로 붙으면 박혀서 안 빠짐 → 원 두 개 대신 사각형,
      // 겹친 만큼 맞닿은 면 바깥으로 다 밀어내고, 힘은 그 면 방향으로만 → 면을 따라서는 미끄러지듯 빠져나간다)
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const A = list[i], B = list[j];
        if (Math.abs(A.pos.y - B.pos.y) > 2) continue;   // 다리 위 · 아래
        const c = boxContact(A, B);
        if (!c) continue;
        const nx = c.nx, nz = c.nz, ma = A.mass, mb = B.mass;
        const over = c.depth + 0.01;
        A.pos.x -= nx * over * mb / (ma + mb); A.pos.z -= nz * over * mb / (ma + mb);
        B.pos.x += nx * over * ma / (ma + mb); B.pos.z += nz * over * ma / (ma + mb);
        const VA = A.velocity(), VB = B.velocity();
        const rel = (VA.x - VB.x) * nx + (VA.z - VB.z) * nz;   // 서로 다가가는 빠르기
        if (rel > 0.05) {
          if (rel > 3) { crash(A, rel); crash(B, rel); }
          let J = (1 + 0.25) * rel / (1 / ma + 1 / mb);
          // 경찰차가 내 차를 박을 때는 약하게 (2026-11-25 사용자: 너무 세게 밀어냄)
          const policeHitsMe = (A.kind === "police" && B.driver === "player") || (B.kind === "police" && A.driver === "player");
          if (policeHitsMe) J = rel / (1 / ma + 1 / mb) * 0.35;
          const at = policeHitsMe ? null : { x: c.px, z: c.pz };
          A.impulse(-nx * J, -nz * J, rel > 2 ? at : null);   // 도는 힘은 세게 부딪힐 때만 (붙은 채로 비비면 안 돌게)
          B.impulse(nx * J, nz * J, rel > 2 ? at : null);
          for (const V of [A, B]) if (V.kind === "bike" && J / V.mass > 5 && !V.ridden()) {
            V.air = true; V.vy = Math.min(7, J / V.mass * 0.35); V.fallen = 1; V.fallSide = Math.random() < 0.5 ? 1 : -1;
          }
        }
      }
      // 정상수 · NPC · 경찰과 부딪힘: 차 상자 밖으로 밀어낸다 (통과 못 함).
      // 차가 4m/s 넘게 사람 쪽으로 오면 친 것 → 9m/s 까지는 넘어졌다 일어나고, 그보다 빠르면 날아가서 쓰러진다 (2026-11-25 사용자)
      const people = [];
      if (!player.vehicle) people.push({ p: player.feet(), r: 0.35, push: (x, z) => player.push(x, z), hit: null });
      for (const n of [...npcs.list, ...api.others()]) if (n.mode !== "sit" && !n.fly) people.push({ p: n.feet(), r: 0.32, push: (x, z) => n.col.translate(new THREE.Vector3(x, 0, z)), hit: n });
      for (const v of list) for (const q of people) {
        const o = boxPush(v, q.p, q.r);
        if (!o) continue;
        q.push(o.nx * o.depth, o.nz * o.depth);
        q.p.x += o.nx * o.depth; q.p.z += o.nz * o.depth;
        const f = v.forward(), impact = (f.x * o.nx + f.z * o.nz) * v.v;   // 사람 쪽으로 다가오는 빠르기
        if (q.hit && q.hit.alive && impact > 4 && performance.now() - (q.hit.carHitAt || 0) > 600) {   // 같은 사람은 0.6초에 한 번만
          q.hit.carHitAt = performance.now();
          // 날아가는 방향: 부딪힌 면 바깥쪽과 차가 가던 쪽을 섞어서
          const dir = new THREE.Vector3(o.nx + f.x * Math.sign(v.v) * 0.8, 0, o.nz + f.z * Math.sign(v.v) * 0.8).normalize();
          if (q.hit.knock) q.hit.knock(dir, impact); else q.hit.onHit({ dir, power: 3 });
          sfx.hit(2); crash(v, impact * 0.6);
          v.v *= 0.8;
          if (v.driver === "player" && api.onRunOver) api.onRunOver(q.hit);   // 수배 (police.js)
        }
      }
      for (const v of list) v.place();
    },
  };
  return api;
}
