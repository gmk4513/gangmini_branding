// 정상수 3D 모델 (Tripo, Mixamo 뼈대) + 동작.
//
// - 서 있기 · 걷기 · 달리기 · 점프: Tripo 프리셋 동작 (assets/chars/anims.glb — 숨바꼭질 프로젝트에서 동작만 뽑은 것)
// - 앉기 · 주먹 · 카포에라 · 비보잉 · 이모션: Mixamo FBX (assets/chars/mixamo/, 2026-11-24 받음)
//   → 모두 js/retarget.js 로 정상수 뼈대에 옮겨 붙인다 (뼈 방향을 맞춰서, 빗장뼈는 기본 자세 그대로)
// - 동작 파일이 없는 기술은 js/rig.js 의 손으로 짠 동작(보이지 않는 인형)을 따라 한다 (applyProc)
// - 공격 · 이모션 동작은 게임 시계(act.t)로 직접 시간을 맞춘다 → 맞는 순간이 동작의 타격 프레임과 같다
// - 걷거나 뛰면서 때려도 서서 때릴 때와 같은 동작 (2026-11-24 사용자 요청 — 윗몸만 따로 하면 고개 · 팔이 틀어졌다)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { retargetClip } from "./retarget.js?v=20261130125640";

export const HEIGHT = 1.88;           // 게임 속 정상수 키 (m). 2026-11-25 사용자: 사람이 조금 작아 보임 → 1.8 → 1.88
const RIG_HIP = 0.95, RIG_H = 1.88;   // rig.js 인형의 엉덩이 높이 · 키
const M = (n) => `assets/chars/mixamo/${n}.fbx`;
const MIXAMO = {
  crouch_idle: M("crouch_idle"), crouch_walk: M("crouch_walk"),
  jab: M("jab"), cross: M("cross"), hook: M("hook"),                  // Lead Jab · Cross Punch · Hook Punch
  meialua: M("meialua"), armada: M("armada"),                        // Meia Lua De Compasso · Armada
  flair: M("flair"), freeze: M("freeze"),                            // Flair (윈드밀 대신) · Breakdance Freeze Var 1
  zombie_punch: M("zombie_punch"),                                    // Zombie Punching (뛰면서 첫 주먹 후보 b)
  bow: M("bow"), dance: M("dance"),                                  // Quick Formal Bow (90도 인사) · Hip Hop Dancing (1번 임시)
  swagger_walk: M("swagger_walk"),                                    // Swagger Walk (In Place) — 걷기 (2026-11-25 사용자가 고름)
  electrocuted: M("electrocuted"), getup_back: M("getup_back"),       // 테이저건: Being Electrocuted → Getting Up From Back (2026-11-25)
  uppercut: M("uppercut"),                                            // 이모션 5: Mixamo Uppercut (2026-11-26 사용자가 고름 — 예전 두 손 밀기 자세 대신)
  // 이모션 1 "L을 가져가" (2026-11-27): 춤 영상(유튜브 쇼츠 18.3~31.2초)을 DeepMotion Animate 3D 로 T자세 정상수 뼈대에 바로 뽑은 것 (GLB)
  ltakeit: "assets/chars/mixamo/ltakeit.glb",
};
// 걷기 동작 빠르기: 이동 3.0m/s 일 때 몇 배로 돌릴지 (발이 미끄러지지 않게 잰 값)
let WALK_RATE = 1.55 * 2.4 / 3.0;   // 걷기 2.4m/s 일 때 동작 빠르기 (예전 걷기)
// Swagger Walk: 발이 안 미끄러지려면 2.4m/s 에 1.66배지만 너무 빨라 부자연스러워서(2026-11-25 사용자) 1.3배로 낮춤 — 발은 조금 미끄러짐
const SWAGGER_RATE = 1.3;
// 게임 기술 · 이모션 이름 → 동작 이름, 빠르기
export const ACT_CLIP = { jab: "jab", cross: "cross", hook: "hook", meialua: "meialua", armada: "armada", windmill: "flair", runhook_a: "hook", runhook_b: "zombie_punch" };
export const ACT_RATE = { jab: 1.5, cross: 1.5, hook: 1.4, meialua: 1.3, armada: 1.3, windmill: 1.1, runhook_a: 1.3, runhook_b: 1.2 };
export const EMOTE_CLIP = { dance: "dance", ltakeit: "ltakeit", bow: "bow", freeze: "freeze", stun: "electrocuted", push: "uppercut" };
export const UPPERCUT_RATE = 1.15;   // 어퍼컷 빠르기
// 테이저건에 맞음 (2026-11-25 사용자: 경련 일으키며 쓰러졌다가 다시 일어나기). Mixamo Being Electrocuted 는 0~4.2초 서서 경련, 4.2~6.5초 쓰러짐 →
// 경련 0.3~4.2초를 2배로(1.95초) · 쓰러짐 4.2~6.6초를 1.5배로(1.6초) · 0.35초 누움 · Getting Up 2.0~5.9초를 2배로(1.95초) = 약 5.9초
// (2026-11-26 사용자: 쓰러지고 일어나는 게 조금 느림) 쓰러짐 1.6 → 1.1초(2.2배), 누움 0.35 → 0.15초, 일어남 1.95 → 1.3초(3배) = 약 4.5초
export const STUN_TOTAL = 4.5;
function stunTimeline(t) {
  if (t < 1.95) return ["electrocuted", 0.3 + t * 2.0];
  if (t < 3.04) return ["electrocuted", 4.2 + (t - 1.95) * 2.2];
  if (t < 3.19) return ["electrocuted", 6.6];
  return ["getup_back", Math.min(5.9, 2.0 + (t - 3.19) * 3.0)];
}
export const PUSH_HIT_T = 0.45;   // 어퍼컷 동작을 못 읽었을 때 맞는 순간 (보통은 동작에서 잰 값, player.js)
const BOW_DEG = 70;                                                   // 90도 인사가 가장 깊을 때 허리 각도 (2026-11-25 80 → 70, 사용자: 과함)
const LOWER = /(Hips|UpLeg|Leg|Foot|Toe)/;                            // 아랫몸 뼈
const UPPER = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;                 // 윗몸 뼈

