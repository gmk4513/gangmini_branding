// 4단계: 수배 별 · 경찰 · 테이저건 (경찰은 지금 임시 인형 — 3면도가 오면 Tripo 모델로)
//
// 수배 별 0~5 (화면 오른쪽 위). 한 일에 따라 '적어도 이만큼':
//   사람 때림 · 차 뺏음 1 / 사람 쓰러뜨림 · 차로 침 2 / 경찰 때림 3 / 경찰 쓰러뜨림 4. 별이 있는데 또 하면 조금씩 올라간다
// 별 수만큼(최대 MAX_CARS) 경찰차가 사이렌을 켜고 맵 끝에서 달려와 정상수 근처에 서면 경찰 2명이 내려서
// 정상수보다 느리게(COP_RUN) 뛰어 쫓아오고, TASER_R 안이면 겨눴다가 쏜다.
// 테이저건에 맞으면 '끄아아아악' + STUN_S 초 못 움직임. 체포는 없음 (2026-11-25 사용자). 일어난 뒤 IMMUNE_S 초는 안 맞음 (계속 맞아 못 일어나는 것 막기)
// 경찰이 LOSE_R 밖에 있는 채로 LOSE_S 초 지나면 별이 하나씩 준다. 별이 0 이 되면 경찰은 떠난다(멀리 가면 사라짐).
import * as THREE from "three";
import { Capsule } from "three/addons/math/Capsule.js";
import { Rig } from "./rig.js?v=20261130131609";
import { makeBody, DOWN_HEAD, CAR_KO, GETUP_S } from "./people.js?v=20261130131609";
import * as sfx from "./sound.js?v=20261130131609";

// (2026-11-25 사용자: 별이 한번 뜨면 경찰이 계속 와서 NPC 랑 대화할 틈이 없다) → 경찰 두 팀(CLEAR_KO = 4명) 쓰러뜨리면 별 해제,
// 따돌리는 시간 12 → 8초. 다시 누군가 때리기 전까지 경찰은 안 온다
// STUN_S: 테이저건에 맞아 경련 → 쓰러짐 → 일어나는 동작 길이 (avatar.js STUN_TOTAL)
export const COP_RUN = 4.6, TASER_R = 9, STUN_S = 4.5, IMMUNE_S = 2.5, MAX_CARS = 3, LOSE_R = 35, LOSE_S = 8, CLEAR_KO = 4;
const AIM_S = 0.6, COOLDOWN = [2.2, 3.0], R = 0.32, HEIGHT = 1.78, G = 20;
const COP_LOOK = { shirt: 0xc9e23a, pants: 0x1c2433, head: "cap", cap: 0x1b2436, shoe: 0x111111, skin: 0xd5a682 };   // 형광 조끼 · 남색 바지 · 모자
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

