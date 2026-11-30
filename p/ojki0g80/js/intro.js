// 인트로 (2026-11-27 사용자): 정상수가 오토바이를 타고 라디오(명사수)를 틀고 광안대교 위를 요리조리 달린다.
// 카메라는 오토바이 둘레를 천천히 한 바퀴(360도) 돌며 풍경과 정상수를 보여 주고, 뒤로 경찰차 세 대가 사이렌을 켜고 따라온다.
// 게임 엔진 안에서 그대로 그린다 (영상 파일이 아니라서 받는 용량이 안 늘고, 화질이 화면 그대로).
// 처음 '클릭해서 시작' 을 누르면 한 번 나오고, 클릭 · 아무 키로 건너뜀. ?nointro 면 안 나옴, ?test 는 ?intro 일 때만
import * as THREE from "three";
import { makeShowVehicle } from "./vehicles.js?v=20261130125640";
import * as sfx from "./sound.js?v=20261130125640";

export const INTRO_T = 24;        // 길이 (초)
const V = 22;                     // 오토바이 빠르기 (m/s, 시속 약 80km)
const S0 = -1520;                 // 시작 자리 (도로 s — 다리 위는 s -1900 ~ -610)
const COPS = [[13, 0], [20, -3.6], [27, 3.4]];   // 경찰차: 뒤로 떨어진 거리 (m) · 옆 자리
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;

