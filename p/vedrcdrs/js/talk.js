// 머리 위 글자 (말풍선 대신 — 맵을 가리지 않게 글자만, CLAUDE.md). NO Featuring 은 전광판으로 옮김 (js/screens.js, 2026-12-10)
import * as THREE from "three";

const v = new THREE.Vector3();

export class Talk {
  constructor(camera) {
    this.cam = camera;
    this.root = document.getElementById("heads");
    this.items = [];
  }

  // side: 0 = 사람(노랑), 1 = 컴퓨터(흰색)
  // keep: 있으면 이 조건이 false 가 되는 순간 사라짐 (예: 도발이 끝나거나 맞으면)
  say(f, text, dur = 2.0, kind = "", keep = null) {
    if (!text) return;
    this.items = this.items.filter((it) => { if (it.f === f) { it.el.remove(); return false; } return true; });
    const el = document.createElement("div");
    el.className = `head side${f.team.side} ${kind}`;
    el.textContent = text;
    this.root.appendChild(el);
    this.items.push({ f, el, t: dur, dur, x: 0, y: 0, keep });
  }
  sayLine(f) {
    const L = f.def.lines;
    if (L && L.length) this.say(f, L[(Math.random() * L.length) | 0], 2.4);
  }

  clear() {
    for (const it of this.items) it.el.remove();
    this.items = [];
  }

  update(dt, hidden) {
    const w = innerWidth, h = innerHeight;
    this.items = this.items.filter((it) => {
      it.t -= dt;
      if (it.keep && !it.keep() && it.dur - it.t > 0.1) it.t = Math.min(it.t, 0.3);   // 조건이 끝나면 0.3초 동안 흐려지며 사라짐
      if (it.t <= 0) { it.el.remove(); return false; }
      if (it.f.obj.visible) {
        it.f.rig.headTop(v).project(this.cam);
        it.x = (v.x * 0.5 + 0.5) * w;
        it.y = (-v.y * 0.5 + 0.5) * h;
        // 화면 위쪽 체력바와 겹치지 않게
        it.y = Math.max(it.y, h * 0.17);
        it.x = Math.min(Math.max(it.x, w * 0.12), w * 0.88);
      }
      const a = Math.min(1, (it.dur - it.t) / 0.12, it.t / 0.3);
      it.el.style.opacity = hidden ? 0 : a;
      it.el.style.transform = `translate(${it.x}px, ${it.y}px) translate(-50%, -100%)`;
      return true;
    });
  }
}
