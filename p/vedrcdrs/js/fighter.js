// 싸우는 캐릭터 한 명: 움직임 · 기술 · 맞기 · 교대
import { CFG } from "./config.js?v=20261211142933";
import { Rig, P, takeRig } from "./rig.js?v=20261211142933";
import * as M from "./moves.js?v=20261211142933";
import { ANIMS } from "./anim.js?v=20261211142933";

const ACT = new Set(["idle", "walkF", "walkB", "runF", "runB", "crouch"]);
const NO_HIT = new Set(["down", "lying", "getup", "rollBack", "tagOut", "tagIn", "bench", "win", "cine", "cineWait"]);
const TAU = Math.PI * 2;

export class Fighter {
  constructor(id, def, team) {
    this.id = id;
    this.def = { ...def, id };
    this.team = team;
    this.rig = takeRig(this.def);
    const tc = M.TAUNT_CLIP[this.def.id];
    if (tc?.reach) this.rig.prebake(tc.c, tc);   // 도발 팔 보정 미리 계산
    this.obj = this.rig.root;
    this.style = M.STYLE[def.style];
    this.hp = CFG.MAX_HP;
    this.reset(0, 1);
  }

  reset(x, facing) {
    Object.assign(this, {
      x, y: 0, vx: 0, vy: 0, facing, state: "idle", t: 0,
      move: null, moveT: 0, moveBtn: null, moveHit: false, moveContact: false, buffer: null, mT: null,
      invuln: 0, stun: 0, koed: false, crouching: false, holdBack: false, airUsed: false,
      bobT: Math.random() * 6, walkPhase: 0, sup: null, tapDir: 0, tapAt: -9, clock: 0,
    });
    this.rig.stop();
    this.rig.cur = P(this.style.stand);
    this.clipKey = undefined; this.moveN = 0; this.hitN = 0; this.jumpN = 0; this.downN = 0; this.cineN = 0; this.cineMove = null; this.airT = 0.6;
    this.rig.setClip(null, { fade: 0 });
    this.obj.visible = true;
    this.place();
  }

  get grounded() { return this.y <= 0 && this.vy <= 0; }
  canAct() { return ACT.has(this.state); }
  hittable() { return this.obj.visible && !NO_HIT.has(this.state) && this.invuln <= 0 && !(this.state === "super" && this.sup?.phase !== "recover"); }
  // 지금 막을 수 있는지 (뒤로 가고 있을 때 — 서서 막기는 하단 못 막음, 앉아 막기는 하단만)
  canBlock(m) {
    if (!(ACT.has(this.state) || this.state === "blockstun")) return false;
    if (!this.holdBack || this.y > 0) return false;
    if (m.unblockable) return false;
    return this.crouching ? m.height === "low" : m.height !== "low";
  }

  go(s) {
    if (this.state === s) return;
    this.state = s; this.t = 0;
    if (ACT.has(s)) this.rig.stop();
  }

  firstMoveKey(btn, stance) { return M.FIRST[stance][btn]; }

  startMove(key, btn, air = false) {
    const m = M.getMove(this.id, key);
    const sp = this.def.atkSpeed;
    this.move = m; this.moveBtn = btn; this.moveT = 0; this.moveHit = false; this.moveContact = false; this.buffer = null;
    this.mT = { s: m.startup / sp, a: m.active / sp, r: m.recovery / sp };
    this.moveN++;
    this.rig.play(M.buildKeys(m, this.mT, this.style.stand));
    this.hopDone = false;
    // 달리며 공격: 달리던 속도를 이어받아 거의 그대로 나감 (2026-12-08 사용자: 달리다 때리면 멈칫함)
    this.carry = !air && m.stance === "run" && this.state === "runF" ? Math.abs(this.vx) : 0;
    if (!air) { this.state = "attack"; this.t = 0; this.vx = this.carry ? this.facing * this.carry : 0; this.crouching = m.stance === "crouch"; }
    this.onSwing?.(this, m);
  }

