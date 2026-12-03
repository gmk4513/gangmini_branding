// GTA in Busan with 정상수(BLASTA) — 시작 · 입력 · 매 프레임
import { loadDone } from "./boot.js?v=20261203124953";   // 꼭 맨 처음: 게임 파일 받을 곳(jsDelivr) · 받은 용량 세기
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Octree } from "three/addons/math/Octree.js";
import { buildWorld } from "./world.js?v=20261203124953";
import { addColliders, loadScenery, updateScenery } from "./scenery.js?v=20261203124953";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { makeRoad } from "./road.js?v=20261203124953";
import { Player } from "./player.js?v=20261203124953";
import { makeNPCs, PEOPLE } from "./npcs.js?v=20261203124953";
import { Talk } from "./talk.js?v=20261203124953";
import { makeVehicles, loadVehicleModels } from "./vehicles.js?v=20261203124953";
import { makePolice, makeTitleCop, TITLE_AIM_S } from "./police.js?v=20261203124953";
import { makeLamps } from "./props.js?v=20261203124953";
import { loadBodies, makeBody } from "./people.js?v=20261203124953";
import { loadAvatar } from "./avatar.js?v=20261203124953";
import * as sfx from "./sound.js?v=20261203124953";
import { makeIntro } from "./intro.js?v=20261203124953";

// ?test : 마우스 잠금 없이 바로 시작 (자동 시험용). 콘솔에서 __sangsu
const TEST = /[?&]test\b/.test(location.search);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById("app").appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 6000);
// 불빛 번짐 (블룸, 2026-11-27 조명 굽기 3단계): 아주 밝은 것(가로등 · 벽등 · 신호등 · 광안대교 LED · 네온)만 번지게 — 문턱을 높게
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.6, 0.45, 2.2);
composer.addPass(bloom);
composer.addPass(new OutputPass());
addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// 맵: Blender 로 만든 광안리 (tools/blender/build_map.py → assets/map/). ?oldmap 이면 예전 회색 상자 맵
async function loadMap() {
  // 조명 굽기 (2026-11-27): 두 번째 UV 가 든 map_lit.glb + 구운 빛 그림. ?nolit 이면 예전 map.glb (실시간 빛만)
  const lit = !/[?&]nolit\b/.test(location.search);
  const [g, data] = await Promise.all([new GLTFLoader().loadAsync(lit ? "assets/map/map_lit.glb" : "assets/map/map.glb"), fetch("assets/map/map.json").then((r) => r.json())]);
  return { scene: g.scene, data, lit };
}
const map = /[?&]oldmap\b/.test(location.search) ? null : await loadMap().catch((e) => { console.warn("[map] 못 읽어서 예전 맵으로", e); return null; });
const world = buildWorld(scene, renderer, map);
world.road = makeRoad(map && map.data);
// 방파제 바위 · 테트라포드 자리 (2026-11-27) — 땅 위의 것은 옥트리를 만들기 전에 충돌 상자로
const breakwater = map && !/[?&]nobw/.test(location.search) ? await fetch("assets/map/breakwater.json").then((r) => r.json()).then((d) => d.items).catch(() => []) : [];
addColliders(world.col, breakwater);
const octree = new Octree().fromGraphNode(world.col);
const player = new Player(scene, camera, octree, world.camSolids);
player.spawn(world.spawn.x, world.spawn.y, world.spawn.z, world.spawn.face);
// 사람 · 차 · 가로등 · 경찰은 한 묶음(sysRoot)에 넣어 둔다 → '처음부터 다시 시작' 때 묶음째 버리고 새로 만든다
// (2026-11-30 사용자: 다시 시작하면 맵부터 다시 불러와서 오래 걸림 → 맵 · 모델 · 소리는 그대로 두고 바로 시작 화면으로)
const starsEl = document.getElementById("wanted"), flashEl = document.getElementById("zap");
const policeUI = {
  stars(n, up) {
    starsEl.innerHTML = "★".repeat(n).split("").map((s) => `<i>${s}</i>`).join("") + `<i class="off">${"★".repeat(5 - n)}</i>`;
    starsEl.classList.toggle("on", n > 0);
    if (up) { starsEl.classList.remove("blink"); void starsEl.offsetWidth; starsEl.classList.add("blink"); }
  },
  toast: (t) => toast(t),
  flash: (k) => { flashEl.style.opacity = k; },
  holdFire: () => !!talk.active,   // 2026-11-26 사용자: 대화 소리와 테이저건 비명이 겹쳐서
};
let sysRoot, npcs, talk, vehicles, lamps, police;
function buildSystems() {
  sysRoot = new THREE.Group();
  scene.add(sysRoot);
  npcs = makeNPCs(sysRoot, world, octree);
  talk = new Talk(npcs, player, camera);
  vehicles = makeVehicles(sysRoot, world, octree);
  // 쓰러뜨릴 수 있는 가로등 (새 맵만, 자리는 map.json)
  lamps = map && map.data.lamps && map.data.lamps[0] && map.data.lamps[0].length >= 3 ? makeLamps(sysRoot, map.data.lamps) : null;
  // 4단계: 수배 별 · 경찰 (js/police.js)
  police = makePolice(sysRoot, octree, vehicles, player, world, policeUI);
  vehicles.others = police.targets;
  vehicles.listener = () => player.feet();
  player.vehicles = vehicles;   // 차 지붕 위에 서기 · 차에 올라타는 점프 · 차를 때리면 퍽
  vehicles.onRunOver = (t) => police.crime(t.isCop ? (t.alive ? "hitCop" : "koCop") : "runover");
}
buildSystems();
player.targets = () => [...npcs.targets(), ...police.targets()];
player.onStrike = (t) => police.crime(t.isCop ? (t.alive ? "hitCop" : "koCop") : t.alive ? "hit" : "ko");
// 정상수 대사 · 효과음 (assets/sound/) — 소리 장치에 미리 풀어 둔다
const soundsP = sfx.loadSounds(Object.fromEntries([...PEOPLE.map((p) => p.sound), ...PEOPLE.map((p) => "npc" + String(p.id).padStart(2, "0")), "sfx_car_enter", "sfx_taser", "step0", "step1", "step2", "step3", "step4", "step5", "hit_body", "hit_hard", "radio_myeongsasu", "emote_ltakeit", "npc15"].map((k) => [k, `assets/sound/${k}.mp3`])));

