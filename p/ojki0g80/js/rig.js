// 임시 사람 인형 (관절 있는 상자 · 캡슐) + 손으로 짠 동작들.
// Tripo 모델 · Mixamo 동작이 오면 이 파일 대신 그걸 쓴다. 인형은 +z 쪽을 본다 (왼쪽 = +x)
//
// 각도 약속: 팔 · 다리(아래로 늘어진 것)는 x 가 음수면 앞으로, 무릎은 양수면 뒤로 접힘, 팔꿈치는 음수면 앞으로 접힘.
// 몸통(spine)은 x 가 양수면 앞으로 숙임. 왼팔 · 왼다리는 z 가 양수면 바깥, 오른쪽은 음수면 바깥.
import * as THREE from "three";

const DEF = {
  hipY: 0.95, hipX: 0, hipZ: 0, hpY: 0,
  spX: 0.04, spY: 0, spZ: 0, hdX: 0, hdY: 0, hdZ: 0,
  sLx: 0, sLy: 0, sLz: 0.12, eL: -0.2,
  sRx: 0, sRy: 0, sRz: -0.12, eR: -0.2,
  tLx: 0, tLz: 0.02, kL: 0.06,
  tRx: 0, tRz: -0.02, kR: 0.06,
};
const KEYS = Object.keys(DEF);
// 윗몸 (걸으면서 주먹질할 때 공격 자세에서 가져오는 것)
const UPPER = ["spY", "spZ", "hdX", "hdY", "hdZ", "sLx", "sLy", "sLz", "eL", "sRx", "sRy", "sRz", "eR"];
const TAU = Math.PI * 2;
const c01 = (x) => Math.max(0, Math.min(1, x));
const ss = (x) => { x = c01(x); return x * x * (3 - 2 * x); };
// a~b 사이에서 0 → 1 → 0
const bell = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin(Math.PI * (u - a) / (b - a)));
// 주먹처럼 '살짝 당겼다가 쭉 뻗고, 잠깐 멈췄다가 돌아오기'
function strike(u, peak = 0.38, hold = 0.55) {
  if (u < 0.1) return -0.2 * (u / 0.1);
  if (u < peak) return -0.2 + 1.2 * ss((u - 0.1) / (peak - 0.1));
  if (u < hold) return 1;
  return 1 - ss((u - hold) / (1 - hold));
}

// ── 움직임 ──
function idle(P, t) {
  const b = Math.sin(t * 2);
  P.spX += 0.02 * b; P.sLz += 0.02 * b; P.sRz -= 0.02 * b;
}
function walk(P, p, amp) {
  const s = Math.sin(p), c = Math.cos(p);
  P.tLx = -s * 0.55 * amp; P.tRx = s * 0.55 * amp;
  P.kL = 0.08 + Math.max(0, c) * 0.85 * amp; P.kR = 0.08 + Math.max(0, -c) * 0.85 * amp;
  P.sLx = s * 0.45 * amp; P.sRx = -s * 0.45 * amp;
  P.eL = P.eR = -0.25 - 0.25 * amp;
  P.hipY = 0.93 + 0.025 * Math.abs(c) * amp;
  P.spY = s * 0.1 * amp; P.hpY = -s * 0.08 * amp;
}
function run(P, p) {
  const s = Math.sin(p), c = Math.cos(p);
  P.tLx = -s * 0.95; P.tRx = s * 0.95;
  P.kL = 0.2 + Math.max(0, c) * 1.6; P.kR = 0.2 + Math.max(0, -c) * 1.6;
  P.sLx = s * 0.85; P.sRx = -s * 0.85;
  P.eL = P.eR = -1.5;
  P.spX = 0.28; P.hdX = -0.18;
  P.hipY = 0.9 + 0.05 * Math.abs(c);
  P.spY = s * 0.18; P.hpY = -s * 0.12;
}
function crouch(P, p, moving) {
  P.hipY = 0.6; P.spX = 0.45; P.hdX = -0.35;
  P.tLx = -1.25; P.tRx = -1.0; P.kL = 2.05; P.kR = 1.8;
  P.sLx = -0.6; P.sRx = -0.5; P.eL = P.eR = -0.7;
  if (moving) { const s = Math.sin(p); P.tLx += s * 0.3; P.tRx -= s * 0.3; P.hipY += 0.02 * Math.abs(Math.cos(p)); }
}
function air(P) {
  P.tLx = -0.75; P.kL = 1.2; P.tRx = -0.15; P.kR = 0.55;
  P.sLz = 0.65; P.sRz = -0.65; P.sLx = -0.35; P.sRx = 0.2; P.eL = P.eR = -0.5;
}
// 주먹 쥐고 막는 자세 (주먹질 사이사이)
function guard(P) {
  P.hipY = 0.9; P.spX = 0.12;
  P.sLx = -1.0; P.sLz = 0.15; P.eL = -2.0;
  P.sRx = -1.0; P.sRz = -0.15; P.eR = -2.0;
  P.tLx = -0.28; P.kL = 0.3; P.tRx = 0.22; P.kR = 0.3;
}

