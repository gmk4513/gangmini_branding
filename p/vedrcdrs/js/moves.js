// 기술 데이터 + 임시 인형 자세.
// 시간(초)은 atkSpeed 1 기준: startup(나가기까지) · active(맞는 순간) · recovery(돌아오기)
// height: high(앉으면 피함 · 서서 막기) / mid(서서 막기) / low(앉아 막기)
// knock: down(넘어뜨림) · launch(띄움)
// 3단계에서 자세(wind · strike)는 Mixamo 동작 이름으로 바뀌고 숫자는 그대로 쓴다
import { P } from "./rig.js?v=20261211142933";

const PI = Math.PI;

// ── 기본 자세 ──
export const STAND = P(null, {
  hipY: -0.05,
  hips: [0, -0.4, 0], spine: [0.06, 0, 0], chest: [0.04, 0.12, 0], neck: [0, 0.28, 0],
  uArmL: [-0.6, 0, 0.22], fArmL: [-2.0, 0, 0], uArmR: [-0.35, 0, -0.28], fArmR: [-2.3, 0, 0],
  thighL: [-0.4, 0, 0.06], shinL: [0.55, 0, 0], thighR: [0.25, 0, -0.06], shinR: [0.2, 0, 0],
});
export const CROUCH = P(STAND, {
  hipY: -0.42, hips: [0.25, -0.35, 0], spine: [0.15, 0, 0], neck: [-0.35, 0.28, 0],
  thighL: [-1.5, 0, 0.18], shinL: [2.0, 0, 0], thighR: [-0.6, 0, -0.18], shinR: [1.85, 0, 0],
  uArmL: [-0.8, 0, 0.25], uArmR: [-0.6, 0, -0.3],
});
export const GUARD = P(STAND, { uArmL: [-0.9, 0, 0.32], fArmL: [-2.3, 0, 0], uArmR: [-0.8, 0, -0.32], fArmR: [-2.4, 0, 0], spine: [0.12, 0, 0], neck: [-0.05, 0.28, 0] });
export const CROUCH_GUARD = P(CROUCH, { uArmL: [-1.1, 0, 0.3], fArmL: [-2.4, 0, 0], uArmR: [-1.0, 0, -0.3], fArmR: [-2.4, 0, 0] });
export const JUMP = P(STAND, {
  hipY: 0, flat: 0.3,
  thighL: [-1.3, 0, 0.1], shinL: [1.7, 0, 0], thighR: [-0.7, 0, -0.1], shinR: [1.4, 0, 0],
  uArmL: [-0.9, 0, 0.4], uArmR: [-0.7, 0, -0.4],
});
export const HIT_HIGH = P(STAND, { spine: [-0.35, 0, 0], chest: [-0.2, 0.3, 0], neck: [-0.5, 0.2, 0.2], uArmL: [-0.2, 0, 0.6], uArmR: [0.1, 0, -0.6], fArmL: [-1.0, 0, 0], fArmR: [-1.0, 0, 0] });
export const HIT_MID = P(STAND, { spine: [0.55, 0, 0], chest: [0.3, 0, 0], neck: [-0.3, 0, 0], hipY: -0.1, uArmL: [-0.4, 0, 0.1], uArmR: [-0.4, 0, -0.1], fArmL: [-1.6, 0, 0], fArmR: [-1.6, 0, 0], fwd: -0.08 });
export const HIT_CROUCH = P(CROUCH, { spine: [-0.2, 0, 0], neck: [-0.6, 0, 0], uArmL: [-0.3, 0, 0.6], uArmR: [-0.2, 0, -0.6] });
export const BLOCK_HIT = P(GUARD, { spine: [-0.05, 0, 0], fwd: -0.06 });
export const AIR_HIT = P(STAND, { hipY: 0, flat: 0, hips: [-0.9, -0.3, 0], spine: [-0.3, 0, 0], neck: [-0.4, 0, 0], thighL: [-0.6, 0, 0.2], shinL: [0.8, 0, 0], thighR: [-0.2, 0, -0.2], shinR: [0.5, 0, 0], uArmL: [0.3, 0, 1.2], uArmR: [0.3, 0, -1.2], fArmL: [-0.4, 0, 0], fArmR: [-0.4, 0, 0] });
export const LYING = P(STAND, { hipY: -0.8, flat: 0, hips: [-1.5, -0.4, 0], spine: [0.05, 0, 0], chest: [0, 0, 0], neck: [0.2, 0, 0], thighL: [-0.2, 0, 0.15], shinL: [0.5, 0, 0], thighR: [-0.05, 0, -0.1], shinR: [0.1, 0, 0], uArmL: [-0.3, 0, 0.9], uArmR: [-0.2, 0, -1.0], fArmL: [-0.3, 0, 0], fArmR: [-0.5, 0, 0] });
export const GETUP = P(CROUCH, { hipY: -0.5, spine: [0.5, 0, 0], uArmL: [-0.5, 0, 0.4], uArmR: [-0.3, 0, -0.4] });
export const WIN = P(STAND, { hips: [0, -0.1, 0], hipY: -0.02, uArmL: [-2.9, 0, 0.3], fArmL: [-0.3, 0, 0], uArmR: [-2.9, 0, -0.3], fArmR: [-0.3, 0, 0], neck: [-0.3, 0.1, 0], spine: [-0.1, 0, 0], thighL: [-0.1, 0, 0.12], shinL: [0.1, 0, 0], thighR: [0.05, 0, -0.12], shinR: [0.05, 0, 0] });
export const TUCK = P(STAND, { hipY: -0.35, flat: 0, spine: [0.6, 0, 0], neck: [0.5, 0, 0], thighL: [-2.3, 0, 0.1], shinL: [2.5, 0, 0], thighR: [-2.3, 0, -0.1], shinR: [2.5, 0, 0], uArmL: [-1.0, 0, 0.2], fArmL: [-1.6, 0, 0], uArmR: [-1.0, 0, -0.2], fArmR: [-1.6, 0, 0] });

