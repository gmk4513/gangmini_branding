// 시작 → 팀 고르기 → 싸움 → 결과. 카메라 · 화면 그리기
import { load } from "./boot.js?v=20261211142552";   // 꼭 맨 처음 (게임 파일 받을 곳 · 받은 용량 세기)
import * as THREE from "three";
import { buildStage } from "./stage.js?v=20261211142552";
import { Match } from "./match.js?v=20261211142552";
import { HUD } from "./hud.js?v=20261211142552";
import { FX } from "./fx.js?v=20261211142552";
import { sfx, initAudio, startBgm, setPaused, isBgmOn, setBgmOn, bgmTime, loaded as sndLoaded } from "./sound.js?v=20261211142552";
import { Talk } from "./talk.js?v=20261211142552";
import { onKey, clearPressed } from "./input.js?v=20261211142552";
import { CFG, CHARS, HWIMIN, JAYMIN } from "./config.js?v=20261211142552";
import { Rig, loadModels, giveRig } from "./rig.js?v=20261211142552";
import { ghostsFor } from "./cine.js?v=20261211142552";
import { STAND, GAME_CLIPS, TAUNT_CLIP } from "./moves.js?v=20261211142552";
import { loadAnims, ANIMS } from "./anim.js?v=20261211142552";
import { loadProps, makeBee, makeRock } from "./props.js?v=20261211142552";
import { SelectStage } from "./select.js?v=20261211142552";
import { TitleScreen } from "./title.js?v=20261211142552";
import { LedScreens } from "./screens.js?v=20261211142552";

const $ = (s) => document.querySelector(s);