class Cop {
  constructor(scene, octree, at, h) {
    this.rig = new Rig({ ...COP_LOOK, shadow: false });
    // 오른손에 노란 테이저건
    const taser = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.16), new THREE.MeshStandardMaterial({ color: 0xf2c612, roughness: 0.5 }));
    taser.position.set(0, -0.3, 0.06);
    this.rig.j.elR.add(taser);
    this.taser = taser;
    scene.add(this.rig.obj);
    // Tripo 경찰 모델 (받았으면). 테이저건은 모델 오른손에 옮겨 단다
    this.body = makeBody("police");
    if (this.body) {
      this.body.model.traverse((o) => { if (o.isMesh) { o.frustumCulled = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0), 0.75); } });
      scene.add(this.body.obj);
      this.rig.obj.visible = false;
      const hand = this.body.B.RightHand;
      if (hand) {
        this.body.model.updateMatrixWorld(true);
        const ws = hand.getWorldScale(new THREE.Vector3()).x * this.body.obj.scale.x;
        taser.position.set(0, 0.06 / ws, 0.04 / ws);
        taser.scale.setScalar(1 / ws);
        hand.add(taser);
      }
    }
    this.octree = octree;
    this.col = new Capsule(new THREE.Vector3(at.x, at.y + R, at.z), new THREE.Vector3(at.x, at.y + HEIGHT - R, at.z), R);
    this.vel = new THREE.Vector3();
    this.onFloor = true;
    this.face = h; this.hits = 0; this.radius = R; this.isCop = true;
    this.mode = "chase";        // chase | aim | down | leave
    this.aimT = 0; this.cool = 1 + Math.random();
    this.emote = null; this.t = 0;
    this.pos = this.feet();
  }
  feet() { return new THREE.Vector3(this.col.start.x, this.col.start.y - R, this.col.start.z); }
  get alive() { return this.mode !== "down"; }
  hand() { return this.taser.getWorldPosition(new THREE.Vector3()); }
  onHit({ dir, power }) {
    if (!this.alive) return;
    this.hits++;
    this.vel.x += dir.x * (1.5 + power); this.vel.z += dir.z * (1.5 + power);
    if (this.hits >= 6) { this.mode = "down"; this.emote = { name: "down", t: 0 }; this.flinchT = 0; this.getUpT = 0; this.downFace = Math.atan2(dir.x, dir.z) - (this.body ? DOWN_HEAD : 0); return; }   // 맞은 쪽으로 머리가 가게
    this.emote = { name: "flinch", t: 0 }; this.flinchT = 0.3;
    this.mode = "chase";
  }
  // 밀쳐짐: 비틀거리며 뒤로 밀렸다가 다시 쫓아옴
  onPushed(dir) {
    if (!this.alive) return;
    this.vel.x += dir.x * 5.5; this.vel.z += dir.z * 5.5;   // 약 0.8m 밀림
    this.emote = { name: "shoved", t: 0 }; this.flinchT = 1.0; this.mode = "chase";
  }
  // 차에 치임 (npcs.js 와 같은 규칙: 날아갔다 일어남, 세 번째면 그대로 쓰러짐)
  knock(dir, speed) {
    if (!this.alive) return;
    this.carHits = (this.carHits || 0) + 1;
    const ko = this.carHits >= CAR_KO;
    const up = Math.min(2.2 + speed * 0.28, 8), fwd = Math.min(speed * 0.65, 14);
    this.vel.set(dir.x * fwd, up, dir.z * fwd);
    this.col.translate(new THREE.Vector3(0, 0.08, 0));
    this.onFloor = false; this.fly = true;
    this.mode = "down"; this.emote = { name: "carfly", t: 0 }; this.flinchT = 0; this.rising = false;
    this.downFace = Math.atan2(-dir.x, -dir.z);
    this.getUpT = ko ? 0 : 1.3;
    if (ko) this.hits = 6;
  }
  move(dt, wx, wz) {
    const k = 1 - Math.exp(-(this.onFloor ? 10 : 2) * dt);
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;
    if (!this.onFloor) this.vel.y -= G * dt;
    this.col.translate(this.vel.clone().multiplyScalar(dt));
    const r = this.octree.capsuleIntersect(this.col);
    this.onFloor = false;
    if (r) {
      this.onFloor = r.normal.y > 0.5;
      if (!this.onFloor) this.vel.addScaledVector(r.normal, -r.normal.dot(this.vel)); else if (this.vel.y < 0) this.vel.y = 0;
      this.col.translate(r.normal.multiplyScalar(r.depth));
    }
    if (!this.onFloor && (!this.fly || this.vel.y <= 0)) {   // 인도 턱 내려갈 때 바닥에 붙이기 (차에 치여 날아 오르는 동안만 안 함 — 내려올 땐 붙여야 땅에 닿은 걸 안다)
      this.col.translate(new THREE.Vector3(0, -0.2, 0));
      const q = this.octree.capsuleIntersect(this.col);
      if (q && q.normal.y > 0.5) { this.col.translate(new THREE.Vector3(0, Math.min(0.2, q.depth / q.normal.y), 0)); this.onFloor = true; this.vel.y = 0; }
      else this.col.translate(new THREE.Vector3(0, 0.2, 0));
    }
  }
}

