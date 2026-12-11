// 필살기 연출: 닿는 순간 화면이 어두운 빛 공간으로 바뀌고, 카메라가 돌고 · 당기고 · 멀어지며
// 슬로우모션으로 연타 → 마지막 한 방에 상대가 쓰러진다. 끝나면 원래 맵.
// 6단계 (2026-12-08 사용자) 캐릭터마다:
//   KC 김하온   = 그대로 (연타 9 → 쓰러지면 yarr)
//   꿀벌 김하온 = 꿀벌 다섯 마리가 화면 벽에 팅팅 튕기며 별을 그리고 → 하나씩 날아와 침으로 공격. 소리('삥돌아 튕겨서 제자리 반복')를 두 번 이어서
//   나우아임영  = 경동맥 키스(도발 동작)를 슬로우모션으로 → 그 뒤에 예전 연타 그대로
//   식케이      = 예전 연타 그대로 + 맨 끝에 '응석' 돌을 들어 던짐
import * as THREE from "three";
import { Rig } from "./rig.js?v=20261211142552";
import * as M from "./moves.js?v=20261211142552";
import { CFG } from "./config.js?v=20261211142552";
import { ANIMS } from "./anim.js?v=20261211142552";
import { playClip, clipLength } from "./sound.js?v=20261211142552";
import { makeBee, makeRock, glowDot } from "./props.js?v=20261211142552";

// 캐릭터마다 연타 순서 (기술 이름)
const SEQ = {
  kcharon: ["jab", "straight", "hook", "midkick", "flurry", "highkick", "spinkick", "power", "upper"],
  beeharon: ["jknee", "midkick", "highkick", "upper"],
  nowimyoung: ["jab", "straight", "highkick", "midkick", "hook", "power", "spinkick", "upper"],
  sikk: ["power", "hook", "midkick", "straight", "upper"],
};
const GHOST_COL = { kcharon: 0xff8a2a, beeharon: 0xffd23a, nowimyoung: 0xff3a6a, sikk: 0xb070ff };
export const SUPER_DMG = 260;     // 필살기 전체 데미지 (공격력 배율 곱하기 전)

// 나우아임영: 키스 동작 빠르기 (0.6 = 1.7배 느리게) → 그 뒤 연타 간격
const KISS_SLOW = 1.0, NOW_GAP = 0.6;   // 키스는 도발과 같은 빠르기 (2026-12-09 사용자: 필살기 때 너무 느림, 예전 0.6)
// 식케이: 연타 간격 · 돌 던지기 (내려찍기 동작 Standing Melee Attack Downward 를 게임초 → 동작초로)
//   오른손 한 손으로 내려찍는 동작: 오른손이 0.55~0.7초에 머리 위(1.7m) → 0.72초부터 앞으로 내림 → 여기서 돌을 놓음 (동작에서 잼)
//   머리 위에서 잠깐 버팀(0.55 → 0.62). 게임초는 슬로우(0.5) 기준이라 실제는 2배
const SIKK_GAP = 0.5, THROW_WARP = [[0, 0.05], [0.3, 0.55], [0.45, 0.62], [0.53, 0.74], [0.9, 1.4]], THROW_REL = 0.53, ROCK_FLY = 0.5;
// 꿀벌 (2026-12-08 사용자: 별 그리며 화면 벽에 튕기는 건 이상 → 진짜 벌떼처럼 마구잡이로 날며 스치듯 연속으로 때림, 크기 작게)
//   0.25초 김하온 몸에서 쏟아져 나옴 → 상대 둘레를 제멋대로 날아다니다 정해진 때마다 한 마리씩 몸을 꿰뚫고 지나감(스침 = 한 방)
//   → 마지막에 모두 한꺼번에 날아들어 띄워 쓰러뜨림 → 흩어지며 사라짐
const BEE_N = 10, BEE_OUT = 0.25, BEE_SIZE = 0.5;     // 0.42 → 0.5 (2026-12-08 사용자: 아주 조금만 더 크게)
const BEE_GRAZE = Array.from({ length: 12 }, (_, i) => 0.95 + i * 0.22);   // 스치는 때 (12번)
const BEE_FINAL = 3.55, BEE_DASH = 0.13;                                   // 마지막 한꺼번에 · 스칠 때 몸 앞뒤로 걸리는 시간

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3();
const ease = (u) => u * u * (3 - 2 * u);

