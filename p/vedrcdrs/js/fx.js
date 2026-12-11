// 맞을 때 불꽃 · 화면 번쩍
import * as THREE from "three";

function starTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,0.8)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = "lighter";
  g.fillStyle = "rgba(255,255,255,0.9)";
  for (let i = 0; i < 8; i++) {
    g.save(); g.translate(64, 64); g.rotate((i / 8) * Math.PI * 2 + (i % 2) * 0.2);
    g.beginPath(); g.moveTo(0, -4); g.lineTo(i % 2 ? 40 : 62, 0); g.lineTo(0, 4); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.tex = starTexture();
    this.pool = [];
    for (let i = 0; i < 24; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
      s.visible = false; s.renderOrder = 10;
      scene.add(s);
      this.pool.push({ s, life: 0, max: 0, size: 1 });
    }
    this.flashEl = document.getElementById("flash");
    // 불씨 (필살기 불꽃)
    this.emb = [];
    for (let i = 0; i < 120; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.visible = false; s.renderOrder = 9;
      scene.add(s);
      this.emb.push({ s, life: 0, max: 1, v: new THREE.Vector3(), size: 0.2 });
    }
    this.ei = 0;
  }
  // pos 둘레에 불씨 n 개. spread: 퍼지는 넓이, up: 위로 솟는 빠르기
  embers(pos, n = 12, spread = 0.4, up = 2.2, colors = [0xff7a1a, 0xffc040, 0xff3a1a]) {
    for (let k = 0; k < n; k++) {
      const p = this.emb[this.ei++ % this.emb.length];
      p.s.position.set(pos.x + (Math.random() - 0.5) * spread, pos.y + (Math.random() - 0.5) * spread, pos.z + (Math.random() - 0.5) * spread);
      p.v.set((Math.random() - 0.5) * 2.4, up * (0.4 + Math.random()), (Math.random() - 0.5) * 2.4);
      p.max = p.life = 0.4 + Math.random() * 0.6;
      p.size = 0.08 + Math.random() * 0.22;
      p.s.material.color.set(colors[k % colors.length]);
      p.s.visible = true;
    }
  }
  spark(pos, color, size = 1) {
    for (let k = 0; k < 2; k++) {
      const p = this.pool.find((q) => q.life <= 0) || this.pool[0];
      p.s.position.copy(pos);
      p.s.material.color.set(color);
      p.s.material.rotation = Math.random() * Math.PI;
      p.max = p.life = k ? 0.12 : 0.2;
      p.size = size * (k ? 1.4 : 0.8);
      p.s.visible = true;
    }
  }
  flash(color, dur) {
    const el = this.flashEl;
    el.style.transition = "none";
    el.style.background = "#" + new THREE.Color(color).getHexString();
    el.style.opacity = "0.75";
    requestAnimationFrame(() => { el.style.transition = `opacity ${dur}s ease-out`; el.style.opacity = "0"; });
  }
  update(dt) {
    for (const p of this.emb) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.v.y += 1.5 * dt; p.v.multiplyScalar(Math.exp(-dt * 1.5));
      p.s.position.addScaledVector(p.v, dt);
      const u = 1 - p.life / p.max;
      p.s.scale.setScalar(p.size * (1 - u * 0.6));
      p.s.material.opacity = 1 - u;
      if (p.life <= 0) p.s.visible = false;
    }
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const u = 1 - p.life / p.max;
      p.s.scale.setScalar(p.size * (0.5 + u * 0.9));
      p.s.material.opacity = 1 - u;
      if (p.life <= 0) p.s.visible = false;
    }
  }
}
