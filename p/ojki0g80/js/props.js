// 쓰러뜨릴 수 있는 가로등 (2026-11-25 사용자: 차로 치면 날아가게).
// 자리는 map.json lamps = [[x, z, 등이 뻗는 방향, 바닥 높이], ...] (Blender 가 GLB 에는 안 넣음) → 맵을 바꿔도 자리만 있으면 됨.
// 서 있는 가로등은 InstancedMesh 3개(기둥 · 팔 · 등)로 한꺼번에 그리고, 쓰러지는 것만 따로 떼어 움직인다.
//  - 차가 4m/s 넘게 부딪히면: 차가 가던 쪽으로 넘어지며 미끄러짐 (아주 빠르면 붕 떠서 날아감), 차는 조금 느려짐
//  - 그보다 느리면 벽처럼 막힘. 사람(정상수 · NPC · 경찰)은 서 있는 기둥을 통과 못 함
import * as THREE from "three";
import * as sfx from "./sound.js?v=20261130132324";

const POLE_H = 6, POLE_R = 0.12, KNOCK_V = 2.5;   // 2026-11-26: 4 → 2.5 (느리게 닿아도 기둥에 끼지 않게)

export function makeLamps(scene, lamps) {
  const n = lamps.length;
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.5, metalness: 0.6 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd9a0).multiplyScalar(4) });   // 블룸으로 번지게 밝게 (2026-11-27)
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, POLE_H, 8); poleGeo.translate(0, POLE_H / 2, 0);
  const armGeo = new THREE.BoxGeometry(0.08, 0.08, 1.2); armGeo.translate(0, POLE_H - 0.06, 0.55);
  const headGeo = new THREE.BoxGeometry(0.4, 0.12, 0.6); headGeo.translate(0, POLE_H - 0.18, 1.05);
  const parts = [[poleGeo, metal], [armGeo, metal], [headGeo, glow]];
  const inst = parts.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, n); im.castShadow = m === metal; scene.add(im); return im; });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(0, 0, 0), UP = new THREE.Vector3(0, 1, 0);
  const st = lamps.map(([x, z, yaw, y]) => ({ x, z, y: y || 0, yaw, up: true }));
  st.forEach((l, i) => { M.compose(new THREE.Vector3(l.x, l.y, l.z), Q.setFromAxisAngle(UP, l.yaw), ONE); for (const im of inst) im.setMatrixAt(i, M); });

  const falling = [];   // { obj, x, y, z, yaw, dir, tilt, tiltV, vx, vz, vy }
  function knock(i, car, speed) {
    const l = st[i];
    l.up = false;
    M.compose(ZERO, Q, ZERO); for (const im of inst) { im.setMatrixAt(i, M); im.instanceMatrix.needsUpdate = true; }
    const g = new THREE.Group();
    for (const [geo, mat] of parts) { const m = new THREE.Mesh(geo, mat); m.castShadow = mat === metal; g.add(m); }
    scene.add(g);
    const v = car.velocity(), dir = Math.atan2(v.x, v.z);
    falling.push({ obj: g, x: l.x, y: l.y, z: l.z, yaw: l.yaw, dir, tilt: 0.05, tiltV: Math.min(4, speed * 0.25),
      vx: v.x * 0.25, vz: v.z * 0.25, vy: speed > 12 ? speed * 0.22 : 0 });
    car.v *= 0.8; car.boost = 0;
    sfx.crash(Math.min(1, speed / 14));
  }

  const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _axis = new THREE.Vector3();
  return {
    st, falling,
    update(dt, vehicles, people) {
      // 차 ↔ 서 있는 가로등
      for (const v of vehicles) {
        const f = v.forward(), hl = v.S.len / 2 + POLE_R, hw = v.S.wid / 2 + POLE_R;
        for (let i = 0; i < n; i++) {
          const l = st[i];
          if (!l.up) continue;
          const dx = l.x - v.pos.x, dz = l.z - v.pos.z;
          if (dx * dx + dz * dz > 16 || Math.abs(l.y - v.pos.y) > 2) continue;
          const a = dx * f.x + dz * f.z, b = dx * f.z - dz * f.x;
          const pa = hl - Math.abs(a), pb = hw - Math.abs(b);
          if (pa <= 0 || pb <= 0) continue;
          const vel = v.velocity(), speed = Math.hypot(vel.x, vel.z);
          if (speed > KNOCK_V) { knock(i, v, speed); continue; }
          // 느리면 벽처럼: 차를 덜 겹친 쪽으로 밀어내고 그쪽 속도는 멈춤
          if (pa < pb) { const s = Math.sign(a || 1); v.pos.x -= f.x * s * pa; v.pos.z -= f.z * s * pa; if (v.v * s > 0) v.v = 0; }
          else { const s = Math.sign(b || 1); v.pos.x -= f.z * s * pb; v.pos.z += f.x * s * pb; v.slide.set(0, 0, 0); }
        }
      }
      // 사람 ↔ 서 있는 기둥
      for (const q of people) {
        const p = q.p;
        for (let i = 0; i < n; i++) {
          const l = st[i];
          if (!l.up) continue;
          const dx = p.x - l.x, dz = p.z - l.z, d = Math.hypot(dx, dz), min = POLE_R + q.r;
          if (d >= min || d < 1e-4 || p.y > l.y + POLE_H || p.y < l.y - 1.5) continue;
          q.push((dx / d) * (min - d), (dz / d) * (min - d));
        }
      }
      // 쓰러지는 가로등: 밑동을 축으로 넘어감 (중력), 다 누우면 바닥에서 미끄러지다 멈춤
      for (const F of falling) {
        if (F.tilt < Math.PI / 2) {
          F.tiltV += 7 * Math.sin(F.tilt) * dt;
          F.tilt = Math.min(Math.PI / 2, F.tilt + F.tiltV * dt);
          if (F.tilt >= Math.PI / 2) sfx.crash(0.35);
        }
        if (F.vy !== 0 || F.y > 0.13) { F.vy -= 20 * dt; F.y += F.vy * dt; if (F.y <= 0.12) { F.y = 0.12; F.vy = 0; } }
        const fr = F.y <= 0.13 ? (F.tilt >= Math.PI / 2 ? 6 : 3) : 0.3;   // 다 누우면 바닥에 끌려 금방 멈춤
        F.vx *= Math.exp(-fr * dt); F.vz *= Math.exp(-fr * dt);
        F.x += F.vx * dt; F.z += F.vz * dt;
        // 넘어지는 방향(dir)으로 기울기: 축 = 위 × 넘어지는 방향
        _axis.set(Math.cos(F.dir), 0, -Math.sin(F.dir));
        _q1.setFromAxisAngle(_axis, F.tilt);
        _q2.setFromAxisAngle(UP, F.yaw);
        F.obj.quaternion.copy(_q1).multiply(_q2);
        F.obj.position.set(F.x, F.y, F.z);
      }
    },
  };
}