// 캐릭터마다 서 있는 모양을 조금씩 다르게 (CLAUDE.md: 같은 동작 묶음, 조금씩 다르게)
export const STYLE = {
  tall: { stand: P(STAND, { hipY: -0.03, spine: [0.0, 0, 0], neck: [0.1, 0.28, 0], uArmL: [-0.45, 0, 0.18], uArmR: [-0.2, 0, -0.22], fArmL: [-1.8, 0, 0], fArmR: [-2.1, 0, 0] }), bob: 0.6, bobAmp: 0.012 },
  heavy: { stand: P(STAND, { hipY: -0.09, thighL: [-0.5, 0, 0.16], thighR: [0.3, 0, -0.16], shinL: [0.7, 0, 0], shinR: [0.35, 0, 0], uArmL: [-0.3, 0, 0.3], fArmL: [-1.4, 0, 0], uArmR: [-0.15, 0, -0.35], fArmR: [-1.2, 0, 0], neck: [-0.1, 0.35, 0.1] }), bob: 0.8, bobAmp: 0.015 },
  quick: { stand: P(STAND, { hipY: -0.08, spine: [0.15, 0, 0], neck: [-0.12, 0.28, 0] }), bob: 2.6, bobAmp: 0.03 },
  bouncy: { stand: P(STAND, { hipY: -0.07, spine: [0.1, 0, 0], neck: [-0.08, 0.28, 0] }), bob: 3.2, bobAmp: 0.05 },
};

