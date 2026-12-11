// 인형 + 캐릭터 모델.
// 자세 = 관절마다 [x, y, z] 회전(라디안) + hipY(엉덩이 높이 변화) + fwd(엉덩이 앞뒤).
// 인형은 몸 앞쪽이 +z. 회전 방향: 팔 · 다리 x 가 음수 = 앞으로 듦, 몸통 x 가 양수 = 앞으로 숙임, 무릎 x 가 양수 = 뒤로 굽힘
// 3단계(2026-12-07): Tripo 모델(assets/chars/<id>.glb, Mixamo 뼈대)이 불러와져 있으면 인형은 숨기고
// 인형 관절의 방향을 모델 뼈에 그대로 옮긴다 (팔 · 다리는 A 자세를 곧게 내린 상태를 기준으로)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { ANIMS, alignBase, sampleQ, sampleHip } from "./anim.js?v=20261211142933";

// ── 모델 불러오기 ──
const MODELS = {};
// onProgress(받은 바이트, 전체 바이트)
export async function loadModels(ids, onProgress, base = "assets/chars/") {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);   // 캐릭터 GLB 는 meshopt 압축 (tools/meshopt_glb.py)
  const got = {}, total = {};
  const tell = () => onProgress?.(Object.values(got).reduce((a, b) => a + b, 0), Object.values(total).reduce((a, b) => a + b, 0));
  await Promise.all(ids.map(async (id) => {
    try {
      MODELS[id] = await loader.loadAsync(`${base}${id}.glb`, (e) => { got[id] = e.loaded; if (e.total) total[id] = e.total; tell(); });
    } catch (err) { console.warn("모델 못 불러옴", id, err); }
  }));
}

// 인형 관절 → Mixamo 뼈
const MAP = { hips: "Hips", spine: "Spine", chest: "Spine2", neck: "Neck",
  uArmL: "LeftArm", fArmL: "LeftForeArm", uArmR: "RightArm", fArmR: "RightForeArm",
  thighL: "LeftUpLeg", shinL: "LeftLeg", footL: "LeftFoot", thighR: "RightUpLeg", shinR: "RightLeg", footR: "RightFoot" };
const BONE_TO_J = Object.fromEntries(Object.entries(MAP).map(([j, b]) => [b, j]));
const STRAIGHT = { LeftArm: "LeftForeArm", LeftForeArm: "LeftHand", RightArm: "RightForeArm", RightForeArm: "RightHand",
  LeftUpLeg: "LeftLeg", LeftLeg: "LeftFoot", RightUpLeg: "RightLeg", RightLeg: "RightFoot" };   // 곧게 아래로 내릴 뼈 → 다음 뼈
const DOWN = new THREE.Vector3(0, -1, 0);
// 뼈 방향을 X Bot 에 맞출 뼈: A자세(우리) ↔ T자세(X Bot) 차이가 실제로 있는 팔 줄기 · 다리만.
// 몸통(골반 · 척추 · 목 · 머리) · 발은 맞추지 않음 — 골반은 자식 뼈가 셋이라 '방향' 이 모델마다 다른 자식을 가리켜
// 120° 나 돌려 버렸고(상체 · 하체가 따로 꺾여 보임, 2026-12-07 사용자), 가슴 · 발도 관절 위치 차이일 뿐 자세 차이가 아님
const ALIGN = /(Shoulder|Arm|Hand|Thumb|Index|Middle|Ring|Pinky|UpLeg|Leg)$|Hand(Thumb|Index|Middle|Ring|Pinky)\d$/;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _q5 = new THREE.Quaternion();
const DEFAULT_COLORS = { top: 0x333333, top2: 0x555555, bottom: 0x444444, skin: 0xd8b090, hair: 0x222222, shoes: 0x222222 };

export const JOINTS = ["hips", "spine", "chest", "neck", "uArmL", "fArmL", "uArmR", "fArmR",
  "thighL", "shinL", "footL", "thighR", "shinR", "footR"];

const BASE_H = 1.8;      // 인형 기본 키
const HIP_H = 0.93;      // 엉덩이 높이
const THIGH = 0.44, SHIN = 0.43, UARM = 0.29, FARM = 0.26;

function zeroPose() {
  const p = { hipY: 0, fwd: 0, flat: 1 };
  for (const j of JOINTS) p[j] = [0, 0, 0];
  return p;
}
// 자세 합치기: base 위에 over 를 덮어씀
export function P(base, over) {
  const p = zeroPose();
  for (const src of [base, over]) {
    if (!src) continue;
    for (const k in src) p[k] = Array.isArray(src[k]) ? src[k].slice() : src[k];
  }
  return p;
}
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
function lerpPose(a, b, t, out) {
  for (const j of JOINTS) for (let i = 0; i < 3; i++) out[j][i] = a[j][i] + (b[j][i] - a[j][i]) * t;
  out.hipY = a.hipY + (b.hipY - a.hipY) * t;
  out.fwd = a.fwd + (b.fwd - a.fwd) * t;
  out.flat = a.flat + (b.flat - a.flat) * t;
  return out;
}

function mat(color) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true });
}
// 관절 아래로 뻗는 팔다리 (위쪽 끝이 관절)
function limb(len, r1, r2, m) {
  const g = new THREE.CylinderGeometry(r1, r2, len, 7);
  g.translate(0, -len / 2, 0);
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  return mesh;
}
function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

// 동작별 손목 펴기 (뼈 → 0~1, 1 이면 손이 팔뚝과 일직선). Crouch Idle 은 오른 손목이 늘 약 36° 꺾여 있음
export const WRIST_FIX = { crouch_idle: { RightHand: 0.85 } };

// 주먹 쥐기 (2026-12-09 사용자: 손가락도 주먹을 쥐고 있어야 함): setClip 의 fist 옵션이 켜지면
// 손가락은 동작 대신 '주먹 모양 동작(Cross Punch 첫 프레임, 손가락이 가장 꽉 쥔 동작)' 의 손 기준 모양을 씀
export const FIST = { c: "cross_punch", t: 0 };
const FINGER = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d$/;

// t 가 [a, b] 안이면 1, 앞뒤 r 초 동안 부드럽게 0 으로
function rampW(t, a, b, r) {
  const u = t < a - r || t > b + r ? 0 : t < a ? (t - (a - r)) / r : t > b ? 1 - (t - b) / r : 1;
  return u * u * (3 - 2 * u);
}

