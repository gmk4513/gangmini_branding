// NPC · 경찰 3D 모델 (Tripo, 2026-11-25). 사람 6종류: 할아버지 · 할머니 · 아저씨 · 남학생 · 청년 · 경찰
//
// - 종류마다 GLB 를 한 번 받아서, 사람마다 뼈대째 복사해 쓴다 (SkeletonUtils.clone). 동작도 종류마다 한 번만 옮겨 붙여 같이 쓴다
// - 동작: 서 있기 · 걷기 · 뛰기 = anims.glb (정상수와 같은 것), 노인은 Mixamo Old Man Walk/Idle,
//   앉기 Sitting Idle · 담배 Smoking · 쓰러짐 Knocked Out · 움찔 Head Hit (Mixamo, 2026-11-24 받아 둔 것)
// - 경찰 테이저건 겨누기처럼 동작 파일이 없는 것은 rig.js 손으로 짠 동작을 윗몸만 따라 한다 (Avatar.applyProc)
// - 옷 색 바꾸기: 그림에서 '옷 색'에 가까운 곳만, 그리고 몸의 정해진 높이 안에서만 색을 바꾼다 (TINT, 셰이더)
//   → 같은 모델로 여러 사람을 만들어도 덜 똑같아 보이게. 얼굴 · 손 · 머리카락은 그대로
// 모델을 받는 동안은 임시 인형(rig.js)으로 보이고, 다 받으면 바꿔 낀다
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { retargetClip } from "./retarget.js?v=20261130133507";
import { Avatar, HEIGHT as AV_H, fixNeutralBones } from "./avatar.js?v=20261130133507";

// 종류별: 파일 · 키(m) · 노인 걷기 여부 · 옷 색 바꿀 곳 (key = 그림 속 옷 색, y = 몸 높이 비율 범위)
export const KINDS = {
  grandpa: { file: "grandpa", h: 1.76, old: true, tint: { key: 0xac9a81, tol: 0.1, y: [0.45, 0.84] } },    // 베이지 점퍼
  grandma: { file: "grandma", h: 1.6, old: true, tint: null },
  ajeossi: { file: "ajeossi", h: 1.8, tint: { key: 0x32323f, tol: 0.12, y: [0.5, 0.84] } },                // 남색 패딩 (그림에서 잰 색)
  student: { file: "student", h: 1.82, tint: { key: 0x29282a, tol: 0.12, y: [0.47, 0.84] } },               // 교복 재킷
  youth: { file: "youth", h: 1.85, tint: { key: 0x242426, tol: 0.13, y: [0.47, 0.83] } },                    // 검은 바람막이
  police: { file: "police", h: 1.86, tint: null },
};
const FBX = { sit: "sit_idle", smoke: "smoking", down: "knockout", flinch: "head_hit", oldwalk: "oldman_walk", oldidle: "oldman_idle",
  fly: "flying_back", getup: "getup_back", shoved: "shoved", shoot: "shooting" };   // 경찰 테이저건 겨누기 = Mixamo Shooting (2026-11-26 사용자가 고름)   // 밀쳐짐 (Shove Reaction, Standing) 2026-11-25   // 차에 치여 뒤로 날아감 (Flying Back Death) · 누운 데서 일어남 (Getting Up From Back), 2026-11-25
// 동작이 '원래 빠르기'로 돌 때 1.8m 사람이 가는 속도 (m/s) — 이 속도로 나눠 빠르기를 정한다
const NAT = { walk: 1.94, run: 5.6, oldwalk: 1.1 };

// 쓰러짐(Mixamo Knocked Out): 처음 1.8초는 휘청거리기만 해서(2026-11-25 사용자: 6대 맞으면 이상한 포즈 잠깐 짓다 엎어짐)
// 넘어지기 시작하는 1.8초부터 1.6배 빠르기로 → 약 0.85초 만에 바닥. 다 누우면 머리가 몸 기준 -1.1 라디안 쪽(오른쪽 앞)에 있다
// 끝은 4.5초에서 멈춤 — 동작 맨 마지막 장면은 엉덩이가 0.6m 로 들린 자세라, 끝까지 가면 반쯤 선 채로 굳어 보였다 (2026-11-25 사용자)
// 차에 치임 (2026-11-25 사용자: 세 번 치여야 죽고, 그 전엔 쓰러졌다 다시 일어나게 — Mixamo 동작으로)
//  날아감 Flying Back Death: 0.4초쯤 뒤로 붕 떴다가 1초쯤 땅, 1.4초부터 누움 → FLY_END 에서 멈춤
//  일어남 Getting Up (From Back): 2.2초까지 누워 있다가 5.8초에 다 섬 → 2.0~5.9초를 1.5배로 = 약 2.6초
export const FLY_END = 2.0, GETUP_FROM = 2.0, GETUP_TO = 5.9, GETUP_RATE = 1.5, GETUP_S = (5.9 - 2.0) / 1.5, CAR_KO = 3;
export const DOWN_FROM = 1.8, DOWN_RATE = 1.6, DOWN_HEAD = -1.1, DOWN_END = 4.5;
const state = { ready: false, kinds: {} };
export const bodiesReady = () => state.ready;