// ── 모델 · 소리 받기. 다 받기 전에는 시작 버튼을 못 누른다 (2026-11-25 사용자) ──
// 받은 용량은 boot.js 가 세서 불러오기 화면에 보여 준다 (맵 · 정상수 · NPC · 차 · 소품 · 소리 전부)
const prog = { avatar: [0, 0], bodies: [0, 0], cars: [0, 0], scenery: [0, 0] };
let assetsReady = false;
const track = (k) => (got, total) => { prog[k] = [got, total]; };
const bodiesP = loadBodies(track("bodies")).then(() => { npcs.attachBodies(); vehicles.attachDrivers(makeBody); if (!started) titleCop = makeTitleCop(scene); }).catch((e) => console.warn("[people]", e));
const carsP = loadVehicleModels(track("cars")).then(() => vehicles.attachModels());
const avatarP = loadAvatar(track("avatar")).then((av) => player.attachAvatar(av)).catch((e) => console.warn("[avatar] 정상수 모델을 못 불러와서 임시 인형으로", e));
const sceneryP = loadScenery(scene, map, breakwater, track("scenery")).then((r) => { window.__scenery = r; }).catch((e) => console.warn("[scenery]", e));
const allP = Promise.allSettled([bodiesP, carsP, avatarP, soundsP, sceneryP]).then(() => {
  assetsReady = true;
  loadDone(!started);   // 불러오기 화면을 걷고 시작 화면 (?test 처럼 이미 시작했으면 시작 화면은 안 띄움)
});