// ── 기술 ──
const S = STAND, C = CROUCH, J = JUMP;
export const MOVES = {
  // 서서
  jab:      { name: "잽", startup: 0.07, active: 0.06, recovery: 0.16, dmg: 40, reach: 0.85, height: "high", hitY: 1.5, stun: 0.3, push: 0.25, next: "straight",
              wind: P(S, { uArmL: [-0.8, 0, 0.2], fArmL: [-2.2, 0, 0] }),
              strike: P(S, { hips: [0, -0.6, 0], chest: [0, -0.15, 0], neck: [0, 0.45, 0], uArmL: [-1.55, 0.0, 0.05], fArmL: [-0.08, 0, 0] }) },
  straight: { name: "원투", startup: 0.09, active: 0.07, recovery: 0.2, dmg: 55, reach: 0.95, height: "high", hitY: 1.5, stun: 0.32, push: 0.3, next: "hook",
              wind: P(S, { chest: [0, -0.2, 0], uArmR: [-0.5, 0, -0.2] }),
              strike: P(S, { hips: [0, 0.1, 0], chest: [0.05, 0.45, 0], neck: [0, -0.2, 0], uArmR: [-1.55, 0, -0.05], fArmR: [-0.08, 0, 0], uArmL: [-0.7, 0, 0.3], thighR: [0.1, 0, -0.06], fwd: 0.06 }) },
  hook:     { name: "훅", startup: 0.12, active: 0.08, recovery: 0.3, dmg: 75, reach: 0.85, height: "high", hitY: 1.45, stun: 0.42, push: 0.55,
              wind: P(S, { hips: [0, -0.9, 0], chest: [0, -0.3, 0], uArmL: [-0.4, 0, 1.0], fArmL: [-1.6, 0, 0] }),
              strike: P(S, { hips: [0, 0.2, 0], chest: [0.1, 0.5, 0], neck: [0, -0.3, 0], uArmL: [-1.4, 0, 1.2], fArmL: [-1.5, 0, 0], fwd: 0.05 }) },
  power:    { name: "스트레이트", startup: 0.14, active: 0.08, recovery: 0.28, dmg: 80, reach: 1.0, height: "mid", hitY: 1.3, stun: 0.4, push: 0.6, lunge: 0.25, next: "upper",
              wind: P(S, { hips: [0, -0.7, 0], chest: [0, -0.3, 0], uArmR: [-0.2, 0, -0.3], fArmR: [-2.4, 0, 0], hipY: -0.1 }),
              strike: P(S, { hips: [0.15, 0.25, 0], chest: [0.1, 0.5, 0], neck: [-0.15, -0.3, 0], uArmR: [-1.4, 0, -0.05], fArmR: [-0.05, 0, 0], thighL: [-0.7, 0, 0.06], shinL: [0.8, 0, 0], thighR: [0.45, 0, -0.06], fwd: 0.12 }) },
  upper:    { name: "어퍼컷", startup: 0.13, active: 0.08, recovery: 0.36, dmg: 90, reach: 0.78, height: "mid", hitY: 1.4, stun: 0.5, push: 0.4, knock: "launch",
              wind: P(S, { hipY: -0.2, spine: [0.3, 0, 0], uArmR: [0.2, 0, -0.2], fArmR: [-1.8, 0, 0] }),
              strike: P(S, { hipY: 0.02, spine: [-0.25, 0, 0], chest: [-0.1, 0.4, 0], neck: [-0.3, -0.2, 0], uArmR: [-2.6, 0, -0.1], fArmR: [-1.2, 0, 0], thighR: [0.1, 0, -0.06], shinR: [0.0, 0, 0] }) },
  lowkick:  { name: "로우킥", startup: 0.1, active: 0.07, recovery: 0.22, dmg: 50, reach: 1.0, height: "low", hitY: 0.35, stun: 0.3, push: 0.25, next: "midkick",
              wind: P(S, { thighR: [0.4, 0, -0.3], shinR: [0.9, 0, 0], hips: [0, -0.7, 0] }),
              strike: P(S, { flat: 0.2, hips: [0, -0.1, 0], spine: [-0.1, 0, 0], thighR: [-0.75, 0, -0.1], shinR: [0.1, 0, 0], thighL: [-0.1, 0, 0.06], shinL: [0.3, 0, 0] }) },
  midkick:  { name: "미들킥", startup: 0.13, active: 0.08, recovery: 0.28, dmg: 70, reach: 1.05, height: "mid", hitY: 1.0, stun: 0.38, push: 0.5,
              wind: P(S, { thighR: [0.2, 0, -0.2], shinR: [1.4, 0, 0], hips: [0, -0.8, 0] }),
              strike: P(S, { flat: 0, hips: [0, 0.5, 0], spine: [-0.25, 0, 0], chest: [0, -0.2, 0], neck: [0.1, -0.3, 0], thighR: [-1.45, 0, -0.2], shinR: [0.1, 0, 0], thighL: [0.0, 0, 0.06], shinL: [0.15, 0, 0] }) },
  highkick: { name: "하이킥", startup: 0.16, active: 0.08, recovery: 0.32, dmg: 85, reach: 1.1, height: "high", hitY: 1.55, stun: 0.42, push: 0.6, next: "spinkick",
              wind: P(S, { thighR: [-0.4, 0, -0.2], shinR: [2.0, 0, 0], spine: [-0.1, 0, 0] }),
              strike: P(S, { flat: 0, spine: [-0.45, 0, 0], neck: [0.3, 0.28, 0], thighR: [-2.1, 0, -0.1], shinR: [0.05, 0, 0], thighL: [0.05, 0, 0.06], shinL: [0.1, 0, 0], uArmL: [-0.4, 0, 0.6] }) },
  spinkick: { name: "돌려차기", startup: 0.22, active: 0.1, recovery: 0.38, dmg: 110, reach: 1.15, height: "high", hitY: 1.45, stun: 0.5, push: 0.9, knock: "down",
              wind: P(S, { hips: [0, -PI * 0.9, 0], thighR: [-0.3, 0, 0], shinR: [1.0, 0, 0] }),
              strike: P(S, { flat: 0, hips: [0, -PI * 2 - 0.2, 0], spine: [-0.4, 0, 0], neck: [0.3, 0, 0], thighR: [-1.9, 0, -0.3], shinR: [0.05, 0, 0], thighL: [0.05, 0, 0.06], shinL: [0.1, 0, 0], uArmL: [-0.4, 0, 1.0], uArmR: [-0.4, 0, -1.0] }) },
  // 앉아서
  lowjab:   { name: "앉아 잽", startup: 0.07, active: 0.06, recovery: 0.18, dmg: 30, reach: 0.8, height: "low", hitY: 0.6, stun: 0.28, push: 0.2, next: "lowjab2", stance: "crouch",
              wind: P(C, { uArmL: [-0.7, 0, 0.2], fArmL: [-2.2, 0, 0] }),
              strike: P(C, { hips: [0.25, -0.6, 0], uArmL: [-1.2, 0, 0.05], fArmL: [-0.1, 0, 0] }) },
  lowjab2:  { name: "앉아 원투", startup: 0.08, active: 0.06, recovery: 0.22, dmg: 40, reach: 0.85, height: "low", hitY: 0.6, stun: 0.3, push: 0.3, stance: "crouch",
              wind: P(C, { chest: [0, -0.2, 0] }),
              strike: P(C, { hips: [0.25, 0.1, 0], chest: [0, 0.4, 0], uArmR: [-1.2, 0, -0.05], fArmR: [-0.1, 0, 0] }) },
  riseupper:{ name: "올려치기", startup: 0.15, active: 0.08, recovery: 0.36, dmg: 85, reach: 0.78, height: "mid", hitY: 1.2, stun: 0.5, push: 0.4, knock: "launch", stance: "crouch",
              wind: P(C, { uArmR: [0.3, 0, -0.2], fArmR: [-1.6, 0, 0] }),
              strike: P(S, { hipY: 0.03, flat: 0.6, spine: [-0.3, 0, 0], neck: [-0.3, 0, 0], uArmR: [-2.8, 0, -0.1], fArmR: [-0.6, 0, 0], thighL: [-0.1, 0, 0.06], shinL: [0.2, 0, 0], thighR: [0.15, 0, -0.06], shinR: [0.1, 0, 0] }) },
  sweep:    { name: "다리 쓸기", startup: 0.16, active: 0.1, recovery: 0.4, dmg: 70, reach: 1.15, height: "low", hitY: 0.15, stun: 0.4, push: 0.4, knock: "down", stance: "crouch",
              wind: P(C, { hips: [0.3, -1.4, 0] }),
              strike: P(C, { flat: 0, hipY: -0.55, hips: [0.35, -PI * 2 + 0.4, 0], thighR: [-1.4, 0, -1.3], shinR: [0.1, 0, 0], uArmL: [-0.2, 0, 0.9], uArmR: [-0.2, 0, -0.9] }) },
  lowfront: { name: "앉아 앞차기", startup: 0.11, active: 0.07, recovery: 0.25, dmg: 55, reach: 1.05, height: "low", hitY: 0.4, stun: 0.32, push: 0.35, stance: "crouch",
              wind: P(C, { thighL: [-1.9, 0, 0.1], shinL: [2.3, 0, 0] }),
              strike: P(C, { flat: 0, hipY: -0.35, spine: [-0.1, 0, 0], thighL: [-1.35, 0, 0.1], shinL: [0.1, 0, 0] }) },
  // 뒤로 가면서
  backfist: { name: "백스핀 블로", startup: 0.13, active: 0.07, recovery: 0.24, dmg: 80, reach: 1.0, height: "high", hitY: 1.5, stun: 0.42, push: 0.6, stance: "back",
              wind: P(S, { hips: [0, -PI * 0.95, 0], neck: [0, PI * 0.5, 0] }),
              strike: P(S, { hips: [0, -PI * 2 + 0.3, 0], chest: [0, -0.2, 0], neck: [0, 0.2, 0], uArmR: [-1.5, 0, -1.4], fArmR: [-0.2, 0, 0], uArmL: [-0.4, 0, 0.3] }) },
  elbow:    { name: "팔꿈치", startup: 0.12, active: 0.07, recovery: 0.28, dmg: 65, reach: 0.72, height: "mid", hitY: 1.25, stun: 0.38, push: 0.5, lunge: 0.35, stance: "back",
              wind: P(S, { hips: [0, -0.8, 0], uArmR: [-0.3, 0, -0.6], fArmR: [-2.6, 0, 0] }),
              strike: P(S, { hips: [0.15, 0.3, 0], chest: [0.1, 0.4, 0], uArmR: [-1.5, 0, -0.5], fArmR: [-2.6, 0, 0], fwd: 0.1, thighL: [-0.7, 0, 0.06], shinL: [0.8, 0, 0] }) },
  backkick: { name: "뒤돌려 옆차기", startup: 0.18, active: 0.09, recovery: 0.34, dmg: 95, reach: 1.2, height: "mid", hitY: 1.05, stun: 0.45, push: 1.0, stance: "back",
              wind: P(S, { hips: [0, -PI * 0.9, 0], thighR: [-0.6, 0, 0], shinR: [2.0, 0, 0], neck: [0, PI * 0.6, 0] }),
              strike: P(S, { flat: 0, hips: [0, -PI, 0], spine: [0.35, 0, 0], neck: [-0.2, PI * 0.7, 0], thighR: [1.4, 0, 0], shinR: [0.05, 0, 0] }) },
  flipkick: { name: "서머솔트", startup: 0.16, active: 0.12, recovery: 0.46, dmg: 100, reach: 0.95, height: "mid", hitY: 1.3, stun: 0.5, push: 0.5, knock: "launch", hop: 4.5, stance: "back",
              wind: P(S, { hipY: -0.2, spine: [0.3, 0, 0] }),
              strike: P(S, { flat: 0, hips: [-PI * 1.2, -0.4, 0], spine: [-0.2, 0, 0], thighR: [-2.4, 0, 0], shinR: [0, 0, 0], thighL: [-0.3, 0, 0], shinL: [0.6, 0, 0], uArmL: [0.4, 0, 0.6], uArmR: [0.4, 0, -0.6] }),
              after: P(S, { flat: 0, hips: [-PI * 2, -0.4, 0], thighR: [-1.0, 0, 0], shinR: [1.0, 0, 0] }) },
  // 점프 중
  jhammer:  { name: "점프 내려찍기", startup: 0.1, active: 0.14, recovery: 0.1, dmg: 60, reach: 0.85, height: "mid", hitY: 1.4, stun: 0.38, push: 0.4, air: true,
              wind: P(J, { uArmR: [-3.0, 0, -0.1], fArmR: [-0.6, 0, 0] }),
              strike: P(J, { spine: [0.4, 0, 0], uArmR: [-1.0, 0, -0.1], fArmR: [-0.1, 0, 0] }) },
  jaxe:     { name: "점프 두 손 찍기", startup: 0.14, active: 0.14, recovery: 0.1, dmg: 75, reach: 0.8, height: "mid", hitY: 1.5, stun: 0.42, push: 0.5, air: true,
              wind: P(J, { spine: [-0.3, 0, 0], uArmL: [-3.0, 0, 0.1], uArmR: [-3.0, 0, -0.1], fArmL: [-0.4, 0, 0], fArmR: [-0.4, 0, 0] }),
              strike: P(J, { spine: [0.5, 0, 0], uArmL: [-0.9, 0, 0.05], uArmR: [-0.9, 0, -0.05], fArmL: [-0.1, 0, 0], fArmR: [-0.1, 0, 0] }) },
  jknee:    { name: "날아 무릎", startup: 0.08, active: 0.16, recovery: 0.1, dmg: 65, reach: 0.75, height: "mid", hitY: 1.2, stun: 0.38, push: 0.45, air: true,
              wind: P(J, { thighR: [-0.4, 0, 0], shinR: [2.2, 0, 0] }),
              strike: P(J, { spine: [-0.2, 0, 0], thighR: [-1.9, 0, 0], shinR: [2.4, 0, 0], thighL: [0.2, 0, 0], shinL: [0.6, 0, 0] }) },
  jside:    { name: "날아 옆차기", startup: 0.12, active: 0.16, recovery: 0.1, dmg: 85, reach: 1.15, height: "mid", hitY: 1.1, stun: 0.45, push: 0.8, air: true,
              wind: P(J, { hips: [0, -1.2, 0], thighR: [-1.0, 0, 0], shinR: [2.2, 0, 0] }),
              strike: P(J, { hips: [0, -1.5, 0.3], spine: [-0.2, 0, -0.2], thighR: [-1.6, 0, -0.1], shinR: [0, 0, 0], thighL: [-0.6, 0, 0], shinL: [1.6, 0, 0] }) },
};