// 잔상 인형 5개 (캐릭터마다 한 번만 만들어 두고 다시 씀 — 필살기 때마다 새로 만들면 약 0.15초 멈췄음, 2026-12-10)
const GHOSTS = {};
export function ghostsFor(def, scene) {
  const list = (GHOSTS[def.id] ??= Array.from({ length: 5 }, () => {
    const r = new Rig(def);
    const mat = new THREE.MeshBasicMaterial({ color: GHOST_COL[def.id] ?? 0xff8a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    r.root.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
    return { r, mat, life: 0 };
  }));
  for (const g of list) { g.life = 0; g.mat.opacity = 0; g.r.root.visible = false; scene.add(g.r.root); }
  return list;
}

export class SuperCine {
  constructor(match, att, def) {
    Object.assign(this, { m: match, att, def });
    this.t = 0;
    this.f = att.facing;
    this.kind = att.id;
    const info = att.def.super;
    const sl = clipLength(info.sound) || 3;
    this.soundLen = sl;
    this.slow = 0.5;              // 캐릭터 움직임 빠르기 (슬로우모션)
    this.attach = true;           // 때리는 동안 상대에게 붙어 있기
    this.strikeT = -9;            // 잔상: 마지막으로 휘두른 때
    this.done = false;            // 마지막 한 방이 들어갔는지
    this.yarrAt = null;
    this.finish = info.finish;

    if (this.kind === "beeharon") {
      this.len = sl * 2;                                   // 소리를 두 번 이어서 (2026-12-08 사용자: 얘 필살기만 짧아서)
      this.n = BEE_GRAZE.length + 1;
      this.hitTimes = [];
      this.replayAt = sl;
    } else if (this.kind === "nowimyoung") {
      const kd = (ANIMS.clips[M.TAUNT_CLIP.nowimyoung.c]?.dur ?? 2.6) / KISS_SLOW;
      this.kissEnd = kd;
      this.slow = KISS_SLOW;
      this.n = info.hits;
      const gap = Math.max(NOW_GAP, (sl * 0.84 - (kd + 0.25)) / Math.max(1, this.n - 1));   // 연타를 노래 끝 무렵까지 고르게
      this.hitTimes = Array.from({ length: this.n }, (_, i) => kd + 0.25 + i * gap);
      this.len = Math.max(sl, this.hitTimes[this.n - 1] + 0.7);
    } else if (this.kind === "sikk") {
      this.n = info.hits + 1;                               // 연타 + 돌
      this.hitTimes = Array.from({ length: info.hits }, (_, i) => 0.45 + i * SIKK_GAP);
      this.throwAt = this.hitTimes[info.hits - 1] + 0.35;
      this.releaseAt = this.throwAt + THROW_REL / this.slow;
      this.len = Math.max(sl, this.releaseAt + ROCK_FLY + 0.9);
    } else {
      this.len = Math.max(2.0, sl);
      this.n = info.hits;
      const first = Math.min(0.5, this.len * 0.2), last = this.len * (info.finish ? 0.84 : 0.8);
      this.hitTimes = Array.from({ length: this.n }, (_, i) => (this.n === 1 ? last : first + ((last - first) * i) / (this.n - 1)));
    }
    this.hi = 0;
    this.end = this.len + 0.5;

    // 자리: 상대를 바로 앞에
    def.x = att.x + this.f * (this.kind === "beeharon" ? 2.0 : 0.7 + CFG.BODY_R);   // 꿀벌: 김하온은 조금 떨어져 지켜봄
    if (this.kind === "beeharon") this.attach = false;
    def.state = "cineWait"; def.t = 0;
    this.center = (att.x + def.x) / 2;

    this.voice = playClip(info.sound);
    match.stage.setVoid(true, this.center);
    match.sfx.warp();
    match.fx.flash(0xffffff, 0.45);
    match.talk.clear();
    if (this.kind === "nowimyoung") { att.cineClip = "kiss"; att.cineN++; }

    // 잔상 (반투명 인형 5개를 돌려 씀)
    this.ghosts = ghostsFor(att.def, match.scene);
    this.gT = 0; this.gi = 0; this.eT = 0;
    this.props = [];
    if (this.kind === "beeharon") this.initBees();
    if (this.kind === "sikk") this.initRock();
  }

  update(dt) {
    this.t += dt;
    const { att, def, f, m } = this;
    while (this.hi < this.hitTimes.length && this.t >= this.hitTimes[this.hi]) {
      const i = this.hi++;
      this.hit(i, i === this.n - 1);
    }
    if (this.kind === "nowimyoung" && att.cineClip === "kiss" && this.t >= this.kissEnd) { att.cineClip = null; this.slow = 0.5; }
    if (this.replayAt != null && this.t >= this.replayAt) { this.voice = playClip(att.def.super.sound); this.replayAt = null; }
    if (this.bees) this.updateBees(dt);
    if (this.rock) this.updateRock(dt);
    // 때리는 동안은 상대에게 붙어 있기
    if (this.attach && !this.done) att.x += (def.x - f * (0.7 + CFG.BODY_R) - att.x) * Math.min(1, dt * 8);
    if (this.push) {                                     // 식케이: 마지막 연타에 상대가 뒤로 밀려남
      const p = this.push, u = Math.min(1, (this.t - p.t0) / 0.5);
      def.x = p.x0 + (p.x1 - p.x0) * (1 - (1 - u) * (1 - u));
    }

    // 불씨: 몸 둘레에서 계속
    this.eT -= dt;
    if (this.eT <= 0) {
      this.eT = 0.06;
      tmp.set(att.x + (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 1.4 * att.rig.scale, 0);
      m.fx.embers(tmp, 2, 0.5, 1.6);
    }
    // 잔상 (휘두를 때만)
    this.gT -= dt;
    const striking = this.t - this.strikeT < 0.3;
    if (this.gT <= 0 && striking) {
      this.gT = 0.07;
      const g = this.ghosts[this.gi++ % this.ghosts.length];
      g.r.cur = JSON.parse(JSON.stringify(att.rig.cur));
      g.r.apply();
      g.r.root.position.copy(att.obj.position);
      g.r.root.rotation.copy(att.obj.rotation);
      g.r.root.visible = true;
      g.life = 0.35;
    }
    for (const g of this.ghosts) {
      if (g.life <= 0) continue;
      g.life -= dt;
      g.mat.opacity = Math.max(0, g.life / 0.35) * 0.28;
      if (g.life <= 0) g.r.root.visible = false;
    }
    // yarr: 마지막 한 방에 상대가 쓰러지면 (KC 김하온)
    if (this.finish && this.done && this.yarrAt === null && ["lying"].includes(def.state)) {
      this.yarrAt = this.t;
      playClip(this.finish);
      this.end = Math.max(this.end, this.t + 0.9);
    }
    return this.t >= this.end;
  }

  // i 번째 한 방. prop = 소품(꿀벌 · 돌)이 때림 → 공격하는 캐릭터는 안 움직임, pos = 맞는 곳
  hit(i, last, prop = null) {
    const { att, def, f, m } = this;
    if (this.done) return;
    let hitY = 1.3;
    if (!prop) {
      const seq = SEQ[att.id] ?? SEQ.kcharon;
      const lastSwing = last || (this.kind === "sikk" && i === this.hitTimes.length - 1);
      const mv = M.getMove(att.id, lastSwing ? "upper" : seq[i % seq.length]);
      att.rig.play([{ t: 0.05, p: mv.wind }, { t: 0.13, p: mv.strike }, { t: 0.4, p: mv.after ?? mv.strike }]);
      att.cineMove = mv.key; att.cineN++;           // Mixamo 동작 (fighter.syncClip)
      this.strikeT = this.t;
      hitY = mv.hitY ?? 1.3;
    }
    const total = SUPER_DMG * att.def.power * CFG.DMG_SCALE;
    const dmg = Math.round(last ? total * 0.45 : (total * 0.55) / Math.max(1, this.n - 1));
    if (prop?.pos) tmp.copy(prop.pos);
    else tmp.set(def.x - f * 0.15, hitY * Math.min(att.rig.scale, def.rig.scale), 0.25);
    const big = last || prop?.big, small = !big && prop?.small;
    m.fx.spark(tmp, big ? 0xff6a2a : 0xffd24a, big ? 1.8 : small ? 0.55 : 1.1);
    m.fx.embers(tmp, big ? 40 : small ? 6 : 14, 0.3, big ? 4 : 2.6);
    m.sfx.hit(big ? 1.2 : small ? 0.3 : 0.75);
    m.shake(big ? 0.3 : small ? 0.04 : 0.1);
    m.stage.pulse?.(big ? 1.6 : small ? 0.4 : 1);   // 빛 공간 바닥 번쩍 + 고리 퍼짐
    m.hitstop = big ? 0.14 : small ? 0.015 : 0.05;
    att.team.combo = i + 1; att.team.comboShow = i + 1;
    if (last || def.hp - dmg <= 0) {
      def.takeHit({ knock: "launch", stun: 0.5, push: 1, height: "mid" }, att, false, dmg);
      this.done = true;
    } else {
      def.hp -= dmg;
      def.state = "superHit"; def.hitN++; def.hitHigh = !!(i % 2);
      def.rig.play([{ t: 0.05, p: i % 2 ? M.HIT_HIGH : M.HIT_MID }, { t: 0.4, p: def.style.stand, e: "io" }]);
      def.x += f * 0.06;
      // 식케이: 연타 마지막에 상대를 뒤로 밀어 돌 던질 거리를 만듦
      if (this.kind === "sikk" && i === this.hitTimes.length - 1) {
        const lim = CFG.ARENA_HALF - 0.6;
        this.attach = false;
        this.push = { t0: this.t, x0: def.x, x1: THREE.MathUtils.clamp(att.x + f * 3.3, -lim, lim) };
      }
    }
  }

  // ── 꿀벌 ──
  initBees() {
    const { m } = this;
    const dot = glowDot();
    this.dotTex = dot;
    this.bees = [];
    for (let i = 0; i < BEE_N; i++) {
      const g = makeBee();
      g.scale.setScalar(BEE_SIZE * (0.85 + Math.random() * 0.3));
      g.visible = false;
      m.scene.add(g); this.props.push(g);
      const trail = [];
      for (let k = 0; k < 18; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffe9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
        s.visible = false; s.renderOrder = 9;
        m.scene.add(s); this.props.push(s);
        trail.push({ s, life: 0 });
      }
      this.bees.push({ g, trail, ti: 0, tT: 0, state: "wait", pos: new THREE.Vector3(), vel: new THREE.Vector3(), aim: new THREE.Vector3(), aimT: 0, ph: Math.random() * 9, dash: null });
    }
    // 스칠 때마다 어느 벌이 갈지 (돌아가며)
    this.grazes = BEE_GRAZE.map((t, k) => ({ t, bee: (k * 3) % BEE_N, done: false }));
  }
  chest(out, k = 0) { return out.set(this.def.x - this.f * 0.05, (1.05 + k) * this.def.rig.scale, 0); }
  updateBees(dt) {
    const { att, m, t, f } = this;
    if (!this.buzzed && t >= BEE_OUT) { this.buzzed = true; m.sfx.buzz(3.4); }
    const chest = this.chest(new THREE.Vector3());
    // 스칠 차례가 된 벌: 지금 자리에서 몸을 꿰뚫고 반대쪽으로 빠져나감
    for (const gz of this.grazes) {
      const b = this.bees[gz.bee];
      if (!gz.done && t >= gz.t - BEE_DASH && b.state === "fly") {
        gz.done = true;
        const through = this.chest(new THREE.Vector3(), (Math.random() - 0.5) * 0.45);
        through.z += (Math.random() - 0.5) * 0.25;
        const dir = through.clone().sub(b.pos).setY(0).normalize();
        if (dir.lengthSq() < 0.01) dir.set(f, 0, 0);
        b.dash = { t0: t, from: b.pos.clone(), mid: through, to: through.clone().addScaledVector(dir, 0.9 + Math.random() * 0.4).add(new THREE.Vector3(0, (Math.random() - 0.3) * 0.6, (Math.random() - 0.5) * 0.6)), hit: false, k: this.grazes.indexOf(gz) };
        b.state = "dash";
      }
    }
    this.bees.forEach((b, i) => {
      const prev = b.pos.clone();
      if (b.state === "wait" && t >= BEE_OUT + i * 0.03) {   // 김하온 몸에서 쏟아져 나옴
        b.state = "fly"; b.g.visible = true;
        b.pos.set(att.x + f * 0.15, (0.9 + Math.random() * 0.5) * att.rig.scale, 0.1);
        b.vel.set(f * (3 + Math.random() * 3), (Math.random() - 0.2) * 3, (Math.random() - 0.5) * 4);
      }
      if (b.state === "fly") {                        // 상대 둘레를 제멋대로 (목표 점이 자주 바뀌고 · 지그재그)
        b.aimT -= dt;
        if (b.aimT <= 0) {
          b.aimT = 0.18 + Math.random() * 0.35;
          const a = Math.random() * Math.PI * 2, r = 0.45 + Math.random() * 1.0;
          b.aim.set(chest.x + Math.cos(a) * r, chest.y + (Math.random() - 0.45) * 1.1, Math.sin(a) * r * 0.8 + 0.15);
        }
        b.vel.addScaledVector(tmp.subVectors(b.aim, b.pos), dt * 22).multiplyScalar(Math.exp(-dt * 3.2));
        const sp = b.vel.length(); if (sp > 7) b.vel.multiplyScalar(7 / sp);
        b.ph += dt * (14 + i);
        b.pos.addScaledVector(b.vel, dt);
        b.pos.y += Math.sin(b.ph) * 0.012; b.pos.z += Math.cos(b.ph * 1.3) * 0.01;
        b.pos.z = THREE.MathUtils.clamp(b.pos.z, -1.4, 1.6); b.pos.y = Math.max(0.25, b.pos.y);
        if (t >= BEE_FINAL + i * 0.012) {              // 마지막: 모두 한꺼번에 날아듦
          b.state = "final"; b.dash = { t0: t, from: b.pos.clone(), mid: this.chest(new THREE.Vector3(), (Math.random() - 0.5) * 0.5) };
        }
      }
      if (b.state === "dash") {                        // 꿰뚫고 지나감 (가운데에서 한 방)
        const d = b.dash, u = (t - d.t0) / (BEE_DASH * 2);
        if (u < 0.5) b.pos.lerpVectors(d.from, d.mid, u * 2);
        else b.pos.lerpVectors(d.mid, d.to, Math.min(1, (u - 0.5) * 2));
        if (!d.hit && u >= 0.5) { d.hit = true; this.hit(d.k, false, { pos: d.mid, small: true }); }
        if (u >= 1) { b.state = "fly"; b.vel.subVectors(d.to, d.mid).multiplyScalar(4); b.aimT = 0; }
      }
      if (b.state === "final") {
        const d = b.dash, u = Math.min(1, (t - d.t0) / 0.2);
        b.pos.lerpVectors(d.from, d.mid, u * u);
        if (u >= 1) {
          if (!this.finalHit) { this.finalHit = true; this.hit(this.n - 1, true, { pos: chest.clone(), big: true }); }
          b.state = "scatter"; b.t0 = t;
          b.vel.set((Math.random() - 0.5) * 6, 1 + Math.random() * 3, (Math.random() - 0.5) * 5);
        }
      }
      if (b.state === "scatter") {                     // 흩어지며 작아져 사라짐
        const u = (t - b.t0) / 0.5;
        b.pos.addScaledVector(b.vel, dt);
        b.g.scale.setScalar(BEE_SIZE * Math.max(0, 1 - u));
        if (u >= 1) { b.state = "gone"; b.g.visible = false; }
      }
      if (b.state !== "wait" && b.state !== "gone") {
        b.g.position.copy(b.pos);
        if (prev.distanceToSquared(b.pos) > 1e-8) { tmp2.subVectors(b.pos, prev).add(b.pos); b.g.lookAt(tmp2); }
        b.g.flap(t + i);
        b.tT -= dt;                                    // 옅은 꼬리 빛
        if (b.tT <= 0) {
          b.tT = 0.016;
          const d = b.trail[b.ti++ % b.trail.length];
          d.s.position.copy(b.pos); d.s.visible = true; d.life = 0.26;
        }
      }
      for (const d of b.trail) {
        if (d.life <= 0) continue;
        d.life -= dt;
        const k = Math.max(0, d.life / 0.26);
        d.s.material.opacity = k * 0.45;
        d.s.scale.setScalar(0.015 + k * 0.04);
        if (d.life <= 0) d.s.visible = false;
      }
    });
  }

  // ── 응석 돌 ──
  initRock() {
    this.rock = makeRock(0.9);
    this.rock.visible = false;
    this.rock.scale.setScalar(0.01);
    this.m.scene.add(this.rock); this.props.push(this.rock);
    this.rockState = "wait";
    this.rockSpin = 0;
  }
  updateRock(dt) {
    const { att, def, f, m, t, rock } = this;
    const R = 0.9;
    if (this.rockState === "wait" && t >= this.throwAt) {
      this.rockState = "lift";
      att.cineClip = "throw"; att.cineWarp = THROW_WARP; att.cineN++;
      rock.visible = true;
      m.fx.flash(0xffd9a0, 0.2);
      m.sfx.superStart();
    }
    if (this.rockState === "lift") {                  // 오른손 위에 돌이 생겨나며 커짐
      const B = att.rig.model?.bones;
      if (B) B.RightHand.getWorldPosition(tmp);
      else tmp.set(att.x, 2 * att.rig.scale, 0);
      const g = Math.min(1, (t - this.throwAt) / 0.55);
      rock.scale.setScalar(Math.max(0.01, ease(g)));
      rock.position.set(tmp.x, tmp.y + R * 0.8 * rock.scale.x, tmp.z);
      rock.rotation.z = Math.sin(t * 9) * 0.05;
      if (Math.random() < 0.5) m.fx.embers(rock.position, 2, 0.6, 1.2);
      if (t >= this.releaseAt) {
        this.rockState = "fly"; this.rockT0 = t;
        this.rockFrom = rock.position.clone();
        m.sfx.heave();
      }
    }
    if (this.rockState === "fly") {                   // 포물선으로 날아가 상대에게 쾅
      const u = Math.min(1, (t - this.rockT0) / ROCK_FLY);
      tmp.set(def.x - f * 0.2, 1.05 * def.rig.scale, 0);
      rock.position.lerpVectors(this.rockFrom, tmp, u);
      rock.position.y += Math.sin(u * Math.PI) * 0.6;
      rock.rotation.z -= f * dt * 7;
      if (u >= 1) {
        this.rockState = "bounce"; this.rockT0 = t;
        this.rockV = new THREE.Vector3(f * 2.2, 3.2, 0);
        this.hit(this.n - 1, true, { pos: tmp.clone(), big: true });
        m.sfx.crash();
        m.shake(0.55);
        m.fx.flash(0xffffff, 0.3);
        this.end = Math.max(this.end, t + 1.4);
      }
    }
    if (this.rockState === "bounce") {                // 튕겨 굴러가다 작아지며 사라짐
      const u = (t - this.rockT0) / 1.1;
      this.rockV.y -= 9.8 * dt;
      rock.position.addScaledVector(this.rockV, dt);
      if (rock.position.y < R * rock.scale.x) { rock.position.y = R * rock.scale.x; this.rockV.y = Math.abs(this.rockV.y) * 0.35; this.rockV.x *= 0.7; }
      rock.rotation.z -= this.rockV.x * dt / R;
      if (u > 0.6) rock.scale.setScalar(Math.max(0.01, 1 - (u - 0.6) / 0.4));
      if (u >= 1) { this.rockState = "gone"; rock.visible = false; }
    }
  }

  // 카메라: 얼굴 가까이 → 둘레를 돌기 → 낮은 각도 → 멀리 빠지기 (u = 0~1)
  // noFace: 얼굴 가까이 대신 허리 위가 다 보이게 (나우아임영, 2026-12-09 사용자: 얼굴 퀄리티가 썩 좋지 않아 가까이 안 찍게)
  baseCam(u, pos, look, noFace = false) {
    const { att, def, f } = this;
    const c = (att.x + def.x) / 2;
    const s = att.rig.scale;
    if (u < 0.16) {
      if (noFace) { pos.set(att.x + f * 1.9, 1.35 * s, 2.6); look.set(att.x + f * 0.4, 1.2 * s, 0); }
      else { pos.set(att.x + f * 1.25, 1.55 * s, 1.15); look.set(att.x, 1.45 * s, 0); }
    } else if (u < 0.55) {
      const k = (u - 0.16) / 0.39;
      const a = 1.0 - k * 2.0;          // 앞쪽 반원만 (오른쪽 → 왼쪽)
      pos.set(c + Math.sin(a) * 3.3 * f, 1.1 + k * 1.0, Math.cos(a) * 3.3);
      look.set(c, 1.1, 0);
    } else if (u < 0.8) {
      pos.set(c - f * 1.0, 0.3, 2.7);
      look.set(c + f * 0.2, 1.3, 0);
    } else {
      pos.set(c - f * 1.6, 2.4, 6.4);
      look.set(def.x, 0.7, 0);
    }
  }
  camera(pos, look) {
    const { att, def, f, t } = this;
    const s = att.rig.scale;
    const c = (att.x + def.x) / 2;
    if (this.kind === "nowimyoung" && t < this.kissEnd) {
      // 경동맥 키스: 몸을 카메라 쪽으로 튼 방향에서 천천히 다가감. 얼굴 가까이는 안 찍고 허리 위 + 번쩍 든 팔까지 (2026-12-09 사용자)
      //   예전: 얼굴에서 약 1.5m 까지 다가감 → 이제 약 2.8m 에서 멈춤
      const k = ease(Math.min(1, t / this.kissEnd));
      pos.set(att.x + f * (2.3 - k * 0.3), (1.4 + k * 0.05) * s, 2.9 - k * 0.4);
      look.set(att.x + f * 0.05, 1.3 * s, 0);
      return;
    }
    if (this.kind === "nowimyoung") return this.baseCam((t - this.kissEnd) / (this.len - this.kissEnd), pos, look, true);
    if (this.kind === "beeharon") {
      if (t < 0.45) { pos.set(att.x + f * 1.25, 1.5 * s, 1.3); look.set(att.x, 1.35 * s, 0); return; }
      if (t < BEE_FINAL + 0.25) {                    // 벌떼에 둘러싸인 상대를 천천히 돌며
        const a = 0.5 - (t - 0.45) * 0.28;
        pos.set(def.x - f * (0.6 + Math.sin(a) * 2.2), 1.35, 0.5 + Math.cos(a) * 2.4); look.set(def.x - f * 0.25, 1.1, 0); return;
      }
      pos.set(c - f * 1.6, 2.4, 6.4); look.set(def.x, 0.7, 0); return;
    }
    if (this.kind === "sikk") {
      if (t < this.throwAt) return this.baseCam(Math.min(0.79, (t / this.throwAt) * 0.6), pos, look);
      const d = Math.abs(def.x - att.x);
      if (this.rockState === "lift") { pos.set(att.x + f * 1.9, 1.15, 5.3 + d * 0.3); look.set(att.x + f * 0.7, 1.75, 0); return; }   // 돌이 잘리지 않게 조금 멀리서 올려다봄
      pos.set(c - f * 0.4, 1.5, 4.6 + d * 0.5); look.set(c + f * 0.3, 1.1, 0); return;
    }
    this.baseCam(t / this.len, pos, look);
  }

  close() {
    const { m } = this;
    m.stage.setVoid(false);
    m.fx.flash(0xffffff, 0.35);
    for (const g of this.ghosts) m.scene.remove(g.r.root);   // 잔상 인형은 버리지 않고 다음 필살기에 다시 씀
    this.ghosts = [];
    for (const p of this.props) { m.scene.remove(p); if (p.isSprite) p.material.dispose(); }
    this.rock?.dispose(); this.dotTex?.dispose();
    this.props = [];
    this.att.cineClip = null;
  }
  abort() { this.voice?.stop(); this.close(); }
}