  startJump(d) {
    this.state = "jump"; this.t = 0; this.move = null; this.airUsed = false; this.crouching = false;
    this.vy = CFG.JUMP_V * this.def.jump; this.y = 0.001;
    this.jumpN++; this.airT = (2 * this.vy) / -CFG.GRAVITY;
    this.vx = d * this.facing * 2.6;
    this.rig.play([{ t: 0.12, p: M.JUMP }]);
  }

  startTaunt(match, opp) {
    this.state = "taunt"; this.t = 0; this.vx = 0; this.crouching = false; this.tauntPaid = false;
    // 걸어 나가는 도발(식케이): 상대와 가까우면 덜 걸어 나감 (몸이 상대와 겹치지 않게, 0.9m 남김)
    this.tauntRoom = opp ? Math.min(1, Math.max(0, (Math.abs(opp.x - this.x) - 0.9) / 1.15)) : 1;
    match?.onTaunt(this);
    const [a, b] = M.TAUNT[this.id];
    this.rig.play([{ t: 0.3, p: a, e: "io" }, { t: 0.65, p: b, e: "io" }, { t: 1.0, p: a, e: "io" }], true);
  }

  startTagOut() {
    this.state = "tagOut"; this.t = 0; this.move = null; this.invuln = 99; this.crouching = false;
    this.vx = -this.facing * 7; this.vy = 0; this.y = 0;
    const roll = P(M.TUCK, { hipY: -0.6 });
    this.rig.play([{ t: 0.1, p: roll }, { t: 0.5, p: P(roll, { hips: [-TAU, 0, 0] }), e: "lin" }]);
  }

  startTagIn(x, facing) {
    this.reset(x - facing * 3.4, facing);
    this.state = "tagIn"; this.invuln = 99;
    this.vy = 7.5; this.y = 0.01;
    const air = (2 * this.vy) / -CFG.GRAVITY;
    this.airT = air;
    this.vx = (facing * 3.4) / air;
    this.rig.cur = P(M.TUCK);
    this.rig.play([{ t: 0.1, p: M.TUCK }, { t: 0.45, p: P(M.TUCK, { hips: [TAU, 0, 0] }), e: "lin" }, { t: 0.62, p: M.JUMP }]);
  }

  startSuper() {
    this.state = "super"; this.t = 0; this.move = null; this.vx = 0; this.crouching = false;
    this.sup = { phase: "charge", i: 0, next: 0 };
    this.cineClip = null; this.cineMove = null;
    this.invuln = 0;
    this.rig.play([{ t: 0.2, p: M.SUPER.charge }]);
  }

  // 도발 소리 등 이 캐릭터가 내는 소리 멈추기
  hush(fade = 0) { if (this.voice) { this.voice.stop(fade); this.voice = null; } }

  // 맞았을 때 (dmg 는 match 가 계산)
  takeHit(m, att, blocked, dmg = 0) {
    this.move = null; this.buffer = null;
    if (this.state === "taunt") this.hush();
    if (blocked) {
      this.state = "blockstun"; this.t = 0;
      this.stun = 0.14 + m.stun * 0.35;
      this.vx = att.facing * m.push * 3.2;
      const g = this.crouching ? M.CROUCH_GUARD : M.GUARD;
      this.rig.play([{ t: 0.05, p: this.crouching ? M.CROUCH_GUARD : M.BLOCK_HIT }, { t: this.stun, p: g, e: "io" }]);
      return;
    }
    this.hp = Math.max(0, this.hp - dmg);
    const airborne = this.y > 0.05;
    if (this.hp <= 0) { this.koed = true; this.launch(att, 6.5, 3.6); return; }
    if (m.knock === "launch") this.launch(att, 6.2, 2.2);
    else if (m.knock === "down" || airborne) this.launch(att, 3.6, 3.0);
    else {
      this.state = "hitstun"; this.t = 0; this.stun = m.stun;
      this.hitN++; this.hitHigh = m.height === "high";
      this.vx = att.facing * m.push * 4;
      const pose = this.crouching ? M.HIT_CROUCH : m.height === "high" ? M.HIT_HIGH : M.HIT_MID;
      const back = this.crouching ? M.CROUCH : this.style.stand;
      this.rig.play([{ t: 0.06, p: pose }, { t: m.stun, p: back, e: "io" }]);
    }
  }
  launch(att, vy, vx) {
    this.state = "down"; this.t = 0; this.crouching = false;
    this.vy = vy; this.y = Math.max(this.y, 0.02);
    this.downN++; this.airT = (2 * vy) / -CFG.GRAVITY;
    this.vx = att.facing * vx;
    this.rig.play([{ t: 0.12, p: M.AIR_HIT }]);
  }