// 달리면서 (2026-12-08 사용자: 달리면서 때릴 땐 다른 동작) — 날아드는 기술, 빗나가면 빈틈
MOVES.runknee = { name: "달려 무릎", startup: 0.15, active: 0.12, recovery: 0.32, dmg: 80, reach: 0.85, height: "mid", hitY: 1.25, stun: 0.45, push: 0.6, knock: "launch", hop: 4.0, lunge: 0.7, stance: "run",
  wind: MOVES.jknee.wind, strike: MOVES.jknee.strike };
MOVES.flykick = { name: "날아 차기", startup: 0.17, active: 0.12, recovery: 0.36, dmg: 90, reach: 1.15, height: "mid", hitY: 1.35, stun: 0.5, push: 0.9, knock: "down", hop: 4.4, lunge: 0.8, stance: "run",
  wind: MOVES.jside.wind, strike: MOVES.jside.strike };
MOVES.dropkick = { name: "드롭킥", startup: 0.2, active: 0.12, recovery: 0.75, dmg: 110, reach: 1.2, height: "mid", hitY: 1.15, stun: 0.5, push: 1.2, knock: "down", hop: 4.0, lunge: 0.9, stance: "run",
  wind: MOVES.jside.wind, strike: MOVES.jside.strike };

// 버튼 · 자세 → 첫 기술
export const FIRST = {
  stand:  { A: "jab", S: "power", Z: "lowkick", X: "highkick" },
  crouch: { A: "lowjab", S: "riseupper", Z: "sweep", X: "lowfront" },
  back:   { A: "backfist", S: "elbow", Z: "backkick", X: "flipkick" },
  air:    { A: "jhammer", S: "jaxe", Z: "jknee", X: "jside" },
  run:    { A: "runknee", S: "runknee", Z: "flykick", X: "dropkick" },
};

