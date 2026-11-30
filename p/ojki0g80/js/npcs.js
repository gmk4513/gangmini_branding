// NPC 14명 — 모두 다른 사람, 한 명에 대사 하나 (CLAUDE.md 'NPC 대사 ↔ 사운드' 표).
// 겉모습: Tripo 모델 6종류(js/people.js) — LOOK.kind 로 종류, LOOK.tint 로 옷 색. 모델을 받기 전에는 임시 인형(js/rig.js)
//
// 하는 일: 걷기(구역 안을 천천히 오감) · 벤치에 앉기 · 서서 담배
// 맞으면: 움찔 → 정상수 반대쪽으로 뛰어 도망 (FLEE 5.0m/s — 정상수 달리기 6.8 보다 항상 느리게)
//        6대 맞으면 엎어져서 다시 못 일어남 (KO_HITS)
import * as THREE from "three";
import { Capsule } from "three/addons/math/Capsule.js";
import { Rig } from "./rig.js?v=20261130133507";
import { makeBody, KINDS, DOWN_HEAD, CAR_KO, GETUP_S } from "./people.js?v=20261130133507";
import { makeZone } from "./road.js?v=20261130133507";

export const FLEE = 5.0, KO_HITS = 6;
const R = 0.32, HEIGHT = 1.75, STEPS = 2, G = 20;

// 사람 종류별 겉모습 (임시 인형 색 · 머리) · 걷는 빠르기 · 키 배율
const LOOK = {
  grandpa: { kind: "grandpa", shirt: 0x8a7f6a, pants: 0x4a4a52, head: "short", hair: 0xbdbdbd, shoe: 0x3a2a20, walk: 0.8, size: 0.95 },
  grandma: { kind: "grandma", shirt: 0x8e5a7c, pants: 0x55485a, head: "perm", hair: 0x9a9a9a, shoe: 0x2a2a2a, walk: 0.75, size: 0.88 },
  ajeossi: { kind: "ajeossi", shirt: 0x3d5a80, pants: 0x2f2f35, head: "short", hair: 0x1a1a1a, walk: 1.1, size: 1.0 },
  ajeossi2: { kind: "ajeossi", tint: 0x5c5c60, shirt: 0x6b6b45, pants: 0x34302a, head: "short", hair: 0x262626, walk: 1.1, size: 1.0 },
  student: { kind: "student", shirt: 0x22304d, pants: 0x3a3f4a, head: "short", hair: 0x111111, shoe: 0xeeeeee, walk: 1.3, size: 0.95 },
  student2: { kind: "student", tint: 0x1c1c1e, hs: 0.98, shirt: 0x2b2b30, pants: 0x2b2b30, head: "short", hair: 0x15110e, shoe: 0x222222, walk: 1.3, size: 0.97 },   // 남학생 (검은 교복)
  // 'L을 가져가' 춰 달라는 남학생 4명 (2026-11-27 사용자: 다른 색 교복) — 자주 · 초록 · 회색 · 하늘
  student3: { kind: "student", tint: 0x6e1f2e, hs: 0.97, shirt: 0x6e1f2e, pants: 0x2b2b30, head: "short", hair: 0x111111, shoe: 0xeeeeee, walk: 1.3, size: 0.95 },
  student4: { kind: "student", tint: 0x1f5a3a, hs: 1.0, shirt: 0x1f5a3a, pants: 0x2b2b30, head: "short", hair: 0x15110e, shoe: 0xeeeeee, walk: 1.3, size: 0.97 },
  student5: { kind: "student", tint: 0x6a6d72, hs: 0.99, shirt: 0x6a6d72, pants: 0x3a3f4a, head: "short", hair: 0x111111, shoe: 0x222222, walk: 1.3, size: 0.96 },
  student6: { kind: "student", tint: 0x3f6aa0, hs: 1.01, shirt: 0x3f6aa0, pants: 0x2b2b30, head: "short", hair: 0x1a120c, shoe: 0xeeeeee, walk: 1.3, size: 0.97 },
  man: { kind: "youth", tint: 0x6b6845, shirt: 0xe6e6e6, pants: 0x3c5a8a, head: "short", hair: 0x201812, walk: 1.25, size: 1.0 },
  man2: { kind: "youth", tint: 0x8a2626, hs: 1.02, shirt: 0xa33a3a, pants: 0x2b2b2b, head: "short", hair: 0x15110e, walk: 1.25, size: 1.02 },
  man3: { kind: "youth", tint: 0x3d5a3c, shirt: 0x4f6d4a, pants: 0x3a3a40, head: "cap", cap: 0x22304d, walk: 1.25, size: 1.0 },
  man4: { kind: "youth", tint: 0xb8a684, hs: 0.98, shirt: 0xd9c7a4, pants: 0x3c5a8a, head: "short", hair: 0x2a1d14, walk: 1.2, size: 0.98 },
  woman: { kind: "youth", tint: 0xe6c9a8, shirt: 0xe6c9a8, pants: 0x2b2b2b, head: "long", hair: 0x3a2618, walk: 1.2, size: 0.93 },
  woman2: { kind: "youth", tint: 0xd96b7a, shirt: 0xd96b7a, pants: 0xdcd6cc, head: "long", hair: 0x1a1a1a, walk: 1.2, size: 0.92 },
  // 여자 (지금은 할머니 말고는 대사가 없음 — "형님" 대사는 남자만. 나중에 대사 없이 지나다니는 사람으로)
  // 카메오 래퍼: 실제 얼굴을 닮게 만들지 않는다 (CLAUDE.md). 말풍선 이름으로만
  rapper: { kind: "youth", shirt: 0x1a1a1a, pants: 0x222226, head: "cap", cap: 0x111111, walk: 1.15, size: 1.0 },
  rapper2: { kind: "youth", tint: 0x6a6f76, shirt: 0x5a5f66, pants: 0x1c1c1c, head: "short", hair: 0x101010, walk: 1.15, size: 1.0 },
  rapper3: { kind: "youth", tint: 0xe9e5db, shirt: 0xd8d2c4, pants: 0x2e3440, head: "cap", cap: 0x8a1c1c, walk: 1.15, size: 1.0 },
  rapper4: { kind: "youth", tint: 0x2c4a70, hs: 1.01, shirt: 0x2e4a3a, pants: 0x1d1d1d, head: "bald", walk: 1.1, size: 1.0 },
};