  // 누운 자세(등 바닥)에서 뒤로 한 바퀴 굴러 서기
  startBackRoll() {
    this.state = "rollBack"; this.t = 0; this.invuln = 0.6;
    const ball = P(M.TUCK, { hipY: -0.62 });
    this.rig.play([
      { t: 0.14, p: P(ball, { hips: [-Math.PI, 0, 0] }), e: "lin" },
      { t: 0.36, p: P(ball, { hips: [-TAU + 0.5, 0, 0] }), e: "lin" },
      { t: 0.52, p: this.style.stand, e: "io", near: true },
    ]);
  }

  endSuper() { this.sup = null; this.cineClip = null; this.cineMove = null; this.go("idle"); }

  win() {
    this.state = "win"; this.t = 0; this.vx = 0; this.move = null;
    this.rig.play([{ t: 0.4, p: M.WIN }, { t: 0.7, p: P(M.WIN, { hipY: -0.06 }), e: "io" }, { t: 1.0, p: M.WIN, e: "io" }], true);
  }

  // ── 한 프레임 ──
  update(dt, inp, opp, match) {
    this.t += dt;
    if (this.invuln > 0 && this.invuln < 50) this.invuln -= dt;
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const holdF = dir !== 0 && dir === this.facing;
    const holdB = dir !== 0 && dir === -this.facing;
    // 방향키 두 번 따닥 = 달리기 (앞 · 뒤 모두). 같은 방향을 누르고 있는 동안 계속
    this.clock += dt;
    const tap = inp.pressed?.right ? 1 : inp.pressed?.left ? -1 : 0;
    if (tap) {
      if (tap === this.tapDir && this.clock - this.tapAt < CFG.DTAP && ACT.has(this.state) && !inp.down) this.runDir = tap;
      this.tapDir = tap; this.tapAt = this.clock;
    }
    if (this.runDir && (dir !== this.runDir || !ACT.has(this.state) || inp.down)) this.runDir = 0;
    const running = this.runDir ? (this.runDir === this.facing ? "runF" : "runB") : null;
    this.holdBack = holdB && running !== "runB";     // 뒤로 달리는 동안은 못 막음
    const pr = inp.pressed || {};
    const btn = ["A", "S", "Z", "X"].find((b) => pr[b]);
    let landed = false;

    if (ACT.has(this.state) && this.y === 0 && opp) {
      const f = Math.sign(opp.x - this.x);
      if (f) this.facing = f;
    }

    switch (this.state) {
      case "idle": case "walkF": case "walkB": case "runF": case "runB": case "crouch": {
        if (pr.D && match.superReady(this)) { match.useSuper(this); this.startSuper(); break; }
        if (btn) {
          const stance = inp.down ? "crouch" : this.state === "runF" ? "run" : holdB ? "back" : "stand";
          this.startMove(this.firstMoveKey(btn, stance), btn);
          break;
        }
        if (pr.C) { this.startTaunt(match, opp); break; }
        if (inp.up) {
          // 달리다 뛰면 달리던 속도의 90% 로 날아감 (2026-12-08 사용자: 달리며 점프 공격할 때 속도가 멈춤)
          const keep = this.state === "runF" || this.state === "runB" ? this.vx * 0.9 : null;
          this.startJump(holdF ? 1 : holdB ? -1 : 0);
          if (keep !== null) this.vx = keep;
          break;
        }
        if (inp.down) { this.go("crouch"); this.vx = 0; this.crouching = true; }
        else {
          this.crouching = false;
          if (running === "runF") { this.go("runF"); this.vx = this.facing * CFG.RUN_F * this.def.speed; }
          else if (running === "runB") { this.go("runB"); this.vx = -this.facing * CFG.RUN_B * this.def.speed; }
          else if (holdF) { this.go("walkF"); this.vx = this.facing * CFG.WALK_F * this.def.speed; }
          else if (holdB) { this.go("walkB"); this.vx = -this.facing * CFG.WALK_B * this.def.speed; }
          else { this.go("idle"); this.vx = 0; }
        }
        break;
      }
      case "attack":
        this.tickMove(dt, inp, btn, holdB, false);
        break;
      case "jump":
        if (!this.move && btn && !this.airUsed) { this.airUsed = true; this.startMove(this.firstMoveKey(btn, "air"), btn, true); }
        if (this.move) this.tickMove(dt, inp, btn, holdB, true);
        break;
      case "hitstun": case "blockstun":
        this.vx *= Math.exp(-dt * 9);
        if (this.t >= this.stun) this.go(this.crouching && inp.down ? "crouch" : "idle");
        break;
      case "taunt": {
        // 정해진 시간이 지나면 게이지. 소리가 있는 도발(식케이)은 소리 끝까지 — 다른 키를 누르면 멈춤
        const tt = M.TAUNT_TIME[this.id];
        if (!this.tauntPaid && this.t >= tt) { this.tauntPaid = true; match.tauntDone(this); }
        const busy = !this.def.tauntSoundCut && this.voice && this.voice.playing();   // 식케이: 소리 끝까지 · 나우아임영: 동작 끝나면 소리도 줄이며 끔
        const cancel = this.t > 0.5 && (dir !== 0 || inp.up || inp.down || btn || pr.D || pr.C);
        if (cancel || (this.t >= tt && !busy)) { this.hush(this.def.tauntSoundCut ?? 0); this.go("idle"); }
        break;
      }
      case "tagOut":
        if (this.t >= 0.55) { this.state = "bench"; this.obj.visible = false; this.vx = 0; }
        break;
      case "super":
        this.tickSuper(dt, opp, match);
        break;
      case "superHit": case "cineWait":
        this.vx = 0;
        break;
      case "lying":
        // 쓰러져 있을 때 뒤 방향키를 누르고 있으면 뒷구르기로 일어남 (철권 · 동물철권처럼)
        if (!this.koed && this.t > 0.2 && holdB) { this.startBackRoll(); match.sfx.roll(); break; }
        if (!this.koed && this.t > 0.65) {
          this.state = "getup"; this.t = 0; this.invuln = 0.5;
          this.rig.play([{ t: 0.25, p: M.GETUP }, { t: 0.45, p: this.style.stand, e: "io" }]);
        }
        break;
      case "getup":
        if (this.t >= 0.45) this.go("idle");
        break;
      case "rollBack":
        this.vx = this.t < 0.42 ? -this.facing * 5.2 : 0;
        if (this.t >= 0.52) { this.invuln = 0.08; this.go("idle"); }
        break;
    }

    // 물리
    if (this.state !== "bench") {
      if (this.y > 0 || this.vy > 0) {
        this.vy += CFG.GRAVITY * dt;
        this.y += this.vy * dt;
        if (this.y <= 0) { this.y = 0; this.vy = 0; landed = true; }
      }
      this.x += this.vx * dt;
    }
    if (landed) this.onLand(match);

    // 자세: Mixamo 동작이 있는 상태는 동작으로, 나머지는 인형 자세로
    this.syncClip();
    this.rig.update(dt, this.procPose(dt));
    // 도발할 때 몸을 카메라(앞) 쪽으로 살짝 틀었다가 끝나면 되돌림 (2026-12-08 사용자: 경동맥 키스는 살짝 앞을 보고)
    const turnTo = this.state === "taunt" || this.cineClip === "kiss" ? (M.TAUNT_CLIP[this.id]?.turn ?? 0) : 0;
    this.turn = (this.turn ?? 0) + (turnTo - (this.turn ?? 0)) * Math.min(1, dt * 8);
    this.place();
  }