// ── 때렸을 때: 잠깐 멈칫 + 화면 흔들림 ('퍽!' 글자는 2026-11-24 사용자 요청으로 뺌) ──
let hitStop = 0;
player.onHit = (power) => {
  hitStop = 0.045 + 0.02 * power;
  player.shake(0.05 + 0.04 * power);
};

// ── 화면 위 알림 (이모션 이름 등) ──
const toastEl = document.getElementById("toast");
let toastT = 0;
function toast(text, sec = 1.6) { toastEl.textContent = text; toastEl.classList.add("on"); toastT = sec; }

// ── 입력 ──
const keys = {};
const startEl = document.getElementById("start"), pauseEl = document.getElementById("pause"), hud = document.getElementById("hud");
let started = false, paused = false, introPlayed = false;
// 멈춤 화면에도 시작 화면 조작법 · 이모션 안내를 그대로 (2026-12-03 사용자) — 한 곳만 고치면 둘 다 바뀌게 복사
{
  const pk = document.getElementById("pauseKeys");
  for (const el of startEl.querySelectorAll(".t-right > h2, .t-right > ul, .t-right > .emote-tip")) pk.appendChild(el.cloneNode(true));
}
const locked = () => document.pointerLockElement === renderer.domElement;

function begin() {
  if (!assetsReady && !TEST) return;   // 다 받기 전에는 시작 안 됨
  sfx.init();
  sfx.setPaused(false);
  if (!TEST) renderer.domElement.requestPointerLock?.();
  const first = !started;
  if (first) {   // 시작 화면 장면 정리: 쏘던 경찰은 없애고, 맞고 있던 정상수는 바로 일으킴
    titleCop?.remove(); titleCop = null;
    if (player.stunned) player.emote = null;
  }
  started = true; paused = false;
  startEl.hidden = true; pauseEl.hidden = true; hud.hidden = false;
  if (first && INTRO && !introPlayed) { introPlayed = true; if (assetsReady) intro.start(); else allP.then(() => intro.start()); }   // 인트로는 페이지를 연 뒤 한 번만 (다시 시작하면 바로 게임)   // ?test 는 다 받기 전에 시작돼서   // 처음 시작할 때 한 번 인트로 (2026-11-27)
}
// 인트로: 광안대교 위 오토바이 + 경찰차 세 대 (js/intro.js). ?nointro 면 안 나옴, ?test 는 ?intro 일 때만
const INTRO = /[?&]intro\b/.test(location.search) || (!TEST && !/[?&]nointro\b/.test(location.search));
const intro = makeIntro({ scene, camera, world, player, vehicles, makeBody, el: document.getElementById("intro"), radioEl: document.getElementById("radio"),
  onEnd: () => { radioUI.on = false; radioUI.tune = false; } });