// 캐릭터마다 바뀌는 기술 (같은 묶음에서 몇 개만 다르게)
const VARIANT = {
  nowimyoung: {
    // 키가 커서 내려찍는 발차기
    highkick: { name: "내려찍기 발차기", reach: 1.15, height: "mid", hitY: 1.35,
      wind: P(S, { flat: 0, thighR: [-2.6, 0, -0.1], shinR: [0.05, 0, 0], spine: [-0.35, 0, 0] }),
      strike: P(S, { flat: 0.3, spine: [0.3, 0, 0], thighR: [-0.8, 0, -0.1], shinR: [0.1, 0, 0], neck: [-0.2, 0.28, 0] }) },
  },
  sikk: {
    // 한 방이 센 위에서 내려치기
    power: { name: "해머 펀치", startup: 0.18, dmg: 95, hitY: 1.4,
      wind: P(S, { hips: [0, -0.6, 0], uArmR: [-2.9, 0, -0.2], fArmR: [-1.0, 0, 0], spine: [-0.2, 0, 0] }),
      strike: P(S, { hips: [0.2, 0.2, 0], spine: [0.45, 0, 0], chest: [0.1, 0.4, 0], uArmR: [-1.1, 0, -0.1], fArmR: [-0.2, 0, 0], fwd: 0.1 }) },
  },
  kcharon: {
    // 빠른 연타 하나 더
    hook: { next: "flurry" },
  },
  beeharon: {
    // 깡충 뛰는 미들킥
    midkick: { hop: 3.0, name: "깡충 미들킥" },
  },
};
MOVES.flurry = { name: "연타 마무리", startup: 0.08, active: 0.08, recovery: 0.3, dmg: 60, reach: 0.9, height: "mid", hitY: 1.3, stun: 0.45, push: 0.7,
  wind: P(S, { chest: [0, -0.3, 0] }),
  strike: P(S, { hips: [0.1, 0.2, 0], chest: [0.1, 0.5, 0], uArmR: [-1.6, 0, -0.05], fArmR: [-0.05, 0, 0], uArmL: [-1.4, 0, 0.05], fArmL: [-0.1, 0, 0], fwd: 0.1 }) };

export function getMove(charId, key) {
  const base = MOVES[key];
  const v = VARIANT[charId]?.[key];
  return v ? { ...base, ...v, key } : { ...base, key };
}