  onLand(match) {
    switch (this.state) {
      case "jump":
        this.move = null; this.vx = 0;
        this.go("idle");
        this.rig.cur.hipY -= 0.12;
        match.sfx.land();
        break;
      case "tagIn":
        this.invuln = 0.15; this.vx = 0;
        this.go("idle");
        match.sfx.land();
        break;
      case "down":
        this.state = "lying"; this.t = 0; this.vx = 0;
        this.rig.play([{ t: 0.12, p: M.LYING }]);
        match.sfx.thud();
        match.shake(0.15);
        break;
      case "attack":
        if (!this.carry) this.vx = 0;   // 달리며 공격은 내려앉은 뒤에도 미끄러지며 줄어듦
        break;
    }
  }

  tickMove(dt, inp, btn, holdB, air) {
    const m = this.move, T = this.mT;
    this.moveT += dt;
    const tt = this.moveT;
    if (btn && tt > T.s * 0.4) { this.buffer = btn; this.bufferAt = tt; }
    // 미리 누른 키는 잠깐만 기억 (2026-12-08 사용자: 일찍 누른 키가 한참 뒤에도 눌린 것처럼 나감)
    if (this.buffer && tt - this.bufferAt > CFG.BUFFER) this.buffer = null;
    if (this.carry && !air) {
      // 판정 끝까지는 달리던 속도의 100 → 85%, 그 뒤(빈틈)엔 미끄러지며 줄어듦. 맞히면 상대에 막혀 빨리 멈춤
      if (this.moveContact) this.vx *= Math.exp(-dt * 18);
      else if (tt < T.s + T.a) this.vx = this.facing * this.carry * (1 - 0.15 * tt / (T.s + T.a));
      else this.vx *= Math.exp(-dt * 5);
    } else if (m.lunge && tt < T.s + T.a) this.x += (this.facing * m.lunge * this.def.reach) / (T.s + T.a) * dt;
    if (m.hop && !this.hopDone && tt >= T.s * 0.7) { this.hopDone = true; this.vy = m.hop; this.y = 0.01; }
    if (air) return;
    const end = T.s + T.a + T.r;
    if (this.buffer && tt >= T.s + T.a + 0.02 && this.y === 0) {
      let next = null;
      if (this.buffer === this.moveBtn && m.next) next = m.next;
      else if (this.buffer !== this.moveBtn && this.moveContact) next = this.firstMoveKey(this.buffer, inp.down ? "crouch" : holdB ? "back" : "stand");
      if (next) { this.startMove(next, this.buffer); return; }
    }
    if (tt >= end && this.y === 0) {
      this.move = null;
      const b = this.buffer;
      this.go(inp.down ? "crouch" : "idle");
      this.crouching = !!inp.down;
      if (b) this.startMove(this.firstMoveKey(b, inp.down ? "crouch" : holdB ? "back" : "stand"), b);
    }
  }