export const FAN_LINE = { id: 15, line: "상수형! L을 가져가 한번 춰주세요!", sound: null, fan: true };

// do: walk | sit(벤치 번호) | smoke,  zone: world.zones 이름,  x: 처음 자리
// "형님" 이라고 부르는 대사는 모두 남자 (모습 · 목소리 둘 다, 2026-11-24 사용자)
export const PEOPLE = [
  { id: 1, look: "grandpa", line: "상수야 반갑다!", sound: "line01_banmal", do: "sit", bench: 0 },
  { id: 2, look: "ajeossi", line: "마 비켜라!", sound: "line02_gapjagi", do: "walk", zone: "promenade", x: -30 },
  { id: 3, look: "ajeossi2", line: "마 내 니 팬이다 상수야!", sound: "line03_tto_banmal", do: "smoke", zone: "sidewalk", x: -4 },
  { id: 4, look: "grandma", line: "상수야 이마트 에브리데이 지나다니지 마라.", sound: "line04_emart", do: "sit", bench: 1 },
  { id: 5, look: "student", line: "상수 형님 영어강의 해주실수있어요?", sound: "line05_dont_worry", do: "walk", zone: "promenade", x: 12 },
  { id: 6, look: "man", line: "형님 한신포차에서 소주들고 도망가시는거 봤어요!", sound: "line06_hanshin", do: "smoke", zone: "alley", x: -20 },
  { id: 7, look: "student2", line: "형님 경복궁에서 기와 왜 훔치셨어요?", sound: "line07_giwa", do: "walk", zone: "sidewalk", x: -35 },   // 남학생
  { id: 8, look: "man3", line: "형님 츄파춥스 6개월 할부로 결제하시는거 봤어요!", sound: "line08_chupa", do: "walk", zone: "promenade", x: -50 },
  { id: 9, look: "man2", line: "형님 전에 게이클럽에서 뵀어요!", sound: "line09_club", do: "walk", zone: "alley", x: 5 },
  { id: 10, look: "man4", line: "형님 전에 동대문구 올리브영에서 뵀습니다!", sound: "line10_oliveyoung", do: "walk", zone: "sidewalk", x: 20 },
  { id: 11, look: "rapper", line: "안녕하세요 저 넉살(official)입니다!", sound: "line11_nucksal", do: "walk", zone: "promenade", x: 30 },
  { id: 12, look: "rapper2", line: "안녕하십니꺼 사이먼도미닉(official)입니다!", sound: "line12_dominic", do: "walk", zone: "alley", x: -45 },
  { id: 13, look: "rapper3", line: "반갑습니다 릴러말즈(official)입니다!", sound: "line13_leellamarz", do: "sit", bench: 2 },
  { id: 14, look: "rapper4", line: "어~상수야~더콰이엇이야~", sound: "line14_quiett", do: "walk", zone: "sidewalk", x: 45 },
];

