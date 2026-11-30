// 소리. 휙 · 퍽 같은 효과음은 Web Audio 로 바로 만들고, 정상수 대사 · 효과음은 assets/sound/*.mp3
let ctx = null, master = null, noise = null, muted = false;
let started = false;
const buffers = {};
let lineSrc = null;

// 소리 장치 만들기 (처음엔 멈춘 상태 — 파일을 미리 풀어 둘 수 있다). 소리는 클릭 뒤 init() 에서 켜진다
function ensure() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function init() {
  ensure();
  started = true;
  if (ctx.state === "suspended") ctx.resume();
}
// 게임을 멈추거나(Esc) 탭이 뒤로 가면 모든 소리를 그 자리에서 일시정지, 돌아오면 이어서 (2026-11-25 사용자)
let held = false;
function applyHold() {
  if (!ctx || !started) return;
  if (held || document.hidden) ctx.suspend(); else ctx.resume();
}
export function setPaused(p) { held = p; applyHold(); }
// 소리 시계 (초). 소리 장치가 돌고 있을 때만 — 멈춤 · 탭 뒤로 가면 같이 멈춘다 (talk.js 가 대답 시점을 잴 때)
export const clock = () => (ctx && started && ctx.state === "running" ? ctx.currentTime : null);
document.addEventListener("visibilitychange", applyHold);