// Tripo 모델에는 동작이 움직이지 않는 'neutral_bone' 에 붙은 점이 몇 개 있다 → 누우면 그 점만 서 있던 높이에 남아
// 몸에서 위로 검은 가시처럼 뻗었다 (2026-11-26 사용자: 쓰러진 경찰 몸 위 검은 가시). 그 점들을 가장 가까운 진짜 뼈로 옮겨 붙인다
export function fixNeutralBones(root) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const bones = o.skeleton.bones, bad = bones.map((b) => /neutral/i.test(b.name));
    if (!bad.some((x) => x)) return;
    const bp = o.skeleton.boneInverses.map((m) => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()));
    const P = o.geometry.attributes.position, SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight;
    const v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      let badW = 0;
      for (let k = 0; k < 4; k++) if (bad[SI.getComponent(i, k)] && SW.getComponent(i, k) > 0) badW += SW.getComponent(i, k);
      if (badW <= 0) continue;
      v.fromBufferAttribute(P, i).applyMatrix4(o.bindMatrix);
      let best = -1, bd = 1e9;
      bp.forEach((p, j) => { if (!bad[j]) { const d = p.distanceToSquared(v); if (d < bd) { bd = d; best = j; } } });
      for (let k = 0; k < 4; k++) if (bad[SI.getComponent(i, k)]) { SI.setComponent(i, k, best); }
    }
    SI.needsUpdate = true;
  });
}

// 동작 파일(anims.glb · Mixamo FBX)은 한 번만 받아 두고, 다른 정상수 모델(V 키로 바꾸기)에도 다시 옮겨 붙인다
let RAW = null;
// file = assets/chars/<file>.glb (sangsu = 처음 모델, sangsu2 = 2026-11-26 새 3면도로 만든 모델)
export async function loadAvatar(onProgress, file = "sangsu") {
  const gl = new GLTFLoader(), fbx = new FBXLoader();
  const files = [`assets/chars/${file}.glb`, ...(RAW ? [] : ["assets/chars/anims.glb", ...Object.values(MIXAMO)])];
  const got = files.map(() => [0, 0]);
  const prog = (i) => (e) => { got[i] = [e.loaded, e.total || e.loaded]; if (onProgress) onProgress(got.reduce((s, g) => s + g[0], 0), got.reduce((s, g) => s + g[1], 0)); };
  const res = await Promise.all(files.map((u, i) =>
    (u.endsWith(".fbx") ? fbx : gl).loadAsync(u, prog(i)).catch((e) => { console.warn("[avatar] 못 읽음", u, e); return null; })));
  const model = res[0];
  if (!RAW) RAW = { anims: res[1], fbxs: res.slice(2) };
  const { anims, fbxs } = RAW;
  if (!model) throw new Error("정상수 모델을 못 읽음");
  const root = model.scene;
  fixNeutralBones(root);
  const clips = {};
  // 빗장뼈(Shoulder)는 정상수 기본 자세 그대로 — 다른 캐릭터 동작을 그대로 옮기면 어깨가 안으로 접혀 좁아 보인다 (2026-11-24)
  const KEEP = /Shoulder$/;
  if (anims) for (const c of anims.animations) {
    try { clips[c.name] = retargetClip(anims.scene, c, root, c.name, 30, KEEP); } catch (e) { console.warn("[avatar] 동작 못 옮김", c.name, e); }
  }
  Object.keys(MIXAMO).forEach((k, i) => {
    const f = fbxs[i];
    if (f && f.animations[0]) try { clips[k] = retargetClip(f.scene || f, f.animations[0], root, k, 30, KEEP); } catch (e) { console.warn("[avatar] Mixamo 못 옮김", k, e); }
  });
  return new Avatar(root, clips);
}