const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

class NPC {
  constructor(def, world, octree, scene) {
    this.def = def;
    const L = def.lookObj || LOOK[def.look];
    this.L = L;
    this.rig = new Rig({ ...L, shadow: false });
    this.rig.obj.scale.setScalar(L.size);
    scene.add(this.rig.obj);
    this.scene = scene;
    this.attachBody();
    this.octree = octree;
    this.zone = makeZone(def.zoneSpec || (def.zone ? world.zones[def.zone] : world.zones.promenade), world.center);
    this.col = new Capsule(new THREE.Vector3(), new THREE.Vector3(), R);
    this.vel = new THREE.Vector3();
    this.onFloor = true;
    this.face = Math.random() * Math.PI * 2;
    this.hits = 0;
    this.radius = R;
    this.talkCool = 0;
    this.mode = def.do;          // walk | sit | smoke | flee | down | talk
    this.home = def.do;
    this.t = Math.random() * 10;
    if (def.do === "sit") {
      const [bx, bz, bf = 0] = world.benches[def.bench];
      this.place(bx + Math.sin(bf) * 0.02, 0.12, bz + Math.cos(bf) * 0.02);
      this.face = bf;              // 바다 쪽
    } else {
      const q = def.x != null ? this.zone.at(def.x) : this.zone.sample();
      this.place(q.x, this.zone.y, q.z);
    }
    this.pos = this.feet();
    this.pickTarget();
  }

