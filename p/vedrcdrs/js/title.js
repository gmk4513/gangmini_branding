// 시작 화면 (2026-12-10 사용자: 오락실 격투 게임 타이틀 느낌으로 — 레퍼런스는 느낌만, 그림 · 로고는 우리 것)
// 뒤: 붉은 폭발 + 거친 얼룩 (캔버스로 그림) · 가운데: 나우아임영 vs KC 김하온 (게임 모델로 찍은 그림) + 파란 번개
// 노란 글자 줄: 받는 동안 'LOADING 불러오는 중 37%', 다 받으면 'PRESS ENTER 시작하기'
const TAU = Math.PI * 2;
// ?og = 링크 미리보기 그림 찍기용 (2026-12-11): 1200x630 창에서 시작 화면을 찍는다 — 조작법 · 음악 버튼 · 크레딧은 숨기고
//   노란 줄은 한 줄 소개로, 번개는 안 침 (tools/make_og.py 가 크롬 헤드리스로 찍음)
const OG = /[?&]og(&|=|$)/.test(location.search);
if (OG) {
  document.body.classList.add("og");
  const p = document.getElementById("titleLoad");
  p.innerHTML = "태그 교대 3D 대전 격투 <span>· PC 게임</span>";
}

export class TitleScreen {
  constructor() {
    this.el = document.getElementById("title");
    this.bg = document.getElementById("titleBg");
    this.fx = document.getElementById("titleBolt");
    this.press = document.getElementById("titleLoad");
    this.on = true; this.t = 0; this.bolts = []; this.nextBolt = 0.6; this.flash = 0;
    // 폭발 가시 (한 번 정해 두고 천천히 돌림)
    const rnd = mulberry(7);
    this.spikes = Array.from({ length: 70 }, () => ({ a: rnd() * TAU, w: 0.02 + rnd() * 0.07, l: 0.35 + rnd() * 0.65, s: 0.6 + rnd() * 0.8 }));
    this.grunge = null;
    addEventListener("resize", () => this.resize());
    this.resize();
    let last = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (this.on) this.draw(dt);
    };
    requestAnimationFrame(loop);
  }

  show(on) { this.on = on; }
  progress(text) { if (OG) return; this.press.textContent = text; this.press.classList.remove("ready"); }
  ready() { if (OG) return; this.press.innerHTML = "PRESS ENTER <span>시작하기</span>"; this.press.classList.add("ready"); }

  resize() {
    const dpr = Math.min(devicePixelRatio, 1.5);
    for (const c of [this.bg, this.fx]) { c.width = innerWidth * dpr; c.height = innerHeight * dpr; }
    this.grunge = makeGrunge(this.bg.width, this.bg.height);
  }

  draw(dt) {
    this.t += dt;
    const c = this.bg.getContext("2d"), W = this.bg.width, H = this.bg.height, t = this.t;
    const cx = W * 0.5, cy = H * 0.36, R = Math.hypot(W, H) * 0.62;
    c.globalCompositeOperation = "source-over";
    c.fillStyle = "#1b0d07"; c.fillRect(0, 0, W, H);
    // 넓은 붉은 빛
    let g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.9);
    g.addColorStop(0, "#ffd9a0"); g.addColorStop(0.12, "#ff8a3a"); g.addColorStop(0.35, "#d8261a"); g.addColorStop(0.7, "#5a0c06"); g.addColorStop(1, "rgba(30,8,4,0)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 폭발 가시
    const pulse = 1 + Math.sin(t * 2.1) * 0.025 + this.flash * 0.05;
    c.globalCompositeOperation = "lighter";
    for (const s of this.spikes) {
      const a = s.a + t * 0.02 * s.s, L = R * s.l * pulse;
      const g2 = c.createLinearGradient(cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L);
      g2.addColorStop(0, "rgba(255,200,120,0.55)"); g2.addColorStop(0.35, "rgba(240,60,30,0.32)"); g2.addColorStop(1, "rgba(120,0,0,0)");
      c.fillStyle = g2;
      c.beginPath(); c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(a - s.w) * L * 0.55, cy + Math.sin(a - s.w) * L * 0.55);
      c.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L);
      c.lineTo(cx + Math.cos(a + s.w) * L * 0.55, cy + Math.sin(a + s.w) * L * 0.55);
      c.closePath(); c.fill();
    }
    c.globalCompositeOperation = "source-over";
    // 거친 얼룩 · 붓자국 · 어두운 가장자리
    c.drawImage(this.grunge, 0, 0);
    // 번개 칠 때 번쩍
    if (this.flash > 0) {
      c.fillStyle = `rgba(160,190,255,${this.flash * 0.18})`; c.fillRect(0, 0, W, H);
      this.flash = Math.max(0, this.flash - dt * 4);
    }
    this.drawBolts(dt);
  }

  // 파란 번개: 캐릭터 그림 위를 가끔 가로지름
  drawBolts(dt) {
    const c = this.fx.getContext("2d"), W = this.fx.width, H = this.fx.height;
    c.clearRect(0, 0, W, H);
    this.nextBolt -= dt;
    if (this.nextBolt <= 0 && !OG) {
      this.nextBolt = 0.9 + Math.random() * 1.8;
      const n = 1 + (Math.random() < 0.4);
      for (let i = 0; i < n; i++) {
        const x0 = W * (0.3 + Math.random() * 0.4), y0 = H * (0.02 + Math.random() * 0.1);
        const x1 = x0 + W * (Math.random() - 0.5) * 0.35, y1 = H * (0.45 + Math.random() * 0.15);
        this.bolts.push({ pts: bolt(x0, y0, x1, y1, H * 0.06, 7), life: 0.32, max: 0.32 });
      }
      this.flash = 1;
    }
    c.lineCap = "round"; c.lineJoin = "round";
    this.bolts = this.bolts.filter((b) => {
      b.life -= dt;
      if (b.life <= 0) return false;
      const a = (b.life / b.max) * (Math.random() < 0.25 ? 0.45 : 1);
      for (const [w, col, blur] of [[H * 0.012, `rgba(70,110,255,${0.55 * a})`, H * 0.03], [H * 0.004, `rgba(220,235,255,${a})`, H * 0.01]]) {
        c.strokeStyle = col; c.lineWidth = w; c.shadowColor = "#4a7dff"; c.shadowBlur = blur;
        for (const seg of b.pts) { c.beginPath(); c.moveTo(seg[0][0], seg[0][1]); for (const p of seg) c.lineTo(p[0], p[1]); c.stroke(); }
      }
      c.shadowBlur = 0;
      return true;
    });
  }
}

