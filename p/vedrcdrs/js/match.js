// 한 경기: 팀 둘 · 라운드 · 시간 · 맞았는지 판정 · 교대 · 필살기
import * as THREE from "three";
const _shp = new THREE.Vector3();
import { CFG, CHARS, TEAMS } from "./config.js?v=20261211142933";
import { Fighter } from "./fighter.js?v=20261211142933";
import { giveRig } from "./rig.js?v=20261211142933";
import { AI } from "./ai.js?v=20261211142933";
import { readPlayer, clearPressed, emptyInput } from "./input.js?v=20261211142933";
import * as M from "./moves.js?v=20261211142933";
import { SuperCine } from "./cine.js?v=20261211142933";
import { playClip, stopClips } from "./sound.js?v=20261211142933";

const STEP = 1 / 60;

class Team {
  constructor(teamId, side, scene) {
    this.id = teamId; this.side = side;
    this.info = TEAMS[teamId];
    this.members = this.info.members.map((id) => new Fighter(id, CHARS[id], this));
    for (const f of this.members) {
      scene.add(f.obj);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012;
      scene.add(sh); f.shadow = sh;
    }
    this.idx = 0; this.gauge = 0; this.wins = 0; this.tagCd = 0; this.combo = 0; this.comboShow = 0;
  }
  get active() { return this.members[this.idx]; }
  get bench() { return this.members[1 - this.idx]; }
  dispose(scene) { for (const f of this.members) { scene.remove(f.obj); scene.remove(f.shadow); giveRig(f.rig); } }
}

export class Match {
  constructor({ scene, hud, sfx, fx, stage, talk, leds, onEnd }) {
    Object.assign(this, { scene, hud, sfx, fx, stage, talk, leds, onEnd });
    this.cine = null;
    this.teams = null;
    this.timeScale = 1; this.slowT = 0; this.hitstop = 0; this.acc = 0;
    this.shakeAmt = 0;
    this.phase = "none";
  }

  start(playerTeam, diff = "normal") {
    this.stop();
    const cpuTeam = playerTeam === "now" ? "haon" : "now";
    this.teams = [new Team(playerTeam, 0, this.scene), new Team(cpuTeam, 1, this.scene)];
    for (const t of this.teams) for (const f of t.members) f.onSwing = () => this.sfx.whoosh(f.def.power);
    this.ai = new AI(diff);   // 난이도 normal · hard (2026-12-11)
    this.diff = this.ai.diff;
    this.round = 0;
    this.leds?.setTeams(this.teams);
    this.startRound();
  }

  stop() {
    if (this.cine) { this.cine.abort(); this.cine = null; }
    stopClips();
    this.talk.clear();
    this.leds?.clear();
    if (this.teams) for (const t of this.teams) t.dispose(this.scene);
    this.teams = null; this.phase = "none"; this.cere = null;
  }

  startRound() {
    this.round++;
    const [A, B] = this.teams;
    for (const t of this.teams) {
      t.idx = 0; t.tagCd = 0; t.combo = 0; t.comboShow = 0;
      for (const f of t.members) { f.hp = CFG.MAX_HP; }
    }
    A.active.reset(-CFG.START_GAP, 1);
    B.active.reset(CFG.START_GAP, -1);
    for (const t of this.teams) { t.bench.reset(0, 1); t.bench.state = "bench"; t.bench.obj.visible = false; }
    this.timer = CFG.ROUND_TIME;
    this.timeScale = 1; this.slowT = 0; this.hitstop = 0; this.endT = 0;
    this.phase = "intro"; this.introT = 0;
    const name = this.round === 1 ? "ROUND 1" : this.round >= 3 ? "FINAL ROUND" : `ROUND ${this.round}`;
    this.seq = this.round === 1
      ? [[0, name, "round"], [1.4, "3", "count"], [2.1, "2", "count"], [2.8, "1", "count"], [3.5, "FIGHT!!", "fight", true], [4.4, null]]
      : [[0, name, "round"], [1.4, "GET READY!", "ready"], [2.6, "FIGHT!", "fight", true], [3.5, null]];
    // 라운드 시작 때 머리 위 디스 대사 (사람 → 컴퓨터 순서)
    this.introLines = [[0.4, A.active], [1.8, B.active]];
    if (this.cine) { this.cine.abort(); this.cine = null; }
    stopClips();
    this.talk.clear();
    this.hud.roundStart(this);
    clearPressed();
  }