// 제자리 동작인데 엉덩이가 앞뒤 · 옆으로 밀린 것을 바로잡는다 (높이 흔들림만 남김). 점프는 높이도 고정 (게임이 몸을 띄움)
function fixClip(clip, rest) {
  for (const t of clip.tracks) {
    if (!/Hips\.position$/.test(t.name)) continue;
    const v = t.values;
    for (let i = 0; i < v.length; i += 3) {
      v[i] = rest.x; v[i + 2] = rest.z;
      if (clip.name === "jump") v[i + 1] = rest.y;
    }
  }
  return clip;
}
// 일부 뼈 트랙만 남긴 동작
function partClip(clip, re, name) {
  const c = clip.clone();
  c.name = name;
  c.tracks = c.tracks.filter((t) => re.test(t.name.split(".")[0]));
  return c;
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();

export class Avatar {
  constructor(root, clips) {
    this.obj = new THREE.Group();
    this.model = root;
    // 키를 재서 1.8m 로 맞추고 발바닥을 0 에
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root, true);
    const s = HEIGHT / (box.max.y - box.min.y);
    root.scale.setScalar(s);
    root.position.y = -box.min.y * s;
    this.obj.add(root);
    this.mats = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;    // 동작으로 몸이 처음 상자 밖으로 나가도 사라지지 않게
      const m = o.material;
      if (m) { m.roughness = 0.85; m.metalness = 0; }   // Tripo 기본 0.5 는 바지가 가죽처럼 번쩍여서
      // 차 안 실내등 대신: 앉아 있을 때만 그림 색으로 살짝 스스로 빛남 (cabinLight, 2026-11-27 사용자: 차 안이 어두워 잘 안 보임)
      if (m && m.map) { m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0; this.mats.push(m); }
    });
    this.B = {};
    root.traverse((o) => { if (o.isBone) this.B[o.name.replace(/^mixamorig:?/, "")] = o; });
    const hips = this.B.Hips;
    this.hipRest = hips.position.clone();
    // 걷기는 Swagger Walk (사용자가 고름, 2026-11-25). 원래 걷기는 walk_old 로 남겨 둠
    if (clips.swagger_walk) { clips.walk_old = clips.walk; clips.walk = clips.swagger_walk; clips.walk.name = "walk"; delete clips.swagger_walk; WALK_RATE = SWAGGER_RATE; }
    for (const k in clips) fixClip(clips[k], this.hipRest);
    // 점프: Tripo 프리셋은 제자리에서 여러 번 깡충거린다 → 첫 번째 뜀만 (30fps 로 옮겨 붙였으니 14프레임 ≈ 0.46초)
    if (clips.jump) clips.jump = THREE.AnimationUtils.subclip(clips.jump, "jump", 0, 14, 30);
    // 걸으면서 주먹질용: 이동 동작의 아랫몸만 · 주먹 동작의 윗몸만
    for (const k of ["walk", "run", "jump"]) if (clips[k]) clips[k + "_lower"] = partClip(clips[k], LOWER, k + "_lower");
    for (const k of ["jab", "cross", "hook", "uppercut"]) if (clips[k]) clips[k + "_upper"] = partClip(clips[k], UPPER, k + "_upper");
    this.clips = clips;
    this.mixer = new THREE.AnimationMixer(root);
    this.live = new Map();   // 이름 → { a: 동작, w: 지금 무게, target }
    this.w = 0;              // 손으로 짠 동작을 따라 하는 정도 (0 = 동작 파일 그대로)
    this.upper = false;
    this.timing = this.measure();
    this.restQ = {};   // 뼈마다 기본 자세(곧게 선) 회전 — 인사할 때 등 · 목을 곧게 펴는 데 씀
    for (const n in this.B) this.restQ[n] = this.B[n].quaternion.clone();
  }

  // 공격 동작마다 '맞는 순간'(초)을 잰다: 주먹은 손이 앞으로 가장 멀리 나간 때, 발차기는 발이 가장 높은 때
  measure() {
    const out = {};
    const B = this.B, root = this.model;
    const saved = Object.values(B).map((b) => [b, b.position.clone(), b.quaternion.clone()]);
    const mixer = new THREE.AnimationMixer(root);
    for (const [move, name] of Object.entries(ACT_CLIP)) {
      const clip = this.clips[name];
      if (!clip) continue;
      const a = mixer.clipAction(clip); a.play();
      let best = -1e9, bt = 0;
      for (let t = 0; t <= clip.duration; t += 1 / 30) {
        mixer.setTime(t);
        root.updateMatrixWorld(true);
        const hp = B.Hips.getWorldPosition(new THREE.Vector3());
        let score;
        if (move === "jab" || move === "cross" || move === "hook" || move.startsWith("runhook")) {
          score = Math.max(B.LeftHand.getWorldPosition(_v1).z - hp.z, B.RightHand.getWorldPosition(_v2).z - hp.z);
        } else {
          score = Math.max(B.LeftFoot.getWorldPosition(_v1).y, B.RightFoot.getWorldPosition(_v2).y) - hp.y;
        }
        if (score > best) { best = score; bt = t; }
      }
      a.stop(); mixer.uncacheAction(clip);
      out[move] = { hit: bt, dur: clip.duration };
    }
    // 어퍼컷(이모션 5): 손이 가장 높이 올라간 때
    if (this.clips.uppercut) {
      const clip = this.clips.uppercut, a = mixer.clipAction(clip); a.play();
      let best = -1e9, bt = 0;
      for (let t = 0; t <= clip.duration; t += 1 / 30) {
        mixer.setTime(t); root.updateMatrixWorld(true);
        const hy = B.Hips.getWorldPosition(new THREE.Vector3()).y;
        const sc = Math.max(B.LeftHand.getWorldPosition(_v1).y, B.RightHand.getWorldPosition(_v2).y) - hy;
        if (sc > best) { best = sc; bt = t; }
      }
      a.stop(); mixer.uncacheAction(clip);
      out.uppercut = { hit: bt, dur: clip.duration };
    }
    mixer.uncacheRoot(root);
    for (const [b, p, q] of saved) { b.position.copy(p); b.quaternion.copy(q); }
    return out;
  }

  // 몸통이 '앞쪽'으로 숙인 각도 (엉덩이 → 목 이 앞 · 위 평면에서 위쪽과 이루는 각, 앞으로 + · 뒤로 -)
  forwardLean(fwd) {
    this.model.updateMatrixWorld(true);
    const d = this.B.Neck.getWorldPosition(_v1).sub(this.B.Hips.getWorldPosition(_v2));
    return Math.atan2(d.dot(fwd), d.y);
  }
  // 몸통이 앞으로 숙인 각도 (엉덩이 → 목 이 위쪽과 이루는 각, 라디안)
  torsoLean() {
    this.model.updateMatrixWorld(true);
    const d = this.B.Neck.getWorldPosition(_v1).sub(this.B.Hips.getWorldPosition(_v2)).normalize();
    return Math.acos(Math.max(-1, Math.min(1, d.y)));
  }
  // 90도 인사를 더 깊게 (2026-11-25 사용자: 허리를 80도쯤). Mixamo Quick Formal Bow 는 몸통이 12도쯤밖에 안 숙여서,
  // 인사 시간에 맞춘 곡선(숙이기 0.2~0.8초 → 1.6초까지 멈춤 → 2.3초까지 일어나기)으로 목표 각도를 정하고
  // 등을 곧게 편 채 엉덩이 바로 위(Spine)에서 꺾어 ㄱ자로 숙인다
  deepenBow(t) {
    const ss = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    // 천천히 0.8초 내려가서 → 0.1초만 멈췄다가 → 천천히 0.8초 올라온다 (2026-11-25 사용자: 0.5초 → 0.1초). EMOTES[2].dur 도 1.95초로 맞춤
    const e = ss((t - 0.15) / 0.8) * (1 - ss((t - 1.05) / 0.8));
    if (e < 0.001) return;
    // ㄱ자로 (2026-11-25 사용자: U자로 굽지 말고 등을 곧게 편 채 허리에서 딱 꺾기).
    // 1) 동작이 굽힌 등 위쪽 · 목 · 머리를 기본 자세(곧게)로 펴고  2) 엉덩이 바로 위 한 마디(Spine)에서만 꺾어 목표 각도까지
    for (const n of ["Spine1", "Spine2", "Neck", "Head"]) {
      const b = this.B[n];
      if (b) { b.quaternion.slerp(this.restQ[n], e); b.updateMatrixWorld(true); }
    }
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.obj.quaternion);
    const axis = new THREE.Vector3(0, 1, 0).cross(fwd).normalize();   // 이 축으로 + 돌리면 앞으로 숙인다
    const sp = this.B.Spine;
    // 앞으로 숙인 각도만 재서(옆 · 뒤로 기운 건 빼고) 모자란 만큼만 더 숙인다. 뒤로 되돌리지는 않는다
    // (예전엔 방향 없는 각도로 재서, 처음에 살짝 기운 몸을 '뒤로' 고치다가 몇 번 겹쳐 한 프레임에 몸이 휙 튀었다 = 지지직)
    // 목표 = 지금 동작의 기울기에서 BOW_DEG 까지 e 만큼 (처음 · 끝에서 이어지게 — 서 있을 때 살짝 뒤로 기운 걸 한 번에 메우면 휙 튀었다)
    const L0 = this.forwardLean(fwd);
    const target = L0 + e * (THREE.MathUtils.degToRad(BOW_DEG) - L0);
    for (let it = 0; it < 3; it++) {
      const extra = target - this.forwardLean(fwd);
      if (extra <= 0.005) break;
      const w = sp.getWorldQuaternion(_q1).premultiply(_q3.setFromAxisAngle(axis, extra));
      sp.quaternion.copy(sp.parent.getWorldQuaternion(_q2).invert().multiply(w));
      sp.updateMatrixWorld(true);
    }
    // 팔은 몸통에 붙인 채 (2026-11-25 사용자: 팔을 땅으로 늘어뜨리지도, 몸통 따라 뒤로 들리지도 말고 몸에 붙여서 허리만 숙이기).
    // 위팔은 몸통 옆면을 따라 어깨 → 엉덩이 쪽, 아래팔은 허벅지 쪽으로
    const torsoDown = this.B.Hips.getWorldPosition(new THREE.Vector3()).sub(this.B.Neck.getWorldPosition(new THREE.Vector3())).normalize();
    const foreDir = torsoDown.clone().multiplyScalar(0.75).add(new THREE.Vector3(0, -0.25, 0)).normalize();
    for (const [up, lo, hand] of [["LeftArm", "LeftForeArm", "LeftHand"], ["RightArm", "RightForeArm", "RightHand"]]) {
      const a = this.B[up].getWorldPosition(new THREE.Vector3());
      this.aim(this.B[up], this.B[lo], a, a.clone().add(torsoDown), e);
      const l = this.B[lo].getWorldPosition(new THREE.Vector3());
      this.aim(this.B[lo], this.B[hand], l, l.clone().add(foreDir), e);
    }
  }

  // 이 공격 · 이모션을 동작 파일로 하는지 (아니면 손으로 짠 동작)
  clipFor(act, emote) {
    if (act) { const n = ACT_CLIP[act.name]; return n && this.clips[n] ? n : null; }
    if (emote) { let n = EMOTE_CLIP[emote.name]; if (n && !this.clips[n] && emote.name === "ltakeit") n = "dance"; return n && this.clips[n] ? n : null; }   // "L을 가져가" 를 못 읽으면 Hip Hop Dancing
    return null;
  }

  action(name) {
    let e = this.live.get(name);
    if (!e) {
      const a = this.mixer.clipAction(this.clips[name]);
      e = { a, w: 0, target: 0 };
      this.live.set(name, e);
    }
    return e;
  }

  // want: 이름 → { rate, once, time }. 무게는 매 프레임 부드럽게 옮겨 간다
  blend(dt, want, speed) {
    for (const [name, o] of want) {
      if (!this.clips[name]) continue;
      const e = this.action(name);
      const fresh = e.target === 0 && e.w < 0.02;
      if (!e.a.isRunning() || fresh) {
        e.a.reset();
        if (o.once) { e.a.setLoop(THREE.LoopOnce, 1); e.a.clampWhenFinished = true; } else e.a.setLoop(THREE.LoopRepeat, Infinity);
        // 걷기 ↔ 걷기(아랫몸만) 바꿀 때 발걸음이 끊기지 않게 같은 시간에서 시작
        const twin = name.endsWith("_lower") ? name.slice(0, -6) : name + "_lower";
        const te = this.live.get(twin);
        if (te && te.w > 0.02) e.a.time = te.a.time;
        e.a.play();
      }
      e.target = 1;
      if (o.time !== undefined) { e.a.time = Math.min(o.time, this.clips[name].duration - 1e-3); e.a.timeScale = 0; }
      else e.a.timeScale = o.rate ?? 1;
    }
    const k = 1 - Math.exp(-speed * dt);
    for (const [name, e] of this.live) {
      if (!want.has(name)) e.target = 0;
      e.w += (e.target - e.w) * k;
      if (e.target === 0 && e.w < 0.01) { e.a.stop(); e.w = 0; this.live.delete(name); continue; }
      e.a.setEffectiveWeight(e.w);
    }
  }

  // s = { mv, v, mode: "none"|"upper"|"full", airMove, act: {name,t,...}, emote: {name,t} }, rig = 손으로 짠 인형
  update(dt, s, rig) {
    const v = s.v;
    let base, rate = 1, once = false;
    // 점프: 서 있다가 뛰면 점프 동작, 걷거나 뛰다가 뛰면 그 자세 그대로 (2026-11-24 사용자 요청)
    if (s.mv === "air" && s.airMove) { base = s.airMove; rate = s.airMove === "run" ? 0.7 : 0.8; }
    else if (s.mv === "air") { base = "jump"; rate = 0.75; once = true; }
    else if (s.mv === "ride") base = this.clips.sit ? "sit" : "crouch_idle";   // 오토바이에 앉아 있기
    else if (s.mv === "crouch") base = this.clips.crouch_idle ? "crouch_idle" : "standing_relax";
    else if (s.mv === "crouchWalk") { base = this.clips.crouch_walk ? "crouch_walk" : "walk"; rate = Math.max(0.5, v * 0.89); }
    else if (s.mv === "run") { base = "run"; rate = Math.max(0.6, v / 5.6); }
    else if (s.mv === "walk") { base = "walk"; rate = Math.max(0.5, WALK_RATE * v / 2.4); }
    else base = "standing_relax";

    const want = new Map();
    let pushUp = false;
    const clip = this.clipFor(s.act, s.emote);
    let proc = s.mode;
    if (clip && s.act) {
      const t = (s.act.clipStart || 0) + s.act.t * (ACT_RATE[s.act.name] || 1);
      if (s.mode === "upper" && this.clips[clip + "_upper"]) {
        want.set(clip + "_upper", { time: t });
        want.set(this.clips[base + "_lower"] ? base + "_lower" : base, { rate, once });
      } else want.set(clip, { time: t });
      proc = "none";
    } else if (clip && s.emote && s.emote.name === "stun") {
      const [n, tt] = stunTimeline(s.emote.t);
      if (this.clips[n]) want.set(n, { time: Math.min(tt, this.clips[n].duration - 0.01) });
      proc = "none";
    } else if (clip && s.emote && s.emote.name === "push") {
      // 어퍼컷: 걷거나 뛰는 중이면 윗몸만, 다리는 걷기 그대로 (2026-11-26 사용자: 걸어가면서도)
      pushUp = (s.mv === "walk" || s.mv === "run") && this.clips[clip + "_upper"] && this.clips[base + "_lower"];
      const tt = Math.min(s.emote.t * UPPERCUT_RATE, this.clips[clip].duration - 0.01);
      if (pushUp) { want.set(base + "_lower", { rate, once }); want.set(clip + "_upper", { time: tt }); } else want.set(clip, { time: tt });
      proc = "none";
    } else if (clip && s.emote) {
      const d = this.clips[clip].duration;
      want.set(clip, { time: s.emote.name === "dance" || s.emote.name === "ltakeit" ? s.emote.t % d : s.emote.t });   // 춤은 되풀이, 인사는 한 번
      proc = "none";
    } else want.set(base, s.hold !== undefined ? { time: s.hold } : { rate, once });   // hold = 그 장면에 멈춤 (슈퍼카: 앞으로 숙인 앉기)
    this.blend(dt, want, s.act || s.emote ? 18 : 10);

    this.mixer.update(dt);
    if (s.emote && s.emote.name === "bow" && clip) this.deepenBow(s.emote.t);

    if (this.onStep && dt > 0) this.feetSteps(dt, s);

    const wantW = proc === "none" ? 0 : 1;
    this.w += (wantW - this.w) * (1 - Math.exp(-(wantW ? 22 : 10) * dt));
    if (proc !== "none") this.upper = proc === "upper";
    // 머리 긁적긁적: 손바닥이 머리 쪽(안쪽)을 보도록 오른 아래팔을 반 바퀴 비튼다 (2026-11-25 사용자: 손바닥이 바깥을 보고 있었다)
    this.foreTwistR = s.emote && s.emote.name === "scratch" ? Math.PI : 0;
    if (this.w > 0.01 && rig) this.applyProc(rig, this.w, this.upper);
  }

  // 발이 땅에 닿는 순간 onStep (숨바꼭질 게임과 같은 방식: 발 높이가 최근 최저점 근처로 내려올 때).
  // 땅에서 걷기 · 달리기 · 앉아 걷기일 때만
  feetSteps(dt, s) {
    const ok = s.mv === "walk" || s.mv === "run" || s.mv === "crouchWalk";
    this.model.updateMatrixWorld(true);
    const base = this.obj.position.y;
    this.fs = this.fs || { LeftFoot: { lo: 1, hi: 0, down: true }, RightFoot: { lo: 1, hi: 0, down: true } };
    for (const f of ["LeftFoot", "RightFoot"]) {
      const b = this.B[f], st = this.fs[f];
      if (!b) continue;
      const y = b.getWorldPosition(_v1).y - base;
      st.lo = Math.min(y, st.lo + (y - st.lo) * Math.min(1, dt * 0.8));
      st.hi = Math.max(y, st.hi - (st.hi - y) * Math.min(1, dt * 0.8));
      const range = st.hi - st.lo;
      if (range < 0.05) { st.down = true; continue; }
      if (!st.down && y < st.lo + range * 0.25) { st.down = true; if (ok) this.onStep(s.mv); }
      else if (st.down && y > st.lo + range * 0.45) st.down = false;
    }
  }

  // 손으로 짠 인형이 가리키는 방향대로 모델 뼈를 돌린다 (부모 → 자식 순서)
  applyProc(rig, w, upper) {
    const B = this.B, J = rig.j;
    rig.obj.position.copy(this.obj.position);
    rig.obj.quaternion.copy(this.obj.quaternion);
    rig.obj.updateMatrixWorld(true);
    this.obj.updateMatrixWorld(true);
    const P = (joint, x = 0, y = 0, z = 0) => J[joint].localToWorld(new THREE.Vector3(x, y, z));
    if (!upper) {
      // 엉덩이 높이 (쭈그리기 · 윈드밀 · 프리즈)
      const hips = B.Hips;
      const dy = (rig.cur.hipY - RIG_HIP) * (HEIGHT / RIG_H) * w;
      const wp = hips.getWorldPosition(_v3);
      wp.y += dy;
      hips.position.copy(hips.parent.worldToLocal(wp));
      hips.updateMatrixWorld(true);
      this.aim(B.Hips, B.Spine, P("hips"), P("spine"), w);
    }
    this.aim(B.Spine, B.Neck, P("spine"), P("spine", 0, 0.6, 0), w, rig.cur.spY);
    this.aim(B.LeftArm, B.LeftForeArm, P("shL"), P("elL"), w);
    this.aim(B.LeftForeArm, B.LeftHand, P("elL"), P("elL", 0, -0.29, 0), w);
    this.aim(B.RightArm, B.RightForeArm, P("shR"), P("elR"), w);
    this.aim(B.RightForeArm, B.RightHand, P("elR"), P("elR", 0, -0.29, 0), w, this.foreTwistR || 0);
    if (!upper) {
      this.aim(B.LeftUpLeg, B.LeftLeg, P("thL"), P("knL"), w);
      this.aim(B.LeftLeg, B.LeftFoot, P("knL"), P("knL", 0, -0.42, 0), w);
      this.aim(B.RightUpLeg, B.RightLeg, P("thR"), P("knR"), w);
      this.aim(B.RightLeg, B.RightFoot, P("knR"), P("knR", 0, -0.42, 0), w);
    }
  }

  // 양손을 월드 위치(손잡이)로 (2026-11-25 사용자: 오토바이 핸들에 양손 올리기). 어깨 → 팔꿈치 → 손 두 마디,
  // 팔꿈치는 아래 · 바깥으로 굽힌다
  cabinLight(k) { if (this._cab === k) return; this._cab = k; for (const m of this.mats) m.emissiveIntensity = k; }

  reachHands(left, right) {
    this.model.updateMatrixWorld(true);
    const up = new THREE.Vector3(0, 1, 0);
    for (const [side, tgt] of [["Left", left], ["Right", right]]) {
      const arm = this.B[side + "Arm"], fore = this.B[side + "ForeArm"], hand = this.B[side + "Hand"];
      if (!arm || !fore || !hand || !tgt) continue;
      const S = arm.getWorldPosition(new THREE.Vector3()), E0 = fore.getWorldPosition(new THREE.Vector3()), H0 = hand.getWorldPosition(new THREE.Vector3());
      const l1 = S.distanceTo(E0), l2 = E0.distanceTo(H0);
      const to = tgt.clone().sub(S); let d = to.length();
      d = Math.min(d, (l1 + l2) * 0.995); to.normalize();
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      // 팔꿈치가 굽는 쪽: 아래 + 몸 바깥쪽
      const out = S.clone().sub(this.obj.position).setY(0).normalize();
      let pole = up.clone().multiplyScalar(-1).add(out.multiplyScalar(0.6));
      pole.sub(to.clone().multiplyScalar(pole.dot(to))).normalize();
      const E = S.clone().addScaledVector(to, a).addScaledVector(pole, h);
      this.aim(arm, fore, S, E, 1);
      fore.updateMatrixWorld(true);
      this.aim(fore, hand, fore.getWorldPosition(new THREE.Vector3()), tgt, 1);
    }
  }

  // bone → child 방향을 a → b 방향으로. twist 가 있으면 그 축으로 더 비튼다 (몸통 돌리기)
  aim(bone, child, a, b, w, twist = 0) {
    if (!bone || !child) return;
    const want = _v1.copy(b).sub(a);
    if (want.lengthSq() < 1e-8) return;
    want.normalize();
    const cur = child.getWorldPosition(_v2).sub(bone.getWorldPosition(_v3));
    if (cur.lengthSq() < 1e-10) return;
    cur.normalize();
    const nw = _q1.setFromUnitVectors(cur, want).multiply(bone.getWorldQuaternion(_q2));
    if (twist) nw.premultiply(_q3.setFromAxisAngle(want, twist));
    const local = bone.parent.getWorldQuaternion(_q2).invert().multiply(nw);
    bone.quaternion.slerp(local, w);
    bone.updateMatrixWorld(true);
  }
}