export function makeIntro({ scene, camera, world, player, vehicles, makeBody, el, radioEl, onEnd }) {
  const road = world.road;
  let on = false, t = 0, ending = -1, bike = null, cops = [], hidden = [], T = INTRO_T, O = {};
  // 오토바이 옆 자리: 차선을 요리조리 (+ = 가는 쪽의 오른쪽)
  const dB = (tt) => 2.6 * Math.sin(0.8 * tt) + 0.9 * Math.sin(1.9 * tt + 0.7);
  const ddB = (tt) => 2.6 * 0.8 * Math.cos(0.8 * tt) + 0.9 * 1.9 * Math.cos(1.9 * tt + 0.7);
  const dddB = (tt) => -2.6 * 0.64 * Math.sin(0.8 * tt) - 0.9 * 3.61 * Math.sin(1.9 * tt + 0.7);

  // 길 위 (s, d) 에 놓기. dd = 옆으로 움직이는 빠르기 → 그만큼 머리를 틀고, acc = 옆 가속 → 오토바이는 그쪽으로 기움
  function put(o, s, d, dd, lean = 0) {
    const p = road.toWorld(s, d), h = road.heading(s) - Math.atan2(dd, V);
    o.position.copy(p);
    o.rotation.set(0, h, 0);
    if (lean) o.rotateZ(lean);
    o.updateMatrixWorld(true);
    return p;
  }
  // 정상수를 오토바이 안장에 (player.afterVehicles 의 오토바이 부분과 같음)
  function seat(dt) {
    const A = player.avatar;
    if (!A) return;
    const o = bike.obj;
    A.obj.position.copy(o.localToWorld(new THREE.Vector3(0, 0, -0.22)));
    A.obj.quaternion.copy(o.quaternion);
    A.update(dt, { mv: "ride", v: 0, mode: "none" }, player.rig);
    A.model.updateMatrixWorld(true);
    const hipsY = A.B.Hips.getWorldPosition(new THREE.Vector3()).y - A.obj.position.y;
    const st = o.localToWorld(new THREE.Vector3(0, 0.95, -0.22));
    A.obj.position.y += st.y - (A.obj.position.y + hipsY) + 0.05;
    A.obj.updateMatrixWorld(true);
    A.reachHands(o.localToWorld(new THREE.Vector3(0.37, 1.19, 0.31)), o.localToWorld(new THREE.Vector3(-0.37, 1.19, 0.31)));
  }

  // opts.T = 길이 (릴스용 짧은 영상 뽑을 때, 2026-11-28 tools/rec_intro)
  function start(opts = {}) {
    on = true; t = 0; ending = -1; T = opts.T || INTRO_T; O = opts;   // O.backY · O.zoom: 세로(릴스) 화면은 좌우가 좁아 뒤에서 더 높이 · 더 당겨 찍음
    bike = makeShowVehicle(scene, "bike");
    cops = COPS.map(() => makeShowVehicle(scene, "police", makeBody));
    // 다리 위를 달리던 NPC 차는 인트로 동안 숨김 (멈춰 있는 게 보이지 않게)
    hidden = vehicles.list.filter((v) => v.obj.visible && v.pos.y > 4);
    for (const v of hidden) v.obj.visible = false;
    el.hidden = false; el.classList.remove("title", "out", "done");
    document.body.classList.add("intro");
    update(0);
  }
  function skip() { if (on && ending < 0) ending = 0; }
  function finish() {
    on = false;
    sfx.siren(0); sfx.radioFade(1.2);
    camera.fov = 62; camera.updateProjectionMatrix();
    radioEl.classList.remove("on", "tuning");
    scene.remove(bike.obj); for (const c of cops) scene.remove(c.obj);
    for (const v of hidden) v.obj.visible = true;
    el.classList.add("done"); setTimeout(() => { if (!on) el.hidden = true; }, 750);
    document.body.classList.remove("intro");
    onEnd();
  }

  function update(dt) {
    if (!on) return;
    t += dt;
    if (t > T - 0.6 && ending < 0) ending = 0;
    if (ending >= 0) {   // 까맣게 닫히고 게임으로
      ending += dt;
      el.classList.add("out");
      if (ending > 0.6) return finish();
    }
    // 라디오: 0.4초에 켬 (지지직 → 노래). 화면 위 라디오 그림도 같이
    if (t > 0.4 && !sfx.radioPlaying() && t < 1) sfx.radioOn();
    const ron = sfx.radioPlaying(), tune = ron && sfx.radioTuning();
    radioEl.classList.toggle("on", ron); radioEl.classList.toggle("tuning", tune);
    if (t > T - Math.min(5.5, T * 0.3)) el.classList.add("title");

    // 오토바이
    const s = S0 + V * t, acc = dddB(t);
    const bp = put(bike.obj, s, dB(t), ddB(t), Math.max(-0.42, Math.min(0.42, Math.atan(acc / 9.8))));
    seat(dt);
    // 경찰차: 오토바이가 지나간 자리를 조금 늦게 따라감 + 자기 옆 자리, 경광등 깜빡
    const blink = Math.floor(t * 6) % 2 === 0;
    cops.forEach((c, i) => {
      const [back, off] = COPS[i], lag = back / V + 0.25;
      const wob = 1.5 * Math.sin(0.35 * t + i * 2);
      const d = Math.max(-5.2, Math.min(5.2, dB(t - lag) * 0.55 + off));
      put(c.obj, s - back - wob, d, ddB(t - lag) * 0.55);
      const L = c.obj.userData.lights;
      if (L) { L[0].visible = blink !== (i % 2 === 1); L[1].visible = !L[0].visible; }
    });
    sfx.siren(0.55);

    // 카메라: 오토바이 둘레를 한 바퀴. 처음엔 앞에서 가까이(정상수 얼굴) → 옆 · 뒤로 돌며 멀어져 경찰차 · 다리 · 노을 → 끝은 높이 올라가 제목
    const k = t / T, h = road.heading(s);
    const ang = h + Math.PI * 0.12 + Math.PI * 2 * smooth(0, 1, k) * 0.85 + k * Math.PI * 2 * 0.15;
    const r = lerp(lerp(4.2, 6.5, smooth(0.05, 0.4, k)), 12, smooth(0.75, 1, k));
    const y = lerp(lerp(1.5, 2.4, smooth(0.05, 0.4, k)), 5.5, smooth(0.75, 1, k));
    // 오토바이 뒤쪽을 지날 때는 경찰차 세 대 뒤까지 멀리 · 높이 빠짐 (가까이 돌면 카메라가 경찰차에 박혔다) → 경찰차 너머로 오토바이가 보이는 추격 장면
    const back = Math.max(0, -Math.cos(ang - h)) ** 2;
    const R = r + 28 * back, Y = y + (O.backY ?? 1.5) * back;   // 경찰차 셋보다 뒤 (가장 뒤 차 약 28.5m)
    camera.fov = 62 - (O.zoom ?? 34) * back; camera.updateProjectionMatrix();   // 뒤에서는 당겨 찍기 (멀어도 오토바이가 작아지지 않게)
    const tgt = new THREE.Vector3(bp.x, bp.y + lerp(1.25, 0.6, smooth(0.3, 0.6, k)), bp.z);
    tgt.addScaledVector(new THREE.Vector3(Math.sin(h), 0, Math.cos(h)), -4 * back);
    camera.position.set(bp.x + Math.sin(ang) * R, bp.y + Y, bp.z + Math.cos(ang) * R);
    camera.lookAt(tgt);
    world.update(dt, bp);
  }
  return { start, update, skip, get on() { return on; } };
}
