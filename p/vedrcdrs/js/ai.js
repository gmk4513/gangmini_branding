// 컴퓨터 상대. 사람과 같은 입력 모양(왼 · 오 · 위 · 아래 + 누른 버튼)을 만든다
import { CFG } from "./config.js?v=20261211142234";
import { emptyInput } from "./input.js?v=20261211142234";

const BTNS = ["A", "S", "Z", "X"];
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
function weighted(list) {
  let sum = 0;
  for (const [, w] of list) sum += w;
  let r = Math.random() * sum;
  for (const [k, w] of list) { r -= w; if (r <= 0) return k; }
  return list[0][0];
}

// 난이도 (2026-12-11 사용자: 지금 그대로 = NORMAL, 더 이기기 어려운 HARD 하나 추가). 기술 · 데미지(밸런스)는 같고 머리만 다름
//   block: 상대 공격을 막을 확률 · lowRead: 하단을 앉아 막을 확률 · react: 막기 반응 [최소, 폭]초 · combo: 연타 이어 누를 확률 · comboMax
//   hold: 할 일을 다시 고르는 간격 [최소, 폭] · roll: 뒷구르기 · superRate: 필살기 쓰는 빠르기 · wait · retreat: 머뭇거림 가중치 배율
//   punish: 상대 기술이 헛나가 빈틈일 때 바로 때릴 확률 (NORMAL 은 안 함)
export const LEVELS = {
  normal: { block: 0.475, lowRead: 0.55, react: [0.08, 0.12], combo: 0.55, comboMax: 2, hold: [0.12, 0.35], roll: 0.45, superRate: 2.5, wait: 1, retreat: 1, guard: 2.0, punish: 0 },
  hard: { block: 0.8, lowRead: 0.9, react: [0.04, 0.07], combo: 0.85, comboMax: 3, hold: [0.07, 0.18], roll: 0.8, superRate: 7, wait: 0.35, retreat: 0.6, guard: 2.2, punish: 0.85 },
};

export class AI {
  constructor(diff = "normal") {
    this.diff = LEVELS[diff] ? diff : "normal";
    this.L = LEVELS[this.diff];
    this.intent = "wait"; this.hold = 0;
    this.queue = [];            // 연타용 예약 버튼
    this.seenAtk = null; this.block = false; this.low = false; this.blockT = 0;
  }