export async function loadBodies(onProgress) {
  const gl = new GLTFLoader(), fbx = new FBXLoader();
  const kindNames = Object.keys(KINDS);
  const files = [...kindNames.map((k) => `assets/chars/${KINDS[k].file}.glb`), "assets/chars/anims.glb", ...Object.values(FBX).map((n) => `assets/chars/mixamo/${n}.fbx`)];
  const got = files.map(() => [0, 0]);
  const prog = (i) => (e) => { got[i] = [e.loaded, e.total || e.loaded]; if (onProgress) onProgress(got.reduce((s, g) => s + g[0], 0), got.reduce((s, g) => s + g[1], 0)); };
  const res = await Promise.all(files.map((u, i) => (u.endsWith(".fbx") ? fbx : gl).loadAsync(u, prog(i)).catch((e) => { console.warn("[people] 못 읽음", u, e); return null; })));
  const models = res.slice(0, kindNames.length), anims = res[kindNames.length], fbxs = res.slice(kindNames.length + 1);
  const KEEP = /Shoulder$/;
  kindNames.forEach((k, i) => {
    const m = models[i];
    if (!m) return;
    const root = m.scene, clips = {};
    fixNeutralBones(root);
    if (anims) for (const c of anims.animations) {
      if (!["standing_relax", "walk", "run"].includes(c.name) && !(k === "student" && c.name === "cheer")) continue;   // 환호는 'L을 가져가' 학생용 (2026-11-27)
      try { clips[c.name] = retargetClip(anims.scene, c, root, c.name, 30, KEEP); } catch (e) { console.warn("[people] 동작", k, c.name, e); }
    }
    Object.keys(FBX).forEach((name, j) => {
      const f = fbxs[j];
      if ((name === "oldwalk" || name === "oldidle") && !KINDS[k].old) return;
      if (f && f.animations[0]) try { clips[name] = retargetClip(f, f.animations[0], root, name, 30, KEEP); } catch (e) { console.warn("[people] Mixamo", k, name, e); }
    });
    state.kinds[k] = { root, clips };
  });
  state.ready = true;
}

