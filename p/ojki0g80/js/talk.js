// 말풍선 + NPC 목소리 + 정상수 대답 소리.
// 정상수가 NPC 에 아주 가까이(TALK_R) 가면 그 NPC 머리 위에 말풍선이 뜨면서 NPC 목소리(Typecast, npc01~14)가 나오고,
// NPC 목소리가 끝나고 0.3초 뒤(아무리 빨라도 말풍선 뜨고 SOUND_DELAY 초 뒤) 정상수 대답 소리가 나온다.
// (처음 메모는 '말풍선 1초 뒤 정상수 소리' — 2026-11-24 NPC 목소리를 넣으면서 NPC 말이 끝난 뒤로 바꿈)
// 한 번에 한 명만. 같은 사람은 COOL 초 동안 다시 말을 걸지 않는다.
// 2026-11-24 사용자: 대화 소리는 때리거나 움직여도 끊지 말고 끝까지 → 한번 시작한 대화는 NPC 목소리 · 정상수 대답까지
// 끝까지 간다 (NPC 가 맞아서 도망가도, 정상수가 멀어져도). 말풍선은 NPC 를 따라다니고, 끝나기 전엔 다른 사람과 대화하지 않는다
import * as THREE from "three";
import * as sfx from "./sound.js?v=20261130132820";

export const TALK_R = 1.7, SOUND_DELAY = 1.0, COOL = 25;

export class Talk {
  constructor(npcs, player, camera) {
    this.npcs = npcs; this.player = player; this.camera = camera;
    this.box = document.getElementById("bubbles");
    this.el = document.createElement("div");
    this.el.className = "bubble";
    this.el.hidden = true;
    this.box.appendChild(this.el);
    this.active = null;
  }

  update(dt) {
    const pf = this.player.feet();
    if (!this.active) {
      if (this.player.act || this.player.vehicle) return;
      if (this.player.emote && this.player.emote.name === "ltakeit") return;   // 'L을 가져가' 추는 동안은 말 안 걸림 (2026-11-27 사용자: 노래와 NPC 소리가 겹침)
      let best = null, bd = 1e9;
      for (const n of this.npcs.list) {
        if (!n.canTalk) continue;
        const p = n.feet(), d = Math.hypot(p.x - pf.x, p.z - pf.z);
        const r = n.mode === "stare" ? 4 : TALK_R;   // 밀쳐진 뒤 정상수를 쳐다보는 사람은 4m 안이면 말을 건다 (2026-11-26)
        if (d < r && d < bd && Math.abs(p.y - pf.y) < 1.2) { bd = d; best = n; }
      }
      if (best) this.start(best);
      return;
    }
    const a = this.active, n = a.npc;
    // 시간은 소리 시계로 (2026-11-27 사용자: 릴러말즈 대사 뒤 정상수 대답이 안 나옴 — 게임 시간은 한 프레임 최대 0.05초라
    // 화면이 느려지면 실제보다 늦게 흘러서 대답이 한참 뒤에 나왔다). 소리 장치가 안 돌 때(자동 시험)만 게임 시간
    const c = sfx.clock();
    a.t += c != null && a.c != null ? Math.max(0, c - a.c) : dt;
    a.c = c;
    if (!a.played && a.t >= Math.max(SOUND_DELAY, a.npcDur + 0.3)) {
      a.played = true;
      a.end = a.t + (n.def.sound ? Math.max(1.2, sfx.playLine(n.def.sound)) : 0) + 0.8;   // 정상수 대답 소리가 없는 대사('L을 가져가' 학생)는 바로 끝
    }
    if (a.played && a.t > a.end) return this.stop();
    this.place(n);
  }

  start(n) {
    // NPC 목소리 먼저 (파일 이름 npc01 ~ npc14 = PEOPLE 의 id)
    const npcDur = sfx.playLine("npc" + String(n.def.id).padStart(2, "0"));
    this.active = { npc: n, t: 0, played: false, end: 0, npcDur };
    n.mode = "talk";
    this.el.textContent = n.def.line;
    this.el.hidden = false;
    this.el.classList.remove("on"); void this.el.offsetWidth; this.el.classList.add("on");
    this.place(n);
  }

  stop() {
    const n = this.active.npc;
    if (n.mode === "talk") n.mode = n.home;
    n.talkCool = COOL;
    this.active = null;
    this.el.hidden = true;
  }

  // 머리 위 (키 × 1.12) 를 화면 좌표로
  place(n) {
    const p = n.feet();
    const h = (n.mode === "talk" && n.home === "sit" ? 1.45 : 2.05) * n.L.size;
    const v = new THREE.Vector3(p.x, p.y + h, p.z).project(this.camera);
    if (v.z > 1) { this.el.style.visibility = "hidden"; return; }
    this.el.style.visibility = "visible";
    this.el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + "px";
    this.el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + "px";
  }
}
