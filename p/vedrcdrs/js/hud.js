// 화면 위 글자 · 막대 (체력 · 시간 · 라운드 구슬 · 필살기 게이지 · 연타 수 · 진행 멘트)
import { CFG } from "./config.js?v=20261211142234";

const $ = (s, r = document) => r.querySelector(s);

export class HUD {
  constructor() {
    this.el = $("#hud");
    this.side = [0, 1].map((i) => {
      const r = $(`#p${i + 1}`);
      return {
        fill: $(".fill", r), trail: $(".trail", r), name: $(".name", r), wins: [...r.querySelectorAll(".wins i")],
        mname: $(".mname", r), mfill: $(".mfill", r), mate: $(".mate", r),
        gauge: $(`#g${i + 1}`), gfill: $(`#g${i + 1} .gfill`),
        combo: $(`#c${i + 1}`), comboT: 0, comboN: 0,
        trailHp: CFG.MAX_HP, lastHp: CFG.MAX_HP, hold: 0, lastId: null,
      };
    });
    this.timer = $("#timer");
    this.ann = $("#announce");
  }
  show(v) { this.el.classList.toggle("hidden", !v); }

  roundStart(match) {
    match.teams.forEach((t, i) => {
      const s = this.side[i];
      s.trailHp = CFG.MAX_HP; s.lastId = null;
      s.wins.forEach((w, k) => w.classList.toggle("on", k < t.wins));
    });
  }

  announce(text, cls = "") {
    const a = this.ann;
    if (!text) { a.className = "out"; return; }
    a.textContent = text;
    a.className = "";
    void a.offsetWidth;          // 애니메이션 다시 시작
    a.className = "show " + cls;
  }

  update(match, dt) {
    match.teams.forEach((t, i) => {
      const s = this.side[i];
      const f = t.active, b = t.bench;
      if (s.lastId !== f.id) { s.lastId = f.id; s.name.textContent = f.def.name; s.mname.textContent = b.def.name; s.trailHp = f.hp; }
      const hp = f.hp / CFG.MAX_HP;
      s.fill.style.width = (hp * 100).toFixed(2) + "%";
      // 깎인 만큼 잠깐 빨갛게 남았다가 따라 줄어듦
      if (f.hp < s.lastHp) s.hold = 0.45;
      s.lastHp = f.hp;
      if (s.hold > 0) s.hold -= dt;
      else s.trailHp = Math.max(f.hp, s.trailHp - CFG.MAX_HP * 0.9 * dt);
      if (s.trailHp < f.hp) s.trailHp = f.hp;
      s.trail.style.width = ((s.trailHp / CFG.MAX_HP) * 100).toFixed(2) + "%";
      s.fill.classList.toggle("low", hp < 0.25);
      s.wins.forEach((w, k) => w.classList.toggle("on", k < t.wins));
      // 쉬는 캐릭터
      s.mfill.style.width = ((b.hp / CFG.MAX_HP) * 100).toFixed(1) + "%";
      s.mate.classList.toggle("cool", t.tagCd > 0);
      // 필살기 게이지
      s.gfill.style.width = (t.gauge * 100).toFixed(1) + "%";
      s.gauge.classList.toggle("full", t.gauge >= 1);
      // 연타 수
      if (t.comboShow >= 2) { s.comboN = t.comboShow; s.comboT = 1.2; t.comboShow = 0; s.combo.innerHTML = `<b>${s.comboN}</b> HITS`; s.combo.className = "combo show"; }
      if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) s.combo.className = "combo"; }
    });
    const sec = Math.ceil(match.timer);
    if (this.timer.textContent !== String(sec)) this.timer.textContent = sec;
    this.timer.classList.toggle("hurry", sec <= 10 && match.phase === "fight");
  }
}