// 차에 앉은 다리 (2026-11-27 사용자: 차 밑으로 발바닥이 튀어나옴). 앉기 동작은 벤치 높이라 발이 땅까지 내려가서
// 두 마디 IK 로 발목을 차 바닥 위 · 앞(페달 쪽)에 둔다. 무릎은 위 · 앞으로 굽힘. car = 차 Object3D, lx = 자리 옆 위치, up = 경찰차 높이 보정
const _fv = new THREE.Vector3(), _fu = new THREE.Vector3(), _fs = new THREE.Vector3(), _fe = new THREE.Vector3(), _ft = new THREE.Vector3();
export function seatLegs(B, car, lx, lz, up = 0) {
  if (!B || !B.LeftUpLeg) return;
  car.updateMatrixWorld(true);
  const q = car.getWorldQuaternion(new THREE.Quaternion());
  const fwd = _fv.set(0, 0, 1).applyQuaternion(q), upv = _fu.set(0, 1, 0).applyQuaternion(q);
  for (const [side, dx] of [["Left", 0.11], ["Right", -0.11]]) {
    const th = B[side + "UpLeg"], sh = B[side + "Leg"], ft = B[side + "Foot"];
    if (!th || !sh || !ft) continue;
    th.updateMatrixWorld(true);
    const tgt = car.localToWorld(_ft.set(lx + dx, 0.34 + up, lz + 0.62));
    const S = th.getWorldPosition(_fs), l1 = S.distanceTo(sh.getWorldPosition(_fe)), l2 = _fe.distanceTo(ft.getWorldPosition(new THREE.Vector3()));
    const to = tgt.clone().sub(S); let d = to.length();
    d = Math.min(d, (l1 + l2) * 0.995); to.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pole = upv.clone().add(fwd.clone().multiplyScalar(0.4));
    pole.sub(to.clone().multiplyScalar(pole.dot(to))).normalize();
    const E = S.clone().addScaledVector(to, a).addScaledVector(pole, h);
    Avatar.prototype.aim(th, sh, S, E, 1);
    sh.updateMatrixWorld(true);
    Avatar.prototype.aim(sh, ft, sh.getWorldPosition(new THREE.Vector3()), tgt, 1);
  }
}