// [[시간, 값], ...] 사이를 부드럽게 이음
const _Y = new THREE.Vector3(0, 1, 0), _yq = new THREE.Quaternion();
const mirrorName = (n) => n.startsWith("Left") ? "Right" + n.slice(4) : n.startsWith("Right") ? "Left" + n.slice(5) : n;
function keyAt(v, t) {
  if (t <= v[0][0]) return v[0][1];
  if (t >= v[v.length - 1][0]) return v[v.length - 1][1];
  for (let i = 1; i < v.length; i++) if (t <= v[i][0]) {
    const u = (t - v[i - 1][0]) / (v[i][0] - v[i - 1][0]);
    return v[i - 1][1] + (v[i][1] - v[i - 1][1]) * (u * u * (3 - 2 * u));
  }
}

// 뼈 보정: { 뼈: [x,y,z] } (늘 같음) 또는 { 뼈: [[시간, [x,y,z]], ...] } (동작 시간에 따라 사이를 이음). 오일러 각(라디안), 캐릭터 기준
function offsetAt(src, t, out = {}) {
  out = out ?? {};
  for (const [b, v] of Object.entries(src)) {
    let e = v;
    if (Array.isArray(v[0])) {
      if (t <= v[0][0]) e = v[0][1];
      else if (t >= v[v.length - 1][0]) e = v[v.length - 1][1];
      else for (let i = 1; i < v.length; i++) if (t <= v[i][0]) {
        const u = (t - v[i - 1][0]) / (v[i][0] - v[i - 1][0]), a = v[i - 1][1], c = v[i][1];
        e = [0, 1, 2].map((j) => a[j] + (c[j] - a[j]) * (u * u * (3 - 2 * u)));
        break;
      }
    }
    (out[b] ??= new THREE.Quaternion()).setFromEuler(new THREE.Euler(e[0], e[1], e[2], "XYZ"));
  }
  return out;
}

// 캐릭터 인형 모아 두기 (2026-12-10 렉 줄이기): 새로 만들고 처음 그릴 때 한 명에 약 20~40ms 멈춤
//   → 받는 동안 미리 만들어 두고(main.js warmup), 경기가 끝나면 돌려받아 다음 경기에 다시 씀
const POOL = {};
export function takeRig(def) {
  const r = POOL[def.id]?.pop();
  if (!r) return new Rig(def);
  r.def = def;
  return r;
}
export function giveRig(r) {
  r.root.parent?.remove(r.root);
  r.root.visible = true;
  r.root.position.set(0, 0, 0);
  r.root.rotation.set(0, 0, 0);
  (POOL[r.def.id] ??= []).push(r);
}

export class Rig {
  constructor(def) {
    const c = def.colors ?? DEFAULT_COLORS;
    this.def = def;
    this.root = new THREE.Group();       // 싸움 위치 · 바라보는 쪽 (fighter 가 움직임)
    this.body = new THREE.Group();       // 키에 맞춰 크기 조절
    this.root.add(this.body);
    this.scale = def.height / BASE_H;
    this.body.scale.setScalar(this.scale);
    const J = (this.j = {});
    const G = (name, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); J[name] = g; return g; };

    const mTop = mat(c.top), mTop2 = mat(c.top2), mBot = mat(c.bottom), mLow = mat(c.lower ?? c.bottom),
      mSkin = mat(c.skin), mHair = mat(c.hair), mShoe = mat(c.shoes);