// ── 공격 (u = 0~1 진행) — 돌아가는 기술은 몸 회전(spin)도 돌려준다. 끝날 때 spin 은 한 바퀴의 배수 ──
const ATTACK = {
  jab(P, u) {
    guard(P); const e = strike(u, 0.35, 0.5);
    P.sLx = -1.0 - 0.55 * e; P.eL = -2.0 + 1.9 * e; P.sLz = 0.15 - 0.1 * e;
    P.spY = -0.35 * e; P.hdY = 0.28 * e;
  },
  cross(P, u) {
    guard(P); const e = strike(u, 0.38, 0.52);
    P.sRx = -1.0 - 0.6 * e; P.eR = -2.0 + 1.9 * e; P.sRz = -0.15 + 0.1 * e;
    P.spY = 0.55 * e; P.hpY = 0.2 * e; P.hdY = -0.5 * e; P.kR = 0.3 + 0.2 * e;
  },
  hook(P, u) {
    guard(P);
    const up = ss(u / 0.3) * (1 - ss((u - 0.65) / 0.35));
    P.sLz = 0.15 + 1.2 * up; P.sLy = -0.7 * up; P.sLx = -1.0 * (1 - up) - 0.3 * up; P.eL = -2.0 + 0.4 * up;
    P.spY = 0.35 * up - 1.0 * ss((u - 0.2) / 0.3) * (1 - ss((u - 0.65) / 0.35));
    P.hpY = P.spY * 0.4; P.hdY = -P.spY * 0.7;
  },
  // 카포에라 메이아루아 지 프렌치: 오른발을 바깥에서 안으로 반달 모양으로 휘두른다
  meialua(P, u) {
    const lift = bell(u, 0.08, 0.85);
    P.hipY = 0.92;
    P.sLz = 1.0; P.sRz = -1.0; P.eL = P.eR = -0.4;
    P.tRx = -1.55 * lift; P.tRz = lift * (-0.9 + 1.6 * ss((u - 0.2) / 0.45)); P.kR = 0.05 + 0.6 * (1 - lift);
    P.tLx = -0.1; P.kL = 0.3;
    P.spX = -0.3 * lift; P.spY = 0.35 * lift;
  },
  // 아르마다: 한 바퀴 돌면서 다리를 옆으로 쭉 뻗어 휘두른다
  armada(P, u) {
    const lift = bell(u, 0.15, 0.9);
    P.hipY = 0.92;
    P.tRz = -1.45 * lift; P.tRx = -0.2 * lift; P.kR = 0.1 + 0.5 * (1 - lift);
    P.kL = 0.25; P.spZ = -0.45 * lift;
    P.sLz = 0.6 + 0.6 * lift; P.sRz = -0.5; P.eL = P.eR = -0.4;
    return -TAU * ss((u - 0.05) / 0.8);
  },
  // 비보잉: 바닥으로 내려가 다리를 V 자로 벌리고 세 바퀴
  windmill(P, u) {
    const d = ss(u / 0.15) * (1 - ss((u - 0.82) / 0.18));
    const w = Math.sin(u * 25);
    P.hipY = 0.95 - 0.6 * d; P.hipX = 1.35 * d;
    P.tLz = 0.9 * d; P.tRz = -0.9 * d;
    P.tLx = (-0.3 + 0.6 * w) * d; P.tRx = (-0.3 - 0.6 * w) * d;
    P.kL = P.kR = 0.1;
    P.sLx = P.sRx = -1.3 * d; P.eL = P.eR = -0.3; P.hdX = -0.6 * d;
    return -TAU * 3 * ss((u - 0.1) / 0.75);
  },
  // 프리즈: 한 손으로 바닥을 짚고 몸을 옆으로 눕혀 멈춤
  freeze(P, u) {
    const e = ss(u / 0.2) * (1 - ss((u - 0.8) / 0.2));
    P.hipY = 0.95 - 0.5 * e; P.hipZ = -1.0 * e;
    P.sLz = 0.12 + 0.3 * e; P.eL = -0.2 * (1 - e);
    P.sRz = -0.12 - 2.1 * e; P.eR = -0.2 - 0.3 * e;
    P.tLx = -1.3 * e; P.kL = 0.06 + 1.65 * e;
    P.tRx = -0.4 * e; P.tRz = -0.6 * e; P.kR = 0.06 + 1.15 * e;
    P.hdY = -0.3 * e;
  },
};