  superReady(f) { return this.phase === "fight" && f.team.gauge >= 1; }
  useSuper(f) { f.team.gauge = 0; this.fx.flash(0xffffff, 0.25); this.sfx.superStart(); this.slow(0.4, 0.35); }
  tauntDone(f) { f.team.gauge = Math.min(1, f.team.gauge + CFG.TAUNT_GAIN / CFG.SUPER_HITS); }
  // 도발 시작: 소리 있는 캐릭터는 소리, 대사 있는 캐릭터는 머리 위 대사
  onTaunt(f) {
    if (f.def.tauntSound) f.voice = playClip(f.def.tauntSound);
    // 김하온들 명상 도발: 디스 대사 대신 머리 위에 '(명상중)' — 명상하는 동안만 (맞거나 끝나면 사라짐, 2026-12-09 사용자)
    if (f.def.tauntText) this.talk.say(f, f.def.tauntText, (M.TAUNT_TIME[f.id] ?? 2) + 0.2, "", () => f.state === "taunt");
    else if (f.def.lines?.length) this.talk.sayLine(f);
  }

  slow(dur, scale) { this.slowT = dur; this.timeScale = scale; }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }

  tryTag(team, other) {
    const a = team.active;
    if (this.phase !== "fight" || team.tagCd > 0 || !a.canAct() || a.y > 0) return;
    const b = team.bench;
    a.startTagOut();
    b.startTagIn(a.x, a.facing);
    team.idx = 1 - team.idx;
    team.tagCd = CFG.TAG_COOLDOWN;
    team.combo = 0;
    this.sfx.tag();
    a.hush();
    // 부르는 말 (머리 위 글자, 소리 없음) · NO Featuring · 등장 소리
    if (a.def.tagCall) this.talk.say(a, a.def.tagCall, 1.4, "call");
    this.leds?.setActive(team.side, b.id);
    // 김하온 팀: 그 팀 쪽 전광판에 NO Featuring + 두둥 (2026-12-10 사용자)
    if (a.def.noFeaturing) {
      this.leds?.noFeaturing(team.side);
      this.sfx.dudung();
      this.shake(0.06); setTimeout(() => this.shake(0.09), 420);
    }
    if (b.def.tagInSound) b.voice = playClip(b.def.tagInSound);
  }

  // ── 매 화면 (실제 시간) ──
  update(dt) {
    if (!this.teams) return;
    if (this.cere) { this.updateCere(dt); return; }
    if (this.phase === "intro") {
      this.introT += dt;
      while (this.introLines.length && this.introT >= this.introLines[0][0]) this.talk.sayLine(this.introLines.shift()[1]);
      while (this.seq.length && this.introT >= this.seq[0][0]) {
        const [, text, cls, go] = this.seq.shift();
        this.hud.announce(text, cls);
        if (go) this.phase = "fight";
      }
    }
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.timeScale = 1; }
    // 필살기 연출 중: 연출이 시간을 쥐고, 캐릭터는 슬로우모션
    if (this.cine && this.hitstop <= 0 && this.cine.update(dt)) {
      this.cine.close();
      const att = this.cine.att;
      this.cine = null;
      att.endSuper();
      this.phase = "fight";
    }
    let sim;
    if (this.hitstop > 0) { this.hitstop -= dt; sim = 0; } else sim = dt * (this.cine ? this.cine.slow : this.timeScale);
    this.acc += Math.min(sim, 0.1);
    while (this.acc >= STEP) { this.step(STEP); this.acc -= STEP; }

    if (this.phase === "ko" || this.phase === "timeup") this.afterRound(dt);
    this.shakeAmt *= Math.exp(-dt * 10);
    this.hud.update(this, dt);
  }

  step(dt) {
    const [A, B] = this.teams;
    const fa = A.active, fb = B.active;
    let inA = emptyInput(), inB = emptyInput();
    if (this.phase === "fight") {
      inA = readPlayer();
      inB = this.ai.think(dt, fb, fa, B, A, this);
      if (inA.pressed.T) this.tryTag(A, B);
      if (inB.pressed.T) this.tryTag(B, A);
      this.timer = Math.max(0, this.timer - dt);
    } else readPlayer();

    for (const [t, o, inp] of [[A, B, inA], [B, A, inB]]) {
      t.tagCd = Math.max(0, t.tagCd - dt);
      for (const f of t.members) {
        if (f.state === "bench") { f.hp = Math.min(CFG.MAX_HP, f.hp + CFG.BENCH_REGEN * dt); continue; }
        f.update(dt, f === t.active ? inp : emptyInput(), o.active, this);
      }
    }
    this.separate(A.active, B.active);
    for (const t of this.teams) for (const f of t.members) {
      if (f.state !== "tagIn" && f.state !== "tagOut" && f.state !== "bench") f.x = THREE.MathUtils.clamp(f.x, -CFG.ARENA_HALF, CFG.ARENA_HALF);
      f.place();
      f.shadow.visible = f.obj.visible;
      f.shadow.position.x = f.x; f.shadow.position.z = 0;
      // 그림자는 몸(엉덩이) 아래로 — 식케이 도발처럼 동작이 몸을 옮길 때 따라감 (2026-12-08)
      const hp = f.rig.model?.hips;
      if (hp && f.obj.visible) { hp.getWorldPosition(_shp); f.shadow.position.x = _shp.x; f.shadow.position.z = _shp.z; }
      f.shadow.scale.setScalar(Math.max(0.4, 1 - f.y * 0.3) * f.rig.scale);
    }

    if (this.phase === "fight" || this.phase === "ko") {
      this.check(A.active, B.active, A, B);
      this.check(B.active, A.active, B, A);
    }
    for (const t of this.teams) {
      const o = t === A ? B.active : A.active;
      if (!["hitstun", "down", "superHit"].includes(o.state)) t.combo = 0;
    }

    if (this.phase === "fight") {
      if (A.active.hp <= 0 || B.active.hp <= 0) this.ko(A.active.hp > 0 ? A : B);
      else if (this.timer <= 0) this.timeUp();
    }
  }

  separate(a, b) {
    if (!a.obj.visible || !b.obj.visible) return;
    if (["tagIn", "tagOut"].includes(a.state) || ["tagIn", "tagOut"].includes(b.state)) return;
    const d = b.x - a.x;
    const min = CFG.BODY_R * (a.rig.scale + b.rig.scale) * 1.05;
    if (Math.abs(d) < min && Math.abs(a.y - b.y) < 1.1) {
      const s = Math.sign(d) || (a.facing > 0 ? 1 : -1);
      const push = (min - Math.abs(d)) / 2;
      a.x -= s * push; b.x += s * push;
      // 벽에 붙으면 반대쪽만 밀림
      const lim = CFG.ARENA_HALF;
      const ca = THREE.MathUtils.clamp(a.x, -lim, lim), cb = THREE.MathUtils.clamp(b.x, -lim, lim);
      if (ca !== a.x) { b.x += ca - a.x; a.x = ca; }
      if (cb !== b.x) { a.x += cb - b.x; b.x = cb; }
    }
  }

  // 맞았는지
  check(att, def, aT, dT) {
    const m = att.move;
    if (!m || att.moveHit) return;
    const T = att.mT;
    if (att.moveT < T.s || att.moveT > T.s + T.a) return;
    if (!def.hittable()) return;
    const dx = (def.x - att.x) * att.facing;
    const reach = m.reach * att.def.reach + CFG.BODY_R * def.rig.scale;
    if (dx < -0.15 || dx > reach) return;
    if (m.height === "low" && def.y > 0.35) return;
    if (m.height === "high" && def.crouching && def.y === 0) return;   // 앉으면 머리 위로 지나감
    att.moveHit = true; att.moveContact = true;
    const hitPos = new THREE.Vector3(def.x - att.facing * 0.18 * def.rig.scale, Math.min(m.hitY * att.rig.scale, def.crouching ? 0.9 : 1.6) + att.y * 0.6, 0.25);
    if (def.canBlock(m)) {
      def.takeHit(m, att, true);
      if (Math.abs(def.x) >= CFG.ARENA_HALF - 0.05) att.vx = -att.facing * m.push * 2.5;
      this.sfx.block();
      this.fx.spark(hitPos, 0x9fd8ff, 0.6);
      this.hitstop = 0.04;
      return;
    }
    const combo = ["hitstun", "down"].includes(def.state) ? aT.combo + 1 : 1;
    aT.combo = combo;
    if (combo >= 2) aT.comboShow = combo;
    const scale = combo <= 2 ? 1 : Math.max(0.5, 1 - (combo - 2) * 0.1);
    const dmg = Math.round(m.dmg * att.def.power * scale * CFG.DMG_SCALE);
    def.takeHit(m, att, false, dmg);
    aT.gauge = Math.min(1, aT.gauge + 1 / CFG.SUPER_HITS);
    const big = m.dmg >= 80 || m.knock;
    this.sfx.hit(big ? 1 : 0.5);
    this.fx.spark(hitPos, big ? 0xffc23a : 0xfff2b0, big ? 1.1 : 0.75);
    this.hitstop = big ? 0.09 : 0.055;
    this.shake(big ? 0.12 : 0.05);
  }

  // ── 필살기 ──  (fighter 가 달려들어 닿으면 부름)
  superConnect(att, def) {
    def.move = null; def.state = "superHit"; def.t = 0; def.vx = 0; def.vy = 0; def.y = 0; def.crouching = false;
    def.hush();
    this.slowT = 0; this.timeScale = 1;
    this.phase = "cine";
    this.cine = new SuperCine(this, att, def);
  }

  // ── 라운드 끝 ──
  ko(winner) {
    this.phase = "ko"; this.endT = 0; this.winner = winner;
    this.slow(1.6, 0.3);
    this.hud.announce("K.O.", "ko");
    this.sfx.ko();
  }
  timeUp() {
    const [A, B] = this.teams;
    const ra = A.active.hp / CFG.MAX_HP, rb = B.active.hp / CFG.MAX_HP;
    let w = ra === rb ? (A.active.hp + A.bench.hp >= B.active.hp + B.bench.hp ? A : B) : ra > rb ? A : B;
    this.phase = "timeup"; this.endT = 0; this.winner = w;
    this.hud.announce("TIME UP", "ko");
  }
  afterRound(dt) {
    const prev = this.endT;
    this.endT += dt;
    if (prev < 2.0 && this.endT >= 2.0) {
      this.winner.wins++;
      const f = this.winner.active;
      if (f.state !== "down" && f.state !== "lying") { f.win(); this.talk.sayLine(f); }
      this.hud.announce(`${this.winner.info.win} WIN`, "result");   // 팀 이름 (2026-12-10 사용자, 예전엔 캐릭터 한글 이름)
    }
    if (prev < 4.2 && this.endT >= 4.2) {
      if (this.winner.wins >= CFG.ROUNDS_TO_WIN) { this.phase = "over"; this.ceremony(this.winner); this.onEnd(this.winner.side === 0); }
      else this.startRound();
    }
  }

  // 경기 끝: 진 팀은 숨기고, 이긴 팀 둘을 가운데 나란히 세워 세리머니 (2026-12-10 사용자: 결과 카드가 AI 같아서)
  ceremony(w) {
    if (this.cine) { this.cine.abort(); this.cine = null; }
    this.talk.clear();
    this.cere = { team: w, t: 0 };
    for (const t of this.teams) for (const f of t.members) { f.obj.visible = t === w; f.shadow.visible = t === w; }
    w.members.forEach((f, i) => {
      const x = (i === 0 ? -1 : 1) * 0.8;
      f.state = "cere"; f.move = null; f.x = x; f.y = 0; f.vx = f.vy = 0; f.turn = 0;
      f.obj.position.set(x, 0, 0);
      f.obj.rotation.y = -Math.sign(x) * 0.62;       // 서로 쪽으로 약 35° — 얼굴이 살짝 대각 옆모습 (2026-12-10 사용자: 정면은 이상해 보이는 애가 있음)
      const c = M.CERE_CLIP[f.id] ?? M.CERE_CLIP.nowimyoung;
      f.rig.setClip(c.c, { loop: true, hipXZ: 0, fist: true, fade: 0.3, speed: c.speed ?? 1, at: (c.from ?? 0) + i * 0.6, from: c.from, to: c.to });
    });
  }
  updateCere(dt) {
    this.cere.t += dt;
    for (const f of this.cere.team.members) {
      f.rig.update(dt, f.style.stand);
      const hp = f.rig.model?.hips;
      if (hp) { hp.getWorldPosition(_shp); f.shadow.position.set(_shp.x, 0.012, _shp.z); }
      f.shadow.scale.setScalar(f.rig.scale);
    }
  }

  // 카메라가 볼 곳
  focus() {
    const [A, B] = this.teams;
    const a = A.active, b = B.active;
    return { mid: (a.x + b.x) / 2, sep: Math.abs(a.x - b.x), y: Math.max(a.y, b.y) };
  }
}
