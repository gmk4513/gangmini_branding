// 경기장 (5단계, 2026-12-08): Blender 로 지은 KCTAPE 경기장 `assets/stage/arena.glb` (tools/blender/build_arena.py)
// 빛 굽기 (2026-12-10): tools/blender/bake_arena.py → assets/stage/arena_light.webp (두 번째 UV). 경기장은 '바탕색 × 빛 지도' 로만 그림
//   (실시간 조명 안 받음) → 해 · 하늘 · 테두리 빛은 캐릭터용으로 따로 맞춤. 디제잉 단 · 부스 · 스피커(prop_*)만 실시간 조명
// 빛 지도를 못 불러오면 예전처럼 실시간 조명, 경기장을 못 불러오면 1단계 임시 경기장(아래 buildTemp)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";   // 구운 경기장은 meshopt 로 압축 (bake_arena.py)

function sandTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d");
  g.fillStyle = "#b8925f";
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 9000; i++) {
    const v = Math.random();
    g.fillStyle = v < 0.5 ? `rgba(90,60,30,${Math.random() * 0.12})` : `rgba(235,205,150,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 5, 2 + Math.random() * 5);
  }
  // 모래에 그은 원 + 오각별
  g.strokeStyle = "rgba(95,62,30,0.75)";
  g.lineWidth = 7; g.lineCap = "round";
  const cx = 512, cy = 512, r = 330;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  g.beginPath();
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI * 2) / 5;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function seatTexture() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 64;
  const g = c.getContext("2d");
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 4 === 0 ? "#d9a62a" : "#a8261f";
    g.fillRect(i * 32, 0, 32, 64);
  }
  for (let y = 0; y < 64; y += 8) { g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, y, 512, 2); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  return t;
}

// 캐릭터 조명 세기 · 구운 경기장 밝기
export const LIGHTS = { hemi: 1.1, sun: 1.7, rim: 4.5, baked: 1.0, stands: 1.25 };
// 관중석은 구운 빛에 stands 배만큼 더 밝게 (2026-12-10 사용자: 관중석이 생각보다 조금 어두움 — 위아래 밝기 차이는 좋음 → 전체만 살짝)
const STANDS = new Set(["seat_red", "seat_yel", "step", "aisle", "glass", "roof"]);
// 구운 재질: 바탕색 × 빛 지도 (MeshBasic: 색 = 바탕 × 빛지도 × 세기 / π → 세기 = π × 굽기 노출). 스스로 빛나는 것(LED · 유리 띠)은 그 색 그대로
function baked(m, lm, scale) {
  const opt = { name: m.name, side: m.side, fog: true, transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite };
  if (m.emissive && m.emissive.getHex() !== 0) return new THREE.MeshBasicMaterial({ ...opt, color: m.emissive.clone() });
  return new THREE.MeshBasicMaterial({ ...opt, map: m.map, color: m.color.clone(), lightMap: lm, lightMapIntensity: Math.PI * scale * LIGHTS.baked * (STANDS.has(m.name) ? LIGHTS.stands : 1) });
}

export function buildStage(scene, base = "assets/stage/") {
  scene.background = new THREE.Color(0x2a1d14);
  scene.fog = new THREE.Fog(0x2a1d14, 30, 90);

  // 캐릭터 조명 (경기장은 구운 빛이라 이 빛을 안 받음)
  //   해: 굽기의 해와 같은 쪽(카메라 쪽 왼쪽 위) · 하늘빛 · 테두리 빛(뒤 위에서) — 검은 옷 · 검은 머리가 어두운 배경에 묻히지 않게 윤곽을 밝힘
  scene.add(new THREE.HemisphereLight(0xfff1d8, 0x5a4026, LIGHTS.hemi));
  const sun = new THREE.DirectionalLight(0xffe2b8, LIGHTS.sun);
  sun.position.set(-4.5, 12.5, 10);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xdfe8ff, LIGHTS.rim);
  rim.position.set(1.5, 5, -9);
  scene.add(rim);
  const arena = new THREE.Group();
  const temp = new THREE.Group();
  arena.add(temp);
  const lightMap = Promise.all([
    // ImageBitmapLoader = fetch 로 받음 → 불러오는 중 막대에 셈 (TextureLoader 는 <img> 라 안 셈). 뒤집지 않음 (= 예전 flipY false)
    new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "none", premultiplyAlpha: "none" }).loadAsync(base + "arena_light.webp")
      .then((bmp) => { const t = new THREE.Texture(bmp); t.needsUpdate = true; return t; }),
    fetch(base + "arena_light.json").then((r) => r.json()),
  ]).catch((e) => { console.warn("빛 지도 못 불러옴 — 실시간 조명", e); return null; });
  const ready = Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + "arena.glb"), lightMap]).then(([g, lm]) => {
    if (lm) { lm[0].flipY = false; lm[0].colorSpace = THREE.SRGBColorSpace; lm[0].channel = 1; lm[0].anisotropy = 4; }
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const arr = Array.isArray(o.material);
      const ms = (arr ? o.material : [o.material]).map((m) => {
        if (m.map) m.map.anisotropy = 8;
        if (lm && !m.name.startsWith("prop_")) m = baked(m, lm[0], lm[1].scale);
        if (m.name === "groove") { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; }   // 모래에 그은 자국 (바닥 위 얇은 띠)
        return m;
      });
      o.material = arr ? ms : ms[0];
    });
    arena.add(g.scene);
    arena.remove(temp);
  }).catch((e) => { console.warn("경기장 못 불러옴 — 임시 경기장", e); buildTemp(temp); });
  scene.add(arena);
  const floor = null;
  const voidStage = buildVoid(base);
  voidStage.visible = false;
  scene.add(voidStage);

  // 필살기 공간 켜기 · 끄기 (x: 두 캐릭터 가운데)
  const BG = scene.background.clone(), FOG = [scene.fog.near, scene.fog.far, scene.fog.color.clone()];
  function setVoid(on, x = 0) {
    arena.visible = !on;
    voidStage.visible = on;
    voidStage.position.x = x;
    if (on) { scene.background.set(0x000000); scene.fog.color.set(0x000000); scene.fog.near = 9; scene.fog.far = 30; }
    else { scene.background.copy(BG); scene.fog.near = FOG[0]; scene.fog.far = FOG[1]; scene.fog.color.copy(FOG[2]); }
  }
  function update(dt) {
    if (!voidStage.visible) return;
    for (const s of voidStage.userData.streaks) {
      s.position.y += s.userData.v * dt;
      if (s.position.y > 9) s.position.y = -1;
      if (s.position.y < -1) s.position.y = 9;
    }
    voidStage.userData.tick?.(dt);
  }
  // 필살기에서 때릴 때: 바닥이 번쩍이고 빛 고리가 퍼짐
  const pulse = (k = 1) => voidStage.userData.pulse?.(k);
  return { floor, arena, voidStage, setVoid, update, ready: Promise.all([ready, voidStage.userData.ready]), pulse };
}

// 1단계 임시 경기장 (경기장 파일을 못 불러올 때만)
function buildTemp(arena) {
  // 모래 바닥
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshLambertMaterial({ map: sandTexture() }));
  floor.rotation.x = -Math.PI / 2;
  arena.add(floor);

  // 철창 (둥글게)
  const R = 9.5, H = 2.3;
  const barMat = new THREE.MeshLambertMaterial({ color: 0xd8d6cf });
  const n = 220;
  const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, H, 5), barMat, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * R, H / 2, Math.sin(a) * R);
    bars.setMatrixAt(i, m);
  }
  arena.add(bars);
  for (const y of [0.15, H * 0.55, H]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(R, 0.035, 5, 96), barMat);
    rail.rotation.x = Math.PI / 2; rail.position.y = y;
    arena.add(rail);
  }

  // 관중석 (계단처럼 세 줄)
  const seats = seatTexture();
  for (let k = 0; k < 4; k++) {
    const r0 = 11 + k * 2.2, h0 = 1.2 + k * 1.6;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 2.2, r0, 1.6, 64, 1, true),
      new THREE.MeshLambertMaterial({ map: seats, side: THREE.BackSide }));
    ring.position.y = h0 + 0.8;
    arena.add(ring);
  }
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(10.9, 10.9, 1.4, 64, 1, true), new THREE.MeshLambertMaterial({ color: 0x1b1612, side: THREE.BackSide }));
  wall.position.y = 0.7;
  arena.add(wall);

  // 뒤쪽 기둥 + 금색 조각상 자리
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.6, 1.3), new THREE.MeshLambertMaterial({ color: 0xd9d4c8 }));
  pillar.position.set(0, 1.8, -10.3);
  arena.add(pillar);
  // 금색 조각상 · 가면은 5단계 맵에서 (지금 넣으면 카메라에서 캐릭터 손에 든 막대처럼 보임)
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshLambertMaterial({ color: 0x9a6a3a }));
  ball.position.set(0, 3.95, -10.3);
  arena.add(ball);
}

// 필살기 공간 (2026-12-08, 공통 하나): Blender 로 지은 빛 공간 `assets/stage/void.glb` (tools/blender/build_void.py)
//   빛 격자 바닥 · 부채꼴 빛살(천천히 돎) · 둘레 빛 벽 두 겹(흐름) · 퍼지는 빛 고리 + 떠다니는 빛 기둥(아래 스프라이트)
//   못 불러오면 예전 선 격자 공간(buildVoidGrid). 예전으로 돌리려면 buildVoid 대신 buildVoidGrid 를 쓰면 됨
function buildVoid(base) {
  const G = new THREE.Group();
  addStreaks(G);
  const rings = [];
  let floorMat = null, rays = null, walls = [], flash = 0, ringT = 0;
  G.userData.ready = new GLTFLoader().loadAsync(base + "void.glb").then((g) => {
    const ringSrc = [];
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      const nm = ms.map((m) => {
        const add = m.name.startsWith("add_");
        return new THREE.MeshBasicMaterial({
          name: m.name, map: m.emissiveMap ?? m.map, color: m.emissive ?? new THREE.Color(1, 1, 1),
          transparent: add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !add, side: THREE.DoubleSide, fog: true,
        });
      });
      o.material = Array.isArray(o.material) ? nm : nm[0];
      const n0 = nm[0].name;
      if (n0 === "void_floor") { floorMat = nm[0]; floorMat.userData.base = floorMat.color.clone(); }
      if (n0.startsWith("add_ray")) rays = o;
      if (n0.startsWith("add_wall")) walls.push(o);
      if (n0 === "add_ring") ringSrc.push(o);
    });
    G.add(g.scene);
    for (const o of ringSrc) {
      o.visible = false;
      for (let i = 0; i < 4; i++) {
        const r = new THREE.Mesh(o.geometry, o.material.clone());
        r.visible = false; r.userData.t = -1; g.scene.add(r); rings.push(r);
      }
    }
  }).catch((e) => { console.warn("필살기 공간 못 불러옴 — 예전 격자", e); G.add(buildVoidGrid()); });
  const spawn = (k) => {
    const r = rings.find((x) => x.userData.t < 0) ?? rings[0];
    if (!r) return;
    r.userData.t = 0; r.userData.k = k; r.visible = true;
  };
  G.userData.pulse = (k) => { flash = Math.max(flash, 0.9 * k); spawn(k); };
  G.userData.tick = (dt) => {
    if (rays) rays.rotation.y += dt * 0.12;
    walls.forEach((w, i) => { const m = w.material; if (m.map) m.map.offset.x += dt * (i ? -0.004 : 0.01); });
    ringT += dt;
    if (ringT > 1.1) { ringT = 0; spawn(0.6); }          // 가만히 있어도 천천히 퍼지는 고리
    for (const r of rings) {
      if (r.userData.t < 0) continue;
      r.userData.t += dt;
      const t = r.userData.t / 1.4;
      if (t >= 1) { r.userData.t = -1; r.visible = false; continue; }
      const sc = 1.5 + t * 16;
      r.scale.set(sc, 1, sc);
      r.material.opacity = 1;
      r.material.color.setRGB(1, 1, 1).multiplyScalar((1 - t) * (1 - t) * r.userData.k);
    }
    flash = Math.max(0, flash - dt * 2.5);
    if (floorMat) floorMat.color.copy(floorMat.userData.base).multiplyScalar(1 + flash * 1.6);
  };
  return G;
}

function addStreaks(G) {
  const tex = glowTexture();
  const cols = [0xff5a3a, 0xffc04a, 0x8a6cff, 0x4ac8ff, 0xff4ad0];
  const streaks = [];
  for (let i = 0; i < 46; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: cols[i % cols.length], transparent: true, opacity: 0.35 + Math.random() * 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    const a = Math.random() * Math.PI * 2, r = 7 + Math.random() * 9;
    sp.position.set(Math.cos(a) * r, Math.random() * 9 - 1, Math.sin(a) * r * 0.8 - 2);
    sp.scale.set(0.25 + Math.random() * 0.3, 1.2 + Math.random() * 2, 1);
    sp.userData.v = (Math.random() - 0.5) * 1.2;
    G.add(sp); streaks.push(sp);
  }
  G.userData.streaks = streaks;
}

// 예전(2단계) 필살기 공간: 검은 배경 + 선 격자 바닥 · 벽
function gridLines(w, h, step, color, opacity) {
  const pts = [];
  for (let x = -w / 2; x <= w / 2 + 1e-6; x += step) pts.push(x, 0, 0, x, h, 0);
  for (let y = 0; y <= h + 1e-6; y += step) pts.push(-w / 2, y, 0, w / 2, y, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, fog: true }));
}
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = 32; c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, "rgba(255,255,255,0)"); grd.addColorStop(0.5, "rgba(255,255,255,1)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(8, 0, 16, 128);
  const t = new THREE.CanvasTexture(c);
  return t;
}
function buildVoidGrid() {
  const G = new THREE.Group();
  const floor = gridLines(40, 40, 1.25, 0x7a6cff, 0.75);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.01, 20);
  G.add(floor);
  for (const [x, z, ry] of [[0, -6, 0], [-11, 0, Math.PI / 2], [11, 0, -Math.PI / 2], [0, 12, Math.PI]]) {
    const wall = gridLines(26, 7.5, 1.25, 0x9bd88a, 0.45);
    wall.position.set(x, 0, z); wall.rotation.y = ry;
    G.add(wall);
  }
  return G;
}