  // Tripo 모델 끼우기 (모델을 다 받은 뒤에만 됨). 임시 인형은 숨겨 두고 손으로 짠 동작 계산에만 쓴다
  attachBody() {
    if (this.body || !this.L.kind) return;
    const b = makeBody(this.L.kind, { tint: this.L.tint, height: KINDS[this.L.kind].h * (this.L.hs || 1) });
    if (!b) return;
    this.body = b;
    // 화면 밖이면 안 그리기: 뼈 있는 모델은 처음 자리에서 한 번 잰 범위를 계속 써서 옮기면 사라졌다 →
    // 몸 크기만 한 범위를 직접 넣어 둔다 (모델 기준 좌표: 키 약 0.98, 앉거나 누워도 들어가게 넉넉히)
    b.model.traverse((o) => { if (o.isMesh) { o.frustumCulled = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0), 0.75); } });
    this.scene.add(b.obj);
    this.rig.obj.visible = false;
  }

  place(x, y, z) {
    this.col.start.set(x, y + R, z);
    this.col.end.set(x, y + HEIGHT - R, z);
    this.vel.set(0, 0, 0);
  }
  feet() { return new THREE.Vector3(this.col.start.x, this.col.start.y - R, this.col.start.z); }
  get alive() { return this.mode !== "down"; }
  get canTalk() { return !!this.def.line && this.talkCool <= 0 && (this.mode === "walk" || this.mode === "sit" || this.mode === "smoke" || this.mode === "stare"); }

  pickTarget() {
    // 지금 자리에서 구역을 따라 앞뒤로 8~25m 쯤 (구역 밖으로는 안 나감)
    this.target = this.zone.step(this.feet(), (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 17));
    this.wait = 0;
    this.stuckT = 0;
  }

  // 정상수에게 맞음
  onHit({ dir, power }) {
    if (!this.alive) return;
    this.hits++;
    this.vel.x += dir.x * (1.5 + power); this.vel.z += dir.z * (1.5 + power);
    if (this.hits >= KO_HITS) {
      this.mode = "down"; this.emote = { name: "down", t: 0 };
      if (this.onDown) this.onDown(this);   // 쓰러지면 골목에 새 사람 (makeNPCs)
      this.downFace = Math.atan2(dir.x, dir.z) - (this.body ? DOWN_HEAD : 0);   // 맞은 쪽(정상수 반대쪽)으로 머리가 가게 쓰러짐 (넘어지며 0.2초쯤에 걸쳐 돈다)
      return;
    }
    if (this.mode === "sit") { const p = this.feet(); this.place(p.x + Math.sin(this.face) * 0.6, 0.12, p.z + Math.cos(this.face) * 0.6); }   // 벤치에서 일어나 앞으로
    this.mode = "flee";
    this.fleeT = 0;
    this.flinchT = 0.28;
    this.emote = { name: "flinch", t: 0 };
    this.fleeDir = Math.atan2(dir.x, dir.z) + (Math.random() - 0.5) * 0.8;
  }

  // 밀쳐짐 (정상수 이모션 5): 뒤로 1m 쯤 밀리며 비틀 → 하던 일 그대로 (도망 · 수배 없음)
  onPushed(dir) {
    if (!this.alive || this.mode === "pushed") return;
    if (this.mode === "sit") { const p = this.feet(); this.place(p.x + Math.sin(this.face) * 0.6, 0.12, p.z + Math.cos(this.face) * 0.6); this.home = "sit"; }
    this.prevMode = this.mode === "talk" || this.mode === "stare" || this.mode === "cheer" ? this.home : this.mode;
    this.mode = "pushed"; this.pushT = 1.3; this.emote = { name: "shoved", t: 0 };
    this.vel.x += dir.x * 5.5; this.vel.z += dir.z * 5.5;   // 약 0.8m 밀림
    this.face = Math.atan2(-dir.x, -dir.z);   // 민 사람 쪽을 본 채로 뒤로
  }

  // 차에 치임 (vehicles.js). speed = 부딪힌 빠르기(m/s).
  // 뒤로 날아가(빠를수록 높고 멀리) 떨어지고, 1.3초 누워 있다가 일어나 도망 (Mixamo 날아감 · 일어남).
  // 세 번째로 치이면 그대로 쓰러짐 (CAR_KO, 2026-11-25 사용자)
  knock(dir, speed) {
    if (!this.alive) return;
    this.carHits = (this.carHits || 0) + 1;
    const ko = this.carHits >= CAR_KO;
    const up = Math.min(2.2 + speed * 0.28, 8), fwd = Math.min(speed * 0.65, 14);
    if (this.mode === "sit") { const p = this.feet(); this.place(p.x + Math.sin(this.face) * 0.6, 0.2, p.z + Math.cos(this.face) * 0.6); }
    this.vel.set(dir.x * fwd, up, dir.z * fwd);
    this.col.translate(new THREE.Vector3(0, 0.08, 0));
    this.onFloor = false;
    this.fly = true;
    this.mode = "down"; this.emote = { name: "carfly", t: 0 }; this.rising = false; this.flinchT = 0;
    this.downFace = Math.atan2(-dir.x, -dir.z);   // 차 쪽을 보고 뒤로 날아간다
    this.getUpT = ko ? 0 : 1.3;
    if (ko) { this.hits = KO_HITS; if (this.onDown) this.onDown(this); }
  }

  collide() {
    const r = this.octree.capsuleIntersect(this.col);
    this.onFloor = false;
    if (!r) return 0;
    this.onFloor = r.normal.y > 0.5;
    let wall = 0;
    if (!this.onFloor) { this.vel.addScaledVector(r.normal, -r.normal.dot(this.vel)); wall = 1; }
    else if (this.vel.y < 0) this.vel.y = 0;
    if (r.depth >= 1e-10) this.col.translate(r.normal.multiplyScalar(r.depth));
    return wall;
  }

  update(dt, player, vehicles) {
    this.t += dt;
    this.talkCool = Math.max(0, this.talkCool - dt);
    const p = this.feet();
    const pp = player.feet();
    let want = 0, dirA = this.face;

    // 'L을 가져가' 춰 달라던 학생(def.fan): 정상수가 8m 안에서 그 춤(이모션 6)을 추면 멈춰서 보며 환호, 춤이 끝나면 가던 길 (2026-11-27)
    if (this.def.fan) {
      const dancing = player.emote && player.emote.name === "ltakeit" && !player.vehicle && Math.hypot(pp.x - p.x, pp.z - p.z) < 8 && Math.abs(pp.y - p.y) < 2;
      if (dancing && (this.mode === "walk" || this.mode === "stare" || this.mode === "smoke")) { this.mode = "cheer"; this.emote = null; }
      else if (!dancing && this.mode === "cheer") { this.mode = this.home; if (this.mode === "walk") this.pickTarget(); }
    }

    if (this.mode === "walk") {
      const dx = this.target.x - p.x, dz = this.target.z - p.z;
      if (this.wait > 0) { this.wait -= dt; }
      else if (Math.hypot(dx, dz) < 0.6) { this.wait = 2 + Math.random() * 5; this.pickTarget(); this.wait = 2 + Math.random() * 5; }
      else { want = this.L.walk; dirA = Math.atan2(dx, dz); }
    } else if (this.mode === "flee") {
      this.fleeT += dt;
      if (this.flinchT > 0) { this.flinchT -= dt; }
      else {
        this.emote = null;
        // 정상수 반대쪽으로. 막히면 옆으로 틀기
        const away = Math.atan2(p.x - pp.x, p.z - pp.z);
        this.fleeDir += angDiff(away, this.fleeDir) * (1 - Math.exp(-2 * dt));
        want = FLEE; dirA = this.fleeDir;
      }
      const far = Math.hypot(p.x - pp.x, p.z - pp.z);
      if (this.fleeT > 5 && far > 14) { this.mode = "walk"; this.home = "walk"; this.pickTarget(); }
    } else if (this.mode === "pushed") {
      dirA = Math.atan2(pp.x - p.x, pp.z - p.z);
      if ((this.pushT -= dt) <= 0) {
        // 비틀거림이 끝나면 정상수를 보고 선다 (2026-11-26 사용자: 돌아서 가 버리지 말고). 대화(talk.js)가 이어지고, 끝나면 가던 길
        this.emote = null;
        this.home = this.prevMode === "sit" ? "walk" : this.prevMode || "walk";   // 앉아 있던 사람은 일어난 김에 걷기
        this.mode = "stare"; this.stareT = 0;
      }
    } else if (this.mode === "stare") {
      // 대사가 없거나 방금 대화한 사람이면 3초 쳐다보다가, 정상수가 6m 넘게 멀어지면 바로 가던 길로
      dirA = Math.atan2(pp.x - p.x, pp.z - p.z);
      this.stareT += dt;
      const far = Math.hypot(pp.x - p.x, pp.z - p.z) > 6;
      if (far || (this.stareT > 3 && !this.canTalk) || this.stareT > 8) { this.mode = this.home; if (this.mode === "walk" && !this.target) this.pickTarget(); }
    } else if (this.mode === "talk" || this.mode === "cheer") {
      dirA = Math.atan2(pp.x - p.x, pp.z - p.z);   // 정상수를 본다
    }

    // 차에 치여 누운 사람: 잠깐 누워 있다가 일어나는 동작 → 다 일어나면 도망 (세 번째로 치였으면 그대로)
    if (this.mode === "down" && this.getUpT > 0 && !this.fly && !this.rising && (this.getUpT -= dt) <= 0) {
      this.rising = true; this.riseT = GETUP_S; this.emote = { name: "getup", t: 0 };
    }
    if (this.rising && (this.riseT -= dt) <= 0) {
      this.rising = false; this.mode = "flee"; this.emote = null; this.fleeT = 0; this.flinchT = 0;
      this.fleeDir = Math.atan2(p.x - pp.x, p.z - pp.z);
    }
    // 앞을 차가 막으면 차 모서리 쪽으로 돌아감 (2026-11-27 사용자: 행인이 차에 막혀 못 지나감). 한번 고른 쪽은 1초 유지 (왔다 갔다 안 하게)
    if (want > 0 && vehicles && !this.fly) {
      const av = vehicles.avoidDir(p, dirA, want > 3 ? 3.5 : 2.2, R, this.avoidSide);
      if (av) { dirA = av.ang; this.avoidSide = av.side; this.avoidT = 1; }
      else if ((this.avoidT = (this.avoidT || 0) - dt) <= 0) this.avoidSide = 0;
    }
    if ((this.mode === "sit" || (this.mode === "talk" && this.home === "sit") || this.mode === "down") && !this.fly) {
      // 앉아 있거나 쓰러진 사람은 움직이지 않는다 (몸 높이만 땅에)
    } else {
      const sdt = dt / STEPS;
      const wx = Math.sin(dirA) * want, wz = Math.cos(dirA) * want;
      const before = this.feet();
      for (let i = 0; i < STEPS; i++) {
        const k = 1 - Math.exp(-(this.onFloor ? 10 : 2) * sdt);
        this.vel.x += (wx - this.vel.x) * k;
        this.vel.z += (wz - this.vel.z) * k;
        if (!this.onFloor) this.vel.y -= G * sdt;
        this.col.translate(this.vel.clone().multiplyScalar(sdt));
        this.collide();
        if (!this.onFloor && (!this.fly || this.vel.y <= 0)) {   // 인도 턱을 내려갈 때 바닥에 붙이기 (차에 치여 날아 오르는 동안만 안 함 — 내려올 땐 붙여야 땅에 닿은 걸 안다)
          this.col.translate(new THREE.Vector3(0, -0.2, 0));
          const r = this.octree.capsuleIntersect(this.col);
          if (r && r.normal.y > 0.5) { this.col.translate(new THREE.Vector3(0, Math.min(0.2, r.depth / r.normal.y), 0)); this.onFloor = true; this.vel.y = 0; }
          else this.col.translate(new THREE.Vector3(0, 0.2, 0));
        }
      }
      // 막혔는지: 가고 싶은데 거의 못 움직이면 방향을 바꾼다
      const moved = this.feet().distanceTo(before) / Math.max(dt, 1e-4);
      if (want > 0 && moved < want * 0.35) this.stuckT += dt; else this.stuckT = 0;
      if (this.stuckT > 0.5) {
        this.stuckT = 0;
        if (this.mode === "flee") this.fleeDir += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
        else this.pickTarget();
      }
      if (this.col.start.y < -5) this.place(p.x, 0.5, p.z);
      if (this.fly && this.onFloor && Math.hypot(this.vel.x, this.vel.z) < 0.4) this.fly = false;   // 떨어져서 미끄러지다 멈춤
    }
    if (this.mode === "down" && this.downFace != null) this.face += angDiff(this.downFace, this.face) * (1 - Math.exp(-14 * dt));
    else if (want > 0.1 || (this.mode === "talk" && this.home !== "sit") || this.mode === "stare" || this.mode === "cheer" || (this.mode === "pushed" && this.pushT < 0.9)) this.face += angDiff(dirA, this.face) * (1 - Math.exp(-(this.mode === "flee" ? 12 : 6) * dt));

    // 자세
    const v = Math.hypot(this.vel.x, this.vel.z);
    let emote = this.emote;
    if (!emote) {
      if (this.mode === "sit" || (this.mode === "talk" && this.home === "sit")) emote = { name: "sit", t: this.t };
      else if (this.mode === "smoke" || (this.mode === "talk" && this.home === "smoke" && v < 0.3)) emote = { name: "smoke", t: this.t };
      else if (this.mode === "cheer") emote = { name: "cheer", t: this.t };
    }
    if (this.emote) this.emote.t += dt;
    const mv = v < 0.25 ? "idle" : v > 3 ? "run" : "walk";
    this.rig.update(dt, { mv, v: v / this.L.size, emote });
    this.rig.obj.position.copy(this.feet());
    this.rig.obj.rotation.y = this.face;
    this.pos = this.rig.obj.position;
    if (this.body) {
      this.body.obj.position.copy(this.rig.obj.position);
      this.body.obj.rotation.y = this.face;
      // 60m 넘게 먼 사람은 동작 계산을 0.2초에 한 번만 (사람이 많아도 느려지지 않게)
      this.animAcc = (this.animAcc || 0) + dt;
      const far = Math.hypot(p.x - pp.x, p.z - pp.z) > 60;
      if (!far || this.animAcc > 0.2) { this.body.drive(this.animAcc, { mv, v, emote }, this.rig); this.animAcc = 0; }
    }
  }
}