// ── 이모션 (t = 시작하고 지난 초) ──
const EMOTE = {
  // 1번 "L을 가져가" — 지금은 임시 동작 (왼손으로 이마에 L, 다리를 번갈아 차기). 나중에 영상에서 뽑은 동작으로 바꾼다
  dance(P, t) {
    const s = Math.sin(t * TAU * 1.8);
    P.hipY = 0.93 - 0.035 * Math.abs(s);
    P.sLx = -2.4; P.sLz = 0.35; P.eL = -1.7; P.hdX = 0.05;
    P.sRx = -0.3 + 0.35 * s; P.sRz = -0.35; P.eR = -0.5;
    P.tLx = -0.7 * Math.max(0, s); P.kL = 0.06 + 0.9 * Math.max(0, s);
    P.tRx = -0.7 * Math.max(0, -s); P.kR = 0.06 + 0.9 * Math.max(0, -s);
    P.spZ = 0.08 * s; P.spY = 0.15 * s;
  },
  wave(P, t) {
    P.sRz = -2.6; P.sRx = -0.15; P.sRy = 0.3 * Math.sin(t * 10); P.eR = -0.7 + 0.35 * Math.sin(t * 12);
    P.hdY = -0.15; P.spZ = 0.05;
  },
  shrug(P, t) {
    const e = ss(t / 0.25) * (1 - ss((t - 1.2) / 0.3));
    P.sLz = 0.12 + 0.5 * e; P.sLy = -0.5 * e; P.eL = -0.2 - 1.4 * e;
    P.sRz = -0.12 - 0.5 * e; P.sRy = 0.5 * e; P.eR = -0.2 - 1.4 * e;
    P.hdZ = 0.25 * e; P.spX = 0.04 - 0.08 * e;
  },
  // 90도 인사 (동작 파일이 없을 때)
  bow(P, t) {
    const e = ss(t / 0.4) * (1 - ss((t - 1.4) / 0.4));
    P.spX = 0.04 + 1.3 * e; P.hdX = 0.2 * e; P.sLx = P.sRx = 0.15 * e; P.sLz = 0.05; P.sRz = -0.05; P.eL = P.eR = -0.1;
  },
  // 테이저건에 맞아 온몸이 굳어 떤다
  stun(P, t) {
    const j = Math.sin(t * TAU * 13) * 0.1, k = Math.sin(t * TAU * 9.7) * 0.08;
    P.hipY = 0.9 + j * 0.15; P.spX = -0.18 + j * 0.6; P.hdX = -0.35 + k; P.hdY = j * 1.2;
    P.sLx = -0.5 + j; P.sRx = -0.5 - k; P.sLz = 0.55 + k; P.sRz = -0.55 - j;
    P.eL = -1.4 + j; P.eR = -1.4 - k; P.kL = 0.3 + k * 0.5; P.kR = 0.3 - j * 0.5; P.tLx = -0.15; P.tRx = -0.15;
  },
  // 경찰: 테이저건 겨누기 (오른팔을 앞으로 쭉, 왼손은 받침)
  aim(P, t) {
    P.sRx = -1.5; P.sRz = -0.05; P.eR = -0.05;
    P.sLx = -1.2; P.sLz = 0.35; P.eL = -0.9; P.sLy = -0.4;
    P.spY = 0.15; P.hdY = -0.1; P.tLx = -0.2; P.kL = 0.2; P.tRx = 0.15; P.kR = 0.2;
  },
  // 프리즈 (이모션 4번, 동작 파일이 없을 때)
  freeze(P, t) { ATTACK.freeze(P, Math.min(1, t / 3)); },
  // 머리 긁적긁적: 고개를 살짝 숙이고 갸웃 (오른팔은 Rig.scratchArm 이 방향으로 직접 잡는다)
  scratch(P, t) {
    const e = ss(t / 0.3) * (1 - ss((t - 2.0) / 0.3));
    P.hdX = 0.15 * e; P.hdZ = -0.18 * e; P.spZ = 0.05 * e;
    P.sLz = 0.1; P.eL = -0.3;
  },
  // ── NPC 자세 ──
  // 벤치에 앉기 (엉덩이 높이 0.5m, 손은 무릎 위)
  sit(P, t) {
    P.hipY = 0.5; P.spX = 0.12 + 0.02 * Math.sin(t * 1.5);
    P.tLx = P.tRx = -1.45; P.kL = P.kR = 1.45; P.tLz = 0.12; P.tRz = -0.12;
    P.sLx = P.sRx = -0.75; P.eL = P.eR = -0.55; P.sLz = 0.2; P.sRz = -0.2;
  },
  // 서서 담배: 6초마다 오른손을 입으로 가져갔다가 내림. 왼손은 주머니 쪽
  smoke(P, t) {
    const c = t % 6, up = ss(c / 0.5) * (1 - ss((c - 1.6) / 0.5));
    P.sRx = -0.3 - 0.5 * up; P.sRz = -0.15 + 0.1 * up; P.eR = -0.6 - 1.8 * up; P.sRy = 0.4 * up;
    P.sLz = 0.05; P.sLx = 0.15; P.eL = -0.35;
    P.hdX = -0.1 * up; P.spX = 0.02; P.tLz = 0.08; P.tRz = -0.08;
    P.hipY = 0.95 + 0.005 * Math.sin(t * 2);
  },
  // 6대 맞고 엎어짐 (다시 못 일어남)
  down(P, t) {
    const e = ss(t / 0.35);
    P.hipY = 0.95 - 0.8 * e; P.hipX = 1.5 * e;
    P.sLz = 0.12 + 0.4 * e; P.sRz = -0.12 - 0.6 * e; P.sLx = -0.3 * e; P.eL = P.eR = -0.3;
    P.tLz = 0.1 * e; P.tRz = -0.15 * e; P.kL = 0.2 * e; P.kR = 0.05;
    P.hdY = 0.9 * e; P.hdX = -0.3 * e;
  },
  // 맞는 순간 움찔
  // 차에 치여 날아감 · 일어남 (모델 동작이 없을 때 임시 인형용)
  carfly(P, t) { EMOTE.down(P, t); },
  getup(P, t) { EMOTE.down(P, Math.max(0, 0.35 - t * 0.2)); },
  shoved(P, t) { EMOTE.flinch(P, t * 0.6); },
  ltakeit(P, t) { EMOTE.dance(P, t); },   // 6번 "L을 가져가" (모델 동작이 있으면 그걸 씀)
  // 이모션 5 밀치기 (모델 동작이 없을 때): 두 팔을 앞으로 쭉
  push(P, t) {
    const k = t < 0.18 ? t / 0.18 : t < 0.33 ? 1 : Math.max(0, 1 - (t - 0.33) / 0.4);
    P.sLx = P.sRx = -1.45 * k; P.eL = P.eR = -0.15 * k; P.spX = 0.15 * k; P.tLx = -0.25 * k; P.kL = 0.2 * k;
  },
  flinch(P, t) {
    const e = 1 - ss((t - 0.12) / 0.2);
    P.spX = -0.3 * e; P.hdX = -0.4 * e;
    P.sLx = P.sRx = -1.2 * e; P.eL = P.eR = -2.2 * e; P.sLz = 0.12 + 0.2 * e; P.sRz = -0.12 - 0.2 * e;
    P.hipY = 0.95 - 0.04 * e; P.kL = P.kR = 0.06 + 0.15 * e;
  },
};