if (window.MOBILE) {
  $("#title").classList.add("hidden");
  $("#mobile").classList.remove("hidden");
  throw new Error("mobile");
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
$("#game").appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

const stage = buildStage(scene);
const fx = new FX(scene);
const hud = new HUD();
const talk = new Talk(camera);
const leds = new LedScreens(stage.arena);   // 경기장 뒤 전광판 둘 (NO Featuring)
const match = new Match({ scene, hud, sfx, fx, stage, talk, leds, onEnd: (won) => setTimeout(() => showResult(won), 900) });

// ── 게임 파일 불러오기 (받은 용량으로 진행 표시) ──
// 2026-12-11 사용자: 캐릭터 모델만 세던 것을 받는 파일 전부로 (경기장 · 빛 지도 · 소리 · 동작 · 소품 · 필살기 공간, js/boot.js)
let ready = false;
const title = new TitleScreen();
let shownPct = 0;
load.onChange = (got, total) => {
  if (ready || !total) return;
  shownPct = Math.max(shownPct, Math.min(99, Math.floor((got / total) * 100)));   // 뒤로 가지 않게, 다 받기 전엔 99% 까지
  title.progress(`LOADING 불러오는 중 ${shownPct}%  (${(Math.min(got, total) / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)}MB)`);
};
Promise.all([
  loadModels([...Object.keys(CHARS), HWIMIN.id, JAYMIN.id]),
  sndLoaded,
  loadAnims([...GAME_CLIPS, ...JAYMIN.clips], undefined, { pack: true }),
  stage.ready,
  loadProps(),
]).then(async () => {
  load.done = true;
  addHwimin(); addJaymin(); sel.build();
  title.progress("LOADING 준비하는 중…");
  await warmup();
  ready = true; title.ready();
});

// 미리 데우기 (2026-12-10 사용자: 게임할 때 렉) — 처음 보이는 순간 멈칫하던 것을 받는 동안 미리 해 둠
//   잰 것: 팀 고르기 첫 화면 0.43초 · 싸움 시작 0.17초 멈춤 = 그림(텍스처)을 그래픽 카드에 처음 올리고 · 그리는 프로그램(셰이더)을 처음 만들고 ·
//   나우아임영 경동맥 키스 손가락 맞추기 표(약 0.3초)를 처음 계산해서
async function warmup() {
  const t0 = performance.now();
  const tick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));   // 한 프레임 쉬고 (시작 화면이 안 멈추게 나눠서)
  const slow = [];
  let tl = performance.now();
  const step = async (what) => { await tick(); const d = performance.now() - tl; if (d > 60) slow.push(`${what} ${Math.round(d)}`); tl = performance.now(); };
  // 이 사이에 화면이 그려져도 인형 · 소품은 시작 화면 뒤라 안 보임
  const extra = new THREE.Group();
  try { extra.add(makeBee(), makeRock()); } catch (e) { /* 소품 없으면 건너뜀 */ }
  scene.add(extra);
  // 셰이더: 그래픽 카드가 따로 만들게 하고 기다림 (compileAsync)
  try { await renderer.compileAsync(scene, camera); } catch (e) { console.warn("셰이더 미리 만들기 실패", e); }
  await step("셰이더");
  // 그림: 한 프레임에 하나씩 그래픽 카드로
  const texs = new Set();
  scene.traverse((o) => { for (const m of [].concat(o.material ?? [])) for (const k in m) if (m[k]?.isTexture) texs.add(m[k]); });
  for (const t of texs) { renderer.initTexture(t); await step("그림 " + (t.name || t.image?.width)); }
  // 싸울 캐릭터 인형 · 필살기 잔상 인형을 미리 만들어 한 프레임씩 그려 둠 (새 인형은 처음 그릴 때 멈칫)
  const rigs = [], ghosts = [];
  for (const id of Object.keys(CHARS)) {
    const r = new Rig({ ...CHARS[id], id });
    rigs.push(r); extra.add(r.root);
    await step("인형 " + id);
    for (const g of ghostsFor({ ...CHARS[id], id }, extra)) { g.r.root.visible = true; ghosts.push(g); }
    await step("잔상 " + id);
  }
  stage.setVoid(true);          // 필살기 공간도 한 번 그려 둠 (처음 필살기 때 멈칫)
  await step("필살기 공간");
  stage.setVoid(false);
  scene.remove(extra);
  for (const g of ghosts) { extra.remove(g.r.root); g.r.root.visible = false; }
  for (const r of rigs) giveRig(r);
  // 경동맥 키스 손가락 맞추기 표 (캐릭터 · 동작마다 한 번 계산해 두고 같이 씀)
  for (const c of sel.chars) {
    const tc = TAUNT_CLIP[c.id];
    if (tc?.reach) try { c.rig.prebake(tc.c, tc); await step("손가락 표 " + c.id); } catch (e) { console.warn("미리 계산 실패", c.id, e); }
  }
  console.log(`미리 데우기 ${Math.round(performance.now() - t0)}ms · 그림 ${texs.size}개 · 느린 단계: ${slow.join(", ") || "없음"}`);
}

const sel = new SelectStage(scene, camera);   // 팀 고르기 화면의 네 캐릭터

// 제이민: 경기장 뒤쪽에서 구경 (가운데를 바라봄, 필살기 공간에선 경기장과 함께 숨음)
let jaymin = null;
function addJaymin() {
  jaymin = new Rig(JAYMIN);
  const [x, y, z] = JAYMIN.pos;
  jaymin.root.position.set(x, y, z);
  jaymin.root.rotation.y = Math.atan2(-x, -z);
  jaymin.root.scale.setScalar(JAYMIN.look || 1);
  playJaymin(0);
  stage.arena.add(jaymin.root);
}
// 앉아 박수 → 일어나 박수 → … (동작이 끝나면 다음 동작으로 0.25초 섞으며)
let jIdx = 0, jT = 0;
function playJaymin(fade = 0.25) {
  jaymin.setClip(JAYMIN.clips[jIdx], { hipXZ: 1, hipY: JAYMIN.hipY, loop: false, fade });
  jT = 0;
}
function updateJaymin(dt) {
  jT += dt;
  if (jT >= ANIMS.clips[JAYMIN.clips[jIdx]].dur - 0.05) { jIdx = (jIdx + 1) % JAYMIN.clips.length; playJaymin(); }
  jaymin.update(dt, STAND);
}