// 대사 없이 지나다니는 사람 (2026-11-26 사용자: 골목 사이사이에 사람이 너무 없다).
// 같은 6종류 모델을 옷 색만 바꿔 복사해 쓰므로 사람을 늘려도 받는 파일 크기는 그대로 — 대신 매 프레임 계산이 늘어서 먼 사람은 동작을 드문드문 계산
// (2026-11-26 사용자: 골목 끝으로 갈수록 사람이 없음) 구역마다 정한 수만큼 끝에서 끝까지 고르게 나눠 세움
// (2026-11-26 사용자: 같은 대사를 하는 사람 수를 대사마다 똑같이) 14가지 대사마다 행인 3명씩 = 42명 → 원래 사람까지 대사마다 4명.
// 모습은 그 대사 사람과 같게 (대사 · 목소리도 같음). 구역별로 섞어서: 뒷골목 16 · 뒷길 10 · 인도 8 · 산책로 8
const AMBIENT_LOOKS = PEOPLE.map((p) => p.look);
const AMBIENT_ZONES = (() => {
  const pool = [];
  for (let k = 0; k < 3; k++) for (let i = 0; i < AMBIENT_LOOKS.length; i++) pool.push(AMBIENT_LOOKS[(i * 5 + k * 3) % AMBIENT_LOOKS.length]);   // 같은 모습이 몰리지 않게 섞음
  const smokers = new Set(["ajeossi", "ajeossi2", "man", "man2"]);
  const sizes = [["alley", 16], ["backlane", 10], ["sidewalk", 8], ["promenade", 8]];
  let at = 0;
  return sizes.map(([zone, n]) => {
    const looks = pool.slice(at, at + n); at += n;
    return [zone, looks, looks.map((l, k) => (smokers.has(l) && k % 3 === 1 && zone !== "promenade" ? "smoke" : "walk"))];
  });
})();
function ambientZone(world, name) {
  const Z = world.zones;
  if (!Z || Array.isArray(Z.alley)) return null;   // 예전 직선 맵은 그대로
  const wide = { a0: -1.18, a1: 0.75 };   // 골목 끝(A_WEST −1.22 ~ A_END 0.78)까지
  if (name === "backlane") return { r0: 384, r1: 390, y: 0, ...wide };
  if (name === "promenade" || name === "sidewalk") return { ...Z[name], a0: -0.74, a1: 0.74 };
  return { ...Z[name], ...wide };
}