export class Rig {
  // colors: 옷 색 + head("cap" | "short" | "long" | "perm" | "bald") · hair(머리색) · shadow(false 면 몸통만 그림자)
  constructor(colors = {}) {
    const C = { shirt: 0xcfcfcf, pants: 0x34343c, skin: 0xd8a882, cap: 0x151515, shoe: 0x1c1c1c, head: "cap", hair: 0x1b1b1b, shadow: true, ...colors };
    const M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
    const shirt = M(C.shirt), pants = M(C.pants), skin = M(C.skin), cap = M(C.cap), shoe = M(C.shoe), hair = M(C.hair);
    this.mats = { shirt, pants, skin, cap, shoe, hair };
    const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = C.shadow; parent.add(m); return m;
    };
    // 관절에서 아래로 늘어진 팔 · 다리 (캡슐 윗끝이 관절)
    const limb = (r, len) => { const g = new THREE.CapsuleGeometry(r, len, 3, 8); g.translate(0, -len / 2, 0); return g; };
    const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

    this.obj = new THREE.Group();
    const hips = joint(this.obj, 0, 0.95, 0);
    mesh(new THREE.BoxGeometry(0.32, 0.18, 0.2), pants, hips);
    const spine = joint(hips, 0, 0.06, 0);
    const torso = mesh(new THREE.CapsuleGeometry(0.16, 0.28, 4, 10), shirt, spine, 0, 0.3, 0);
    torso.scale.set(1.35, 1, 0.75);
    torso.castShadow = true;   // 그림자를 끈 NPC 도 몸통 그림자는 (그리기 횟수 줄이기)
    const head = joint(spine, 0, 0.6, 0);
    mesh(new THREE.SphereGeometry(0.12, 16, 12), skin, head, 0, 0.13, 0);
    if (C.head === "cap") {
      mesh(new THREE.CylinderGeometry(0.125, 0.128, 0.07, 16), cap, head, 0, 0.23, 0);
      mesh(new THREE.BoxGeometry(0.2, 0.025, 0.13), cap, head, 0, 0.205, 0.15);   // 모자 챙 = 보는 쪽
    } else {
      mesh(new THREE.BoxGeometry(0.035, 0.05, 0.05), skin, head, 0, 0.12, 0.12);  // 코 = 보는 쪽
      if (C.head !== "bald") {
        const top = mesh(new THREE.SphereGeometry(C.head === "perm" ? 0.14 : 0.128, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, head, 0, 0.14, -0.01);
        if (C.head === "perm") top.scale.set(1.05, 0.85, 1.05);
        if (C.head === "long") mesh(new THREE.BoxGeometry(0.25, 0.3, 0.08), hair, head, 0, 0.02, -0.09);   // 어깨까지 오는 뒷머리
      }
    }
    const arm = (side) => {
      const sh = joint(spine, 0.24 * side, 0.5, 0);
      mesh(limb(0.06, 0.22), shirt, sh);
      const el = joint(sh, 0, -0.26, 0);
      mesh(limb(0.05, 0.2), skin, el);
      mesh(new THREE.SphereGeometry(0.065, 10, 8), skin, el, 0, -0.29, 0);
      return [sh, el];
    };
    const leg = (side) => {
      const th = joint(hips, 0.1 * side, -0.05, 0);
      mesh(limb(0.08, 0.34), pants, th);
      const kn = joint(th, 0, -0.42, 0);
      mesh(limb(0.065, 0.34), pants, kn);
      mesh(new THREE.BoxGeometry(0.11, 0.08, 0.25), shoe, kn, 0, -0.44, 0.05);
      return [th, kn];
    };
    const [shL, elL] = arm(1), [shR, elR] = arm(-1), [thL, knL] = leg(1), [thR, knR] = leg(-1);
    this.j = { hips, spine, head, shL, elL, shR, elR, thL, knL, thR, knR };
    this.cur = { ...DEF };
    this.t = 0; this.phase = 0; this.spin = 0;
  }