// 옷 색 바꾸기 셰이더: 그림 색이 key 와 가까우면서(색 거리 tol) 몸 높이(뼈대 기본 자세 기준) y 범위 안이면 새 색으로.
// 밝기 차이(주름 · 그림자)는 남긴다
function tintMaterial(mat, kind, color, yRange) {
  const t = KINDS[kind].tint;
  const m = mat.clone();
  const key = new THREE.Color(t.key), to = new THREE.Color(color);   // 둘 다 선형 (key 는 밝기 계산용, 비교는 아래 sRGB 값으로)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tKey = { value: new THREE.Vector3((t.key >> 16 & 255) / 255, (t.key >> 8 & 255) / 255, (t.key & 255) / 255) };   // sRGB
    sh.uniforms.tKeyL = { value: Math.max(0.01, 0.299 * key.r + 0.587 * key.g + 0.114 * key.b) };   // 선형 밝기
    sh.uniforms.tTo = { value: new THREE.Vector3(to.r, to.g, to.b) };
    sh.uniforms.tTol = { value: t.tol };
    sh.uniforms.tY = { value: new THREE.Vector2(yRange[0], yRange[1]) };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vBindY;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBindY = position.y;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vBindY;\nuniform vec3 tKey; uniform vec3 tTo; uniform float tTol; uniform vec2 tY; uniform float tKeyL;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;                                     // 선형
          vec3 cs = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));             // 눈에 보이는 색(sRGB)으로 거리 재기 — 어두운 옷도 잘 잡히게
          float d = length(cs - tKey);
          float lc = dot(c, vec3(0.299, 0.587, 0.114));
          float inY = step(tY.x, vBindY) * step(vBindY, tY.y);
          float w = (1.0 - smoothstep(tTol * 0.6, tTol, d)) * inY;
          vec3 shade = tTo * clamp(lc / tKeyL, 0.35, 2.2);              // 주름 · 그림자 밝기는 남김
          diffuseColor.rgb = mix(c, shade, w);
        }`);
  };
  m.customProgramCacheKey = () => `tint-${kind}`;
  return m;
}

class Body extends Avatar {
  constructor(kind, opts = {}) {
    const K = state.kinds[kind];
    const root = cloneSkinned(K.root);
    super(root, K.clips);
    this.kind = kind;
    this.old = !!KINDS[kind].old;
    this.h = (opts.height || KINDS[kind].h);
    this.obj.scale.setScalar(this.h / AV_H);
    // 옷 색 (뼈대 기본 자세에서 몸 높이 비율 → 실제 position.y 범위로)
    if (opts.tint != null && KINDS[kind].tint) {
      const box = new THREE.Box3();
      root.traverse((o) => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); } });
      const [a, b] = KINDS[kind].tint.y, y0 = box.min.y, y1 = box.max.y;
      const yr = [y0 + (y1 - y0) * a, y0 + (y1 - y0) * b];
      root.traverse((o) => { if (o.isMesh && o.material) o.material = tintMaterial(o.material, kind, opts.tint, yr); });
    }
  }
  // s = { mv: idle|walk|run, v (m/s), emote: {name, t} | null }
  drive(dt, s, rig) {
    const sc = this.h / 1.8;
    let base = this.old && this.clips.oldidle ? "oldidle" : "standing_relax", rate = 1;
    if (s.mv === "walk") {
      if (this.old && this.clips.oldwalk) { base = "oldwalk"; rate = Math.max(0.5, s.v / (NAT.oldwalk * sc)); }
      else { base = "walk"; rate = Math.max(0.5, s.v / (NAT.walk * sc)); }
    } else if (s.mv === "run") { base = "run"; rate = Math.max(0.6, s.v / (NAT.run * sc)); }
    const want = new Map();
    const e = s.emote;
    let proc = "none";
    const clipOf = { sit: "sit", smoke: "smoke", down: "down", flinch: "flinch", carfly: "fly", getup: "getup", shoved: "shoved", aim: "shoot", cheer: "cheer" };
    if (e && clipOf[e.name] && this.clips[clipOf[e.name]]) {
      const n = clipOf[e.name], d = this.clips[n].duration;
      if (e.name === "down") { want.set(n, { time: Math.min(DOWN_FROM + e.t * DOWN_RATE, DOWN_END, d - 0.01) }); this.w = 0; }   // 바로 넘어지고 그대로 (겨누던 팔도 바로 풂)
      else if (e.name === "flinch") want.set(n, { time: Math.min(0.15 + e.t * 1.4, d - 0.01) });
      else if (e.name === "carfly") { want.set(n, { time: Math.min(e.t, FLY_END, d - 0.01) }); this.w = 0; }
      else if (e.name === "getup") want.set(n, { time: Math.min(GETUP_FROM + e.t * GETUP_RATE, GETUP_TO, d - 0.01) });
      else if (e.name === "shoved") want.set(n, { time: Math.min(e.t * 1.2, d - 0.01) });
      else if (e.name === "aim") want.set(n, { time: Math.min(0.1 + (e.at || 0) * 1.1, d - 0.01) });   // 들어 올려 겨누고 쏨 (한 번)
      else want.set(n, { rate: 1 });
    } else {
      want.set(base, { rate });
      if (e) proc = "upper";   // 겨누기 등: 다리는 서 있기 · 걷기, 윗몸만 손으로 짠 동작
    }
    this.blend(dt, want, e && e.name === "down" ? 30 : e ? 14 : 8);
    this.mixer.update(dt);
    const wantW = proc === "none" ? 0 : 1;
    this.w += (wantW - this.w) * (1 - Math.exp(-(wantW ? 18 : 10) * dt));
    if (this.w > 0.01 && rig) this.applyProc(rig, this.w, true);
  }
}

export function makeBody(kind, opts) {
  if (!state.ready || !state.kinds[kind]) return null;
  return new Body(kind, opts);
}
