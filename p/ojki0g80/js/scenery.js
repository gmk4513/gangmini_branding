// Tripo 로 만든 소품 (2026-11-27 사용자): 산책로 소나무 · 방파제 바위 · 테트라포드
// - 소나무: Blender 가 지은 임시 소나무(납작한 잎 덩어리 deco_pine · 받침대 deco_prop_wood · 줄기 col_bark)는 숨기고,
//   그 줄기 자리마다 Tripo 소나무(assets/props/pine.glb, 원본 99만 면 → Blender 로 1만 2천 면)를 세운다. 둥근 화단 · 흙은 그대로.
//   줄기 충돌(col_bark)은 그대로 남김 (보이지만 않게)
// - 바위(벽 · 물가 2,500면, 안쪽 1,200면) · 테트라포드: assets/map/breakwater.json 자리 (광안대교 입구 옆 · 회전 교차로 둘레 빈 땅의 물가와 그 안쪽).
//   땅 위에 놓인 것(막음 1)은 상자 충돌을 world.col 에 넣어 사람 · 차가 못 지나감 (옥트리를 만들기 전에 — addColliders)
// 같은 모델은 InstancedMesh 하나로 한꺼번에 그린다
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const PINE_H = 6.6;      // 소나무 키 (m)
const PINE_BASE = 0.55;  // 화단 흙 위
const ROCK_DIM = [1.0, 0.384, 0.412];   // 바위 모델 크기 (가로 x · 높이 · 깊이) — 크기 s 는 가로 길이
const TETRA_DIM = [0.93, 0.835, 1.0];   // 테트라포드

// 충돌 상자 (보이지 않음, world.col 에 넣음 → 옥트리)
export function addColliders(col, items) {
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  for (const [k, x, z, y, yaw, tilt, s, block, hs = 1] of items) {
    if (!block) continue;
    const rock = k !== 1, D = rock ? ROCK_DIM : TETRA_DIM;
    const w = D[0] * s * (rock ? 0.85 : 0.7), h = D[1] * s * 0.85 * hs, d = D[2] * s * (rock ? 0.85 : 0.7);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    m.rotation.y = rock ? yaw - Math.PI / 2 : yaw;
    m.updateMatrixWorld(true);
    col.add(m);
  }
}

function firstMesh(root) { let m = null; root.traverse((o) => { if (o.isMesh && !m) m = o; }); return m; }
// 60m 칸마다 InstancedMesh 하나씩 (2026-11-27: 한 덩어리로 하면 맵 양 끝을 덮는 범위라 화면 밖이어도 늘 그려서 삼각형이 프레임마다 350만 늘었다)
const CHUNKS = [];   // [InstancedMesh, 보이는 최대 거리]
function chunked(scene, src, list, matrixOf, shadow, far = 300) {
  const mat = src.material;
  if (mat) { mat.roughness = Math.max(mat.roughness ?? 0.9, 0.85); mat.metalness = 0; }
  const cells = new Map();
  for (const it of list) { const key = Math.floor(it.x / 60) + "," + Math.floor(it.z / 60); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(it); }
  const M = new THREE.Matrix4();
  for (const items of cells.values()) {
    const im = new THREE.InstancedMesh(src.geometry, mat, items.length);
    im.castShadow = shadow; im.receiveShadow = true;
    items.forEach((it, i) => { matrixOf(it, M); im.setMatrixAt(i, M); });
    im.computeBoundingSphere();
    scene.add(im);
    CHUNKS.push([im, far]);
  }
}
// 멀리(far m 넘게) 있는 칸은 안 그림 — 바위는 멀면 점처럼 작아서
export function updateScenery(cam) {
  for (const [im, far] of CHUNKS) im.visible = im.boundingSphere.center.distanceTo(cam) - im.boundingSphere.radius < far;
}

// 소나무 자리: 줄기 충돌 메시(col_bark)에서 땅 가까운 점(높이 0.7m 아래)을 4m 안끼리 묶은 가운데
function pineSpots(mapScene) {
  const pts = [];
  const bark = mapScene.getObjectByName("col_bark");
  if (!bark || !bark.isMesh) return pts;
  bark.updateMatrixWorld(true);
  const P = bark.geometry.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(bark.matrixWorld);
    if (v.y > 0.7) continue;
    let c = pts.find((q) => Math.hypot(q.x - v.x, q.z - v.z) < 4);
    if (!c) { c = { x: 0, z: 0, n: 0 }; pts.push(c); }
    c.x = (c.x * c.n + v.x) / (c.n + 1); c.z = (c.z * c.n + v.z) / (c.n + 1); c.n++;
  }
  return pts;
}

