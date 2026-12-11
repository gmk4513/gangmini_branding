// 팀 고르기 화면 (2026-12-09 사용자: 글자 카드 대신 실제 캐릭터로 — 나우아임영 · 식케이 vs 김하온 두 명)
// 경기장 가운데에 네 명을 세우고 카메라를 앞에 고정. 고른 팀은 한 걸음 앞으로 나와 싸움 자세(주먹), 안 고른 팀은 뒤에서 천천히
// 팀 상자 · 이름 글자는 HTML 이고, 매 순간 캐릭터 위치를 화면에 비춰 그 둘레에 맞춤
import * as THREE from "three";
import { Rig } from "./rig.js?v=20261211142552";
import { CHARS, TEAMS } from "./config.js?v=20261211142552";
import { STAND, IDLE_CLIP } from "./moves.js?v=20261211142552";

const SLOT = { now: [-2.55, -1.25], haon: [1.25, 2.55] };   // x (왼쪽 팀 · 오른쪽 팀)
const TURN = { now: 0.3, haon: -0.3 };                        // 가운데 쪽으로 살짝 틂
const v = new THREE.Vector3();

export class SelectStage {
  constructor(scene, camera) {
    this.cam = camera;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.chars = [];
    this.team = "now";
    this.ui = document.getElementById("select");
  }

  build() {
    for (const [team, T] of Object.entries(TEAMS)) {
      T.members.forEach((id, i) => {
        const rig = new Rig({ ...CHARS[id], id });   // id 가 있어야 GLB 모델을 씀
        rig.root.position.set(SLOT[team][i], 0, 0);
        rig.root.rotation.y = TURN[team];
        this.group.add(rig.root);
        const el = this.ui.querySelector(`.cname[data-id="${id}"]`);
        this.chars.push({ id, team, rig, el, z: 0, on: null });
      });
    }
  }

  show(on) {
    this.group.visible = on;
    if (on) this.pick(this.team, true);
  }

  pick(team, force = false) {
    this.team = team;
    for (const c of this.chars) {
      const on = c.team === team;
      if (c.on === on && !force) continue;
      c.on = on;
      const ic = IDLE_CLIP[CHARS[c.id].style] ?? IDLE_CLIP.tall;
      c.rig.setClip(ic.c, { hipXZ: 0, fist: true, speed: (ic.speed ?? 1) * (on ? 1 : 0.55), fade: 0.25 });
    }
  }

  // 넓은 화면(16:9 넘게)에서 맞춘 거리 5.5m · 렌즈 38°. 좁은 화면(릴스 녹화 창 등)이면 양옆 팀이 다 들어오게
  //   먼저 뒤로 물러나고(철창 반지름 9.5 안쪽 8.6m 까지), 그래도 모자라면 렌즈를 넓힘 (this.fov → main.js 가 카메라에)
  //   (2026-12-10 사용자: 거의 정사각형 창에서 팀 고르기만 양옆이 잘림 — 다른 화면은 괜찮음)
  camera(pos, look) {
    const BASE = 38, W = 3.9;                       // 화면 반폭에 들어와야 할 너비(m)
    const t = Math.tan(THREE.MathUtils.degToRad(BASE / 2)) * this.cam.aspect;
    const d = THREE.MathUtils.clamp(W / t, 5.5, 8.6);
    this.fov = Math.max(BASE, THREE.MathUtils.radToDeg(2 * Math.atan(W / (d * this.cam.aspect))));
    pos.set(0, 1.3 + (d - 5.5) * 0.06, d);
    look.set(0, 1.0, 0);
  }

  update(dt) {
    if (!this.group.visible || !this.chars.length) return;
    const k = 1 - Math.exp(-dt * 7);
    for (const c of this.chars) {
      c.z += ((c.on ? 0.45 : -0.35) - c.z) * k;   // 고른 팀은 앞으로
      c.rig.root.position.z = c.z;
      c.rig.update(dt, STAND);
    }
    this.layout();
  }

  // 화면 좌표: 발 · 머리 위를 비춰 팀 상자와 이름 위치를 맞춤
  layout() {
    const w = innerWidth, h = innerHeight;
    const scr = (p) => { v.copy(p).project(this.cam); return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h]; };
    for (const team of Object.keys(TEAMS)) {
      const box = this.ui.querySelector(`.team[data-team="${team}"]`);
      const cs = this.chars.filter((c) => c.team === team);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      const xs = [];
      for (const c of cs) {
        c.rig.root.updateMatrixWorld(true);
        const [hx, hy] = scr(c.rig.headTop(new THREE.Vector3()));
        const [fx, fy] = scr(c.rig.root.getWorldPosition(new THREE.Vector3()));
        xs.push(fx);
        x0 = Math.min(x0, fx); x1 = Math.max(x1, fx); y0 = Math.min(y0, hy); y1 = Math.max(y1, fy);
      }
      const L = x0 - w * 0.085, R = x1 + w * 0.085, T = y0 - h * 0.1, B = y1 + h * 0.13;
      Object.assign(box.style, { left: L + "px", top: T + "px", width: R - L + "px", height: B - T + "px" });
      cs.forEach((c, i) => { if (c.el) c.el.style.left = xs[i] - L + "px"; });
      const sw = box.querySelector(".swap");
      if (sw) sw.style.left = (xs[0] + xs[1]) / 2 - L + "px";
    }
  }
}