    const hips = G("hips", this.body, 0, HIP_H, 0);
    hips.add(box(0.31, 0.17, 0.21, mBot, 0, -0.02, 0));
    const spine = G("spine", hips, 0, 0.06, 0);
    const chest = G("chest", spine, 0, 0.2, 0);
    if (c.stripes) {
      // 꿀벌 줄무늬 (노랑 · 검정 번갈아)
      for (let i = 0; i < 3; i++) spine.add(box(0.31, 0.07, 0.2, i % 2 ? mTop2 : mTop, 0, 0.035 + i * 0.07, 0));
      for (let i = 0; i < 4; i++) chest.add(box(0.38, 0.075, 0.225, i % 2 ? mTop : mTop2, 0, 0.035 + i * 0.075, 0));
    } else {
      spine.add(box(0.3, 0.21, 0.19, mTop, 0, 0.1, 0));
      chest.add(box(0.38, 0.3, 0.22, mTop, 0, 0.15, 0));
      if (c.sleeve === "short") {            // 나우아임영: 옆구리 초록 판
        spine.add(box(0.305, 0.2, 0.06, mTop2, 0, 0.1, 0));
        chest.add(box(0.385, 0.28, 0.06, mTop2, 0, 0.14, 0));
      }
      if (c.glasses) chest.add(box(0.12, 0.28, 0.01, mTop2, 0, 0.14, 0.112)); // 식케이: 재킷 안 흰 티
      if (c.chain) {                          // KC 김하온: 금목걸이 + 이름표
        chest.add(box(0.12, 0.08, 0.01, mat(0xd8d8d8), 0, 0.12, 0.115));
        chest.add(box(0.2, 0.02, 0.01, mat(0xd4a630), 0, 0.24, 0.114));
      }
    }
    const neck = G("neck", chest, 0, 0.3, 0);
    neck.add(limb(0.08, 0.05, 0.05, mSkin).translateY(0.08));
    const head = new THREE.Group(); head.position.y = 0.08; neck.add(head);
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 1), mSkin);
    skull.scale.set(0.92, 1.08, 1); skull.position.y = 0.11; skull.castShadow = true; head.add(skull);
    const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(c.curly ? 0.135 : 0.122, 1), mHair);
    hair.scale.set(c.curly ? 1.08 : 0.96, c.curly ? 0.85 : 0.7, c.curly ? 1.05 : 1.0);
    hair.position.set(0, 0.165, -0.015); head.add(hair);
    if (c.curly) head.add(box(0.2, 0.06, 0.05, mHair, 0, 0.17, 0.09));   // 앞머리
    if (c.bun) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), mHair); b.position.set(0, 0.17, -0.12); head.add(b); }
    if (c.glasses) head.add(box(0.2, 0.045, 0.03, mat(0x050505), 0, 0.125, 0.1));
    if (def.id === "beeharon" || c.stripes) head.add(box(0.21, 0.05, 0.06, mHair, 0, 0.19, 0.08));
    this.head = head;

    for (const s of [1, -1]) {
      const L = s > 0 ? "L" : "R";   // 왼쪽 = +x
      const sh = new THREE.Group(); sh.position.set(0.215 * s, 0.26, 0); chest.add(sh);
      const ua = G("uArm" + L, sh, 0, 0, 0);
      const sleeveLong = c.sleeve !== "short";
      ua.add(limb(UARM, 0.052, 0.045, c.stripes ? mTop2 : mTop));
      const fa = G("fArm" + L, ua, 0, -UARM, 0);
      fa.add(limb(FARM, 0.043, 0.036, sleeveLong ? (c.stripes ? mTop : mTop) : mSkin));
      const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), mSkin);
      hand.position.y = -FARM - 0.035; hand.scale.set(0.9, 1.1, 1.1); hand.castShadow = true; fa.add(hand);
      J["hand" + L] = hand;

      const th = G("thigh" + L, hips, 0.095 * s, -0.05, 0);
      th.add(limb(THIGH, 0.078, 0.06, mBot));
      const sn = G("shin" + L, th, 0, -THIGH, 0);
      sn.add(limb(SHIN, 0.058, 0.045, mLow));
      if (c.sock) sn.add(limb(0.1, 0.047, 0.045, mat(c.sock)).translateY(-SHIN + 0.1));
      const ft = G("foot" + L, sn, 0, -SHIN, 0);
      ft.add(box(0.1, 0.07, 0.25, mShoe, 0, -0.035, 0.06));
      J["toe" + L] = ft;
    }

    this.cur = P(null);
    this.track = null;
    this.blend = 18;   // 절차 자세로 돌아갈 때 따라가는 빠르기
    if (MODELS[def.id]) this.useModel(MODELS[def.id]);
    this.apply();
  }

  // 모델을 몸에 붙이고, 쉬는 자세(A 자세) 정보를 기억해 둔다
  useModel(gltf) {
    this.body.traverse((o) => { if (o.isMesh) o.visible = false; });   // 인형은 숨김 (관절은 계산용으로 남김)
    const model = SkeletonUtils.clone(gltf.scene);
    const holder = new THREE.Group();
    holder.add(model);
    const bones = {};
    model.traverse((o) => {
      if (o.isBone) { const n = o.name.replace(/^mixamorig:?/, ""); o.userData.n = n; bones[n] = o; }
      if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
    });
    holder.updateMatrixWorld(true);
    model.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
    const box = new THREE.Box3().setFromObject(model);
    const s = BASE_H / (box.max.y - box.min.y);                  // 인형과 같은 키(1.8)로 → body 크기가 실제 키로 맞춤
    holder.scale.setScalar(s);
    holder.position.set(0, -box.min.y * s, 0);
    holder.updateMatrixWorld(true);
    const hp = bones.Hips.getWorldPosition(new THREE.Vector3());
    holder.position.x -= hp.x; holder.position.z -= hp.z;
    holder.updateMatrixWorld(true);

    const rest = {};
    for (const [n, b] of Object.entries(bones)) {
      const R = b.getWorldQuaternion(new THREE.Quaternion());
      const base = R.clone();
      if (STRAIGHT[n] && bones[STRAIGHT[n]]) {
        bones[STRAIGHT[n]].getWorldPosition(_a).sub(b.getWorldPosition(_b)).normalize();
        base.premultiply(new THREE.Quaternion().setFromUnitVectors(_a, DOWN));
      }
      const kid = b.children.find((c) => c.isBone);
      const dir = kid ? kid.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(_b)).normalize() : null;
      let hand = null;      // 손: 가운뎃손가락 뿌리 · 검지 · 새끼 뿌리로 방향 맞춤 (anim.js alignBase)
      if (/^(Left|Right)Hand$/.test(n) && bones[n + "Middle1"] && bones[n + "Index1"] && bones[n + "Pinky1"]) {
        const P = (k) => bones[k].getWorldPosition(new THREE.Vector3());
        hand = { fwd: P(n + "Middle1").sub(P(n)), side: P(n + "Pinky1").sub(P(n + "Index1")) };
      }
      rest[n] = { local: b.quaternion.clone(), R, base, dir, hand, clipBase: null, world: new THREE.Quaternion() };
    }
    const hips = bones.Hips;
    this.model = { holder, bones, rest, hips, list: Object.values(bones), fade: 0,
      hipRest: hips.getWorldPosition(new THREE.Vector3()),
      parentInv: hips.parent.matrixWorld.clone().invert(),
      parentQ: hips.parent.getWorldQuaternion(new THREE.Quaternion()),
      qm: Object.fromEntries(JOINTS.map((j) => [j, new THREE.Quaternion()])) };
    if (bones.LeftArm.getWorldPosition(_a).x < 0) console.warn("모델 왼팔이 -x 쪽", this.def?.id);
    this.body.add(holder);
    this.head = bones.HeadTop_End ?? bones.Head;
    this.headUp = 0.14;
  }

  // Mixamo 동작 틀기. clip = 이름 또는 동작, null = 인형 자세로 돌아감
  // opts: loop · speed · from/to(동작 안 구간, 초) · warp([[게임초, 동작초], ...] 구간마다 늘이고 줄임)
  //       upper · upperT(상체만 다른 동작 · 그 시각) · lower · lowerT(골반 · 다리만 다른 동작 · 그 시각, 엉덩이 위치도 그쪽)