// 시작 화면: 정상수 옆에서 테이저건을 겨눴다가 쏘는 경찰 한 명 (2026-11-30 사용자: 정상수 혼자 쓰러지는 것처럼 보였다)
// 길 위 경찰 목록에는 안 넣는 보여주기 전용 (움직임 · 충돌 · AI 없음). 소리도 안 냄 (시작 화면에선 소리 장치가 아직 안 켜짐)
export function makeTitleCop(scene) {
  const c = new Cop(scene, null, new THREE.Vector3(), 0);
  if (!c.body) { scene.remove(c.rig.obj); return null; }
  const lines = [];
  return {
    place(at, face) {
      c.col.start.set(at.x, at.y + R, at.z); c.col.end.set(at.x, at.y + HEIGHT - R, at.z);
      c.face = face;
    },
    // at = 겨누기 시작부터 지난 초 (null 이면 팔 내림). AIM_S 에서 쏨
    aim(at) { c.emote = at == null ? null : { name: "aim", t: at, at }; },
    shoot(to) {
      const from = c.hand();
      for (const off of [-0.05, 0.05]) {
        const pts = [];
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, q = from.clone().lerp(to, t);
          q.x += (Math.random() - 0.5) * 0.08 * Math.sin(Math.PI * t); q.y += off + (Math.random() - 0.5) * 0.08 * Math.sin(Math.PI * t);
          pts.push(q);
        }
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 1 }));
        scene.add(line);
        lines.push({ obj: line, t: 1.1 });   // 시작 화면은 줄이 조금 더 오래 보이게
      }
    },
    update(dt) {
      const at = c.feet();
      c.rig.update(dt, { mv: "idle", v: 0, emote: c.emote });
      c.rig.obj.position.copy(at); c.rig.obj.rotation.y = c.face;
      c.body.obj.position.copy(at); c.body.obj.rotation.y = c.face;
      c.body.drive(dt, { mv: "idle", v: 0, emote: c.emote }, c.rig);
      for (let i = lines.length - 1; i >= 0; i--) {
        const L = lines[i];
        L.t -= dt; L.obj.material.opacity = Math.max(0, Math.min(1, L.t / 0.4));
        if (L.t <= 0) { scene.remove(L.obj); L.obj.geometry.dispose(); L.obj.material.dispose(); lines.splice(i, 1); }
      }
    },
    remove() {
      scene.remove(c.body.obj); scene.remove(c.rig.obj);
      for (const L of lines) scene.remove(L.obj);
      lines.length = 0;
    },
  };
}
export const TITLE_AIM_S = AIM_S;

