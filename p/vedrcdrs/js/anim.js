// Mixamo 동작 (3단계, 2026-12-07). tools/blender/mixamo_bake.py 가 만든 JSON 을 읽는다.
// 동작 = 프레임마다 뼈별 '세계 기준 델타 회전'(X Bot 기본 T자세 → 그 프레임) + 엉덩이 이동(미터).
// 모델에 입힐 때: 우리 뼈를 X Bot 기본 자세 방향으로 맞춘 자세(alignBase) 에 델타를 곱한다 → 뼈 축이 달라도 비틀리지 않음
import * as THREE from "three";

export const ANIMS = { rest: null, clips: {} };

// pack: 게임이 쓰는 동작을 묶은 파일 하나 (tools/pack_anims.py → pack.bin + pack.json, 2026-12-10 파일 가볍게)
//   거기 없는 동작만 낱개 JSON 으로 받음. 확인 페이지는 pack 없이 낱개로
function addClip(n, c) {
  c.name = n;
  c.dur = (c.frames - 1) / c.fps;
  c.idx = Object.fromEntries(c.bones.map((b, i) => [b, i]));
  ANIMS.clips[n] = c;
}
async function loadPack(base) {
  const [meta, bin] = await Promise.all([fetch(base + "pack.json").then((r) => r.json()), fetch(base + "pack.bin").then((r) => r.arrayBuffer())]);
  const I = new Int16Array(bin);
  for (const m of meta.clips) {
    if (ANIMS.clips[m.name]) continue;
    const nb = m.bones.length, q = new Float32Array(m.frames * nb * 4), hip = new Float32Array(m.frames * 3);
    for (let i = 0; i < q.length; i++) q[i] = I[m.qOff + i] / 32767;
    for (let i = 0; i < hip.length; i++) hip[i] = I[m.hipOff + i] / 1000;
    m.q = Array.from({ length: m.frames }, (_, f) => q.subarray(f * nb * 4, (f + 1) * nb * 4));
    m.hip = Array.from({ length: m.frames }, (_, f) => hip.subarray(f * 3, f * 3 + 3));
    addClip(m.name, m);
  }
}
export async function loadAnims(names, base = "assets/anims/", { pack = false } = {}) {
  const get = (n) => fetch(base + n + ".json").then((r) => r.json());
  const [rest] = await Promise.all([ANIMS.rest ?? get("rest"), pack ? loadPack(base).catch((e) => console.warn("동작 묶음 못 받음 — 낱개로", e)) : null]);
  ANIMS.rest = rest;
  await Promise.all(names.map(async (n) => {
    if (ANIMS.clips[n]) return;
    addClip(n, await get(n));
  }));
  return ANIMS;
}

// 모델 뼈마다: X Bot 기본 자세 방향으로 맞춘 세계 회전 (Rig.useModel 이 부름)
const _u = new THREE.Vector3(), _v = new THREE.Vector3();
// 손(LeftHand · RightHand)은 '첫 자식 방향' 이 모델마다 다른 손가락(엄지 등)을 가리켜, 그쪽으로 맞추면 손목이 약 45° 꺾였음
//   (2026-12-09 사용자: 손목이 꺾여 있음 — X Bot 은 Mma Idle 손목 5~11°, 우리 모델 46~52°)
//   → 손목 → 가운뎃손가락 뿌리(방향) + 검지 뿌리 → 새끼 뿌리(손바닥 돌림) 두 방향으로 맞춤. ourHand = { fwd, side } (세계)
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
function frame(fwd, side, m) {
  const z = fwd.clone().normalize(), x = side.clone().addScaledVector(z, -side.dot(z)).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  return m.makeBasis(x, y, z);
}
export function alignBase(n, restWorldQ, ourDir, ourHand) {
  const r = ANIMS.rest?.bones[n];
  const q = restWorldQ.clone();
  const B = ANIMS.rest?.bones, S = n.replace("Hand", "");
  if (ourHand && B?.[n]?.pos && B[n + "Middle1"]?.pos && B[n + "Index1"]?.pos && B[n + "Pinky1"]?.pos) {
    const P = (k) => new THREE.Vector3().fromArray(B[k].pos);
    frame(P(n + "Middle1").sub(P(n)), P(n + "Pinky1").sub(P(n + "Index1")), _m1);
    frame(ourHand.fwd, ourHand.side, _m2);
    return q.premultiply(new THREE.Quaternion().setFromRotationMatrix(_m1.multiply(_m2.transpose())));
  }
  if (r && ourDir) {
    _u.copy(ourDir); _v.fromArray(r.dir);
    q.premultiply(new THREE.Quaternion().setFromUnitVectors(_u, _v));
  }
  return q;
}

// 시간 t 의 뼈 i 델타 회전 → out
const _a = new THREE.Quaternion(), _b = new THREE.Quaternion();
export function sampleQ(c, i, t, out) {
  const f = Math.min(c.frames - 1, Math.max(0, t * c.fps));
  const f0 = Math.floor(f), f1 = Math.min(c.frames - 1, f0 + 1), u = f - f0;
  _a.fromArray(c.q[f0], i * 4); _b.fromArray(c.q[f1], i * 4);
  return out.slerpQuaternions(_a, _b, u);
}
export function sampleHip(c, t, out) {
  const f = Math.min(c.frames - 1, Math.max(0, t * c.fps));
  const f0 = Math.floor(f), f1 = Math.min(c.frames - 1, f0 + 1), u = f - f0;
  return out.fromArray(c.hip[f0]).lerp(_v.fromArray(c.hip[f1]), u);
}