//       soft({뼈: 0~1} 골반 기준 회전을 그만큼만) · hipXZ · hipY(엉덩이 이동 비율, 기본 1) · fade(섞는 시간)
  setClip(clip, opts = {}) {
    if (typeof clip === "string") clip = ANIMS.clips[clip];
    if (!this.model) return;
    this.snapshot(opts.fade ?? 0.12);
    if (!clip) { this.clip = null; return; }
    const get = (x) => (typeof x === "string" ? ANIMS.clips[x] : x);
    this.clip = { c: clip, t: opts.at != null ? (opts.at - (opts.from ?? 0)) / (opts.speed ?? 1) : 0, loop: opts.loop ?? true, speed: opts.speed ?? 1, from: opts.from ?? 0, to: opts.to ?? clip.dur,
      warp: opts.warp ?? null, up: get(opts.upper), upT: opts.upperT, low: get(opts.lower), lowT: opts.lowerT, soft: opts.soft ?? null,
      hipXZ: opts.hipXZ ?? 1, hipY: opts.hipY ?? 1, hip0: null,
      wrist: opts.wrist ?? null, offsetSrc: opts.offset ?? null, offset: null, reach: opts.reach ?? null, clipName: clip.name,
      yaw: opts.yaw ?? null, mirror: !!opts.mirror, fist: opts.fist ? ANIMS.clips[FIST.c] ?? null : null };
    if (opts.reach) this.bakeReach(opts.reach);
  }
  // 경기 전에 미리 계산 (처음 도발할 때 멈칫하지 않게)
  prebake(clip, opts) {
    if (!this.model || !opts?.reach || !ANIMS.clips[clip]) return;
    const keep = this.clip, M = this.model, q = M.list.map((b) => b.quaternion.clone()), hp = M.hips.position.clone();
    this.clip = { c: ANIMS.clips[clip], t: 0, loop: false, speed: 1, from: 0, to: ANIMS.clips[clip].dur, warp: null, hipXZ: 0, hipY: 1, hip0: null, offsetSrc: opts.offset ?? null, offset: null, clipName: clip };
    this.bakeReach(opts.reach);
    this.clip = keep;
    M.list.forEach((b, i) => b.quaternion.copy(q[i])); M.hips.position.copy(hp);
  }
  // 지금 뼈 자세를 기억해 두고 fade 초 동안 새 자세로 섞음 (동작 바꿀 때 튀지 않게)
  snapshot(fade) {
    const M = this.model;
    if (!M || fade <= 0) return;
    if (!M.snap) M.snap = M.list.map(() => new THREE.Quaternion());
    M.list.forEach((b, i) => M.snap[i].copy(b.quaternion));
    M.snapHip = M.hips.position.clone();
    M.fade = M.fadeDur = fade;
  }
  clipTime() {
    const k = this.clip;
    if (k.warp) {
      const w = k.warp;
      if (k.t <= w[0][0]) return w[0][1];
      for (let i = 1; i < w.length; i++) if (k.t <= w[i][0]) {
        const u = (k.t - w[i - 1][0]) / Math.max(1e-6, w[i][0] - w[i - 1][0]);
        return w[i - 1][1] + (w[i][1] - w[i - 1][1]) * u;
      }
      return w[w.length - 1][1];
    }
    const span = k.to - k.from, x = k.t * k.speed;
    return k.from + (k.loop ? ((x % span) + span) % span : Math.min(x, span));
  }

  // Mixamo 동작 → 모델 뼈
  driveClip() {
    const M = this.model, k = this.clip, t = this.clipTime();
    if (k.offsetSrc) k.offset = offsetAt(k.offsetSrc, t, k.offset);
    // yaw: 동작 전체(몸 방향 · 몸 이동)를 캐릭터 기준으로 돌림 [[동작 시간, 라디안]...] · mirror: 왼쪽 ↔ 오른쪽 뒤집기 (2026-12-08 식케이 도발: 옆 → 앞뒤로 걷기)
    const yawA = k.yaw ? keyAt(k.yaw, t) : 0;
    const yawQ = yawA ? _yq.setFromAxisAngle(_Y, yawA) : null;
    const upT = k.upT ?? (k.up ? (k.t % k.up.dur) : 0);
    const lowT = k.lowT ?? (k.low ? (k.t % k.low.dur) : 0);
    const hipsQ = (c, ct, out) => sampleQ(c, c.idx.Hips, ct, out);
    // 상체 · 하체를 다른 동작에서 가져올 때: 상체 회전을 '그 동작 골반 기준' 으로 바꿔 지금 골반 위에 얹는다
    // (세계 기준 그대로 쓰면 골반이 돌아간 동작의 가슴이 다른 골반 위에서 비틀림)
    const root = k.low ? { c: k.low, t: lowT, fix: null } : { c: k.c, t, fix: null };
    let spineSrc = null;
    if (k.up) spineSrc = { c: k.up, t: upT, fix: hipsQ(k.c, t, new THREE.Quaternion()).multiply(hipsQ(k.up, upT, _q2).invert()) };
    else if (k.low) spineSrc = { c: k.c, t, fix: hipsQ(k.low, lowT, new THREE.Quaternion()).multiply(hipsQ(k.c, t, _q2).invert()) };
    const walk = (bone, parentW, src, corr, pd) => {
      const n = bone.userData.n, r = M.rest[n];
      if (spineSrc && n === "Spine") src = spineSrc;
      const i = src.c.idx[k.mirror ? mirrorName(n) : n];
      if (i !== undefined) {
        if (!r.clipBase) r.clipBase = alignBase(n, r.R, ALIGN.test(n) ? r.dir : null, r.hand);
        sampleQ(src.c, i, src.t, _q2);
        if (k.mirror) _q2.set(_q2.x, -_q2.y, -_q2.z, _q2.w);   // 좌우(x) 거울
        if (corr) _q2.premultiply(corr);  // 위 뼈를 내린 만큼 아래 뼈도 같이 (다리가 통째로 움직임)
        const off = k.offset?.[n];
        if (off) {                        // 뼈와 그 아래 뼈를 통째로 더 돌림 (캐릭터 기준: 앞 +z, 왼쪽 +x) — 팔이 몸에 파묻힐 때 바깥으로 (2026-12-08)
          _q2.premultiply(off);
          corr = corr ? off.clone().multiply(corr) : off.clone();
        }
        const sf = k.soft?.[n];
        if (sf !== undefined) {           // 골반 기준 회전을 sf 만큼만 (하단 발차기: 다리를 덜 들어 발을 낮춤)
          // 2026-12-08: 허벅지만 내리고 정강이 · 발은 그대로 두면 발목 · 무릎이 꺾여 보여서, 내린 만큼을 아래 뼈에도 똑같이 줌
          const h = hipsQ(src.c, src.t, _q3);
          _q4.copy(h).invert().multiply(_q2);
          const nq = h.clone().multiply(_q5.identity().slerp(_q4, sf));
          const c2 = nq.clone().multiply(_q2.invert());
          corr = corr ? c2.multiply(corr) : c2;
          _q2.copy(nq);
        }
        if (src.fix) _q2.premultiply(src.fix);
        // 손목 펴기: 손 회전을 팔뚝 회전 쪽으로 wf 만큼 → 손목이 덜 꺾임 (2026-12-08 사용자: 앉기 오른 손목이 이상하게 꺾임)
        const wf = WRIST_FIX[src.c.name]?.[n];
        if (wf && pd) _q2.slerp(pd, wf);
        (r.delta ??= new THREE.Quaternion()).copy(_q2);
        if (k.fist && FINGER.test(n)) {   // 주먹: 지금 손 회전 × (주먹 동작의 손 → 손가락 회전)
          const hn = n.match(/^(Left|Right)Hand/)[0], fh = k.fist.idx[hn], ff = k.fist.idx[n];
          if (fh !== undefined && ff !== undefined && M.rest[hn].delta) {
            sampleQ(k.fist, fh, FIST.t, _q3); sampleQ(k.fist, ff, FIST.t, _q4);
            _q2.copy(M.rest[hn].delta).multiply(_q3.invert()).multiply(_q4);
            r.delta.copy(_q2);
          }
        }
        if (yawQ) _q2.premultiply(yawQ);
        r.world.multiplyQuaternions(_q2, r.clipBase);
      } else r.world.multiplyQuaternions(parentW, r.local);
      bone.quaternion.copy(_q.copy(parentW).invert().multiply(r.world));
      for (const ch of bone.children) if (ch.isBone) walk(ch, r.world, src, corr, i !== undefined ? r.delta : null);
    };
    walk(M.hips, M.parentQ, root, null, null);
    const s = M.hipRest.y / ANIMS.rest.hipH;
    sampleHip(root.c, root.t, _a);
    if (k.mirror) _a.x = -_a.x;
    if (yawA) _a.applyAxisAngle(_Y, yawA);
    if (k.yaw) { _a.x *= k.hipXZ; _a.z *= k.hipXZ; }   // 돌린 동작은 시작점 기준 없이 그대로 줄임
    else if (k.hipXZ !== 1) {
      if (!k.hip0) k.hip0 = sampleHip(root.c, k.low ? lowT : k.warp ? k.warp[0][1] : k.from, new THREE.Vector3());
      _a.x = k.hip0.x + (_a.x - k.hip0.x) * k.hipXZ; _a.z = k.hip0.z + (_a.z - k.hip0.z) * k.hipXZ;
      if (k.hipXZ === 0) { _a.x = 0; _a.z = 0; }
    }
    _a.y *= k.hipY;
    _a.multiplyScalar(s).add(M.hipRest).applyMatrix4(M.parentInv);
    M.hips.position.copy(_a);
  }

  // 인형 관절 방향 → 모델 뼈
  drive() {
    const M = this.model, J = this.j, q = M.qm;
    q.hips.copy(J.hips.quaternion);
    q.spine.multiplyQuaternions(q.hips, J.spine.quaternion);
    q.chest.multiplyQuaternions(q.spine, J.chest.quaternion);
    q.neck.multiplyQuaternions(q.chest, J.neck.quaternion);
    for (const L of ["L", "R"]) {
      q["uArm" + L].multiplyQuaternions(q.chest, J["uArm" + L].quaternion);
      q["fArm" + L].multiplyQuaternions(q["uArm" + L], J["fArm" + L].quaternion);
      q["thigh" + L].multiplyQuaternions(q.hips, J["thigh" + L].quaternion);
      q["shin" + L].multiplyQuaternions(q["thigh" + L], J["shin" + L].quaternion);
      q["foot" + L].multiplyQuaternions(q["shin" + L], J["foot" + L].quaternion);
    }
    const walk = (bone, parentW) => {
      const r = M.rest[bone.userData.n];
      const jn = BONE_TO_J[bone.userData.n];
      if (jn) r.world.multiplyQuaternions(q[jn], r.base);
      else r.world.multiplyQuaternions(parentW, r.local);
      bone.quaternion.copy(_q.copy(parentW).invert().multiply(r.world));
      for (const c of bone.children) if (c.isBone) walk(c, r.world);
    };
    walk(M.hips, M.parentQ);
    // 엉덩이 높이 · 앞뒤 (인형 다리 길이 대신 모델 다리 길이 비율로)
    const k = M.hipRest.y / HIP_H;
    _a.set(M.hipRest.x, M.hipRest.y + this.cur.hipY * k, M.hipRest.z + this.cur.fwd * k).applyMatrix4(M.parentInv);
    M.hips.position.copy(_a);
  }

  // keys: [{ t: 초, p: 자세, e?: 'in'|'out'|'lin' }]. 지금 자세에서 시작
  // near: true 인 키는 바로 앞 키와 가장 가까운 각도로 맞춤 (한 바퀴 돈 뒤 서기로 돌아올 때 거꾸로 풀리지 않게)
  play(keys, loop = false) {
    const snap = P(this.cur);
    for (const j of JOINTS) for (let i = 0; i < 3; i++) snap[j][i] = wrap(snap[j][i]);
    const list = [{ t: 0, p: snap }];
    for (const k of keys) {
      if (k.near) {
        const prev = list[list.length - 1].p, p = P(k.p);
        for (const j of JOINTS) for (let i = 0; i < 3; i++) p[j][i] = prev[j][i] + wrap(p[j][i] - prev[j][i]);
        list.push({ ...k, p });
      } else list.push(k);
    }
    this.track = { keys: list, time: 0, loop, dur: keys[keys.length - 1].t };
  }
  stop() {
    this.track = null;
    for (const j of JOINTS) for (let i = 0; i < 3; i++) this.cur[j][i] = wrap(this.cur[j][i]);
  }

  // procPose: 동작이 없을 때 따라갈 자세 (서기 · 걷기 · 앉기 등)
  update(dt, procPose) {
    if (this.clip) this.clip.t += dt;
    if (this.model?.fade > 0) this.model.fade -= dt;
    if (this.track) {
      const tr = this.track;
      tr.time += dt;
      let t = tr.time;
      if (tr.loop) {
        const span = tr.dur - tr.keys[1].t;
        if (t > tr.dur) t = tr.keys[1].t + ((t - tr.keys[1].t) % span);
      } else if (t > tr.dur) t = tr.dur;
      const k = tr.keys;
      let i = 0;
      while (i < k.length - 2 && t > k[i + 1].t) i++;
      const a = k[i], b = k[i + 1];
      let u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
      u = Math.min(1, Math.max(0, u));
      const e = b.e ?? "out";
      if (e === "out") u = u * (2 - u);
      else if (e === "in") u = u * u;
      else if (e === "io") u = u * u * (3 - 2 * u);
      lerpPose(a.p, b.p, u, this.cur);
    } else if (procPose) {
      lerpPose(this.cur, procPose, 1 - Math.exp(-dt * this.blend), this.cur);
    }
    this.apply();
  }

  apply() {
    const p = this.cur, J = this.j;
    for (const j of JOINTS) J[j].rotation.set(p[j][0], p[j][1], p[j][2]);
    // 발바닥을 땅과 나란하게 (flat=1 이면 완전히, 0 이면 자세값 그대로)
    for (const L of ["L", "R"]) {
      const sum = p.hips[0] + p["thigh" + L][0] + p["shin" + L][0];
      J["foot" + L].rotation.x = p["foot" + L][0] + -sum * p.flat;
    }
    J.hips.position.set(0, HIP_H + p.hipY, p.fwd);
    if (this.model) {
      this.clip ? this.driveClip() : this.drive();
      const M = this.model;
      if (M.fade > 0) {                       // 앞 자세와 섞기
        const u = 1 - M.fade / M.fadeDur, e = u * u * (3 - 2 * u);
        M.list.forEach((b, i) => b.quaternion.slerpQuaternions(M.snap[i], b.quaternion, e));
        M.hips.position.lerpVectors(M.snapHip, M.hips.position, e);
      }
      if (this.clip?.reach) this.applyReach(this.clip.reach, this.clipTime());
      if (this.clip?.wrist) this.applyWrist(this.clip.wrist, this.clipTime());
    }
  }

  // 손목 펴기: 손 방향(손 → 가운뎃손가락 뿌리)을 팔뚝 방향과 일자로 (wrist = { RightHand: [[시간, 0~1], ...] })
  applyWrist(W, t) {
    const B = this.model.bones;
    for (const [n, keys] of Object.entries(W)) {
      const w = keyAt(keys, t), hand = B[n], side = n.replace("Hand", "");
      const fo = B[side + "ForeArm"], mid = B[n + "Middle1"];
      if (!(w > 0) || !hand || !fo || !mid) continue;
      hand.updateMatrixWorld(true);
      const f = hand.getWorldPosition(new THREE.Vector3()).sub(fo.getWorldPosition(_a)).normalize();
      const h = mid.getWorldPosition(new THREE.Vector3()).sub(hand.getWorldPosition(_b)).normalize();
      const q = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(h, f), w);
      const pw = hand.parent.getWorldQuaternion(new THREE.Quaternion());
      hand.quaternion.copy(pw.clone().invert().multiply(q.multiply(pw.multiply(hand.quaternion))));
      hand.updateMatrixWorld(true);
    }
  }

  // 손가락 끝을 목표 지점에 맞추고, 손 · 팔뚝이 몸통 · 목 · 머리 안으로 들어가지 않게 (2026-12-08 경동맥 키스)
  // reach = { arm, tip, win: [시작, 끝], ramp, keys: [{ name, t0, t1, ramp, bone, off }], body: [{ bone, c, r }] }
  //   win 동안은 늘 켜짐: 맞출 지점이 없으면 동작 그대로의 손가락 끝을 목표로 하되 몸 밖으로만 밀어냄
  //   off · c · r = 그 뼈 기준(미터, 키 1.8 기준, 캐릭터 앞 +z · 왼쪽 +x · 위 +y — 뼈가 기울면 같이 기울어짐). body = 타원 덩어리(가운데 c, 반지름 r)
  // 몸 밖으로 빼는 계산(팔꿈치 돌림 · 목표 밀기)은 동작을 처음 틀 때 1/30초마다 미리 해 두고 앞뒤로 부드럽게 고름 (bakeReach)
  //   → 매 순간 따로 고르면 팔꿈치 각도가 칸칸이 튀어 팔이 지지직 떨림 (2026-12-08 사용자)
  reachTarget(R, t) {
    const M = this.model, B = M.bones, tip = B[R.tip];
    const sc = M.holder.parent.getWorldScale(_a).x;
    const T0 = tip.getWorldPosition(new THREE.Vector3());
    const T = new THREE.Vector3(); let sum = 0, miss = 1;
    for (const k of R.keys ?? []) {
      const u = rampW(t, k.t0, k.t1, k.ramp ?? 0.12);
      if (u <= 0 || !B[k.bone]) continue;
      T.addScaledVector(this.boneLocal(k.bone, k.off, sc), u); sum += u; miss *= 1 - u;
    }
    return sum > 0 ? T.divideScalar(sum).lerp(T0, miss) : T0;   // miss = 맞출 지점이 하나도 없는 정도 (꺾임 없이 이어지게)
  }
  boneLocal(n, v, sc) {   // 뼈 기준 위치 → 세계 (처음 자세 → 지금 회전으로 돌림)
    const B = this.model.bones;
    const q = B[n].getWorldQuaternion(new THREE.Quaternion()).multiply(_q.copy(this.model.rest[n].R).invert());
    return new THREE.Vector3(...v).multiplyScalar(sc).applyQuaternion(q).add(B[n].getWorldPosition(new THREE.Vector3()));
  }
  // 손가락 끝을 tg 에: 손은 동작 그대로의 세계 방향을 지키고(손목이 같이 굽음) 손목 자리를 어깨 · 팔꿈치로 맞춤
  //   (손가락 끝을 팔꿈치만으로 맞추면 목을 가리킬 때 팔이 끝까지 접혀서, 그 근처에서 팔꿈치 각이 크게 튀어 지지직 떨림)
  //   swivel = 팔꿈치를 어깨-손목 축으로 더 돌리는 각. 팔이 다 접히거나 다 펴지는 끝은 부드럽게 막음
  solveArm(R, o0, o1, tg, swivel) {
    const B = this.model.bones, up = B[R.arm + "Arm"], fo = B[R.arm + "ForeArm"], hand = B[R.arm + "Hand"], tip = B[R.tip];
    const rotW = (bone, q) => {
      const pw = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      bone.quaternion.copy(pw.clone().invert().multiply(q.multiply(pw.multiply(bone.quaternion))));
      bone.updateMatrixWorld(true);
    };
    up.quaternion.copy(o0); fo.quaternion.copy(o1); up.updateMatrixWorld(true);
    const handQ = hand.getWorldQuaternion(new THREE.Quaternion());
    const W = tg.clone().sub(tip.getWorldPosition(new THREE.Vector3()).sub(hand.getWorldPosition(_b)));   // 손목이 갈 자리
    const S = up.getWorldPosition(new THREE.Vector3()), E = fo.getWorldPosition(new THREE.Vector3()), H = hand.getWorldPosition(new THREE.Vector3());
    const a = S.distanceTo(E), b = E.distanceTo(H), K = 0.025 * (a + b);
    const sp = (x) => K * Math.log1p(Math.exp(x / K));
    let d = S.distanceTo(W);
    const lo = Math.abs(a - b) + 0.05 * (a + b), hi = (a + b) * 0.985;
    d = lo + sp(d - lo); d = hi - sp(hi - d);
    const es = S.clone().sub(E), eh = H.clone().sub(E), n = es.clone().cross(eh);
    if (n.lengthSq() > 1e-10) rotW(fo, new THREE.Quaternion().setFromAxisAngle(n.normalize(), Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - d * d) / (2 * a * b)))) - es.angleTo(eh)));
    rotW(up, new THREE.Quaternion().setFromUnitVectors(hand.getWorldPosition(new THREE.Vector3()).sub(S).normalize(), W.clone().sub(S).normalize()));
    if (swivel) rotW(up, new THREE.Quaternion().setFromAxisAngle(W.clone().sub(S).normalize(), swivel));
    hand.quaternion.copy(fo.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(handQ));   // 손 방향은 동작 그대로
    hand.updateMatrixWorld(true);
  }
  // 미리 계산: 1/30초마다 { 팔꿈치 돌림, 목표 고침(몸 기준) } → 앞뒤 고르게
  bakeReach(R) {
    const id = this.def?.id ?? "x";
    R._bake ??= {};
    if (R._bake[id]) return R._bake[id];
    const M = this.model, B = M.bones, k = this.clip;
    const up = B[R.arm + "Arm"], fo = B[R.arm + "ForeArm"], hand = B[R.arm + "Hand"];
    const fingers = M.list.filter((b) => b.userData.n.startsWith(R.arm + "Hand") && b !== hand);
    const r0 = R.ramp ?? 0.1, a0 = Math.max(0, (R.win?.[0] ?? 0) - r0), a1 = Math.min(k.c.dur, (R.win?.[1] ?? k.c.dur) + r0);
    const FPS = 30, N = Math.ceil((a1 - a0) * FPS) + 1;
    const keepW = k.warp, keepT = k.t;
    const sw = [], cv = [];
    const qi = new THREE.Quaternion(), l = new THREE.Vector3();
    let prev = 0;
    for (let f = 0; f < N; f++) {
      const t = a0 + f / FPS;
      k.warp = [[0, t], [1, t]]; k.t = 0;
      M.holder.parent.updateMatrixWorld(true);
      this.driveClip();
      M.holder.parent.updateMatrixWorld(true);
      const sc = M.holder.parent.getWorldScale(_a).x;
      const body = (R.body ?? []).filter((b) => B[b.bone]).map((b) => ({ c: this.boneLocal(b.bone, b.c, sc), q: B[b.bone].getWorldQuaternion(new THREE.Quaternion()).multiply(_q.copy(M.rest[b.bone].R).invert()), r: b.r.map((x) => (x + (R.margin ?? 0.012)) * sc) }));
      const pushOut = (v) => {
        let best = null, bd = 0;
        for (const b of body) {
          l.copy(v).sub(b.c).applyQuaternion(qi.copy(b.q).invert());
          const g = (l.x / b.r[0]) ** 2 + (l.y / b.r[1]) ** 2 + (l.z / b.r[2]) ** 2;
          if (g >= 1) continue;
          const dd = l.clone().multiplyScalar(1 / Math.sqrt(Math.max(g, 1e-6)) - 1).applyQuaternion(b.q);
          if (dd.length() > bd) { bd = dd.length(); best = dd; }
        }
        return best;
      };
      const probe = () => {
        const pts = [hand.getWorldPosition(new THREE.Vector3()), fo.getWorldPosition(new THREE.Vector3()).lerp(hand.getWorldPosition(_b), 0.5), ...fingers.map((b) => b.getWorldPosition(new THREE.Vector3()))];
        let tot = 0, worst = null, wd = 0;
        for (const v of pts) { const dd = pushOut(v); if (dd) { tot += dd.length(); if (dd.length() > wd) { wd = dd.length(); worst = dd; } } }
        return { tot, worst };
      };
      const o0 = up.quaternion.clone(), o1 = fo.quaternion.clone(), o2 = hand.quaternion.clone();
      const T = this.reachTarget(R, t), Tst = T.clone();
      // 팔꿈치 각: 앞 칸 각을 조금씩 0 으로 되돌린 값에 가까운 것부터 → 안 빠지는 첫 각 (칸끼리 이어지게)
      const home = prev * 0.85;
      const C = []; for (let s = -1.2; s <= 1.2001; s += 0.1) C.push(+s.toFixed(2));
      C.sort((x, y) => Math.abs(x - home) - Math.abs(y - home));
      let pick = home;
      for (let it = 0; it < 6; it++) {
        const tp = pushOut(T); if (tp) T.add(tp);
        let best = null;
        for (const s of [home, ...C]) {
          hand.quaternion.copy(o2);
          this.solveArm(R, o0, o1, T, s);
          const r = probe();
          const cost = r.tot + Math.abs(s - home) * 0.004;
          if (r.tot === 0) { best = { s, ...r, cost }; break; }
          if (!best || cost < best.cost) best = { s, ...r, cost };
        }
        pick = best.s;
        if (best.tot === 0) break;
        T.add(best.worst);
      }
      prev = pick;
      up.quaternion.copy(o0); fo.quaternion.copy(o1); hand.quaternion.copy(o2);
      const bq = M.holder.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      sw.push(pick); cv.push(T.sub(Tst).applyQuaternion(bq).divideScalar(sc));
    }
    k.warp = keepW; k.t = keepT; k.hip0 = null;
    // 앞뒤 ±4칸(약 0.13초) 고르게
    const W = [1, 2, 3, 4, 5, 4, 3, 2, 1];
    const smooth = (get) => Array.from({ length: N }, (_, i) => { let s = 0, ws = 0; W.forEach((w, j) => { const x = i + j - 4; if (x >= 0 && x < N) { s += get(x) * w; ws += w; } }); return s / ws; });
    const out = { a0, fps: FPS, n: N, sw: smooth((i) => sw[i]), cx: smooth((i) => cv[i].x), cy: smooth((i) => cv[i].y), cz: smooth((i) => cv[i].z) };
    // 고르면서 짧게 파묻히던 곳이 다시 생김 → 고른 값으로 다시 재서 모자란 만큼 더 밀고(앞뒤 2칸 중 가장 큰 값), 작게 고르기를 2번
    const W2 = [1, 2, 3, 2, 1];
    for (let pass = 0; pass < 2; pass++) {
      const ex = [];
      for (let f = 0; f < N; f++) {
        const t = a0 + f / FPS;
        k.warp = [[0, t], [1, t]]; k.t = 0;
        M.holder.parent.updateMatrixWorld(true);
        this.driveClip();
        M.holder.parent.updateMatrixWorld(true);
        const sc = M.holder.parent.getWorldScale(_a).x, bw = M.holder.parent.getWorldQuaternion(new THREE.Quaternion());
        const body = (R.body ?? []).filter((b) => B[b.bone]).map((b) => ({ c: this.boneLocal(b.bone, b.c, sc), q: B[b.bone].getWorldQuaternion(new THREE.Quaternion()).multiply(_q.copy(M.rest[b.bone].R).invert()), r: b.r.map((x) => (x + (R.margin ?? 0.012)) * sc) }));
        const o0 = up.quaternion.clone(), o1 = fo.quaternion.clone(), o2 = hand.quaternion.clone();
        const T = this.reachTarget(R, t).add(new THREE.Vector3(out.cx[f], out.cy[f], out.cz[f]).multiplyScalar(sc).applyQuaternion(bw)), T1 = T.clone();
        for (let it = 0; it < 5; it++) {
          hand.quaternion.copy(o2);
          this.solveArm(R, o0, o1, T, out.sw[f]);
          let worst = null, wd = 0;
          for (const v of [hand.getWorldPosition(new THREE.Vector3()), fo.getWorldPosition(new THREE.Vector3()).lerp(hand.getWorldPosition(_b), 0.5), ...fingers.map((b) => b.getWorldPosition(new THREE.Vector3()))]) {
            for (const b of body) {
              l.copy(v).sub(b.c).applyQuaternion(qi.copy(b.q).invert());
              const g = (l.x / b.r[0]) ** 2 + (l.y / b.r[1]) ** 2 + (l.z / b.r[2]) ** 2;
              if (g >= 1) continue;
              const dd = l.clone().multiplyScalar(1 / Math.sqrt(Math.max(g, 1e-6)) - 1).applyQuaternion(b.q);
              if (dd.length() > wd) { wd = dd.length(); worst = dd; }
            }
          }
          if (!worst) break;
          T.add(worst);
        }
        up.quaternion.copy(o0); fo.quaternion.copy(o1); hand.quaternion.copy(o2);
        ex.push(T.sub(T1).applyQuaternion(bw.invert()).divideScalar(sc));
      }
      const big = ex.map((_, i) => { let m = ex[i]; for (let j = i - 2; j <= i + 2; j++) if (ex[j] && ex[j].lengthSq() > m.lengthSq()) m = ex[j]; return m; });
      const sm = (get) => Array.from({ length: N }, (_, i) => { let s2 = 0, ws = 0; W2.forEach((w, j) => { const x = i + j - 2; if (x >= 0 && x < N) { s2 += get(x) * w; ws += w; } }); return s2 / ws; });
      const dx = sm((i) => big[i].x), dy = sm((i) => big[i].y), dz = sm((i) => big[i].z);
      for (let f = 0; f < N; f++) { out.cx[f] += dx[f]; out.cy[f] += dy[f]; out.cz[f] += dz[f]; }
    }
    k.warp = keepW; k.t = keepT; k.hip0 = null;
    R._bake[id] = out;
    return out;
  }
  applyReach(R, t) {
    const M = this.model, B = M.bones;
    const up = B[R.arm + "Arm"], fo = B[R.arm + "ForeArm"], tip = B[R.tip];
    if (!up || !fo || !tip) return;
    const w = R.win ? rampW(t, R.win[0], R.win[1], R.ramp ?? 0.1) : 1;
    if (w <= 0) return;
    const bk = R._bake?.[this.def?.id ?? "x"];
    if (!bk) return;                                        // setClip 이 미리 계산해 둠
    M.holder.parent.updateMatrixWorld(true);
    const sc = M.holder.parent.getWorldScale(_a).x;
    const x = Math.min(bk.n - 1, Math.max(0, (t - bk.a0) * bk.fps)), i0 = Math.floor(x), i1 = Math.min(bk.n - 1, i0 + 1), u = x - i0;
    const L = (a) => a[i0] + (a[i1] - a[i0]) * u;
    const T = this.reachTarget(R, t).add(new THREE.Vector3(L(bk.cx), L(bk.cy), L(bk.cz)).multiplyScalar(sc).applyQuaternion(M.holder.parent.getWorldQuaternion(new THREE.Quaternion())));
    const hand = B[R.arm + "Hand"];
    const o0 = up.quaternion.clone(), o1 = fo.quaternion.clone(), o2 = hand.quaternion.clone();
    this.solveArm(R, o0, o1, T, L(bk.sw));
    up.quaternion.slerpQuaternions(o0, up.quaternion.clone(), w);
    fo.quaternion.slerpQuaternions(o1, fo.quaternion.clone(), w);
    hand.quaternion.slerpQuaternions(o2, hand.quaternion.clone(), w);
    up.updateMatrixWorld(true);
  }

  // 세계 좌표: 머리 위 (글자 띄울 곳)
  headTop(out = new THREE.Vector3()) {
    this.head.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(this.head.matrixWorld).add(new THREE.Vector3(0, (this.headUp ?? 0.35) * this.scale, 0));
  }
}