export function makePolice(scene, octree, vehicles, player, world, ui) {
  // 길 찾기 (2026-11-25): 정상수와 경찰 사이를 건물이 막으면 가장 가까운 시내 골목으로 돌아간다.
  // 맵이 바다 가운데 C 를 중심으로 한 동심원 띠(도로 · 인도 · 뒷골목 …)라서 '같은 반지름으로 골목까지 → 골목 따라 → 정상수' 면 된다
  const NAV = world && world.center && world.streets ? { c: world.center, streets: world.streets } : null;
  const polar = (p) => ({ r: Math.hypot(p.x - NAV.c[0], p.z - NAV.c[1]), a: Math.atan2(p.x - NAV.c[0], -(p.z - NAV.c[1])) });
  const fromPolar = (r, a) => new THREE.Vector3(NAV.c[0] + r * Math.sin(a), 0, NAV.c[1] - r * Math.cos(a));
  const _los = new THREE.Ray();
  function blocked(from, to) {
    const a = from.clone().setY(from.y + 1.0), b = to.clone().setY(to.y + 1.0), dir = b.clone().sub(a), len = dir.length();
    if (len < 0.5) return false;
    _los.set(a, dir.normalize());
    const hit = octree.rayIntersect(_los);
    return !!hit && hit.distance < len - 0.3;
  }
  // 경찰 c 가 지금 향해 갈 곳 (막혔으면 골목을 거쳐서)
  function navTarget(c, pf) {
    const p = c.feet();
    if (!NAV || !blocked(p, pf)) return pf;
    const A = polar(p), B = polar(pf);
    let best = null, bc = 1e9;
    for (const s of NAV.streets) { const cost = Math.abs(A.a - s) * A.r + Math.abs(B.a - s) * B.r + Math.abs(A.r - B.r); if (cost < bc) { bc = cost; best = s; } }
    if (Math.abs(A.a - best) * A.r > 1.5) return fromPolar(A.r, A.a + Math.sign(best - A.a) * Math.min(Math.abs(best - A.a), 8 / A.r));   // 같은 반지름으로 골목 쪽으로
    if (Math.abs(A.r - B.r) > 1.5) return fromPolar(A.r + Math.sign(B.r - A.r) * Math.min(Math.abs(B.r - A.r), 8), best);                   // 골목을 따라
    return pf;
  }
  const cops = [], cars = [];
  let stars = 0, heat = 0, loseT = 0, spawnT = 0, flashT = 0, immune = 0, copsDown = 0;
  const fx = [];   // 테이저건 줄 (잠깐 보였다 사라짐)

  function setStars(n, why) {
    n = Math.max(0, Math.min(5, n));
    if (n !== stars) { ui.stars(n, n > stars); if (n > stars && why) ui.toast(why); }
    stars = n;
    loseT = 0;
    if (stars === 0) {   // 아직 달려오던 경찰차는 차선을 따라 떠난다 (멀어지면 없어짐)
      for (const v of cars) if (!v.gone && v.driver === "police") {
        const road = vehicles.road, L = road.toLocal(v.pos.x, v.pos.z, v.pos.y);
        const dir = Math.cos(v.h - road.heading(L.s)) >= 0 ? 1 : -1;   // 지금 보는 쪽으로 길 따라
        v.driver = "npc"; v.ai = { d: dir * road.drive, dir, cruise: 12 };
      }
    }
  }
  // 한 일 → 별
  function crime(kind) {
    const MIN = { hit: 1, carjack: 1, ko: 2, runover: 2, hitCop: 3, koCop: 4 };
    const min = MIN[kind] || 1;
    heat += kind === "hit" ? 0.25 : 0.6;
    let n = Math.max(stars, min);
    if (stars >= min && heat >= 1) { n = stars + 1; heat = 0; }   // 별이 있는데 계속하면 하나씩 오른다
    setStars(n);
  }

  // 경찰차: 정상수에게서 70~90m 떨어진 도로 끝쪽에서 나온다
  function spawnCar() {
    // 정상수에게서 길을 따라 70~90m 떨어진 곳에서, 정상수 쪽으로 가는 차선에 나온다 (길 끝 넘으면 반대쪽)
    const road = vehicles.road, p = player.feet(), sp = road.toLocal(p.x, p.z, p.y).s;
    let side = Math.random() < 0.5 ? -1 : 1;
    if (sp + side * 80 > road.sMax || sp + side * 80 < road.sMin) side = -side;
    const s = Math.max(road.sMin, Math.min(road.sMax, sp + side * (70 + Math.random() * 20)));
    const dir = -side, q = road.toWorld(s, dir * road.drive);
    const v = vehicles.addPolice(q.x, q.z, road.heading(s) + (dir < 0 ? Math.PI : 0));
    v.pos.y = q.y;
    v.copsOut = false; v.blink = 0;
    cars.push(v);
  }

  function dropCops(v) {
    v.copsOut = true;
    v.driver = null;   // 비워 둔 경찰차는 뺏어 탈 수 있다
    for (const side of [1, -1]) {
      const at = v.door(side);
      at.y = v.pos.y + 0.05;
      const cop = new Cop(scene, octree, at, v.h + side * Math.PI / 2);
      cop.slot = Math.random() * Math.PI * 2;   // 정상수 둘레 어느 쪽으로 갈지 (경찰끼리 다르게)
      for (const o of cops) if (o.alive && Math.abs(Math.atan2(Math.sin(o.slot - cop.slot), Math.cos(o.slot - cop.slot))) < 1) cop.slot = o.slot + 2.1;
      cops.push(cop);
    }
  }

  // 경찰 손 → 정상수 가슴 사이에 벽 · 건물이 없는지 (2026-11-25 사용자: 벽 뒤에 있는데 맞았다)
  const _ray = new THREE.Ray();
  function clearShot(c, to) {
    const from = c.feet().add(new THREE.Vector3(0, 1.4, 0));
    const pf = player.feet(), tgt = to || new THREE.Vector3(pf.x, pf.y + 1.1, pf.z);
    const dir = tgt.clone().sub(from), len = dir.length();
    if (len < 0.5) return true;
    _ray.set(from, dir.normalize());
    const hit = octree.rayIntersect(_ray);
    if (hit && hit.distance < len - 0.3) return false;
    // 차 몸도 막음 (2026-11-27 사용자: 차를 관통해서 맞음). 경찰이 서 있는 바로 옆 자기 경찰차 문에 걸리지 않게 끝을 조금 줄임
    const a = from.clone().addScaledVector(_ray.direction, 0.35), b = tgt.clone().addScaledVector(_ray.direction, -0.3);
    return !vehicles.segBlocked(a, b);
  }
  function taserShot(c) {
    const pf = player.feet(), d = c.feet().distanceTo(pf);
    const sp = Math.hypot(player.vel.x, player.vel.z);
    const chance = Math.max(0.15, (sp > 4 ? 0.5 : sp > 1 ? 0.7 : 0.85) * (1 - d / (TASER_R * 1.6)));
    const hit = !player.vehicle && !player.stunned && immune <= 0 && clearShot(c) && Math.random() < chance;
    const from = c.hand();
    const to = hit ? new THREE.Vector3(pf.x, pf.y + 1.1, pf.z) : new THREE.Vector3(pf.x + (Math.random() - 0.5) * 2.5, pf.y + 0.4, pf.z + (Math.random() - 0.5) * 2.5);
    // 줄 두 가닥 (전선처럼 지그재그)
    for (const off of [-0.05, 0.05]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, q = from.clone().lerp(to, t);
        q.x += (Math.random() - 0.5) * 0.08 * Math.sin(Math.PI * t); q.y += off + (Math.random() - 0.5) * 0.08 * Math.sin(Math.PI * t);
        pts.push(q);
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 1 }));
      scene.add(line);
      fx.push({ obj: line, t: 0.35 });
    }
    sfx.taserZap();
    if (hit) {
      player.stun(STUN_S);
      sfx.playFx("sfx_taser", 1);   // "끄아아아악"
      flashT = 0.25;
      immune = STUN_S + IMMUNE_S;
    }
  }


  return {
    get stars() { return stars; },
    crime,
    targets: () => cops.filter((c) => c.alive),
    update(dt) {
      const pf = player.feet();
      if (immune > 0) immune -= dt;
      // 경찰 두 팀(4명) 쓰러뜨리면 별 해제
      for (const c of cops) if (c.mode === "down" && !c.counted && !c.rising && c.getUpT <= 0) { c.counted = true; copsDown++; }
      if (stars > 0 && copsDown >= CLEAR_KO) { setStars(0); copsDown = 0; ui.toast("경찰을 물리쳤다 — 수배 풀림"); }
      if (stars === 0) copsDown = 0;
      // 별 수만큼 경찰차 (출동 간격 4초)
      spawnT -= dt;
      // 출동 중인 몫 = 오고 있는 경찰차 + 내려서 쫓는 경찰 2명당 하나 (세워 두고 빈 경찰차는 안 셈)
      const active = cars.filter((v) => !v.gone && !v.copsOut).length + Math.ceil(cops.filter((c) => c.alive && c.mode !== "leave").length / 2);
      if (stars > 0 && active < Math.min(stars, MAX_CARS) && spawnT <= 0) { spawnCar(); spawnT = 4; }

      // 경찰차: 사이렌 · 경광등, 도착하면 경찰이 내린다. 별이 0 이면 떠나서 멀어지면 사라진다
      let sirenVol = 0;
      for (const v of cars) {
        if (v.gone) continue;
        v.blink += dt;
        const on = Math.floor(v.blink * 6) % 2 === 0;
        const L = v.obj.userData.lights;
        L[0].visible = on; L[1].visible = !on;
        const d = v.pos.distanceTo(pf);
        if (!v.copsOut) {
          if (stars === 0) { v.stopR = -1; }
          else if (v.arrived || (d < 18 && Math.abs(v.v) < 0.8 && !player.vehicle)) dropCops(v);   // arrived = 정상수 근처이거나 길에서 가장 가까운 곳
          sirenVol = Math.max(sirenVol, Math.max(0, 1 - d / 90));
        }
        if (stars === 0 && d > 110 && v.driver !== "player") { vehicles.remove(v); v.gone = true; }
      }
      sfx.siren(sirenVol);

      // 경찰관
      let seen = false;
      for (const c of cops) {
        c.t += dt;
        const p = c.feet();
        const dx = pf.x - p.x, dz = pf.z - p.z, d = Math.hypot(dx, dz);
        let wx = 0, wz = 0, faceTo = c.face;
        if (c.mode === "down") {   // 쓰러짐 (차에 치였으면 날아가다 떨어짐, 덜 세게 치였으면 일어남)
          if (c.getUpT > 0 && !c.fly && !c.rising && (c.getUpT -= dt) <= 0) { c.rising = true; c.riseT = GETUP_S; c.emote = { name: "getup", t: 0 }; }
          if (c.rising && (c.riseT -= dt) <= 0) { c.rising = false; c.mode = "chase"; c.emote = null; }
        }
        else if (c.flinchT > 0) { c.flinchT -= dt; if (c.flinchT <= 0) c.emote = null; }
        else if (c.mode === "leave" || stars === 0) {
          c.mode = "leave";
          const away = Math.atan2(-dx, -dz); faceTo = away;
          wx = Math.sin(away) * 2.5; wz = Math.cos(away) * 2.5;
          c.emote = null;
        } else if (c.mode === "aim" && ui.holdFire && ui.holdFire()) {
          c.mode = "chase"; c.emote = null; c.cool = 0.8;   // 정상수가 NPC 와 대화 중이면 겨누던 걸 내림
        } else if (c.mode === "aim") {
          faceTo = Math.atan2(dx, dz);
          c.aimAt = (c.mode === "aim" && c.emote && c.emote.name === "aim") ? c.aimAt + dt : 0;
          c.emote = { name: "aim", t: c.t, at: c.aimAt };
          c.aimT -= dt;
          if (c.aimT <= 0) { taserShot(c); c.mode = "chase"; c.cool = COOLDOWN[0] + Math.random() * (COOLDOWN[1] - COOLDOWN[0]); c.emote = null; }
        } else {   // chase
          c.cool -= dt;
          faceTo = Math.atan2(dx, dz);
          if (d < TASER_R && c.cool <= 0 && !player.vehicle && !(ui.holdFire && ui.holdFire()) && clearShot(c)) { c.mode = "aim"; c.aimT = AIM_S; }
          else if (d > 2.2) { wx = (dx / d) * COP_RUN; wz = (dz / d) * COP_RUN; }
        }
        if (c.mode !== "down") c.face += angDiff(faceTo, c.face) * (1 - Math.exp(-10 * dt));
        else if (c.downFace != null) c.face += angDiff(c.downFace, c.face) * (1 - Math.exp(-14 * dt));
        // 여럿이 몰려와도 한 자리에 겹치지 않게: 각자 정상수 둘레의 다른 자리(slot)로 가고, 서로 밀어낸다
        // 막혔으면 골목으로 돌아서 (0.25초마다 다시 계산)
        if (c.mode === "chase" && d > 2.2) {
          c.navT = (c.navT || 0) - dt;
          if (c.navT <= 0) { c.navT = 0.25; c.nav = navTarget(c, pf); }
          if (c.nav && c.nav !== pf && c.nav.distanceTo(pf) > 0.5) {
            const nx = c.nav.x - p.x, nz = c.nav.z - p.z, nd = Math.hypot(nx, nz) || 1;
            wx = (nx / nd) * COP_RUN; wz = (nz / nd) * COP_RUN; faceTo = Math.atan2(nx, nz);
          }
        }
        if (c.mode === "chase" && d > 2.2 && d < 5 && !(c.nav && c.nav.distanceTo(pf) > 0.5)) {   // 가까이 와서만 둘레 자리로 (멀리서 반대편 자리로 가며 돌아서 보이지 않게)
          const sx = pf.x + Math.sin(c.slot) * 2.0 - p.x, sz = pf.z + Math.cos(c.slot) * 2.0 - p.z, sd = Math.hypot(sx, sz);
          if (sd > 0.4) { wx = (sx / sd) * COP_RUN; wz = (sz / sd) * COP_RUN; } else { wx = 0; wz = 0; }
        }
        if (c.mode !== "down" || c.fly) c.move(dt, c.mode === "down" ? 0 : wx, c.mode === "down" ? 0 : wz);
        if (c.fly && c.onFloor && Math.hypot(c.vel.x, c.vel.z) < 0.4) c.fly = false;
        // 쫓는 중인 경찰이 80m 안에 있으면 아직 안 따돌림 (골목으로 돌아오느라 35m 밖이면 별이 줄어 경찰이 갑자기 돌아서 떠났다 — 2026-11-25 사용자)
        if (c.alive && c.mode !== "leave" && d < (c.mode === "chase" || c.mode === "aim" ? 80 : LOSE_R)) seen = true;
        if (c.emote) c.emote.t += dt;
        const v = Math.hypot(c.vel.x, c.vel.z);
        c.rig.update(dt, { mv: v < 0.25 ? "idle" : v > 3 ? "run" : "walk", v, emote: c.emote });
        c.rig.obj.position.copy(c.feet());
        c.rig.obj.rotation.y = c.face;
        if (c.body) {
          c.body.obj.position.copy(c.rig.obj.position);
          c.body.obj.rotation.y = c.face;
          c.body.drive(dt, { mv: v < 0.25 ? "idle" : v > 3 ? "run" : "walk", v, emote: c.emote }, c.rig);
        }
        c.pos = c.rig.obj.position;
        // 정상수와 몸이 겹치지 않게
        if (c.alive && d < R + 0.35 && d > 1e-4 && !player.vehicle) player.push((dx / d) * (R + 0.35 - d), (dz / d) * (R + 0.35 - d));
      }
      for (let i = 0; i < cops.length; i++) for (let j = i + 1; j < cops.length; j++) {
        const A = cops[i], B = cops[j];
        if (!A.alive || !B.alive) continue;
        const a = A.feet(), b = B.feet(), dx = b.x - a.x, dz = b.z - a.z, dd = Math.hypot(dx, dz), min = 0.75;
        if (dd < min) {
          const nx = dd > 1e-4 ? dx / dd : Math.random() - 0.5, nz = dd > 1e-4 ? dz / dd : Math.random() - 0.5, push = (min - dd) / 2;
          A.col.translate(new THREE.Vector3(-nx * push, 0, -nz * push));
          B.col.translate(new THREE.Vector3(nx * push, 0, nz * push));
        }
      }
      // 떠난 경찰은 멀리 가면 없앤다
      for (let i = cops.length - 1; i >= 0; i--) {
        const c = cops[i];
        if (c.mode === "leave" && c.feet().distanceTo(pf) > 60) { scene.remove(c.rig.obj); if (c.body) scene.remove(c.body.obj); cops.splice(i, 1); }
      }
      // 따돌리기: 경찰이 가까이 없으면 LOSE_S 초마다 별 하나씩
      if (stars > 0) {
        const carNear = cars.some((v) => !v.gone && !v.copsOut && v.pos.distanceTo(pf) < LOSE_R * 1.4);
        if (seen || carNear) loseT = 0;
        else if ((loseT += dt) >= LOSE_S) { setStars(stars - 1); if (stars === 0) ui.toast("경찰을 따돌렸다"); }
      }

      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]; f.t -= dt; f.obj.material.opacity = Math.max(0, f.t / 0.35);
        if (f.t <= 0) { scene.remove(f.obj); f.obj.geometry.dispose(); fx.splice(i, 1); }
      }
      if (flashT > 0) flashT -= dt;
      ui.flash(Math.max(0, flashT / 0.25));
    },
  };
}