// { 이름: 주소 } 를 받아서 풀어 둔다
export async function loadSounds(map) {
  ensure();
  await Promise.all(Object.entries(map).map(async ([k, url]) => {
    try {
      const r = await fetch(url);
      buffers[k] = await ctx.decodeAudioData(await r.arrayBuffer());
      buffers[k].loud = loudness(buffers[k]);
    } catch (e) { console.warn("[sound] 못 읽음", k, e); }
  }));
}
// 소리 크기 (말하는 부분만의 RMS — 조용한 앞뒤는 뺌)
function loudness(b) {
  const d = b.getChannelData(0);
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] * d[i]; if (v > 1e-4) { sum += v; n++; } }
  return n ? Math.sqrt(sum / n) : 0;
}
// 대화 소리 크기를 NPC 목소리 평균에 맞춤 (2026-11-26 사용자: 정상수 대답이 NPC 목소리와 크기가 달라서)
let talkTarget = 0;
function talkGain(k) {
  if (!/^(npc\d|line\d)/.test(k)) return 1;
  if (!talkTarget) {
    const ls = Object.keys(buffers).filter((n) => /^npc\d/.test(n)).map((n) => buffers[n].loud).filter((x) => x > 0);
    talkTarget = ls.length ? ls.reduce((a, b) => a + b, 0) / ls.length : 0.1;
  }
  const l = buffers[k].loud;
  return l > 0 ? Math.max(0.4, Math.min(3, talkTarget / l)) : 1;
}
// 대사 한 줄 (앞 대사는 끊는다). 길이(초)를 돌려준다
export function playLine(k, vol = 1) {
  stopLine();
  const b = buffers[k];
  if (!b || !started) return b ? b.duration : 0;
  const s = ctx.createBufferSource();
  s.buffer = b;
  const g = ctx.createGain(); g.gain.value = vol * talkGain(k);
  s.connect(g).connect(master);
  s.start();
  lineSrc = s;
  s.onended = () => { if (lineSrc === s) lineSrc = null; };
  return b.duration;
}
// 효과음 파일 한 번 (rate = 빠르기 · 음높이)
export function playFx(k, vol = 1, rate = 1) {
  const b = buffers[k];
  if (!b || !started) return;
  const s = ctx.createBufferSource();
  s.buffer = b; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol;
  s.connect(g).connect(master);
  s.start();
}
// 발소리: step0~5 중 바로 앞과 다른 것을 골라 빠르기를 살짝 바꿔서 (숨바꼭질 게임과 같은 방식)
let stepN = 0;
export function step(vol = 0.4) {
  stepN = (stepN + 1 + Math.floor(Math.random() * 5)) % 6;
  playFx("step" + stepN, vol, 0.94 + Math.random() * 0.12);
}
// 라디오 (명사수, 되풀이). 차에서 R 로 켜고 끄고, 내리면 꺼진다
// (2026-11-26 사용자) 켜면 옛날 라디오처럼 지지직 → 노래. 지지직 = 띠를 거른 잡음 + 툭툭 튀는 소리 + 주파수 맞추는 삐~ 소리 (만든 소리)
let radioSrc = null, radioStatic = [], radioAt = 0, radioGain = null;
export const RADIO_TUNE = 1.3;
export const radioPlaying = () => !!radioSrc;
export const radioTuning = () => !!radioSrc && ctx.currentTime < radioAt;   // 지지직 중
export function radioOn() {
  const b = buffers.radio_myeongsasu;
  if (!started || radioSrc || !b) return false;
  const t = ctx.currentTime, T = RADIO_TUNE;
  // 잡음
  const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2200; bp.Q.value = 0.6;
  const ng = ctx.createGain(); ng.gain.value = 0;
  n.connect(bp).connect(ng).connect(master);
  ng.gain.setValueAtTime(0, t);
  ng.gain.linearRampToValueAtTime(0.22, t + 0.05);
  // 툭툭 끊기는 느낌: 잡음 크기를 마구 흔든다
  for (let k = 0.08; k < T; k += 0.045 + Math.random() * 0.05) ng.gain.setValueAtTime(0.06 + Math.random() * 0.24, t + k);
  ng.gain.setValueAtTime(0.18, t + T - 0.25);
  ng.gain.linearRampToValueAtTime(0, t + T + 0.15);
  // 다이얼 돌리는 삐~ 소리 (높은음 → 낮아지다 맞춰지며 사라짐)
  const o = ctx.createOscillator(); o.type = "sine";
  o.frequency.setValueAtTime(3200, t); o.frequency.exponentialRampToValueAtTime(700, t + T * 0.7); o.frequency.exponentialRampToValueAtTime(420, t + T);
  const og = ctx.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.025, t + 0.2); og.gain.linearRampToValueAtTime(0, t + T);
  o.connect(og).connect(master);
  n.start(t); o.start(t); n.stop(t + T + 0.2); o.stop(t + T + 0.05);
  radioStatic = [n, o];
  // 노래는 지지직 끝날 무렵 작게 시작해서 커진다
  const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t + T - 0.3); g.gain.linearRampToValueAtTime(0.55, t + T + 0.5);
  s.connect(g).connect(master); s.start(t + T - 0.3);
  radioSrc = s; radioAt = t + T; radioGain = g;
  return true;
}
// 천천히 줄이며 끄기 (인트로 끝, 2026-11-27)
export function radioFade(sec = 1.5) {
  if (!radioSrc) return;
  const t = ctx.currentTime, s = radioSrc;
  radioGain.gain.cancelScheduledValues(t); radioGain.gain.setValueAtTime(radioGain.gain.value, t); radioGain.gain.linearRampToValueAtTime(0, t + sec);
  try { s.stop(t + sec + 0.05); } catch (e) { }
  for (const x of radioStatic) { try { x.stop(); } catch (e) { } }
  radioStatic = []; radioSrc = null;
}
export function radioOff() {
  for (const x of radioStatic) { try { x.stop(); } catch (e) { } }
  radioStatic = [];
  if (radioSrc) { try { radioSrc.stop(); } catch (e) { } radioSrc = null; }
}
// 이모션 음악 (2026-11-27 사용자: 6번 "L을 가져가" 를 추면 춤 영상 소리를 그대로). 춤과 같이 되풀이, 멈추면 0.15초 만에 줄어들며 끔
let musicSrc = null, musicGain = null;
export const musicPlaying = () => !!musicSrc;
export function musicOn(k, vol = 0.85) {
  musicOff();
  const b = buffers[k];
  if (!b || !started) return;
  const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
  const g = ctx.createGain(); g.gain.value = vol;
  s.connect(g).connect(master); s.start();
  musicSrc = s; musicGain = g;
}
export function musicOff() {
  if (!musicSrc) return;
  const s = musicSrc, t = ctx.currentTime;
  musicGain.gain.setValueAtTime(musicGain.gain.value, t); musicGain.gain.linearRampToValueAtTime(0, t + 0.15);
  try { s.stop(t + 0.16); } catch (e) { }
  musicSrc = null; musicGain = null;
}
// 엔진 소리 (만든 소리): 속도에 따라 음이 올라간다
let eng = null;
export function engineStart(kind) {
  if (!started || eng) return;
  const o = ctx.createOscillator(); o.type = "sawtooth";
  const o2 = ctx.createOscillator(); o2.type = "square";
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 400;
  const g = ctx.createGain(); g.gain.value = 0.0;
  o.connect(f); o2.connect(f); f.connect(g).connect(master);
  o.start(); o2.start();
  g.gain.linearRampToValueAtTime(kind === "bike" ? 0.05 : 0.07, ctx.currentTime + 0.3);
  eng = { o, o2, f, g, base: kind === "bike" ? 55 : 38 };
}
export function engineSet(k) {
  if (!eng) return;
  const t = ctx.currentTime, hz = eng.base + k * eng.base * 2.4;
  eng.o.frequency.setTargetAtTime(hz, t, 0.08);
  eng.o2.frequency.setTargetAtTime(hz * 0.5, t, 0.08);
  eng.f.frequency.setTargetAtTime(300 + k * 900, t, 0.1);
}
export function engineStop() {
  if (!eng) return;
  const e = eng; eng = null;
  e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
  setTimeout(() => { try { e.o.stop(); e.o2.stop(); } catch (x) { } }, 500);
}
// 테이저건 쏘는 '지지직' (만든 소리)
export function taserZap() {
  if (!started) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 6; i++) noiseBurst(t + i * 0.045, 0.04, "highpass", 3000, 5000, 0.12, 2);
  tone(t, 0.25, 1400, 900, 0.05, "square");
}
// 경찰차 사이렌 (만든 소리, 올라갔다 내려가는 소리). vol 0 이면 꺼짐 — 가까운 경찰차 거리로 police.js 가 매 프레임 정한다
let sir = null;
export function siren(vol) {
  if (!started) return;
  if (!sir) {
    if (vol <= 0.001) return;
    const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 850;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.55;
    const lg = ctx.createGain(); lg.gain.value = 330;
    lfo.connect(lg).connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1800;
    const g = ctx.createGain(); g.gain.value = 0;
    o.connect(f).connect(g).connect(master);
    o.start(); lfo.start();
    sir = { o, lfo, g };
  }
  sir.g.gain.setTargetAtTime(vol * 0.05, ctx.currentTime, 0.15);
}
export function stopLine() {
  if (lineSrc) { try { lineSrc.stop(); } catch (e) { } lineSrc = null; }
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.8;
  return muted;
}