  // 임시 필살기: 모으기 → 달려들기 → 닿으면 연타 (match 가 데미지)
  tickSuper(dt, opp, match) {
    const s = this.sup;
    if (s.phase === "charge" && this.t > 0.32) {
      s.phase = "dash"; s.t0 = this.t;
      this.rig.play([{ t: 0.08, p: M.SUPER.dash }]);
    }
    if (s.phase === "dash") {
      this.vx = this.facing * 9;
      const dx = (opp.x - this.x) * this.facing;
      if (opp.hittable() && dx < 0.75 + CFG.BODY_R && dx > -0.2) {
        s.phase = "cine"; this.vx = 0;
        match.superConnect(this, opp);
      } else if (this.t - s.t0 > 0.38) {
        s.phase = "recover"; s.t0 = this.t; this.vx = 0;
        this.rig.play([{ t: 0.5, p: this.style.stand, e: "io" }]);
      }
    }
    if (s.phase === "recover" && this.t - s.t0 > 0.55) { this.sup = null; this.go("idle"); }
  }

  // 상태 → Mixamo 동작 (3단계 · 2026-12-08 사용자: 다른 동작도 다 Mixamo 로). 도발만 인형 자세 (4단계 DeepMotion)
  // 동작 시간은 warp([[게임초, 동작초], ...])로 게임 시간에 맞춰 늘이고 줄인다
  syncClip() {
    if (!this.rig.model || !ANIMS.rest) return;
    const SC = M.STATE_CLIP;
    let key = null, want = null, o = {};
    const crouch = this.crouching;
    // 기술 → 동작 (맞는 순간을 게임 기술의 맞는 순간에)
    const attackClip = (moveKey, n, T) => {
      const mc = M.moveClip(this.id, moveKey);
      const c = mc && ANIMS.clips[mc.c];
      if (!c) return false;
      key = "atk" + n; want = c; o = M.attackOpts(mc, c, T);
      return true;
    };
    const hitClip = (dur) => {
      key = "hit" + this.hitN; want = this.hitHigh ? SC.hitHigh : SC.hitMid;
      o = { loop: false, hipXZ: 0.3, fade: 0.05, warp: [[0, 0.1], [dur, 0.95]], ...(crouch ? { lower: SC.crouch, lowerT: 0.5 } : {}) };
    };
    switch (this.state) {
      case "idle":
        if (this.holdBack) { key = "guard"; want = SC.block; }
        else { const ic = M.IDLE_CLIP[this.def.style] ?? M.IDLE_CLIP.tall; key = "idle"; want = ic.c; o = { speed: ic.speed ?? 1, ...(this.clipKey === "rollBack" ? { fade: 0.3, at: ic.rollAt } : {}) }; }   // 구른 뒤엔 비슷한 시점부터 천천히 섞어 일어섬
        break;
      case "walkF": case "walkB": {
        const w = M.WALK_CLIP[this.state === "walkF" ? "f" : "b"];
        key = this.state; want = w.c; o = { from: w.from, to: w.to, speed: w.speed, hipXZ: 0 };
        break;
      }
      case "runF": key = "runF"; want = SC.runF; o = { hipXZ: 0, speed: 1.15 }; break;
      case "runB": key = "runB"; want = SC.runB; o = { hipXZ: 0 }; break;
      case "crouch":
        key = this.holdBack ? "crouchGuard" : "crouch"; want = SC.crouch;
        o = this.holdBack ? { upper: SC.block, upperT: 1.0, hipXZ: 0 } : { hipXZ: 0 };
        break;
      case "blockstun":
        key = crouch ? "crouchGuard" : "block"; want = crouch ? SC.crouch : SC.block;
        o = crouch ? { upper: SC.block, upperT: 1.0, hipXZ: 0 } : {};
        break;
      case "hitstun": hitClip(this.stun); break;
      case "superHit": hitClip(0.4); break;
      case "cineWait": { const ic = M.IDLE_CLIP[this.def.style] ?? M.IDLE_CLIP.tall; key = "idle"; want = ic.c; o = { speed: ic.speed ?? 1 }; break; }   // 필살기에 잡혀 기다림
      case "attack": if (this.move) attackClip(this.move.key, this.moveN, this.mT); break;
      case "jump":
        if (this.move) attackClip(this.move.key, this.moveN, this.mT);
        else { key = "jump" + this.jumpN; want = SC.jump; o = { loop: false, hipY: 0, hipXZ: 0, fade: 0.08, warp: [[0, 0.8], [this.airT, 1.5]] }; }
        break;
      case "tagIn": key = "tagIn"; want = SC.jump; o = { loop: false, hipY: 0, hipXZ: 0, fade: 0, warp: [[0, 0.85], [this.airT, 1.5]] }; break;
      case "down":
        // 뒤로 날아가 등으로 떨어짐 (Knocked Down 은 엎드려 누워서 안 씀, 2026-12-08)
        key = (this.koed ? "ko" : "down") + this.downN; want = SC.down;
        o = { loop: false, hipXZ: 0, fade: 0.06, warp: [[0, 0.45], [this.airT, 1.0]] };
        break;
      case "lying":
        key = (this.koed ? "koLie" : "lie") + this.downN; want = SC.down;
        o = { loop: false, hipXZ: 0, fade: 0.08, warp: this.koed ? [[0, 1.0], [0.9, 2.6]] : [[0, 1.0], [0.6, 2.0]] };
        break;
      case "getup": key = "getup"; want = SC.getup; o = { loop: false, hipXZ: 0, warp: [[0, 3.5], [0.45, 6.1]] }; break;
      // 뒷구르기 · 교대로 나갈 때: 앞구르기 동작을 거꾸로
      // 구른 뒤 일어날 때 몸이 앞으로 숙여져 보여서 (2026-12-08 사용자), 다 구른 뒤 허리를 세워 웅크렸다가 서기 자세로 섞으며 일어남
      case "rollBack":
        // 굴러서(0~0.36초) → 웅크려 앉은 자세(허리 세움)로 → 일어나며 서기 자세
        // 2026-12-08 사용자: 후보 2번 = Quick Roll To Run 거꾸로 (누운 자세 1.0초 → 처음 0초), 0.52초
        key = "rollBack"; want = SC.backRoll; o = { loop: false, hipXZ: 0, fade: 0.12, warp: [[0, 1.0], [0.52, 0.0]] };
        break;
      case "tagOut": key = "tagOut"; want = SC.roll; o = { loop: false, hipXZ: 0, warp: [[0, 1.75], [0.5, 0.6]] }; break;
      case "super": {
        const ph = this.sup?.phase;
        if (ph === "charge") { key = "supCharge"; want = SC.jump; o = { loop: false, hipXZ: 0, warp: [[0, 0.3], [0.32, 0.62]] }; }
        else if (ph === "dash") { key = "supDash"; want = SC.runF; o = { hipXZ: 0, speed: 1.4 }; }
        else if (ph === "cine" && this.cineClip === "kiss") {      // 나우아임영 필살기 앞부분 = 경동맥 키스 (도발과 같은 보정, 연출이 슬로우로)
          const tc = M.TAUNT_CLIP.nowimyoung;
          key = "supKiss"; want = tc.c; o = { loop: false, hipXZ: 0, fade: 0.15, offset: tc.offset, wrist: tc.wrist, reach: tc.reach };
        } else if (ph === "cine" && this.cineClip === "throw") {   // 식케이 필살기 끝 = 응석 돌 들어 던지기 (내려찍기 동작)
          key = "supThrow" + this.cineN; want = "standing_melee_attack_downward"; o = { loop: false, hipXZ: 0, hipY: 1, fade: 0.12, warp: this.cineWarp };
        }
        else if (ph === "cine" && this.cineMove) attackClip(this.cineMove, "c" + this.cineN, { s: 0.13, a: 0, r: 0.27 });
        else { const ic = M.IDLE_CLIP[this.def.style] ?? M.IDLE_CLIP.tall; key = "idle"; want = ic.c; }
        break;
      }
      case "win": key = "win"; want = SC.win; o = { hipXZ: 0 }; break;
      case "taunt": {
        const tc = M.TAUNT_CLIP[this.id];
        if (tc && ANIMS.clips[tc.c]) { key = "taunt"; want = tc.c; o = { loop: tc.loop ?? false, lower: tc.lower, from: tc.from, to: tc.to, speed: tc.speed, mirror: tc.yaw && this.facing < 0, yaw: tc.yaw && (this.facing < 0 ? tc.yaw.map(([a, b]) => [a, -b]) : tc.yaw), hipXZ: (tc.hipXZ ?? 0) * (tc.yaw ? this.tauntRoom ?? 1 : 1), fade: 0.15, offset: tc.offset, wrist: tc.wrist, reach: tc.reach }; }
        break;
      }
    }
    // 주먹 쥐기: 도발 · 필살기 경동맥 키스(손가락을 펴서 가리킴) 말고는 늘 (2026-12-09 사용자)
    if (key !== this.clipKey) { this.clipKey = key; this.rig.setClip(want, { ...o, fist: key !== "taunt" && key !== "supKiss" }); }
  }