  // s = { mv: idle|walk|run|crouch|crouchWalk|air, v: 땅 위 속도, act: 공격 {name,t,dur}, emote: {name,t} }
  update(dt, s) {
    this.t += dt;
    const P = { ...DEF };
    let spin = 0;
    const mv = s.mv;
    if (mv === "walk" || mv === "crouchWalk") this.phase += dt * s.v * 4.4;
    else if (mv === "run") this.phase += dt * s.v * 2.5;
    const loco = (Q) => {
      if (mv === "air") air(Q);
      else if (mv === "crouch" || mv === "crouchWalk") crouch(Q, this.phase, mv === "crouchWalk");
      else if (mv === "run") run(Q, this.phase);
      else if (mv === "walk") walk(Q, this.phase, Math.max(0.35, Math.min(1, s.v / 3)));
      else idle(Q, this.t);
    };
    if (s.act) {
      const u = Math.min(1, s.act.t / s.act.dur);
      if (s.act.family === "punch" && (mv === "walk" || mv === "run" || mv === "air")) {
        // 걷거나 뛰면서 주먹질: 다리는 계속 걷고 · 뛰고, 윗몸만 주먹
        loco(P);
        const A = { ...DEF };
        (ATTACK[s.act.name] || ATTACK.hook)(A, u);
        for (const k of UPPER) P[k] = A[k];
      } else spin = (ATTACK[s.act.name] || ATTACK.hook)(P, u) || 0;
    } else if (s.emote) {
      (EMOTE[s.emote.name] || EMOTE.dance)(P, s.emote.t);
    } else loco(P);
    this.spin = spin;

    const a = 1 - Math.exp(-(s.act ? 24 : 12) * dt);
    const c = this.cur;
    for (const k of KEYS) c[k] += (P[k] - c[k]) * a;
    const j = this.j;
    j.hips.position.y = c.hipY;
    j.hips.rotation.set(c.hipX, c.hpY, c.hipZ);
    j.spine.rotation.set(c.spX, c.spY, c.spZ);
    j.head.rotation.set(c.hdX, c.hdY, c.hdZ);
    j.shL.rotation.set(c.sLx, c.sLy, c.sLz); j.elL.rotation.x = c.eL;
    j.shR.rotation.set(c.sRx, c.sRy, c.sRz); j.elR.rotation.x = c.eR;
    j.thL.rotation.set(c.tLx, 0, c.tLz); j.knL.rotation.x = c.kL;
    j.thR.rotation.set(c.tRx, 0, c.tRz); j.knR.rotation.x = c.kR;
    if (s.emote && s.emote.name === "scratch") this.scratchArm(s.emote.t);
  }

  // 머리 긁적긁적: 오른손을 머리 옆 · 뒤로 가져가서 긁는다. 위팔 · 아래팔이 가리킬 방향을 직접 정한다
  scratchArm(t) {
    const e = ss(t / 0.3) * (1 - ss((t - 2.0) / 0.3));
    const wob = Math.sin(t * 14) * 0.15;
    const down = new THREE.Vector3(0, -1, 0);
    const upArm = new THREE.Vector3(-0.82, 0.42, 0.2).normalize();          // 위팔: 옆으로 들고 조금 위로
    const fore = new THREE.Vector3(0.85, 0.45 + wob, -0.25).normalize();     // 아래팔: 머리 옆 · 뒤쪽으로 (위아래로 흔들며 긁기)
    const j = this.j;
    j.shR.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(down, upArm), e);
    const local = fore.applyQuaternion(j.shR.quaternion.clone().invert());
    j.elR.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(down, local), e);
  }
}