// ── 기술 · 상태 → Mixamo 동작 (3단계, 2026-12-07 · 12-08 전부 Mixamo 로) ──
// hit = 맞는 순간(초)을 직접 정할 때 (없으면 손발이 가장 멀리 뻗은 순간). c0 · c1 = 쓸 구간 (없으면 hit -0.35 ~ +0.55)
// hipXZ · hipY = 동작 속 몸 이동을 얼마나 쓸지. lower(+lowerT) = 골반 · 다리만 다른 동작 (앉아 주먹 = 앉은 다리 + 주먹)
// soft = 골반 기준 회전을 그만큼만 (Mixamo 에 낮은 발차기가 없어서 허벅지를 덜 들어 하단으로)
const CROUCH_LEGS = { lower: "crouch_idle", lowerT: 0.5 };
const AIR_LEGS = { lower: "unarmed_jump", lowerT: 1.15, hipY: 0 };
// 2026-12-08 사용자 고름: 서서 Z = Mma Kick(낮춤) · 점프 A · S = Run Jump Attack(뛰어 내려치기)
// 뒤로 A: 왼팔을 앞으로 내미는 준비(0.7초)가 아니라 팔을 위로 뻗는 순간(0.85초)에 맞음
export const MOVE_CLIP = {
  // 서서
  // 서서 A 연타 = 잽(왼) · 크로스(오른) · 훅(왼) (2026-12-08 사용자 고름, 후보 2번). 예전엔 셋 다 오른손이라 멋이 없었음
  jab: { c: "jab_cross", hit: 0.40, c0: 0.18, c1: 0.55 }, straight: { c: "jab_cross", hit: 0.67, c0: 0.5, c1: 1.0 }, hook: { c: "hook", hit: 0.40, c0: 0.15, c1: 0.9 }, power: { c: "cross_punch" },
  upper: { c: "uppercut" }, flurry: { c: "cross_punch" },
  lowkick: { c: "mma_kick", soft: { RightUpLeg: 0.4 } }, midkick: { c: "side_kick" }, highkick: { c: "roundhouse_kick" },
  spinkick: { c: "armada", hipXZ: 0 },      // 회오리 발차기(여러 바퀴) 대신 한 바퀴 돌려차기 (2026-12-08 사용자)
  // 앉아서
  // 앉아 A: 예전 Punching · Cross Punch(앉은 다리 위에 상체만) → 주먹이 옆으로 나감 → Body Jab Cross 상체 → 그래도 이상 → 아래처럼 통째로 (2026-12-08)
  // 2026-12-08 사용자: 후보 3번 — Mixamo 에 앉아 치는 동작이 없어서 몸을 낮춰 치는 동작을 다리까지 통째로. 낮은 잽(Lead Jab) → 몸통 크로스(Body Jab Cross 오른손)
  lowjab: { c: "lead_jab", hit: 0.5, c0: 0.25, c1: 0.85 }, lowjab2: { c: "body_jab_cross", hit: 0.67, c0: 0.55, c1: 1.0 },
  riseupper: { c: "uppercut" }, sweep: { c: "leg_sweep" }, lowfront: { c: "pontera", soft: { RightUpLeg: 0.4 } },
  // 뒤로 가면서
  backfist: { c: "standing_melee_attack_backhand", hit: 0.85, c0: 0.45, c1: 1.35 }, elbow: { c: "illegal_elbow_punch", hit: 1.1 },
  backkick: { c: "meia_lua_de_compasso", hipXZ: 0 }, flipkick: { c: "flip_kick", hipXZ: 0, hipY: 0.35 },
  // 점프 중 (몸 높이는 게임이 정하므로 hipY 0)
  jhammer: { c: "standing_melee_run_jump_attack", hit: 1.68, c0: 1.05, c1: 1.85, hipY: 0, hipXZ: 0 },
  jaxe: { c: "standing_melee_run_jump_attack", hit: 1.68, c0: 1.05, c1: 1.85, hipY: 0, hipXZ: 0 },
  jknee: { c: "flying_knee_punch_combo", hit: 0.9, c0: 0.65, c1: 1.3, hipY: 0, hipXZ: 0 },
  jside: { c: "flying_kick", c0: 0.15, c1: 0.7, hipY: 0, hipXZ: 0 },
  // 달리면서
  runknee: { c: "flying_knee_punch_combo", hit: 0.9, c0: 0.45, c1: 1.6, hipY: 0.3, hipXZ: 0 },
  flykick: { c: "flying_kick", c0: 0.0, c1: 0.95, hipY: 0.3, hipXZ: 0 },
  dropkick: { c: "drop_kick", hit: 1.15, c0: 0.75, c1: 2.9, hipY: 0.6, hipXZ: 0 },
};
// 캐릭터 고유 기술
const VARIANT_CLIP = {
  nowimyoung: { highkick: { c: "inside_crescent_kick" } },          // 내려찍기 발차기
  sikk: { power: { c: "standing_melee_attack_downward" } },         // 해머 펀치
};
// 기술 동작을 게임 시간에 맞추는 설정: 동작의 '맞는 순간' 이 게임의 맞는 순간(시작 + 판정 40%)에 오게 앞뒤를 따로 늘이고 줄임
// mc = MOVE_CLIP 칸, clip = 불러온 동작, T = { s, a, r } (확인 페이지 tools/pick.html 도 이것을 씀)
export function attackOpts(mc, clip, T) {
  const h = mc.hit ?? clip.hit;
  const c0 = mc.c0 ?? Math.max(0, h - 0.35), c1 = mc.c1 ?? Math.min(clip.dur, h + 0.55);
  return { loop: false, hipXZ: mc.hipXZ ?? 0.25, hipY: mc.hipY ?? 1, fade: 0.06, lower: mc.lower, lowerT: mc.lowerT, soft: mc.soft,
    warp: [[0, c0], [T.s + T.a * 0.4, h], [T.s + T.a + T.r, c1]] };
}
export function moveClip(charId, key) {
  return VARIANT_CLIP[charId]?.[key] ?? MOVE_CLIP[key] ?? null;
}
// 서기 (캐릭터마다): 가슴 · 골반 비틀림이 적은 동작 (2026-12-07)
// rollAt: 뒷구르기 끝 자세와 가장 비슷한 서기 동작 시점(초) — 구른 뒤 여기서부터 서기 동작을 시작해 이음매를 줄임 (2026-12-08)
// 나우아임영(tall): Fight Idle(팔을 앞으로 일자로 뻗음) → 식케이와 같은 Mma Idle (2026-12-09 사용자: 팔 좀 굽히고 자연스럽게)
export const IDLE_CLIP = { tall: { c: "mma_idle", rollAt: 2.3 }, heavy: { c: "mma_idle", rollAt: 2.3 }, quick: { c: "bouncing_fight_idle", rollAt: 0.47 }, bouncy: { c: "bouncing_fight_idle", speed: 1.15, rollAt: 0.47 } };
// 걷기: 권투 한 걸음을 되풀이 (2026-12-08 사용자: Stepping 은 총을 든 걸음 같다)
export const WALK_CLIP = { f: { c: "short_step_forward", from: 0, to: 1.0, speed: 1.8 }, b: { c: "step_backward", from: 0, to: 0.83, speed: 1.6 } };
// 상태 → 동작 (fighter.syncClip)
export const STATE_CLIP = {
  crouch: "crouch_idle", jump: "unarmed_jump", hitHigh: "head_hit", hitMid: "hit_to_body", block: "body_block",
  down: "falling_back_death", getup: "getting_up", roll: "stand_to_roll", backRoll: "quick_roll_to_run",
  runF: "running", runB: "running_backward", win: "victory",
};
// 게임이 받는 동작 (확인 페이지는 assets/anims/index.json 전부)
// 도발 동작 (4단계). 없는 캐릭터는 아래 TAUNT 인형 자세. 나우아임영 경동맥 키스 = DeepMotion(영상 → 상체 · 손가락 · 고개, 2026-12-08)
// turn: 도발 동안 몸을 카메라 쪽으로 트는 각(라디안)
// 경동맥 키스 (2026-12-08 사용자: 오른손 검지로 목 왼쪽 → 목 오른쪽 → 입술 위 → 팔 번쩍, 손이 몸에 파묻히지 않게 · 팔 올리고 내릴 때 손목 일자로)
//   reach: 손가락 끝(RightHandIndex4)을 그 순간 목 · 입술 위 지점에 맞춤 (rig.applyReach, 영상 0.4~0.6 · 0.7~0.9 · 1.0~1.2초)
//   wrist: 팔 올릴 때부터 손목을 팔뚝과 일자로 · offset: 왼팔(마이크 든 손)이 배에 파묻혀서 바깥 · 앞으로
export const TAUNT_CLIP = {
  // 식케이 랩 도발 = Mixamo 'Singing'(무대 걸으며 노래, 2026-12-08 사용자 후보 2번). 붕붕 피처링 소리(7.6초) 동안
  //   원래대로 걸어 다님 (2026-12-08 사용자). 2.0~11.6초(1.1m 걸어 나감 → 노래 → 돌아옴)를 1.28배로 틀어 소리 끝(7.6초)에 제자리로
  //   원래는 옆으로 걸어서, 동작 전체를 90° 돌려 상대 쪽으로 걸어갔다 돌아오게 (yaw, 2026-12-08 사용자). 걸어 나갈 때 0 → 90°, 돌아와 몸 돌릴 때 90° → 0
  //   상대 쪽에서 노래할 때 카메라를 보도록 오른쪽 팀(facing −1)은 좌우를 뒤집어 씀
  sikk: { c: "rap02_singing", from: 2.0, to: 11.6, speed: 1.28, hipXZ: 1, turn: 0, yaw: [[2.0, 0], [3.0, -Math.PI / 2], [11.0, -Math.PI / 2], [11.6, 0]] },
  nowimyoung: { c: "dm_kiss", hipXZ: 0, turn: 0.55,
    offset: { LeftArm: [-0.25, 0, 0.4] },
    wrist: { RightHand: [[1.22, 0], [1.4, 1], [2.6, 1]] },
    reach: { arm: "Right", tip: "RightHandIndex4", win: [0.1, 1.45], ramp: 0.15, keys: [
      { name: "목 왼쪽", t0: 0.45, t1: 0.6, ramp: 0.1, bone: "Neck", off: [0.055, 0.03, 0.095] },
      { name: "목 오른쪽", t0: 0.74, t1: 0.9, ramp: 0.1, bone: "Neck", off: [-0.055, 0.03, 0.095] },
      { name: "입술 위", t0: 1.0, t1: 1.12, ramp: 0.2, bone: "Head", off: [0, 0.04, 0.145] },
    ],
    // 손 · 팔뚝이 못 들어가는 몸 덩어리 (나우아임영 모델 겉면을 재서 정함: 가슴 앞 13cm · 목 앞 7.6cm · 얼굴 앞 13cm)
    body: [
      { bone: "Spine1", c: [0, 0, 0], r: [0.16, 0.14, 0.14] },
      { bone: "Spine2", c: [0, 0.03, 0], r: [0.175, 0.18, 0.13] },
      { bone: "Neck", c: [0, 0.03, 0], r: [0.065, 0.085, 0.075] },
      { bone: "Head", c: [0, 0.09, 0], r: [0.095, 0.145, 0.135] },
    ] } },
};
// 경기 끝 세리머니 (2026-12-10 사용자: 결과 화면에서 이긴 팀 두 명이 세리머니) — 캐릭터마다 다른 동작
//   후보 모아 보기: tools/motion_view.html?group=cere (Mixamo 7개)
//   2026-12-10 사용자: 전부 3번(헤드뱅잉) — 팔 올리는 동작은 겨드랑이가 이상해 보여서 안 씀
export const CERE_CLIP = { nowimyoung: { c: "cere_headbang" }, sikk: { c: "cere_headbang" }, kcharon: { c: "cere_headbang" }, beeharon: { c: "cere_headbang" } };
export const GAME_CLIPS = [...new Set([
  ...Object.values(CERE_CLIP).map((v) => v.c),
  ...Object.values(IDLE_CLIP).map((v) => v.c), ...Object.values(WALK_CLIP).map((v) => v.c), ...Object.values(STATE_CLIP), "shuffling", "dm_hwimin1", ...Object.values(TAUNT_CLIP).map((v) => v.c),
  ...[...Object.values(MOVE_CLIP), ...Object.values(VARIANT_CLIP).flatMap((v) => Object.values(v))].flatMap((v) => [v.c, v.lower].filter(Boolean)),
])];

