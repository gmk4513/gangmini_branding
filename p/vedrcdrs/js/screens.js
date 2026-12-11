// 경기장 뒤 전광판 두 개 (2026-12-10 사용자: NO Featuring 이 화면 구석에 잠깐 작게 떠서 포인트가 안 됨 → 맵에 전광판을 세워 거기에 두둥)
// 왼쪽 = 사람 팀(side 0), 오른쪽 = 컴퓨터 팀(side 1) — 싸움 시작 때 캐릭터가 서는 쪽.
// 평소: 그 팀 이름 · 지금 싸우는 캐릭터 · 흐르는 글자. 김하온 팀 교대: 회색 판 + 빨간 'NO / Featuring' 이 두 번 쾅쾅 (레퍼런스 No_featuring_레퍼런스.jpg)
import * as THREE from "three";
import { CHARS, TEAMS } from "./config.js?v=20261211142933";

const CW = 640, CH = 360;           // 그림 크기 (16:9)
const SW = 3.9, SH = 2.2;           // 전광판 크기 (m)
const RAD = 8.5, ANG = 42 * Math.PI / 180, Y = 1.0;   // 가운데에서 거리 · 뒤쪽에서 옆으로 돈 각도 · 아래 끝 높이
// 철창(반지름 9.5) 안쪽 뒤 양옆에 땅에 세움 (철창 밖에 두면 창살에 가리고, 높이 두면 위 체력바에 가려서. 제이민 · 스피커와 안 겹치게)
// 가운데를 똑바로 보게 세워서 양 끝(약 8.7m) · 뒤 버팀대(약 9.1m)까지 철창 안 (2026-12-10 사용자: 바깥 끝이 철창 밖으로 나가 창살에 가렸음)
const NF_TIME = 3.0;                 // NO Featuring 보이는 시간 (초)

export class LedScreens {
  constructor(parent) {
    this.list = [-1, 1].map((sx) => this.build(parent, sx));
    this.grid = makeGrid();
  }