  think(dt, me, opp, myTeam, oppTeam, match) {
    const inp = emptyInput();
    inp.pressed = {};
    if (!me || !opp || me.state === "bench" || me.state === "tagIn") return inp;
    const dx = opp.x - me.x, dist = Math.abs(dx);
    const toward = Math.sign(dx) || me.facing;
    const fwd = toward > 0 ? "right" : "left", back = toward > 0 ? "left" : "right";

    // 쓰러졌을 때: 가끔 뒷구르기로 일어남
    if (me.state === "lying" || me.state === "down") {
      if (this.rollPick === undefined) this.rollPick = Math.random() < this.L.roll;
      if (this.rollPick) inp[back] = true;
      return inp;
    }
    this.rollPick = undefined;

    // 상대가 도발 중이면 달려들지 않고 앞뒤로 왔다 갔다 하며 거리만 잼 (2026-12-08 사용자: 도발 동작이 잘 보이게)
    if (opp.state === "taunt" && me.canAct() && me.state !== "jump") {
      this.queue.length = 0;
      this.paceT = (this.paceT ?? 0) - dt;
      if (this.paceT <= 0) {
        this.paceT = 0.35 + Math.random() * 0.45;
        this.paceDir = dist < 2.6 ? -1 : dist > 3.8 ? 1 : Math.random() < 0.5 ? 1 : -1;
      }
      if (dist < 2.2) this.paceDir = -1; else if (dist > 4.0) this.paceDir = 1;
      if (this.paceDir > 0) inp[fwd] = true; else if (this.paceDir < 0) inp[back] = true;
      return inp;
    }
    this.paceT = 0;

    // 예약된 연타
    if (this.queue.length) {
      this.queue[0].at -= dt;
      if (this.queue[0].at <= 0) {
        const q = this.queue.shift();
        if (me.state === "attack") {
          inp.pressed[q.btn] = true;
          if (q.stance === "crouch") inp.down = true;
          if (q.stance === "back") inp[back] = true;
        } else this.queue.length = 0;
      }
      if (me.state === "attack" || this.queue.length) return inp;
    }

    const L = this.L;
    // HARD: 상대 기술이 끝나 가는 빈틈(헛나간 뒤)에 가까우면 바로 반격 (기술마다 한 번)
    const om = opp.move;
    if (L.punish && om && opp.state === "attack" && opp.moveT >= opp.mT.s + opp.mT.a && dist < 1.9 && me.canAct() && this.punished !== om) {
      this.punished = om;
      if (Math.random() < L.punish) {
        const btn = pick(["A", "A", "S", "Z"]);
        inp.pressed[btn] = true;
        for (let i = 0, at = 0.2; i < L.comboMax && Math.random() < L.combo; i++, at = 0.22) this.queue.push({ btn, stance: "stand", at });
        return inp;
      }
    }
    if (!om) this.punished = null;
    // 상대 공격이 보이면 막을지 정함 (한 번만)
    const atk = om && opp.moveT < opp.mT.s + opp.mT.a && dist < 2.4;
    if (atk && this.seenAtk !== om) {
      this.seenAtk = om;
      this.block = Math.random() < L.block;
      this.low = om.height === "low" ? Math.random() < L.lowRead : Math.random() < 0.08;
      this.blockT = L.react[0] + Math.random() * L.react[1];    // 반응 늦음
    }
    if (!atk) this.seenAtk = null;
    if (atk && this.block && me.canAct()) {
      this.blockT -= dt;
      if (this.blockT <= 0) { inp[back] = true; if (this.low) inp.down = true; return inp; }
    }
    // 맞고 있거나 막는 중에는 계속 막기 (조금)
    if (me.state === "blockstun") { inp[back] = true; return inp; }

    // 교대: 체력이 적고 쉬는 쪽이 더 많을 때
    if (myTeam.tagCd <= 0 && me.canAct() && me.hp < CFG.MAX_HP * 0.32 && myTeam.bench.hp > me.hp + 200 && Math.random() < dt * 1.2) {
      inp.pressed.T = true; return inp;
    }
    // 필살기
    if (myTeam.gauge >= 1 && dist < 2.2 && me.canAct() && Math.random() < dt * L.superRate) { inp.pressed.D = true; return inp; }

    // 공중에서 가까우면 발차기
    if (me.state === "jump" && !me.move && dist < 1.6) { inp.pressed[pick(["X", "Z", "A"])] = true; return inp; }

    // 할 일 고르기
    this.hold -= dt;
    if (this.hold <= 0) {
      let list;
      const w = L.wait, r = L.retreat;
      if (dist > 2.8) list = [["approach", 6], ["jumpIn", 1], ["wait", 1.5 * w], ["retreat", 0.4 * r], ["taunt", dist > 4 ? 0.5 * w : 0]];
      else if (dist > 1.35) list = [["approach", 4], ["attackFar", 2.5], ["wait", 1.5 * w], ["retreat", 1 * r], ["jumpIn", 1], ["crouch", 0.5]];
      else list = [["attack", 5.5], ["guard", L.guard], ["retreat", 1.2 * r], ["crouch", 0.8], ["wait", 0.6 * w]];
      this.intent = weighted(list);
      this.hold = L.hold[0] + Math.random() * L.hold[1];
      this.fired = false;
    }

    switch (this.intent) {
      case "approach": inp[fwd] = true; break;
      case "retreat": inp[back] = true; break;
      case "guard": inp[back] = true; if (Math.random() < 0.3) inp.down = true; break;
      case "crouch": inp.down = true; break;
      case "jumpIn": if (!this.fired && me.canAct()) { inp.up = true; inp[fwd] = true; this.fired = true; } break;
      case "taunt": if (!this.fired && me.canAct()) { inp.pressed.C = true; this.fired = true; } break;
      case "attackFar":
      case "attack": {
        if (this.fired || !me.canAct()) break;
        this.fired = true;
        const far = this.intent === "attackFar";
        const stance = far ? weighted([["stand", 5], ["crouch", 2]]) : weighted([["stand", 6], ["crouch", 2.5], ["back", 1.2]]);
        const btn = far ? pick(["X", "Z", "S"]) : pick(BTNS);
        if (stance === "crouch") inp.down = true;
        if (stance === "back") inp[back] = true;
        inp.pressed[btn] = true;
        // 연타 이어 누르기
        let at = 0.2;
        for (let i = 0; i < L.comboMax && Math.random() < L.combo; i++) { this.queue.push({ btn, stance, at }); at = 0.22; }
        break;
      }
    }
    return inp;
  }
}