// 기술 → 인형 키프레임
export function buildKeys(m, T, standPose) {
  const s = T.s, a = T.a, r = T.r;
  const back = m.air ? JUMP : m.stance === "crouch" ? CROUCH : standPose;
  const keys = [
    { t: s * 0.6, p: m.wind, e: "out" },
    { t: s, p: m.strike, e: "out" },
    { t: s + a, p: m.after ?? m.strike, e: "lin" },
    { t: s + a + r, p: back, e: "io", near: true },
  ];
  return keys;
}

// ── 도발 자세 (C) ──
export const TAUNT = {
  // 경동맥 키스: 손을 목에 대고 고개를 젖힘
  nowimyoung: [
    P(STAND, { hips: [0, 0.2, 0], uArmR: [-1.2, 0, -0.9], fArmR: [-2.4, 0, 0], uArmL: [0.1, 0, 0.15], fArmL: [-0.3, 0, 0], neck: [-0.4, 0.3, -0.4], spine: [-0.1, 0, 0] }),
    P(STAND, { hips: [0, 0.3, 0], uArmR: [-1.3, 0, -0.8], fArmR: [-2.5, 0, 0], uArmL: [0.1, 0, 0.2], fArmL: [-0.3, 0, 0], neck: [-0.5, 0.4, -0.5], spine: [-0.15, 0, 0.08], hipY: -0.04 }),
  ],
  // 붕붕 피처링 랩: 한 손 앞으로 · 고개 까딱
  sikk: [
    P(STAND, { hips: [0, 0.1, 0], uArmR: [-1.3, 0, -0.3], fArmR: [-0.6, 0, 0], uArmL: [-0.2, 0, 0.2], fArmL: [-1.2, 0, 0], neck: [0.3, 0.1, 0], hipY: -0.1 }),
    P(STAND, { hips: [0, 0.2, 0], uArmR: [-1.0, 0, -0.5], fArmR: [-0.9, 0, 0], uArmL: [-0.3, 0, 0.2], fArmL: [-1.4, 0, 0], neck: [-0.1, 0.2, 0], hipY: -0.03 }),
  ],
  // 명상: 책상다리로 앉아 손을 무릎에
  kcharon: null,
  beeharon: null,
};
const MEDITATE = P(STAND, {
  hipY: -0.72, flat: 0, hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [0.05, 0, 0],
  thighL: [-1.5, 0, 0.9], shinL: [2.6, 0, 0], thighR: [-1.5, 0, -0.9], shinR: [2.6, 0, 0],
  uArmL: [-0.4, 0, 0.35], fArmL: [-0.9, 0, 0], uArmR: [-0.4, 0, -0.35], fArmR: [-0.9, 0, 0],
});
TAUNT.kcharon = [MEDITATE, P(MEDITATE, { neck: [0.12, 0, 0], spine: [0.03, 0, 0] })];
TAUNT.beeharon = TAUNT.kcharon;
export const TAUNT_TIME = { nowimyoung: 2.5, sikk: 2.0, kcharon: 2.0, beeharon: 2.0 };

// ── 임시 필살기 (1단계: 달려들어 연타. 2 · 6단계에서 캐릭터마다 연출) ──
export const SUPER = {
  charge: P(STAND, { hipY: -0.2, spine: [0.3, 0, 0], uArmL: [-0.3, 0, 0.9], uArmR: [-0.3, 0, -0.9], fArmL: [-1.8, 0, 0], fArmR: [-1.8, 0, 0], neck: [-0.4, 0.28, 0] }),
  dash: P(STAND, { hipY: -0.15, spine: [0.5, 0, 0], neck: [-0.5, 0.28, 0], uArmR: [-1.4, 0, -0.1], fArmR: [-0.2, 0, 0], thighL: [-1.0, 0, 0], shinL: [1.0, 0, 0], thighR: [0.6, 0, 0], shinR: [0.6, 0, 0] }),
  hits: ["jab", "straight", "midkick", "hook", "upper"],
};