  build(parent, sx) {
    const g = new THREE.Group();
    g.position.set(sx * RAD * Math.sin(ANG), 0, -RAD * Math.cos(ANG));
    g.rotation.y = Math.atan2(-g.position.x, -g.position.z);     // 가운데를 봄
    const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }));
    panel.position.set(0, Y + SH / 2, 0.06);
    g.add(panel);
    const metal = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.55, metalness: 0.6 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.3, SH + 0.3, 0.18), metal);
    frame.position.set(0, Y + SH / 2, -0.04);
    g.add(frame);
    for (const lx of [-SW * 0.32, SW * 0.32]) {           // 다리 (철골)
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, Y + 0.1, 0.16), metal);
      leg.position.set(lx, (Y + 0.1) / 2, -0.12);
      g.add(leg);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.6, 0.06), metal);
      brace.position.set(lx, 0.8, -0.55); brace.rotation.x = 0.55;
      g.add(brace);
    }
    // 화면 빛이 둘레를 살짝 물들임
    const glow = new THREE.PointLight(0xff5040, 0, 9, 1.6);
    glow.position.set(0, Y + SH / 2, 1.2);
    g.add(glow);
    parent.add(g);
    return { g, cv, ctx: cv.getContext("2d"), tex, glow, team: null, name: "", nf: -1, t: Math.random() * 10, acc: 1 };
  }

  // 경기 시작 · 교대 때
  setTeams(teams) {
    for (const t of teams) {
      const s = this.list[t.side];
      s.team = t.id; s.name = CHARS[t.active.id]?.name ?? ""; s.nf = -1; s.acc = 1;
    }
  }
  setActive(side, id) { const s = this.list[side]; s.name = CHARS[id]?.name ?? s.name; s.acc = 1; }
  noFeaturing(side) { const s = this.list[side]; s.nf = 0; s.acc = 1; }
  clear() { for (const s of this.list) { s.team = null; s.nf = -1; s.acc = 1; } }

  update(dt) {
    for (const s of this.list) {
      s.t += dt;
      if (s.nf >= 0) { s.nf += dt; if (s.nf > NF_TIME) s.nf = -1; }
      // 평소에는 초당 15장, NO Featuring 동안은 매 화면
      s.acc += dt;
      if (s.nf < 0 && s.acc < 1 / 15) continue;
      s.acc = 0;
      if (s.nf >= 0) this.drawNF(s); else this.drawIdle(s);
      s.ctx.drawImage(this.grid, 0, 0);
      s.tex.needsUpdate = true;
    }
  }

  drawIdle(s) {
    const c = s.ctx, t = s.t;
    s.glow.intensity = 0;
    const g = c.createLinearGradient(0, 0, 0, CH);
    g.addColorStop(0, "#14080a"); g.addColorStop(1, "#060304");
    c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    c.textAlign = "center"; c.textBaseline = "middle";
    if (!s.team) {                                         // 경기 전: KC대전
      c.font = "150px 'Black Han Sans'";
      c.fillStyle = `hsl(${(t * 40) % 360},90%,60%)`;
      c.fillText("KC대전", CW / 2, CH / 2);
      return;
    }
    const haon = s.team === "haon";
    c.font = "44px 'Black Han Sans'";
    c.fillStyle = "#ffd84a";
    c.fillText(TEAMS[s.team].name, CW / 2, 62);
    // 지금 싸우는 캐릭터 이름 (숨 쉬듯 밝아졌다 어두워짐)
    c.font = "104px 'Black Han Sans'";
    c.fillStyle = haon ? "#ff4a4a" : "#3ae07a";
    c.globalAlpha = 0.8 + Math.sin(t * 3) * 0.2;
    c.fillText(s.name, CW / 2, 172);
    c.globalAlpha = 1;
    // 흐르는 글자
    c.font = "34px 'Russo One', 'Black Han Sans'";
    c.fillStyle = "#ffffff";
    const msg = haon ? "  ★ 힙합은 멋? 아니 실력이야  ★ KC 김하온 · 꿀벌 김하온  " : "  ★ 힙합은 멋이야  ★ 나우아임영 · 식케이  ";
    const w = c.measureText(msg).width;
    const x = CW - ((t * 120) % (w + CW));
    c.textAlign = "left";
    c.fillText(msg, x, 300); c.fillText(msg, x + w, 300);
  }

  drawNF(s) {
    const c = s.ctx, t = s.nf;
    const fade = Math.min(1, (NF_TIME - t) / 0.3);
    c.fillStyle = "#3b4046"; c.fillRect(0, 0, CW, CH);
    // 첫 '둥' 에 NO, 둘째 '둥'(0.42초) 에 Featuring — 쾅 찍히듯 크게 → 제자리
    const pop = (t0) => { const k = Math.min(1, Math.max(0, (t - t0) / 0.12)); return { a: k > 0 ? 1 : 0, s: 1 + (1 - k) * 0.9 }; };
    const red = "#e8343c";
    c.textAlign = "center"; c.textBaseline = "middle";
    c.globalAlpha = fade;
    const n = pop(0), f = pop(0.42);
    const blink = t > 0.9 && Math.floor(t * 5) % 2 ? 0.8 : 1;
    c.save(); c.translate(CW / 2, 140); c.scale(n.s, n.s);
    c.globalAlpha = n.a * fade * blink; c.fillStyle = red; c.font = "210px 'Black Han Sans'"; c.fillText("NO", 0, 0);
    c.restore();
    c.save(); c.translate(CW / 2, 292); c.scale(f.s, f.s);
    c.globalAlpha = f.a * fade * blink; c.fillStyle = red; c.font = "84px 'Black Han Sans'"; c.fillText("Featuring", 0, 0);
    c.restore();
    c.globalAlpha = 1;
    // 찍히는 순간 하얗게 번쩍
    for (const t0 of [0, 0.42]) {
      const k = 1 - (t - t0) / 0.12;
      if (k > 0 && k <= 1) { c.fillStyle = `rgba(255,255,255,${k * 0.6})`; c.fillRect(0, 0, CW, CH); }
    }
    s.glow.intensity = 6 * fade * (t < 0.6 ? 1.4 : 1);
  }
}

// LED 알갱이 무늬 (칸 사이 어두운 줄)
function makeGrid() {
  const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH;
  const c = cv.getContext("2d");
  c.fillStyle = "rgba(0,0,0,0.38)";
  for (let x = 0; x < CW; x += 4) c.fillRect(x, 0, 1, CH);
  for (let y = 0; y < CH; y += 4) c.fillRect(0, y, CW, 1);
  return cv;
}
