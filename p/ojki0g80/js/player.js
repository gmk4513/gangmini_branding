// 정상수 — 캡슐 충돌(three.js FPS 예제 방식) + GTA 식 3인칭 카메라 + 주먹 · 카포에라 연속기 + 이모션
import * as THREE from "three";
import { Capsule } from "three/addons/math/Capsule.js";
import { Rig } from "./rig.js?v=20261203124953";
import { ACT_RATE } from "./avatar.js?v=20261203124953";
import * as sfx from "./sound.js?v=20261203124953";
import { PUSH_HIT_T, UPPERCUT_RATE, seatLegs } from "./avatar.js?v=20261203124953";
const _ray = new THREE.Ray();

// 속도 (m/s). NPC 가 도망가는 속도는 RUN 보다 항상 느려야 한다 (CLAUDE.md 등장인물 규칙)
// 걷기 2026-11-25 Swagger Walk 에 맞춰 3.0 → 2.4 (사용자: 뛰면 빠르니까 살짝 늦춰도 됨)
export const WALK = 2.4, RUN = 6.8, CROUCH_SPEED = 1.5;
const JUMP = 6.2, G = 20;
const LAND_T = 0.3;   // 착지 뒤 느려지는 시간(초)
const R = 0.35, HEIGHT = 1.8, CROUCH_H = 1.2, STEPS = 4;

// 연속기. hits = 맞는 순간(초), reach = 몸 중심에서 닿는 거리(m), cone = 앞쪽 반각(라디안, π 면 360도)
// 누른 채로 다음 입력이 들어오면 chain 시점(초)부터 다음 기술로 넘어간다
// move = 기술 쓰는 동안 이동 속도 배율. 처음엔 주먹도 1(속도 그대로)이었는데, 주먹 동작은 발을 딛고 쳐서 발이 순간이동하듯
// 미끄러져 보였다 → 2026-11-25 사용자 요청으로 주먹 0.3, 뛰다 나가는 첫 훅 0.5
// 뛰거나 점프하면서 처음 누르는 주먹 = 역동적인 오른팔 훅 (2026-11-25 사용자 요청).
// 후보 두 개 중 사용자가 b 로 고름 (a = Mixamo 'Hook Punch', b = Mixamo 'Zombie Punching'(오른손 공격))
export const RUNHOOK = {
  a: { name: "runhook_a", label: "Hook Punch", dur: 0.5, chain: 0.4, hits: [0.22], reach: 1.45, cone: 1.2, power: 1.6, move: 0.5 },
  b: { name: "runhook_b", label: "Zombie Punching", dur: 0.5, chain: 0.4, hits: [0.22], reach: 1.45, cone: 1.2, power: 1.6, move: 0.5 },
};
export const runhookPick = { k: "b" };   // 2026-11-25 사용자가 b(Zombie Punching)로 고정
export const MOVES = {
  punch: [
    { name: "jab", dur: 0.34, chain: 0.24, hits: [0.12], reach: 1.35, cone: 0.9, power: 1, move: 0.3 },
    { name: "cross", dur: 0.4, chain: 0.28, hits: [0.15], reach: 1.4, cone: 0.9, power: 1.2, move: 0.3 },
    { name: "hook", dur: 0.52, chain: 0.42, hits: [0.24], reach: 1.4, cone: 1.3, power: 1.6, move: 0.3 },
  ],
  capo: [
    { name: "meialua", dur: 0.65, chain: 0.55, hits: [0.32], reach: 1.75, cone: 1.4, power: 1.5, move: 0.85 },
    { name: "armada", dur: 0.8, chain: 0.7, hits: [0.42], reach: 1.95, cone: Math.PI, power: 1.8, move: 0.75 },
    { name: "windmill", dur: 1.3, chain: 1.15, hits: [0.4, 0.65, 0.9], reach: 1.7, cone: Math.PI, power: 1.2, move: 0.5 },
  ],
};
// 숫자키 이모션. dur 이 없으면 움직일 때까지 계속
export const EMOTES = {
  1: { name: "dance", label: "댄스" },   // 2026-11-26 사용자: 이름은 그냥 '댄스'
  // 2026-11-24 사용자 요청으로 바꿈 (인사 · 모르겠는데요 → 90도 인사 · 머리 긁적긁적)
  2: { name: "bow", label: "90도 인사", dur: 2.2 },
  3: { name: "scratch", label: "머리 긁적긁적", dur: 2.4, upper: true },   // Mixamo 에 없어서 손으로 짠 동작 (윗몸만)
  4: { name: "freeze", label: "프리즈", dur: 3 },   // 2026-11-24 우클릭 네 번째 기술에서 이모션으로 옮김
  5: { name: "push", label: "어퍼컷", dur: 1.2 },   // 화면 이름 '어퍼컷' (2026-11-30 사용자)   // 2026-11-26 사용자: 동작은 Mixamo Uppercut. 맞은 사람은 밀쳐져 비틀거리기만 (도망 X)
  6: { name: "ltakeit", label: "L을 가져가" },   // 2026-11-27 사용자: 1번 댄스는 그대로 두고 6번으로. 춤 영상을 DeepMotion 으로 뽑은 동작 + 그 영상 소리 (main.js 가 틀고 끔)
};