// 마우스 감도 막대 (시작 화면 · 멈춤 화면). 막대를 만질 때는 게임이 시작되지 않게
const sensIns = [...document.querySelectorAll(".sensIn")];
function showSens() {
  for (const el of sensIns) el.value = player.sens;
  for (const el of document.querySelectorAll(".sensVal")) el.textContent = player.sens.toFixed(2);
}
for (const el of document.querySelectorAll(".sens")) for (const ev of ["click", "mousedown", "pointerdown"]) el.addEventListener(ev, (e) => e.stopPropagation());
for (const el of sensIns) el.addEventListener("input", () => { player.setSens(+el.value); showSens(); });
showSens();
// 바다 햇빛 반사 세기: 0 = 없음, 1 = 예전 그대로. 0.45 로 고정 (2026-11-27 사용자: 지금으로 고정, 멈춤 화면 조절 막대는 뺌)
world.seaGlare.value = 0.45;
startEl.addEventListener("click", begin);
pauseEl.addEventListener("click", begin);
// 멈춤 화면 '처음부터 다시 시작' (2026-11-25 사용자, 멈춤 화면을 누른 걸로 치지 않게)
// 2026-11-30 사용자: 페이지를 새로 불러오면 맵부터 다시 받아서 오래 걸림 → 사람 · 차 · 경찰만 새로 만들고 정상수는 처음 자리, 바로 시작 화면
document.getElementById("restart").addEventListener("click", (e) => { e.stopPropagation(); restartToTitle(); });
function restartToTitle() {
  if (!assetsReady) return location.reload();
  sfx.radioOff(); sfx.musicOff(); sfx.engineStop(); sfx.stopLine(); sfx.siren(0);
  musicEmote = null;
  // 정상수: 차 · 문 여닫기 · 동작을 끊고 처음 자리로 (버릴 차를 건드리지 않게 차부터 뗀다)
  player.seq = null; player.vehicle = null; player.emote = null; player.act = null; player.queued = null; player.setCrouch(false);
  player.respawn();
  // 사람 · 차 · 가로등 · 경찰을 통째로 새로 (대화 말풍선 칸도)
  talk.el?.remove();
  scene.remove(sysRoot);
  buildSystems();
  npcs.attachBodies(); vehicles.attachDrivers(makeBody); vehicles.attachModels();
  // 화면 정리
  policeUI.stars(0); flashEl.style.opacity = 0;
  radioUI.on = false; radioUI.tune = false; radioEl.classList.remove("on", "tuning");
  promptHTML = ""; promptEl.innerHTML = ""; promptEl.classList.remove("on");
  toastT = 0; toastEl.classList.remove("on");
  for (const k in keys) keys[k] = false;
  started = false; paused = false;
  pauseEl.hidden = true; hud.hidden = true; startEl.hidden = false;   // 시작 화면 글자 애니메이션도 처음부터
  // 시작 화면 뒤 장면 (경찰이 테이저건 쏘기) 다시
  Object.assign(TITLE, { base: null, t: 0, phase: "rest", pt: 1.0, at: 0 });
  titleCop = makeTitleCop(scene);
  sfx.setPaused(true);
}
document.addEventListener("pointerlockchange", () => {
  if (!locked() && started && !TEST) { paused = true; pauseEl.hidden = false; for (const k in keys) keys[k] = false; sfx.setPaused(true); }
});