export function makeNPCs(scene, world, octree) {
  const list = PEOPLE.map((d) => new NPC(d, world, octree, scene));
  let ai = 0;
  for (const [zone, looks, acts] of AMBIENT_ZONES) {
    const zoneSpec = ambientZone(world, zone);
    if (!zoneSpec) continue;
    const rm = (zoneSpec.r0 + zoneSpec.r1) / 2, n = looks.length;
    looks.forEach((look, k) => {
      const a = zoneSpec.a0 + (zoneSpec.a1 - zoneSpec.a0) * (k + 0.3 + Math.random() * 0.4) / n;   // 끝에서 끝까지 고르게
      // (2026-11-26 사용자) 대사 있는 사람과 생김새가 같으면 그 사람 대사 · 목소리를 똑같이 (여자 행인은 같은 모습이 없어서 말 없음)
      const same = PEOPLE.find((q) => q.look === look);
      const talk = same ? { id: same.id, line: same.line, sound: same.sound } : { id: 200 + ai };
      ai++;
      list.push(new NPC({ ...talk, look, do: acts[k], zone, zoneSpec, x: a * rm }, world, octree, scene));
    });
  }
  // (2026-11-27 사용자) 다른 색 교복 남학생 4명: "상수형! L을 가져가 한번 춰주세요!" (목소리 npc15, 정상수 대답 소리는 없음 — 대신 그 춤을 추면 환호)
  const FANS = [["student3", "promenade", 7], ["student4", "sidewalk", -15], ["student5", "alley", 25], ["student6", "promenade", -38]];
  for (const [look, zone, x] of FANS) list.push(new NPC({ ...FAN_LINE, look, do: "walk", zone, x }, world, octree, scene));
  // 차를 뺏기면 운전자가 문 옆에 나와서 도망간다 (대사 없는 사람)
  let driverN = 0;
  const DRIVER_LOOKS = ["ajeossi", "man", "man2", "man3", "man4", "ajeossi2"];
  // 6대 맞고 쓰러진 사람은 그대로 두고, 몇 초 뒤 뒷골목에 '다른 사람'이 같은 대사를 이어받아 나온다
  // (2026-11-25 사용자: 다 쓰러뜨리면 남은 NPC 가 없어서). 생김새는 같은 나이대 다른 옷으로
  const SAME_AGE = [["grandpa"], ["grandma"], ["ajeossi", "ajeossi2"], ["student", "student2"], ["student3", "student4", "student5", "student6"], ["man", "man2", "man3", "man4"], ["rapper", "rapper2", "rapper3", "rapper4"]];
  const RESPAWN_S = 4;
  const pending = [];
  function onDown(n) {
    if (!n.def.line) return;   // 끌려 나온 운전자처럼 대사 없는 사람은 다시 안 나옴
    pending.push({ t: RESPAWN_S, def: n.def, look: n.def.look });
  }
  function respawn(p, player) {
    const group = SAME_AGE.find((g) => g.includes(p.look)) || [p.look];
    const look = group.length > 1 ? group[(group.indexOf(p.look) + 1) % group.length] : p.look;
    // 뒷골목 아무 곳 (정상수 12m 안에서는 갑자기 나타나지 않게)
    const alley = makeZone(world.zones.alley, world.center), pf = player.feet();
    let q = alley.sample();
    for (let k = 0; k < 20 && q.distanceTo(pf) < 12; k++) q = alley.sample();
    const n = new NPC({ ...p.def, look, do: "walk", zone: "alley" }, world, octree, scene);
    n.place(q.x, alley.y, q.z); n.pickTarget();
    n.onDown = onDown;
    list.push(n);
  }
  for (const n of list) n.onDown = onDown;

  // seat = 차에 앉아 있던 사람 { kind, tint } (있으면 같은 모습으로), thrown = 끌려 나와 내팽개쳐짐 (넘어졌다 일어나 도망)
  function spawnDriver(at, carH, seat, thrown) {
    const look = DRIVER_LOOKS[driverN++ % DRIVER_LOOKS.length];
    const lookObj = seat ? { ...LOOK[look], kind: seat.kind, tint: seat.tint, hs: 1, size: 1 } : null;
    const n = new NPC({ id: 100 + driverN, look, lookObj, do: "walk", zone: "sidewalk", x: at.x }, world, octree, scene);
    n.place(at.x, (at.y || 0) + 0.05, at.z);
    if (thrown) { n.home = "walk"; n.knock(thrown, 2.4); list.push(n); return n; }
    n.mode = "flee"; n.home = "walk"; n.fleeT = 0; n.flinchT = 0.35;
    n.emote = { name: "flinch", t: 0 };
    n.fleeDir = carH + Math.PI / 2 + (Math.random() - 0.5) * 0.6;   // 차 옆으로 뛰쳐나감
    list.push(n);
    return n;
  }
  return {
    list,
    spawnDriver,
    attachBodies() { for (const n of list) n.attachBody(); },
    targets: () => list.filter((n) => n.alive),
    update(dt, player, vehicles) {
      for (let i = pending.length - 1; i >= 0; i--) {
        if ((pending[i].t -= dt) <= 0) { respawn(pending[i], player); pending.splice(i, 1); }
      }
      for (const n of list) n.update(dt, player, vehicles);
      // 사람끼리 · 정상수와 몸이 겹치지 않게 밀어낸다 (쓰러진 사람은 그냥 둔다)
      const f = player.feet();
      for (const n of list) {
        if (!n.alive || n.mode === "sit") continue;
        const p = n.feet();
        const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz), min = R + 0.35;
        if (d < min && d > 1e-4 && Math.abs(f.y - p.y) < 1.2) {
          const push = (min - d) / 2;
          player.push((dx / d) * push, (dz / d) * push);
          n.col.translate(new THREE.Vector3((-dx / d) * push, 0, (-dz / d) * push));
        }
      }
    },
  };
}