function noiseBurst(t, dur, type, f0, f1, vol, q = 0.8) {
  const src = ctx.createBufferSource(); src.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.04, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}
function tone(t, dur, f0, f1, vol, type = "sine") {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

// 팔 · 다리 휘두르는 바람 소리
export function whoosh(power = 1, delay = 0) {
  if (!started) return;
  const t = ctx.currentTime + delay;
  noiseBurst(t, 0.2 + 0.05 * power, "bandpass", 500, 2400, 0.18 * power, 0.9);
}
// 때렸을 때 퍽
// 2026-11-24: Mixkit 'Body punch quick hit' · 'Hard and quick punch' 두 개를 섞어 쓴다 (사용자가 들어보고 고름).
// 센 기술(훅 · 발차기)은 hard 를 더 자주. 파일이 아직 안 풀렸으면 아래 만든 소리로
let lastHit = "";
export function hit(power = 1) {
  if (!started) return;
  if (buffers.hit_body && buffers.hit_hard) {
    let k = Math.random() < (power >= 1.5 ? 0.7 : 0.4) ? "hit_hard" : "hit_body";
    if (k === lastHit && Math.random() < 0.5) k = k === "hit_hard" ? "hit_body" : "hit_hard";   // 같은 소리만 연달아 나지 않게
    lastHit = k;
    playFx(k, Math.min(1, 0.7 + power * 0.2), 0.92 + Math.random() * 0.16);
    return;
  }
  const t = ctx.currentTime;
  tone(t, 0.16, 150, 45, 0.55 * Math.min(1.4, power));
  noiseBurst(t, 0.07, "lowpass", 2200, 600, 0.35 * Math.min(1.4, power), 0.7);
}
// 차가 부딪히는 소리 (만든 소리): 쿵 + 철판 울림, 세게 부딪히면 유리 · 부품 부서지는 소리까지. k = 0~1 세기
export function crash(k = 1) {
  if (!started) return;
  const t = ctx.currentTime;
  tone(t, 0.32, 95, 38, 0.6 * k);
  noiseBurst(t, 0.22 + 0.25 * k, "lowpass", 2200, 180, 0.55 * k, 0.7);
  for (const f of [310, 470, 760, 1190]) tone(t + Math.random() * 0.02, 0.25 + 0.3 * k, f, f * 0.9, 0.05 * k, "triangle");
  if (k > 0.55) for (let i = 0; i < 6; i++) noiseBurst(t + 0.04 + i * 0.035 + Math.random() * 0.02, 0.05, "highpass", 4500, 8000, 0.09 * k, 3);
}
export function jump() {
  if (!started) return;
  noiseBurst(ctx.currentTime, 0.09, "lowpass", 900, 300, 0.08);
}
export function land(k = 0.5) {
  if (!started) return;
  const t = ctx.currentTime;
  tone(t, 0.1, 90, 40, 0.25 * k);
  noiseBurst(t, 0.08, "lowpass", 700, 200, 0.15 * k);
}

// 차 문 (만든 소리): open = 손잡이 딸깍 + 문 풀리는 소리, close = 쾅 닫히는 소리 (2026-11-26)
export function carDoor(kind = "close") {
  if (!started) return;
  const t = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noise;
  const f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.connect(f).connect(g).connect(master);
  if (kind === "open") {
    f.type = "bandpass"; f.frequency.value = 2600; f.Q.value = 2;
    g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    n.start(t); n.stop(t + 0.08);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.type = "sine";
    o.frequency.setValueAtTime(160, t + 0.04); o.frequency.exponentialRampToValueAtTime(90, t + 0.16);
    og.gain.setValueAtTime(0.0, t + 0.04); og.gain.linearRampToValueAtTime(0.18, t + 0.05); og.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(og).connect(master); o.start(t + 0.04); o.stop(t + 0.2);
  } else {
    f.type = "lowpass"; f.frequency.value = 900;
    g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    n.start(t); n.stop(t + 0.25);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.type = "sine";
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    og.gain.setValueAtTime(0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(og).connect(master); o.start(t); o.stop(t + 0.32);
    // 걸쇠 딸깍
    const c = ctx.createBufferSource(); c.buffer = noise;
    const cf = ctx.createBiquadFilter(); cf.type = "highpass"; cf.frequency.value = 3500;
    const cg = ctx.createGain(); cg.gain.setValueAtTime(0.25, t + 0.02); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    c.connect(cf).connect(cg).connect(master); c.start(t + 0.02); c.stop(t + 0.06);
  }
}