// 가운데점 흔들기로 번개 모양 (가지 포함)
function bolt(x0, y0, x1, y1, d, depth, branches = 2) {
  let pts = [[x0, y0], [x1, y1]];
  let dd = d;
  for (let i = 0; i < depth; i++) {
    const out = [pts[0]];
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
      out.push([(ax + bx) / 2 + (Math.random() - 0.5) * dd * 2, (ay + by) / 2 + (Math.random() - 0.5) * dd * 0.6], pts[k]);
    }
    pts = out; dd *= 0.55;
  }
  const segs = [pts];
  for (let b = 0; b < branches; b++) {    // 가지 (가지에서는 또 가지를 안 냄)
    const s = pts[(pts.length * (0.25 + Math.random() * 0.4)) | 0];
    const ang = Math.atan2(y1 - y0, x1 - x0) + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5);
    const L = Math.hypot(x1 - x0, y1 - y0) * (0.2 + Math.random() * 0.2);
    segs.push(bolt(s[0], s[1], s[0] + Math.cos(ang) * L, s[1] + Math.sin(ang) * L, d * 0.4, 5, 0)[0]);
  }
  return segs;
}

// 거친 얼룩 그림 (화면 크기가 바뀔 때만 다시)
function makeGrunge(W, H) {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d"), rnd = mulberry(11);
  // 어두운 얼룩
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W, y = rnd() * H, r = (0.04 + rnd() * 0.16) * Math.max(W, H);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.08 + rnd() * 0.22;
    g.addColorStop(0, `rgba(20,6,2,${a})`); g.addColorStop(1, "rgba(20,6,2,0)");
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 검은 붓자국 (위 오른쪽 · 왼쪽 아래)
  const brush = (x, y, len, ang, w) => {
    c.save(); c.translate(x, y); c.rotate(ang);
    for (let k = 0; k < 40; k++) {
      c.fillStyle = `rgba(8,4,3,${0.05 + rnd() * 0.12})`;
      const yy = (rnd() - 0.5) * w, ww = len * (0.5 + rnd() * 0.5);
      c.fillRect(-ww / 2, yy, ww, w * (0.05 + rnd() * 0.15));
    }
    c.restore();
  };
  brush(W * 0.82, H * 0.1, W * 0.45, -0.35, H * 0.16);
  brush(W * 0.15, H * 0.88, W * 0.5, 0.2, H * 0.14);
  brush(W * 0.6, H * 0.02, W * 0.3, 0.1, H * 0.08);
  // 작은 점 (먼지)
  const img = c.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (rnd() < 0.08) { d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = Math.max(d[i + 3], 40 + rnd() * 50); }
  }
  c.putImageData(img, 0, 0);
  // 가장자리 어둡게
  const v = c.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.3, W / 2, H * 0.45, Math.hypot(W, H) * 0.62);
  v.addColorStop(0, "rgba(10,4,2,0)"); v.addColorStop(1, "rgba(10,4,2,0.92)");
  c.fillStyle = v; c.fillRect(0, 0, W, H);
  return cv;
}

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