// 휘민: 경기장 안 가운데 뒤쪽에서 춤 (필살기 공간으로 바뀌면 경기장과 함께 숨음)
let hwimin = null;
function addHwimin() {
  hwimin = new Rig(HWIMIN);
  const [x, y, z] = HWIMIN.pos;
  hwimin.root.position.set(x, y, z);
  hwimin.root.scale.setScalar(HWIMIN.look || 1);
  hwimin.setClip(HWIMIN.clip, { hipXZ: 0.5, fade: 0 });
  stage.arena.add(hwimin.root);
}

// 휘민 춤 시간 = 배경음악 시간에서 (config HWIMIN.sync). 배경음악이 안 나오면 null (그냥 제 시간대로)
function hwiminDanceTime() {
  const s = HWIMIN.sync, t = bgmTime();
  if (!s || t == null || !hwimin?.clip) return null;
  for (const a of s.starts) if (t >= a && t < a + s.dur) return t - a;   // 후렴: 영상 그대로
  return (((t - s.starts[0]) % s.loop) + s.loop) % s.loop;              // 나머지: 앞 32박을 마디에 맞춰
}

// ── 화면 ──
let screen = "title";
let team = "now";
let lastTeam = "now";
// 난이도 (2026-12-11): 팀 고르기에서 ↑ ↓ 또는 클릭. 다음에 열어도 그대로 (localStorage kc_diff)
let diff = localStorage.getItem("kc_diff") === "hard" ? "hard" : "normal";
function setDiff(d) {
  diff = d;
  try { localStorage.setItem("kc_diff", d); } catch (e) { /* 저장 못 해도 됨 */ }
  document.querySelectorAll("#select .diff span").forEach((el) => el.classList.toggle("on", el.dataset.d === d));
}
setDiff(diff);
const screens = ["title", "select", "pause", "result"];
function show(name) {
  screen = name;
  setPaused(name === "pause");
  if (name !== "title") startBgm();
  for (const s of screens) $("#" + s).classList.toggle("hidden", s !== name);
  sel.show(name === "select");
  title.show(name === "title");
  hud.show(name === "fight" || name === "pause");
}
function pickTeam(t) {
  team = t;
  document.querySelectorAll(".team").forEach((el) => el.classList.toggle("on", el.dataset.team === t));
  sel.pick(t);
}
function startFight(t) {
  lastTeam = t;
  match.start(t, diff);
  hud.announce(null);
  show("fight");
  clearPressed();
}
function showResult(won) {
  if (screen !== "fight") return;
  $("#resTitle").textContent = won ? "YOU WIN" : "YOU LOSE";
  $("#resTitle").classList.toggle("lose", !won);
  $("#resTeam").textContent = `${match.cere?.team.info.win ?? ""} WIN`;
  const hard = match.diff === "hard";
  $("#resSub").textContent = won ? (hard ? "HARD 모드 클리어! KC 의 진짜 왕은 너야!" : "KC 의 왕은 너야!") : (hard ? "HARD 는 만만치 않지? 다시 붙어 보자!" : "다시 붙어 보자!");
  show("result");
}
function toTitle() { match.stop(); show("title"); }

// ── 배경음악 켜기 · 끄기 ──
const bgmBtn = $("#bgmBtn");
function drawBgm() { bgmBtn.classList.toggle("off", !isBgmOn()); bgmBtn.querySelector("b").textContent = isBgmOn() ? "ON" : "OFF"; }
function toggleBgm() { initAudio(); setBgmOn(!isBgmOn()); drawBgm(); }
bgmBtn.onclick = (e) => { toggleBgm(); bgmBtn.blur(); };
drawBgm();