export async function loadScenery(scene, map, items, onProgress) {
  const gl = new GLTFLoader(), files = ["pine", "rock", "tetrapod", "rock_lo"], got = files.map(() => [0, 0]);
  const prog = (i) => (e) => { got[i] = [e.loaded, e.total || e.loaded]; if (onProgress) onProgress(got.reduce((s, g) => s + g[0], 0), got.reduce((s, g) => s + g[1], 0)); };
  const [pine, rock, tetra, rockLo] = await Promise.all(files.map((f, i) => gl.loadAsync(`assets/props/${f}.glb`, prog(i)).catch((e) => { console.warn("[scenery] 못 읽음", f, e); return null; })));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const out = { pines: 0, rocks: 0, tetras: 0 };

  // ── 소나무 ──
  if (pine && map) {
    const spots = pineSpots(map.scene);
    const src = firstMesh(pine.scene);
    if (src && spots.length) {
      // 모델 밑동(가장 낮은 3% 의 점)의 가운데를 원점으로
      src.geometry.computeBoundingBox();
      const bb = src.geometry.boundingBox, P = src.geometry.attributes.position, v = new THREE.Vector3();
      let bx = 0, bz = 0, n = 0;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (v.y < bb.min.y + (bb.max.y - bb.min.y) * 0.03) { bx += v.x; bz += v.z; n++; } }
      const k = PINE_H / (bb.max.y - bb.min.y);
      src.geometry.translate(-(n ? bx / n : 0), -bb.min.y, -(n ? bz / n : 0));
      let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      for (const s of spots) { s.k = k * (0.9 + rnd() * 0.2); s.yaw = rnd() * Math.PI * 2; }
      chunked(scene, src, spots, (s, MM) => MM.compose(p.set(s.x, PINE_BASE, s.z), q.setFromEuler(e.set(0, s.yaw, 0)), sc.set(s.k, s.k, s.k)), true);
      out.pines = spots.length;
      // 예전 임시 소나무는 숨김 (줄기 충돌은 옥트리에 이미 들어가 있음)
      for (const name of ["deco_pine", "deco_prop_wood", "col_bark"]) { const o = map.scene.getObjectByName(name); if (o) o.visible = false; }
    }
  }

  // ── 바위 · 테트라포드 ──
  const put = (gltf, kind, dim, rot) => {
    if (!gltf) return 0;
    const src = firstMesh(gltf.scene), list = items.filter((it) => it[0] === kind);
    if (!src || !list.length) return 0;
    src.geometry.computeBoundingBox();
    const bb = src.geometry.boundingBox;
    src.geometry.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    // 바위 · 테트라포드는 그림자를 만들지 않음 (수가 많아서)
    chunked(scene, src, list.map(([, x, z, y, yaw, tilt, s, , hs = 1]) => ({ x, z, y, yaw, tilt, s, hs })),
      (it, MM) => { const k = it.s / dim; return MM.compose(p.set(it.x, it.y, it.z), q.setFromEuler(e.set(it.tilt, rot(it.yaw), it.tilt * 0.6, "YXZ")), sc.set(k, k * it.hs, k)); }, false);
    return list.length;
  };
  out.rocks = put(rock, 0, ROCK_DIM[0], (yaw) => yaw - Math.PI / 2);   // 긴 쪽(모델 x)이 물가를 따라
  out.tetras = put(tetra, 1, TETRA_DIM[2], (yaw) => yaw);
  out.rocksLo = put(rockLo, 2, ROCK_DIM[0], (yaw) => yaw - Math.PI / 2);   // 안쪽 가벼운 바위 (1,200면)

  // ── 바위 밑 자갈 바닥 (2026-11-27 사용자: 바위 사이로 갈색 빈 땅이 보이지 않게) ──
  // 바위 그림(색 · 거친 무늬)을 2.5m 마다 되풀이한 납작한 판을 바위 자리마다 (물가 벽 줄은 인도에 안 넘치게 작게, 안쪽은 크게)
  if (rock) {
    const rm = firstMesh(rock.scene).material, tex = rm.map ? rm.map.clone() : null;
    if (tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 1); tex.needsUpdate = true; }
    const gmat = new THREE.MeshStandardMaterial({ map: tex, color: 0x8a8580, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const land = items.filter((it) => !(it[0] === 1 && it[3] < -1)).map(([k, x, z, , yaw, , s, block]) => ({ x, z, yaw, w: block ? 3.6 : 7.5 }));
    const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3);
    let seed = 9; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    chunked(scene, { geometry: pg, material: gmat }, land,
      (it, MM) => MM.compose(p.set(it.x, 0.03 + rnd() * 0.02, it.z), q.setFromEuler(e.set(0, it.yaw + rnd(), 0)), sc.set(it.w, 1, it.w)), false);
  }
  return out;
}