  // 동작이 없을 때의 자세 (서기 · 걷기 · 앉기)
  procPose(dt) {
    const st = this.style;
    this.bobT += dt;
    let p;
    switch (this.state) {
      case "walkF": case "walkB": {
        p = P(this.state === "walkB" ? M.GUARD : st.stand);
        this.walkPhase += dt * 10 * (this.state === "walkF" ? 1 : -1);
        const s = Math.sin(this.walkPhase);
        p.thighL[0] += s * 0.3; p.thighR[0] -= s * 0.3;
        p.shinL[0] += Math.max(0, -s) * 0.45; p.shinR[0] += Math.max(0, s) * 0.45;
        p.hipY += Math.abs(s) * 0.012 - 0.012;
        return p;
      }
      case "runF": case "runB": {          // 달리기 (Mixamo 달리기 동작이 들어오면 바뀜)
        const f = this.state === "runF";
        p = P(st.stand, { spine: [f ? 0.35 : -0.05, 0, 0], chest: [f ? 0.1 : 0, 0, 0] });
        this.walkPhase += dt * (f ? 15 : -13);
        const s = Math.sin(this.walkPhase), c = Math.cos(this.walkPhase);
        p.thighL[0] = -s * 0.75 - 0.15; p.thighR[0] = s * 0.75 - 0.15;
        p.shinL[0] = 0.35 + Math.max(0, c) * 1.1; p.shinR[0] = 0.35 + Math.max(0, -c) * 1.1;
        p.uArmL = [s * 0.8, 0, 0.15]; p.uArmR = [-s * 0.8, 0, -0.15];
        p.fArmL = [-1.5, 0, 0]; p.fArmR = [-1.5, 0, 0];
        p.hipY = -0.05 + Math.abs(c) * 0.04;
        return p;
      }
      case "crouch":
        return this.holdBack ? M.CROUCH_GUARD : M.CROUCH;
      case "jump":
        return M.JUMP;
      default: {
        p = P(this.holdBack ? M.GUARD : st.stand);
        const b = Math.sin(this.bobT * st.bob * 2);
        p.hipY += b * st.bobAmp - st.bobAmp;
        p.shinL[0] += -b * st.bobAmp * 3; p.shinR[0] += -b * st.bobAmp * 3;
        p.thighL[0] += b * st.bobAmp * 1.5; p.thighR[0] += b * st.bobAmp * 1.5;
        return p;
      }
    }
  }

  place() {
    this.obj.position.set(this.x, this.y, 0);
    this.obj.rotation.y = this.facing * (Math.PI / 2 - (this.turn ?? 0));
  }
}