onKey((k) => {
  initAudio();
  if (k === "M") { toggleBgm(); return; }
  if (screen === "title" && k === "enter" && ready) { sfx.ui(); pickTeam(team); show("select"); }
  else if (screen === "select") {
    if (k === "left" || k === "right") { sfx.ui(); pickTeam(team === "now" ? "haon" : "now"); }
    else if (k === "up" || k === "down") { sfx.ui(); setDiff(diff === "normal" ? "hard" : "normal"); }
    else if (k === "enter") startFight(team);
    else if (k === "esc") show("title");
  } else if (screen === "fight" && k === "esc") show("pause");
  else if (screen === "pause" && k === "esc") { show("fight"); clearPressed(); }
  else if (screen === "result") {
    if (k === "enter") startFight(lastTeam);
    else if (k === "esc") { match.stop(); pickTeam(lastTeam); show("select"); }
  }
});
$("#title").onclick = () => {
  if (!ready) return; initAudio(); sfx.ui(); pickTeam(team); show("select"); };
document.querySelectorAll(".team").forEach((el) => {
  el.onmouseenter = () => pickTeam(el.dataset.team);
  el.onclick = () => { initAudio(); startFight(el.dataset.team); };
});
document.querySelectorAll("#select .diff span").forEach((el) => { el.onclick = () => { initAudio(); sfx.ui(); setDiff(el.dataset.d); }; });
$("#btnResume").onclick = () => { show("fight"); clearPressed(); };
$("#btnQuit").onclick = toTitle;
$("#btnAgain").onclick = () => startFight(lastTeam);
$("#btnTeam").onclick = () => { match.stop(); pickTeam(lastTeam); show("select"); };
addEventListener("blur", () => { if (screen === "fight") show("pause"); });
pickTeam("now");

// ── 카메라 ──
const camPos = new THREE.Vector3(0, 2.2, 9), camLook = new THREE.Vector3(0, 1, 0);
const wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
let orbit = 0;
function updateCamera(dt) {
  if (match.cine) {
    match.cine.camera(wantPos, wantLook);
  } else if (screen === "select") {
    sel.camera(wantPos, wantLook);
  } else if (match.cere) {                       // 결과: 이긴 팀 둘을 앞에서 (글자는 위 · 아래로 비켜 둠)
    wantPos.set(0, 1.2, 4.9);
    wantLook.set(0, 1.12, 0);
  } else if (match.teams && screen !== "title" && screen !== "select") {
    const f = match.focus();
    const lim = CFG.ARENA_HALF - 2.2;
    const mid = THREE.MathUtils.clamp(f.mid, -lim, lim);
    const dist = THREE.MathUtils.clamp(3.3 + f.sep * 0.85, 4.4, 8.6);
    wantPos.set(mid, 1.5 + f.y * 0.25 + dist * 0.04, dist);
    wantLook.set(mid, 1.02 + f.y * 0.3, 0);
  } else {
    orbit += dt * 0.12;
    wantPos.set(Math.sin(orbit) * 7.5, 2.4, Math.cos(orbit) * 7.5);
    wantLook.set(0, 1.4, 0);
  }
  const fov = screen === "select" ? (sel.fov ?? 38) : 38;     // 팀 고르기만 좁은 화면에서 렌즈를 넓힘
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const k = 1 - Math.exp(-dt * (match.cine ? 4 : 5));
  camPos.lerp(wantPos, k);
  camLook.lerp(wantLook, k);
  camera.position.copy(camPos);
  const s = match.shakeAmt || 0;
  if (s > 0.001) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 0));
  camera.lookAt(camLook);
}

// ── 돌리기 ──
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if ((screen === "fight" || screen === "result") && !window.KC?.hold) match.update(dt);
  const run = screen === "pause" ? 0 : 1;
  fx.update(dt * run);
  stage.update(dt * run);
  leds.update(dt * run);
  if (hwimin) {
    const dt2 = dt * run, d = hwiminDanceTime();
    if (d != null) hwimin.clip.t = d - dt2;          // 배경음악 시간에 춤 시간을 묶음
    hwimin.update(dt2, STAND);
  }
  if (jaymin) updateJaymin(dt * run);
  sel.update(dt);
  talk.update(dt * run, screen !== "fight" && screen !== "pause");
  updateCamera(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// 시험용: 콘솔에서 상태 보기
window.KC = { match, scene, camera, stage, talk, renderer, get jaymin() { return jaymin; } };