const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class Player {
  constructor(scene, camera, octree, camSolids) {
    this.camera = camera;
    this.octree = octree;
    this.camSolids = camSolids;
    this.col = new Capsule(new THREE.Vector3(), new THREE.Vector3(), R);
    this.vel = new THREE.Vector3();
    this.onFloor = false; this.air = 0;
    this.face = 0; this.faceTo = 0;          // 몸이 보는 방향 (0 = +z)
    this.camYaw = Math.PI; this.camPitch = -0.12;
    this.crouching = false; this.crouchK = 0;
    this.act = null; this.queued = null; this.emote = null;
    this.camDist = 3.6; this.camWant = 3.6; this.shakeAmt = 0;
    this.camTgt = null;
    this.sens = 1;
    // 2026-11-24 사용자: 너무 예민함 → 기본을 예전의 절반으로 낮추고(아래 0.0011), 저장 이름도 바꿔 예전 값은 버림
    try { this.sens = +localStorage.getItem("sangsu-sens2") || 1; } catch (e) { }
    this.rig = new Rig();
    scene.add(this.rig.obj);
    this.ray = new THREE.Raycaster();
    this.targets = () => [];   // 때릴 수 있는 것들 [{pos, radius, onHit(info)}] — main.js 가 채운다
    this.onHit = null;         // 무언가 맞았을 때 (화면 멈칫 · 흔들림)
  }

  // Tripo 정상수 모델이 다 받아지면 붙인다. 손으로 짠 인형은 숨기고 동작 계산에만 쓴다
  attachAvatar(av) {
    // Mixamo 동작에서 잰 '맞는 순간'으로 기술 시간표를 다시 맞춘다 (avatar.js measure).
    // 동작 앞부분의 '준비 자세로 서 있는' 구간은 건너뛰어서, 누르고 WIND 초 뒤에 맞게 한다. 맞은 뒤 회복은 REC 초까지만
    const WIND = { jab: 0.15, cross: 0.18, hook: 0.22, meialua: 0.35, armada: 0.4, runhook_a: 0.22, runhook_b: 0.25 };
    const fams = { punch: MOVES.punch, capo: MOVES.capo, runhook: Object.values(RUNHOOK) };
    for (const fam in fams) for (const m of fams[fam]) {
      const tm = av.timing[m.name];
      if (!tm) continue;
      const r = ACT_RATE[m.name] || 1;
      if (m.name === "windmill") {        // 플레어: 처음부터, 돌면서 세 번
        m.clipStart = 0; m.dur = tm.dur / r; m.hits = [0.3, 0.55, 0.8].map((f) => f * m.dur);
      } else {
        m.clipStart = Math.max(0, tm.hit - WIND[m.name] * r);
        const hit = (tm.hit - m.clipStart) / r;
        m.hits = [hit];
        m.dur = Math.min((tm.dur - m.clipStart) / r, hit + (fam === "capo" ? 0.5 : 0.35));
      }
      // 연타하면 맞은 직후 다음 기술로 넘어간다 (주먹 0.1초, 카포에라 0.2초 뒤)
      m.chain = m.hits.length ? Math.min(m.dur, m.hits[m.hits.length - 1] + (fam === "capo" ? 0.2 : 0.1)) : m.dur;
    }
    if (av.clips.freeze) EMOTES[4].dur = Math.min(3, av.clips.freeze.duration);
    // 90도 인사는 천천히 숙였다 0.5초 멈추고 천천히 올라오면 끝 (avatar.js deepenBow 곡선과 같이, 2026-11-25)
    EMOTES[2].dur = 1.95;
    // 어퍼컷: 맞는 순간(손이 가장 높을 때)에 앞사람이 밀쳐지고, 그 뒤 0.45초 더 하고 끝
    if (av.timing.uppercut) { const u = av.timing.uppercut; EMOTES[5].hit = u.hit / UPPERCUT_RATE; EMOTES[5].dur = Math.min(u.dur / UPPERCUT_RATE, EMOTES[5].hit + 0.55); }
    this.avatar = av;
    this.rig.obj.visible = false;
    this.rig.obj.parent.add(av.obj);
    // 발소리: 모델 발이 땅에 닿을 때마다 (달리면 크게, 앉아 걸으면 작게)
    av.onStep = (mv) => { if (this.onFloor) sfx.step(mv === "run" ? 0.55 : mv === "walk" ? 0.4 : 0.18); };
  }

  spawn(x, y, z, face = 0) {
    this.col.start.set(x, y + R, z);
    this.col.end.set(x, y + HEIGHT - R, z);
    this.vel.set(0, 0, 0);
    this.face = this.faceTo = face;
    this.camYaw = face + Math.PI;
    if (!this.home) { this.home = new THREE.Vector3(x, y, z); this.homeFace = face; }
  }
  feet() { return new THREE.Vector3(this.col.start.x, this.col.start.y - R, this.col.start.z); }
  forward() { return new THREE.Vector3(Math.sin(this.face), 0, Math.cos(this.face)); }

  // ── 차 · 오토바이 (js/vehicles.js) ──
  // 탄다. NPC 가 운전하던 차면 운전자를 끌어낸다 (npcs.spawnDriver 가 문 옆에 사람을 만들어 도망가게)
  enterVehicle(v, npcs) {
    if (v.kind === "bike") { v.fallen = 0; v.slide.set(0, 0, 0); v.spin = 0; }   // 넘어진 오토바이는 일으켜 세우고 탐
    v.wasRidden = true;
    if (v.driver === "npc") {
      npcs.spawnDriver(v.door(1), v.h);
      if (this.vehicles) this.vehicles.emptySeat(v);   // 운전석에 앉아 있던 사람을 끌어냄
      v.ai = null; v.v = 0;
    }
    v.driver = "player";
    this.vehicle = v;
    this.act = null; this.queued = null; this.emote = null;
    this.setCrouch(false);
    this.vel.set(0, 0, 0);
    this.camYaw = v.h + Math.PI;
    sfx.playFx("sfx_car_enter", 0.9);   // "다라라라라~ 잇츠 더 머더뻐킨 디오더블쥐~"
    sfx.engineStart(v.kind);
    if (this.avatar) this.avatar.obj.visible = true;   // 차는 운전석에 앉은 모습 (유리창이 반투명), 오토바이는 안장에
    return true;
  }

  // ── 차 문 열고 타기 · 운전자 끌어내기 · 문 열고 내리기 (2026-11-26 사용자) ──
  // 차 기준 자리(m, 자기 +x = 왼쪽 = 운전석 쪽): 운전석 (0.38, -0.15), 문 앞에 서는 자리 spot = 경첩에서 바깥 0.45m · 문 뒤 끝 근처
  // 운전자가 있으면: 걸어가 손잡이 잡기 → 문 확 열기 → 멱살 잡아 끌어내 뒤쪽으로 내팽개침(넘어졌다 일어나 도망) → 앉기 → 문 쾅 (약 2.5초)
  // 빈 차: 걸어가 문 열기 → 앉기 → 문 닫기 (약 1.5초). 오토바이 · 모델 없는 차는 바로 탄다
  beginEnter(v, npcs) {
    if (v.kind === "bike" || !v.doors || !v.doors[1] || !this.avatar) return this.enterVehicle(v, npcs);
    const jack = v.driver === "npc" && !!v.seatBody;
    if (v.driver === "npc" && !jack) return this.enterVehicle(v, npcs);
    v.ai = null; v.v = 0; v.slide.set(0, 0, 0); v.spin = 0;
    v.driver = "jack";
    this.act = null; this.queued = null; this.emote = null; this.setCrouch(false); this.vel.set(0, 0, 0);
    // 가까운 쪽 문으로 (2026-11-26 사용자: 조수석 쪽에서 F 를 눌러도 운전석으로 순간이동했다)
    const f0 = this.feet();
    let side = f0.distanceTo(v.door(-1)) < f0.distanceTo(v.door(1)) && v.doors[-1] ? -1 : 1;
    const D = v.doors[side].info;
    // 조수석으로 타면 옆자리를 건너 운전석까지 더 미끄러지니 앉는 시간을 조금 더
    const sx = side > 0 ? 0 : 0.25;
    const T = jack ? { walk: 0.35, open: 0.45, grab: 0.72, release: 1.45, sit0: 1.5, sit1: 2.05 + sx, close: 2.12 + sx, end: 2.45 + sx }
                   : { walk: 0.35, open: 0.38, sit0: 0.62, sit1: 1.12 + sx, close: 1.16 + sx, end: 1.45 + sx };
    this.seq = { kind: "enter", v, npcs, jack, side, t: 0, T, from: f0, fromFace: this.face, spot: [D.hinge[0] + 0.45 * side, D.hinge[1] - D.len * 0.92] };
    return true;
  }
  abortSeq() {
    const S = this.seq;
    if (!S) return;
    this.seq = null;
    if (S.drv) { this.avatar.obj.parent.remove(S.drv.obj); S.npcs.spawnDriver(S.drv.obj.position, S.v.h, S.v.seatLook, new THREE.Vector3(1, 0, 0)); }
    S.v.driver = null; S.v.setDoor(0, 6, S.side || 1);
    const f = S.v.local(S.spot[0], 0, S.spot[1]);
    this.col.start.set(f.x, S.v.pos.y + 0.05 + R, f.z); this.col.end.set(f.x, S.v.pos.y + 0.05 + HEIGHT - R, f.z);
  }
  // 차 기준 (lx, lz) 에 앉은 모습 (y 는 엉덩이가 앉는 높이에). hands = 핸들 잡기
  placeSeat(v, dt, lx, lz, hands) {
    const A = this.avatar, st = v.seat || { x: 0.38, z: -0.15, y: 0.62, hy: 0.98, hz: 0.3 }, up = st.y - 0.62;
    A.obj.position.copy(v.local(lx, 0, lz));
    A.obj.quaternion.copy(v.obj.quaternion);
    A.update(dt, { mv: "ride", v: 0, mode: "none", hold: st.hold }, this.rig);
    A.model.updateMatrixWorld(true);
    const hipsY = A.B.Hips.getWorldPosition(new THREE.Vector3()).y - A.obj.position.y;
    A.obj.position.y += v.local(lx, st.y, lz).y - (A.obj.position.y + hipsY);
    A.obj.updateMatrixWorld(true);
    if (hands) A.reachHands(v.local(st.x + 0.18, st.hy, st.z + st.hz + 0.15), v.local(st.x - 0.18, st.hy, st.z + st.hz + 0.15));
    seatLegs(A.B, v.obj, lx, lz, up);   // 발이 차 밑으로 안 나오게 (2026-11-27)
    A.cabinLight(0.3);
  }
  // 서 있는 모습 (차 기준 자리 → 월드, 바닥 높이는 차 바닥)
  placeStand(v, dt, p, yaw, mv, spd, hands) {
    const A = this.avatar;
    A.cabinLight(0);
    A.obj.position.copy(p);
    A.obj.rotation.set(0, yaw, 0);
    A.update(dt, { mv, v: spd, mode: "none" }, this.rig);
    if (hands) { A.obj.updateMatrixWorld(true); A.reachHands(hands[0], hands[1]); }
  }
  updateSeq(dt) {
    const S = this.seq, v = S.v, T = S.T;
    S.t += dt;
    const sd = S.side || 1;
    const t = S.t, h = v.h, faceCar = h - sd * Math.PI / 2;   // 차 옆에서 차를 보는 방향
    const sm = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
    const lerpA = (a, b, k) => a + angDiff(b, a) * k;
    const spotW = v.local(S.spot[0], 0, S.spot[1]);
    let foot = null;   // 이번 프레임 발 자리 (몸 캡슐 · 카메라용)
    if (S.kind === "enter") {
      if (!S.opened && t >= T.open) { S.opened = true; v.setDoor(1.25, S.jack ? 7 : 4.5, sd); }
      if (!S.closing && t >= T.close) { S.closing = true; v.setDoor(0, 7, sd); }
      const dm = v.doors[sd].pivot.children[0];
      const handle = () => { dm.updateMatrixWorld(true); return dm.localToWorld(new THREE.Vector3(...v.doors[sd].info.handleM)); };
      if (t < T.walk) {
        const k = sm(t / T.walk);
        foot = S.from.clone().lerp(spotW, k);
        this.placeStand(v, dt, foot, lerpA(S.fromFace, faceCar, k), "walk", 2.4, null);
      } else if (t < T.sit0) {
        foot = spotW.clone();
        let hands = null, yaw = faceCar;
        if (t < T.open + 0.12) hands = sd > 0 ? [null, handle()] : [handle(), null];   // 앞쪽 손으로 손잡이
        if (S.jack && t >= T.grab) {
          // 운전자 떼어내기 (차에 붙어 있던 앉은 몸 → 장면으로)
          if (!S.drv && v.seatBody) {
            S.drv = v.seatBody; v.seatBody = null; v.hasDriverSeat = false;
            this.avatar.obj.parent.attach(S.drv.obj);
            S.d0 = S.drv.obj.position.clone();
            S.dY0 = h;
          }
          const k = sm((t - T.grab) / (T.release - T.grab));
          // 정상수는 뒤로 반 발짝 물러나며 끌어당김
          foot = spotW.clone().lerp(v.local(S.spot[0] + 0.25 * sd, 0, S.spot[1] - 0.35), k);
          yaw = faceCar - 0.5 * k * sd;
          if (S.drv) {
            const door = v.local(1.15 * sd, 0, -0.1), drop = v.local(S.spot[0] + 0.55 * sd, 0, S.spot[1] - 1.25);
            const p = k < 0.5 ? S.d0.clone().lerp(door, k * 2) : door.clone().lerp(drop, (k - 0.5) * 2);
            const gy = v.pos.y;
            p.y = (k < 0.5 ? S.d0.y + (gy - S.d0.y) * k * 2 : gy) + Math.sin(k * Math.PI) * 0.25;
            S.drv.obj.position.copy(p);
            S.drv.obj.rotation.set(0, lerpA(S.dY0, faceCar + Math.PI * 0.75 * sd, k), 0);
            S.drv.drive(dt, { mv: "idle", v: 0, emote: { name: "shoved", t: (t - T.grab) * 0.8 } }, null);
            S.drv.model.updateMatrixWorld(true);
            const B = S.drv.B, chest = (B.Spine2 || B.Spine1 || B.Hips).getWorldPosition(new THREE.Vector3());
            const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(0.12);
            hands = [chest.clone().add(side), chest.clone().sub(side)];
          }
          if (t >= T.release - dt && S.drv && !S.released) {
            // 놓기: 뒤로 내팽개쳐져 넘어졌다가 일어나 도망 (npcs.spawnDriver → knock)
            S.released = true;
            const p = S.drv.obj.position.clone(); p.y = v.pos.y;
            const dir = v.local(S.spot[0] + 0.55 * sd, 0, S.spot[1] - 1.25).sub(v.local(1.15 * sd, 0, -0.1)).setY(0).normalize();
            this.avatar.obj.parent.remove(S.drv.obj);
            S.npcs.spawnDriver(p, h, v.seatLook, dir);
            S.drv = null;
            sfx.hit(0.6); this.shake(0.06);
          }
        }
        this.placeStand(v, dt, foot, yaw, "idle", 0, hands);
      } else if (t < T.sit1) {
        // 문 틈으로 들어가 앉기: 앞 40% 는 서서 문 틈까지, 나머지는 앉은 자세로 운전석까지 미끄러져 들어감
        const k = (t - T.sit0) / (T.sit1 - T.sit0);
        if (k < 0.4) {
          const q = sm(k / 0.4);
          foot = spotW.clone().lerp(v.local(1.05 * sd, 0, -0.12), q);
          this.placeStand(v, dt, foot, lerpA(faceCar, h, q), "walk", 1.5, null);
        } else {
          // 문 틈(0.95 · 조수석 쪽이면 -0.95)에서 운전석(0.38)까지 앉은 채로 미끄러져 들어감
          const q = sm((k - 0.4) / 0.6), x0 = 0.95 * sd;
          this.placeSeat(v, dt, x0 + (v.seat.x - x0) * q, v.seat.z + 0.03 - 0.03 * q, false);
          foot = v.local(x0 + (v.seat.x - x0) * q, 0, v.seat.z);
        }
      } else {
        this.placeSeat(v, dt, v.seat.x, v.seat.z, true);
        foot = v.pos.clone();
        if (t >= T.end) {
          this.seq = null;
          const cy = this.camYaw;
          this.enterVehicle(v, S.npcs);
          this.camYaw = cy;   // 카메라가 홱 돌지 않게 (달리면 천천히 차 뒤로)
          return this.updateInVehicle(dt);
        }
      }
    } else {
      // 내리기: 문 열고 → 앉은 채 문 틈까지 → 일어서서 문 밖으로 (0.6초 뒤 조작 가능, 문은 0.5초 뒤 저절로 닫힘)
      const k = t / (sd > 0 ? 0.6 : 0.8), x1 = 0.95 * sd;
      if (k < 0.45) {
        const q = sm(k / 0.45);
        this.placeSeat(v, dt, v.seat.x + (x1 - v.seat.x) * q, v.seat.z, false);
        foot = v.local(v.seat.x + (x1 - v.seat.x) * q, 0, v.seat.z);
      } else {
        const q = sm((k - 0.45) / 0.55);
        foot = v.local(1.0 * sd, 0, -0.12).lerp(spotW, q);
        this.placeStand(v, dt, foot, lerpA(h, h + 0.6 * sd, q), "walk", 1.5, null);
      }
      if (k >= 1) {
        this.seq = null;
        v.driver = null; v.doors[sd].closeIn = 0.45;
        this.face = this.faceTo = h + 0.6 * sd;
        foot = spotW;
      }
    }
    if (foot) {
      this.col.start.set(foot.x, v.pos.y + 0.03 + R, foot.z);
      this.col.end.set(foot.x, v.pos.y + 0.03 + HEIGHT - R, foot.z);
      this.vel.set(0, 0, 0); this.onFloor = true; this.air = 0;
    }
    this.placeCamera(dt);
  }

  // 내린다. 운전석 쪽이 막혔으면 반대쪽으로. 거의 서 있으면 운전석 문을 열고 내린다 (2026-11-26)
  exitVehicle() {
    const v = this.vehicle;
    if (!v) return false;   // 달리는 중에도 내릴 수 있다 (2026-11-25 사용자). 차는 가던 대로 굴러가다 멈춘다 (vehicles.js)
    // 자리만 옮긴다 (spawn 은 카메라 방향까지 바꿔서 안 씀)
    const put = (p) => { this.col.start.set(p.x, v.pos.y + 0.05 + R, p.z); this.col.end.set(p.x, v.pos.y + 0.05 + HEIGHT - R, p.z); this.vel.set(0, 0, 0); };
    if (Math.abs(v.v) < 2 && v.doors && this.avatar) {
      for (const side of [1, -1]) {   // 운전석 쪽이 막혔으면 조수석 문으로
        const Dd = v.doors[side];
        if (!Dd) continue;
        const D = Dd.info, spot = [D.hinge[0] + 0.45 * side, D.hinge[1] - D.len * 0.92];
        put(v.local(spot[0], 0, spot[1]));
        const r = this.octree.capsuleIntersect(this.col);
        if (!r || r.depth < 0.05 || r.normal.y > 0.5) {
          v.v = 0; v.driver = "jack"; v.setDoor(1.15, 5, side);
          this.vehicle = null;
          sfx.radioOff(); sfx.engineStop();
          this.seq = { kind: "exit", v, t: 0, spot, side };
          return true;
        }
      }
    }
    let spot = null;
    for (const side of [1, -1]) {
      const p = v.door(side);
      put(p);
      const r = this.octree.capsuleIntersect(this.col);
      if (!r || r.depth < 0.05 || r.normal.y > 0.5) { spot = p; break; }
    }
    if (!spot) put(v.door(1));
    this.face = this.faceTo = v.h;
    // 달리던 중이면 차가 가던 쪽으로 조금 밀려 나온다 (뛰어내린 느낌)
    if (Math.abs(v.v) > 3) { const f = v.forward(); this.vel.set(f.x * v.v * 0.35, 2.5, f.z * v.v * 0.35); }
    v.driver = null;
    this.vehicle = null;
    sfx.radioOff(); sfx.engineStop();
    if (this.avatar) this.avatar.obj.visible = true;
    return true;
  }
  updateInVehicle(dt) {
    const v = this.vehicle;
    // 몸(캡슐)은 차와 같이 간다 — NPC · 말풍선 · 그림자 상자가 정상수 위치를 쓰므로
    this.col.start.set(v.pos.x, v.pos.y + R, v.pos.z);
    this.col.end.set(v.pos.x, v.pos.y + HEIGHT - R, v.pos.z);
    this.vel.set(0, 0, 0);
    this.onFloor = true; this.air = 0;
    this.face = this.faceTo = v.h;
    // 달리는 중에 마우스를 1초 넘게 안 움직이면 카메라가 천천히 차 뒤로 돌아간다
    this.sinceLook = (this.sinceLook || 0) + dt;
    if (Math.abs(v.v) > 1.5 && this.sinceLook > 1) {
      const behind = v.v >= 0 ? v.h + Math.PI : v.h;
      this.camYaw += Math.atan2(Math.sin(behind - this.camYaw), Math.cos(behind - this.camYaw)) * (1 - Math.exp(-2.5 * dt));
    }
    sfx.engineSet(Math.abs(v.v) / v.S.maxV);
  }
  // 차 · 오토바이가 이번 프레임 움직인 뒤(main.js step 에서 vehicles.update 다음)에 앉힌다
  afterVehicles(dt) {
    const v = this.vehicle;
    if (!v) return;
    this.col.start.set(v.pos.x, v.pos.y + R, v.pos.z);
    this.col.end.set(v.pos.x, v.pos.y + HEIGHT - R, v.pos.z);
    if (this.avatar && v.kind !== "bike") {
      // 차: 운전석(왼쪽 앞, 모델 기준 옆 0.38 · 뒤 0.15m)에 엉덩이 높이 0.62m (경찰차는 0.1 높게), 양손은 핸들(앞 0.45 · 높이 0.98)
      this.placeSeat(v, dt, v.seat.x, v.seat.z, true);
    }
    if (this.avatar && v.kind === "bike") {
      // 오토바이: 안장(스쿠터 모델에서 잰 높이 0.95m, 가운데보다 0.22m 뒤)에 엉덩이를 맞추고 양손은 핸들 손잡이(±0.37, 1.19, +0.31)로
      const A = this.avatar;
      v.obj.updateMatrixWorld(true);
      A.obj.position.copy(v.obj.localToWorld(new THREE.Vector3(0, 0, -0.22)));
      A.obj.quaternion.copy(v.obj.quaternion);
      A.update(dt, { mv: "ride", v: 0, mode: "none" }, this.rig);
      A.model.updateMatrixWorld(true);
      const hipsY = A.B.Hips.getWorldPosition(new THREE.Vector3()).y - A.obj.position.y;
      const seat = v.obj.localToWorld(new THREE.Vector3(0, 0.95, -0.22));
      A.obj.position.y += seat.y - (A.obj.position.y + hipsY) + 0.05;
      A.obj.updateMatrixWorld(true);
      A.reachHands(v.obj.localToWorld(new THREE.Vector3(0.37, 1.19, 0.31)), v.obj.localToWorld(new THREE.Vector3(-0.37, 1.19, 0.31)));
    }
    this.placeCamera(dt);
  }

  look(dx, dy) {
    this.sinceLook = 0;
    const k = 0.0011 * this.sens;
    this.camYaw -= dx * k;
    this.camPitch = Math.max(-1.2, Math.min(0.55, this.camPitch - dy * k));
  }
  setSens(s) { this.sens = Math.max(0.2, Math.min(3, s)); try { localStorage.setItem("sangsu-sens2", this.sens); } catch (e) { } }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  // 샌드백 · NPC 몸에 밀려날 때
  push(dx, dz) { this.col.translate(new THREE.Vector3(dx, 0, dz)); }

  setCrouch(want) {
    if (want === this.crouching) return;
    const old = this.col.end.y;
    this.col.end.y = this.col.start.y + (want ? CROUCH_H : HEIGHT) - 2 * R;
    if (!want) {
      const r = this.octree.capsuleIntersect(this.col);
      if (r && r.normal.y < -0.3) { this.col.end.y = old; return; }   // 머리 위가 막혀 있으면 못 일어남
    }
    this.crouching = want;
  }

  // ── 공격 ──
  attack(family) {
    if (this.stunned || this.vehicle || this.seq) return;
    // 점프 중에도 때릴 수 있다 (2026-11-24 사용자 요청)
    this.emote = null;
    if (this.crouching) this.setCrouch(false);
    if (!this.act) {
      // 뛰거나 점프 중 첫 주먹은 오른팔 훅. 그다음 연타는 잽부터
      if (family === "punch" && (this.running || this.air > 0.15)) return this.startRunHook();
      return this.startMove(family, 0);
    }
    if (this.act.t > this.act.dur * 0.25) this.queued = family;   // 다음 기술 예약 (연타)
  }
  startRunHook() {
    const m = RUNHOOK[runhookPick.k];
    this.act = { family: "punch", idx: -1, ...m, t: 0, done: 0 };
    this.queued = null;
    this.aim();
    sfx.whoosh(0.6 + m.power * 0.3, Math.max(0, m.hits[0] - 0.09));
  }
  startMove(family, idx) {
    const m = MOVES[family][idx];
    this.act = { family, idx, ...m, t: 0, done: 0 };
    this.queued = null;
    this.aim();
    if (m.hits.length) sfx.whoosh(0.6 + m.power * 0.3, Math.max(0, m.hits[0] - 0.09));
  }
  // 가까이 있는 상대 쪽으로 몸을 돌린다 (지금 보는 방향 ±63도 안에서만). 없으면 보던 방향 그대로.
  // (2026-11-25 사용자: 뒤를 보고 때렸는데 앞사람이 맞음 — 서 있을 때 카메라 방향으로 상대를 찾아서 몸이 홱 돌며 등 뒤 사람을 때렸다)
  aim() {
    const f = this.feet();
    const base = this.face;
    let best = null, bestScore = 1e9;
    for (const t of this.targets()) {
      const dx = t.pos.x - f.x, dz = t.pos.z - f.z, d = Math.hypot(dx, dz);
      if (d > 3.5) continue;
      const a = Math.atan2(dx, dz), da = Math.abs(angDiff(a, base));
      if (da > 1.1) continue;
      const score = d + da * 2;
      if (score < bestScore) { bestScore = score; best = a; }
    }
    this.faceTo = best ?? base;
    this.act.aimed = best !== null;   // 상대가 없으면 주먹질하면서도 가는 쪽을 계속 본다
  }
  updateAct(dt) {
    const a = this.act;
    a.t += dt;
    while (a.done < a.hits.length && a.t >= a.hits[a.done]) { a.done++; this.doHit(a); }
    const next = this.queued;
    if (next && a.t >= a.chain) {
      const list = MOVES[next];
      const i = next === a.family ? a.idx + 1 : 0;
      if (i < list.length) return this.startMove(next, i);
      return this.startMove(next, 0);   // 주먹 · 카포에라 모두 끝까지 가면 처음부터 다시
    }
    if (a.t >= a.dur) { this.act = null; this.queued = null; }
  }
  doHit(a) {
    const f = this.feet(), fw = this.forward();
    let any = false;
    for (const t of this.targets()) {
      const dx = t.pos.x - f.x, dz = t.pos.z - f.z;
      const d = Math.hypot(dx, dz);
      if (d - t.radius > a.reach) continue;
      if (a.cone < Math.PI && d > 0.3) {
        const cos = (dx * fw.x + dz * fw.z) / d;
        if (Math.acos(Math.max(-1, Math.min(1, cos))) > a.cone) continue;
      }
      const dir = d > 1e-3 ? new THREE.Vector3(dx / d, 0, dz / d) : fw.clone();
      const point = new THREE.Vector3(t.pos.x - dir.x * t.radius, f.y + (a.family === "punch" ? 1.45 : 1.0), t.pos.z - dir.z * t.radius);
      t.onHit({ dir, power: a.power, family: a.family, move: a.name, point });
      if (this.onStrike) this.onStrike(t);   // 수배 (main.js → police.crime)
      any = true;
      if (!this.lastHitPoint) this.lastHitPoint = point;
    }
    if (any) {
      sfx.hit(a.power);
      if (this.onHit) this.onHit(a.power, this.lastHitPoint, a.family);
      this.lastHitPoint = null;
    } else {
      // 사람 말고 벽 · 건물 · 가로등 · 차를 때려도 퍽 (2026-11-25 사용자)
      const from = f.clone().setY(f.y + (a.family === "punch" ? 1.4 : 0.9));
      _ray.set(from, fw);
      const w = this.octree.rayIntersect(_ray);
      const car = this.vehicles && this.vehicles.carNear(f, fw, Math.min(a.reach, 1.2));
      if ((w && w.distance < a.reach + 0.1) || car) {
        sfx.hit(a.power * 0.8);
        if (this.onHit) this.onHit(a.power * 0.6, null, a.family);
      }
    }
  }

  // 밀치기: 앞 1.4m · ±50도 안 사람을 민다 (onPushed — 비틀거리며 뒤로 밀리기만, 도망 · 수배 없음)
  doPush() {
    const f = this.feet(), fw = this.forward();
    let any = false;
    for (const t of this.targets()) {
      const dx = t.pos.x - f.x, dz = t.pos.z - f.z, d = Math.hypot(dx, dz);
      if (d - t.radius > 1.4 || d < 1e-3) continue;
      if ((dx * fw.x + dz * fw.z) / d < Math.cos(0.9)) continue;
      if (t.onPushed) { t.onPushed(new THREE.Vector3(dx / d, 0, dz / d)); any = true; }
    }
    if (any) { sfx.hit(0.5); this.shake(0.05); }
  }

  startEmote(n) {
    const e = EMOTES[n];
    if (!e || this.act || this.seq || this.air > 0.15) return null;
    if (this.crouching) this.setCrouch(false);
    this.emote = { ...e, t: 0 };
    return e;
  }

  collide() {
    const r = this.octree.capsuleIntersect(this.col);
    this.onFloor = false;
    if (!r) return;
    this.onFloor = r.normal.y > 0.5;
    if (!this.onFloor) this.vel.addScaledVector(r.normal, -r.normal.dot(this.vel));
    else if (this.vel.y < 0) this.vel.y = 0;
    if (r.depth >= 1e-10) this.col.translate(r.normal.multiplyScalar(r.depth));
  }

  // 테이저건에 맞음: sec 초 동안 못 움직이고 떤다 (police.js)
  stun(sec) {
    if (this.seq) this.abortSeq();
    this.act = null; this.queued = null;
    this.setCrouch(false);
    this.emote = { name: "stun", t: 0, dur: sec, stun: true };
  }
  get stunned() { return !!(this.emote && this.emote.stun); }
  // 체포되면 처음 자리로
  respawn() {
    if (this.seq) this.abortSeq();
    if (this.vehicle) { const v = this.vehicle; v.v = 0; this.exitVehicle(); if (this.seq) { const sd = this.seq.side || 1; this.seq = null; v.driver = null; v.setDoor(0, 6, sd); } }
    this.emote = null; this.act = null; this.queued = null;
    this.spawn(this.home.x, this.home.y, this.home.z, this.homeFace || 0);
  }

  update(dt, keys) {
    if (this.seq) return this.updateSeq(dt);
    if (this.vehicle) return this.updateInVehicle(dt);
    if (this.avatar) this.avatar.cabinLight(0);
    if (this.stunned) keys = {};   // 떠는 동안 조작 안 됨
    const cy = this.camYaw;
    const cf = new THREE.Vector3(-Math.sin(cy), 0, -Math.cos(cy));
    const cr = new THREE.Vector3(Math.cos(cy), 0, -Math.sin(cy));
    const wish = new THREE.Vector3();
    if (keys.KeyW || keys.ArrowUp) wish.add(cf);
    if (keys.KeyS || keys.ArrowDown) wish.sub(cf);
    if (keys.KeyD || keys.ArrowRight) wish.add(cr);
    if (keys.KeyA || keys.ArrowLeft) wish.sub(cr);
    const moving = wish.lengthSq() > 0;
    if (moving) wish.normalize();
    this.wasMoving = moving;
    const jumpPress = !!keys.Space && !this._sp; this._sp = !!keys.Space;
    const shift = !!(keys.ShiftLeft || keys.ShiftRight);
    const grounded = this.air < 0.15;

    const walkOk = this.emote && this.emote.name === "push";   // 밀치기는 걸으면서도 (2026-11-26 사용자)
    if (this.emote && (moving || jumpPress) && !walkOk) this.emote = null;
    // C 를 누르고 있는 동안만 앉기 (2026-11-24 사용자 요청). 머리 위가 막혀 있으면 떼도 계속 앉아 있음
    const wantCrouch = !!keys.KeyC && grounded && !this.act;
    if (wantCrouch && this.emote) this.emote = null;
    this.setCrouch(wantCrouch);
    // 주먹질하면서도 점프 가능 (카포에라 · 이모션 중에는 안 됨)
    const jumpOk = jumpPress && (!this.act || this.act.family === "punch") && !this.emote && !this.crouching;
    this.crouchK += ((this.crouching ? 1 : 0) - this.crouchK) * (1 - Math.exp(-12 * dt));

    // 때리는 동안에도 걷던 · 뛰던 속도 유지. 주먹은 그대로, 카포에라는 기술마다 조금 느려짐 (MOVES 의 move)
    const punching = this.act && this.act.family === "punch";
    this.running = !this.crouching && shift && moving && (!this.act || this.act.move > 0);
    let speed = this.crouching ? CROUCH_SPEED : this.running ? RUN : WALK;
    if (this.act) speed *= this.act.move;
    if (this.emote && !walkOk) speed = 0;
    // 점프하고 착지한 직후 잠깐 느려진다 (2026-11-25 사용자): 0.3초 동안 40% 에서 원래 속도로
    if (this.landT > 0) { speed *= 1 - 0.6 * Math.min(1, this.landT / LAND_T); this.landT -= dt; }
    if (moving && (!this.act || (punching && !this.act.aimed))) this.faceTo = Math.atan2(wish.x, wish.z);
    const turn = this.act && (this.act.aimed || !moving) ? 30 : this.running ? 9 : 12;
    this.face += angDiff(this.faceTo, this.face) * (1 - Math.exp(-turn * dt));

    const sdt = dt / STEPS;
    let jumped = false;
    for (let i = 0; i < STEPS; i++) {
      const wasOn = this.onFloor;
      const k = 1 - Math.exp(-(this.onFloor ? 14 : 2) * sdt);
      this.vel.x += (wish.x * speed - this.vel.x) * k;
      this.vel.z += (wish.z * speed - this.vel.z) * k;
      if (this.onFloor && jumpOk && !jumped) {
        this.vel.y = JUMP; jumped = true; this.onFloor = false;
        // 바로 앞에 차가 있으면 지붕까지 닿게 더 높이 (차에 올라타기)
        const car = this.vehicles && this.vehicles.carNear(this.feet(), this.forward(), 0.75);
        if (car) {
          const h = car.pos.y + car.S.ht + 0.35 - this.feet().y;
          if (h > 0.9) {
            this.vel.y = Math.sqrt(2 * G * h);
            const fw = this.forward(), hs = Math.max(4, this.vel.x * fw.x + this.vel.z * fw.z);   // 지붕 위로 넘어가게 앞으로도 밀어줌
            this.vel.x = fw.x * hs; this.vel.z = fw.z * hs;
          }
        }
      }
      if (!this.onFloor) this.vel.y -= G * sdt;
      this.col.translate(this.vel.clone().multiplyScalar(sdt));
      this.collide();
      // 차 지붕 위: 떨어지다 지붕 높이면 거기 선다. 차가 움직이면 같이 실려 간다
      const roof = this.vehicles && this.vehicles.roofUnder(this.feet(), this.vel.y);
      if (roof) {
        const dy = roof.top - this.feet().y;
        if (dy > -0.35) { this.col.translate(new THREE.Vector3(roof.vx * sdt, dy, roof.vz * sdt)); this.vel.y = 0; this.onFloor = true; }
      }
      // 인도 턱 · 비탈을 내려갈 때 붕 뜨지 않게 바닥에 붙이기
      if (wasOn && !this.onFloor && !jumped && this.vel.y <= 0) {
        this.col.translate(new THREE.Vector3(0, -0.25, 0));
        const r = this.octree.capsuleIntersect(this.col);
        if (r && r.normal.y > 0.5) { this.col.translate(new THREE.Vector3(0, Math.min(0.25, r.depth / r.normal.y), 0)); this.onFloor = true; this.vel.y = 0; }
        else this.col.translate(new THREE.Vector3(0, 0.25, 0));
      }
    }
    if (jumped) {
      sfx.jump();
      // 걷거나 뛰다가 뛰면 공중에서도 그 자세 그대로 (avatar.js)
      this.airMove = this.mv === "run" || this.mv === "walk" ? this.mv : null;
    }
    if (this.onFloor && this.air > 0.35) { sfx.land(Math.min(1, this.air)); this.landT = LAND_T * Math.min(1.5, 0.6 + this.air); }
    this.air = this.onFloor ? 0 : this.air + dt;
    // 맵 밖으로 빠지면 시작 자리로
    if (this.col.start.y < -5 && this.home) this.spawn(this.home.x, this.home.y + 0.1, this.home.z, this.face);

    if (this.act) this.updateAct(dt);
    if (this.emote) {
      this.emote.t += dt;
      if (this.emote.name === "push" && !this.emote.done && this.emote.t >= (this.emote.hit ?? PUSH_HIT_T)) { this.emote.done = true; this.doPush(); }
      if (this.emote && this.emote.dur && this.emote.t > this.emote.dur) this.emote = null;
    }

    const v = Math.hypot(this.vel.x, this.vel.z);
    const onGround = this.air < 0.12;
    const mv = !onGround ? "air" : this.crouching ? (v > 0.3 ? "crouchWalk" : "crouch") : v < 0.3 ? "idle" : this.running && v > 3.5 ? "run" : "walk";
    this.mv = mv;
    this.rig.update(dt, { mv, v, act: this.act, emote: this.emote });
    this.rig.obj.position.copy(this.feet());
    this.rig.obj.rotation.y = this.face + this.rig.spin;
    if (this.avatar) {
      // 진짜 모델: 걷기 · 달리기 등은 동작 파일, 주먹 · 카포에라 · 이모션은 인형을 따라 함 (js/avatar.js)
      const A = this.avatar;
      A.obj.position.copy(this.rig.obj.position);
      // 동작 파일로 하는 기술은 몸 회전도 동작 안에 들어 있어서, 손으로 짠 회전(spin)은 더하지 않는다
      // x · z 기울기는 0 으로 (2026-11-26 사용자: 기운 오토바이에서 내리면 계속 기운 채로 뛰었다 — 오토바이 기울기가 남아 있었음)
      A.obj.rotation.set(0, this.face + (A.clipFor(this.act, this.emote) ? 0 : this.rig.spin), 0);
      const moving = mv === "walk" || mv === "run" || mv === "air";
      // 2026-11-24 사용자: 걸으면서 때릴 때 윗몸만 주먹 동작을 하면 고개 · 팔이 엉뚱한 쪽을 봐서, 서서 때릴 때와 똑같은 동작으로
      const mode = this.emote ? (this.emote.upper ? "upper" : "full") : this.act ? (this.act.family === "punch" && moving && !A.clipFor(this.act) ? "upper" : "full") : "none";
      A.update(dt, { mv, v, mode, airMove: this.airMove, act: this.act, emote: this.emote }, this.rig);
    }
    this.placeCamera(dt);
  }

  // GTA 식: 캐릭터 머리 조금 위를 중심으로 마우스 따라 빙 돈다. 건물에 막히면 앞으로 당긴다
  placeCamera(dt) {
    const f = this.feet();
    const vs = this.vehicle && this.vehicle.S;   // 차 · 오토바이를 타면 더 높고 멀리서
    const tgt = new THREE.Vector3(f.x, f.y + (vs ? vs.camH : 1.62 - this.crouchK * 0.45), f.z);   // 키 1.88 에 맞춰 1.55 → 1.62
    if (!this.camTgt) this.camTgt = tgt.clone();
    const kx = 1 - Math.exp(-20 * dt), ky = 1 - Math.exp(-9 * dt);
    this.camTgt.x += (tgt.x - this.camTgt.x) * kx;
    this.camTgt.z += (tgt.z - this.camTgt.z) * kx;
    this.camTgt.y += (tgt.y - this.camTgt.y) * ky;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.camPitch, this.camYaw, 0, "YXZ"));
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const want = vs ? vs.cam + Math.abs(this.vehicle.v) * 0.08 : this.running ? 4.4 : this.crouching ? 3.0 : 3.7;
    this.camWant += (want - this.camWant) * (1 - Math.exp(-3 * dt));
    this.ray.set(this.camTgt, back); this.ray.far = this.camWant + 0.3;
    const hit = this.ray.intersectObjects(this.camSolids, false)[0];
    const d = hit ? Math.max(0.6, hit.distance - 0.3) : this.camWant;
    this.camDist = d < this.camDist ? d : this.camDist + (d - this.camDist) * (1 - Math.exp(-4 * dt));
    const pos = this.camTgt.clone().addScaledVector(back, this.camDist);
    pos.y = Math.max(pos.y, f.y + 0.3);
    if (this.shakeAmt > 0.001) {
      pos.x += (Math.random() - 0.5) * this.shakeAmt;
      pos.y += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt *= Math.exp(-14 * dt);
    }
    this.camera.position.copy(pos);
    this.camera.quaternion.copy(q);
  }
}