addEventListener("keydown", (e) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(e.code)) e.preventDefault();
  if (!started || paused) return;
  if (intro.on) { if (e.code !== "Escape") intro.skip(); return; }   // 아무 키나 누르면 인트로 건너뜀
  keys[e.code] = true;
  if (e.repeat) return;
  if (/^Digit[1-9]$/.test(e.code) && !player.vehicle) {
    const em = player.startEmote(+e.code.slice(5));
    if (em) toast(`이모션 ${e.code.slice(5)} · ${em.label}`);
  }
  if (e.code === "KeyM") toast(sfx.toggleMute() ? "소리 끔" : "소리 켬");
  if (e.code === "KeyH") document.getElementById("hint").classList.toggle("off");
  if (e.code === "BracketLeft" || e.code === "BracketRight") {
    player.setSens(player.sens * (e.code === "BracketLeft" ? 0.85 : 1 / 0.85));
    toast(`마우스 감도 ${player.sens.toFixed(2)}`);
    showSens();
  }
  if (e.code === "KeyF") {
    if (player.seq) return;   // 문 열고 타는 · 내리는 중
    if (player.vehicle) player.exitVehicle();
    else {
      const v = vehicles.nearest(player.feet());
      if (v) { const stolen = v.driver === "npc"; player.beginEnter(v, npcs); if (stolen || v.kind === "police") police.crime("carjack"); toast((stolen ? "차를 뺏었다!" : v.kind === "bike" ? "오토바이 탑승" : "차 탑승") + "  ·  R 키: 라디오 켜기", 3); }
    }
  }
  if (e.code === "KeyR" && player.vehicle && !player.seq) {
    if (sfx.radioPlaying()) { sfx.radioOff(); toast("라디오 끔"); }
    else if (sfx.radioOn()) toast("📻 라디오 켬");
  }
});
addEventListener("keyup", (e) => { keys[e.code] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
addEventListener("mousemove", (e) => { if (started && !paused && (locked() || TEST)) player.look(e.movementX, e.movementY); });
renderer.domElement.addEventListener("mousedown", (e) => {
  if (!started || paused) return;
  if (!locked() && !TEST) return begin();
  if (intro.on) return intro.skip();
  if (player.vehicle) return;   // 운전 중에는 때리지 않음
  if (e.button === 0) player.attack("punch");
  if (e.button === 2) player.attack("capo");
});
addEventListener("contextmenu", (e) => e.preventDefault());

// ── 매 프레임 ──
// 6번 "L을 가져가" 를 추는 동안만 춤 영상 소리 (새로 누르면 처음부터, 움직이거나 다른 걸 하면 끔)
let musicEmote = null;
function emoteMusic() {
  const e = player.emote && player.emote.name === "ltakeit" ? player.emote : null;
  if (e === musicEmote) return;
  musicEmote = e;
  if (e) sfx.musicOn("emote_ltakeit"); else sfx.musicOff();
}
function step(dt) {
  player.update(dt, keys);
  emoteMusic();
  updateScenery(camera.position);
  vehicles.update(dt, player, keys, npcs);
  if (player.vehicle && !player.seq) player.afterVehicles(dt);   // 차가 움직인 뒤 정상수 · 카메라 자리
  police.update(dt);
  if (lamps) {
    const people = [];
    if (!player.vehicle) people.push({ p: player.feet(), r: 0.35, push: (x, z) => player.push(x, z) });
    for (const n of [...npcs.list, ...police.targets()]) if (n.alive) people.push({ p: n.feet(), r: 0.32, push: (x, z) => n.col.translate(new THREE.Vector3(x, 0, z)) });
    lamps.update(dt, vehicles.list, people);
  }
  npcs.update(dt, player, vehicles);
  hintEl.innerHTML = player.vehicle ? HINT_CAR : HINT_FOOT;
  // 화면 가운데 아래 안내: 타고 있으면 R 라디오, 걸어가다 탈 수 있는 차 옆이면 F 타기
  let pr = "";
  if (player.seq) pr = "";
  else if (player.vehicle) pr = `<b>R</b> 라디오 ${sfx.radioPlaying() ? "끄기" : "켜기"}  ·  <b>F</b> 내리기`;
  else { const nv = vehicles.nearest(player.feet()); if (nv) pr = `<b>F</b> ${nv.driver === "npc" ? "운전자 끌어내고 뺏기" : nv.kind === "bike" ? "오토바이 타기" : "차 타기"}`; }
  if (pr !== promptHTML) { promptHTML = pr; promptEl.innerHTML = pr; promptEl.classList.toggle("on", !!pr); }
  talk.update(dt);
  world.update(dt, player.feet());
  // 화면 위 라디오: 켜져 있는 동안 보이고, 처음 지지직 동안은 바늘이 움직임
  const ron = sfx.radioPlaying(), rtune = ron && sfx.radioTuning();
  if (ron !== radioUI.on) { radioUI.on = ron; radioEl.classList.toggle("on", ron); }
  if (rtune !== radioUI.tune) { radioUI.tune = rtune; radioEl.classList.toggle("tuning", rtune); }
}
const radioEl = document.getElementById("radio"), radioUI = { on: false, tune: false };
const hintEl = document.getElementById("hint");
const promptEl = document.getElementById("prompt");
let promptHTML = "";
const HINT_FOOT = hintEl.innerHTML;
const HINT_CAR = "W 가속 · S 브레이크/후진 · A D 방향 · Space 급브레이크 · <b>F 내리기</b> · <b>R 라디오</b> · 마우스 시점 · Esc 멈춤";
const clock = new THREE.Clock();
const fpsEl = document.getElementById("fps");
let fpsN = 0, fpsT = 0;
// ── 시작 화면 뒤 장면 (2026-11-30 사용자) ──
// 경찰이 옆에서 테이저건을 겨눴다가 쏘면 정상수가 부들부들 떨다 쓰러지고 일어남 → 잠깐 쉬고 되풀이.
// 카메라는 둘 옆에서 좌우로 천천히 흔들림 (한 바퀴 돌면 경찰이 정상수를 가려서). 왼쪽은 제목이 덮어 둘을 화면 가운데~오른쪽에
// 값은 콘솔 __title 로 바로 고쳐 볼 수 있다: cop = [정상수 오른쪽, 앞(카메라 반대쪽)] m, shift = 카메라를 오른쪽으로 m, sway = 흔들림 라디안
const TITLE = { cop: [1.9, 1.5], shift: 0.4, sway: 0.2, base: null, t: 0, phase: "rest", pt: 1.0, at: 0 };
window.__title = TITLE;
let titleCop = null;
function titleScene(dt) {
  const P = player;
  if (TITLE.base == null) TITLE.base = P.camYaw;
  TITLE.t += dt;
  P.camYaw = TITLE.base + Math.sin(TITLE.t * 0.13) * TITLE.sway;
  const b = TITLE.base, f = P.feet();
  const right = new THREE.Vector3(Math.cos(b), 0, -Math.sin(b)), fwd = new THREE.Vector3(-Math.sin(b), 0, -Math.cos(b));
  if (titleCop) {
    const cp = f.clone().addScaledVector(right, TITLE.cop[0]).addScaledVector(fwd, TITLE.cop[1]);
    titleCop.place(cp, Math.atan2(f.x - cp.x, f.z - cp.z));
    P.face = P.faceTo = Math.atan2(cp.x - f.x, cp.z - f.z);   // 경찰을 보고 서 있다가 맞음
  }
  if (P.avatar && (titleCop || !TITLE.cop)) {
    TITLE.pt -= dt;
    if (TITLE.phase === "rest" && TITLE.pt <= 0 && !P.stunned) { TITLE.phase = "aim"; TITLE.at = 0; }
    else if (TITLE.phase === "aim") {
      TITLE.at += dt; titleCop?.aim(Math.min(TITLE.at, TITLE_AIM_S));
      if (TITLE.at >= TITLE_AIM_S) {
        titleCop?.shoot(new THREE.Vector3(f.x, f.y + 1.15, f.z));
        P.stun(4.5);
        TITLE.phase = "hold"; TITLE.pt = 1.3;
      }
    } else if (TITLE.phase === "hold" && TITLE.pt <= 0) { titleCop?.aim(null); TITLE.phase = "down"; }
    else if (TITLE.phase === "down" && !P.stunned) { TITLE.phase = "rest"; TITLE.pt = 1.4; }
  }
  P.update(dt, {});
  titleCop?.update(dt);
  camera.position.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), TITLE.shift);
}
function frame() {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, clock.getDelta());
  fpsN++; fpsT += dt;
  if (fpsT > 0.5) { fpsEl.textContent = Math.round(fpsN / fpsT) + " fps"; fpsN = 0; fpsT = 0; }
  if (toastT > 0 && (toastT -= dt) <= 0) toastEl.classList.remove("on");
  if (started && !paused) {
    if (intro.on) { intro.update(dt); updateScenery(camera.position); }
    else {
      if (hitStop > 0) { hitStop -= dt; dt *= 0.08; }
      step(dt);
    }
  } else if (!started) {
    // 시작 화면 뒤: 정상수 둘레를 천천히 도는 카메라
    titleScene(dt);
    world.update(dt, player.feet());
  }
  composer.render();
}
frame();

if (TEST) {
  fpsEl.hidden = false;
  window.__sangsu = { player, keys, step, intro, npcs, talk, vehicles, police, world, lamps, camera, renderer, scene, begin, render: () => composer.render(), bloom, composer, updateScenery };
  begin();
}
