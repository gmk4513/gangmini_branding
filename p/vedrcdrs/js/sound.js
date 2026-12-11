// 소리: 효과음(Web Audio 로 바로 만듦) + 노래 조각 · 배경음악(assets/sound/*.mp3)
// 다른 소리(노래 조각)가 나오는 동안은 배경음악을 줄인다 (CLAUDE.md '소리')
const BGM_VOL = 0.42, BGM_DUCK = 0.1, CLIP_VOL = 1.0;
const BGM_SKIP = 2.95;   // AH 파일 앞 3초가 소리 없음 → 건너뛰고 시작 · 되풀이 (2026-12-08 사용자: 카운트다운 끝날 때쯤에야 노래가 들림)
const CLIPS = ["bgm_ah", "super_kcharon", "super_bee", "super_nowimyoung", "eungseok", "taunt_sikk", "yarr"];
const FX = ["hit_body", "hit_hard"];   // 타격음 파일 (GTA 정상수 버전에서 쓴 Mixkit 2개, 2026-12-08 사용자)

let ctx = null, master = null, sfxGain = null, bgmGain = null, bgmMute = null, clipGain = null, noiseBuf = null;
// 배경음악 켜기 · 끄기 (2026-12-10 사용자). 고른 것은 다음에 열어도 그대로
let bgmOn = localStorage.getItem("kc_bgm") !== "off";
const buf = {};
let bgmSrc = null, bgmWanted = false, ducks = 0, bgmT0 = 0;
const live = new Set();
let lastHit = "";

function ensure() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  sfxGain = ctx.createGain(); sfxGain.gain.value = 0.8; sfxGain.connect(master);
  bgmMute = ctx.createGain(); bgmMute.gain.value = bgmOn ? 1 : 0; bgmMute.connect(master);
  bgmGain = ctx.createGain(); bgmGain.gain.value = BGM_VOL; bgmGain.connect(bgmMute);
  clipGain = ctx.createGain(); clipGain.gain.value = CLIP_VOL; clipGain.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

// 페이지를 열자마자 받아서 풀어 둔다 (소리는 첫 키 · 클릭 뒤에 켜짐)
export const loaded = (async () => {
  if (window.MOBILE) return;   // 휴대폰 안내 화면에선 안 받음
  ensure();
  await Promise.all([...CLIPS, ...FX].map(async (n) => {
    try {
      const r = await fetch(`assets/sound/${n}.mp3`);
      buf[n] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch (e) { console.warn("[sound] 못 읽음", n, e); }
  }));
  if (bgmWanted) startBgm();
})();

export function initAudio() {
  ensure();
  if (ctx.state === "suspended" && !held) ctx.resume();
}
let held = false;
// 멈춤 화면 · 탭이 뒤로 가면 모든 소리를 그 자리에서 멈춤
export function setPaused(p) { held = p; if (!ctx) return; if (p) ctx.suspend(); else ctx.resume(); }

export const clipLength = (n) => buf[n]?.duration ?? 0;

// ── 배경음악 ──
export const isBgmOn = () => bgmOn;
export function setBgmOn(on) {
  bgmOn = on;
  localStorage.setItem("kc_bgm", on ? "on" : "off");
  if (bgmMute) bgmMute.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.08);
}
export function startBgm() {
  bgmWanted = true;
  if (bgmSrc || !buf.bgm_ah) return;
  bgmSrc = ctx.createBufferSource();
  bgmSrc.buffer = buf.bgm_ah; bgmSrc.loop = true;
  bgmSrc.loopStart = BGM_SKIP; bgmSrc.loopEnd = buf.bgm_ah.duration;
  bgmSrc.connect(bgmGain);
  bgmSrc.start(0, BGM_SKIP);
  bgmT0 = ctx.currentTime;
}
// 지금 배경음악이 노래의 몇 초를 틀고 있는지 (안 틀었으면 null). 멈춤이면 소리와 함께 멈춤 — 휘민 춤 박자 맞추기에 씀
export function bgmTime() {
  if (!bgmSrc || !ctx || ctx.state !== "running" && !held) return null;
  const span = buf.bgm_ah.duration - BGM_SKIP;
  const t = ctx.currentTime - bgmT0 - (ctx.outputLatency || ctx.baseLatency || 0);
  return BGM_SKIP + (((t % span) + span) % span);
}
function duck(on) {
  ducks = Math.max(0, ducks + (on ? 1 : -1));
  const t = ctx.currentTime;
  bgmGain.gain.cancelScheduledValues(t);
  bgmGain.gain.setTargetAtTime(ducks > 0 ? BGM_DUCK : BGM_VOL, t, ducks > 0 ? 0.06 : 0.35);
}

// ── 노래 조각 · 목소리 ── 돌려주는 것: { stop(fade초), playing() }
// 노래 조각은 한 번에 하나: 새 조각이 시작되면 나오던 조각은 멈춤 (2026-12-08 사용자: 식케이 등장 소리 · 필살기 소리가 겹치면 뒤에 시작된 것만)
export function playClip(name, { duckBgm = true, vol = 1 } = {}) {
  ensure();
  const b = buf[name];
  if (!b) return { stop() {}, playing: () => false };
  for (const h of [...live]) h.stop(0.08);
  const src = ctx.createBufferSource();
  src.buffer = b;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(g).connect(clipGain);
  let on = true;
  if (duckBgm) duck(true);
  const h = {
    stop(fade = 0) {
      if (!on) return;
      try {
        if (fade > 0 && ctx.state === "running") { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + fade); src.stop(t + fade + 0.02); }
        else src.stop();
      } catch {}
      live.delete(h);
    },
    playing: () => on && live.has(h),
  };
  src.onended = () => { if (!on) return; on = false; live.delete(h); if (duckBgm) duck(false); };
  live.add(h);
  src.start();
  return h;
}
export function stopClips() { for (const h of [...live]) h.stop(); }

// ── 효과음 ──
function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function noise(t, dur, type, f0, f1, q, peak) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); env(g, t, 0.004, peak, dur);
  s.connect(f).connect(g).connect(sfxGain);
  s.start(t, Math.random() * 0.5, dur + 0.05);
}
function tone(t, dur, type, f0, f1, peak) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); env(g, t, 0.003, peak, dur);
  o.connect(g).connect(sfxGain);
  o.start(t); o.stop(t + dur + 0.05);
}
const ok = () => ctx && ctx.state === "running";

export const sfx = {
  whoosh(power = 1) { if (!ok()) return; noise(ctx.currentTime, 0.13 + power * 0.03, "bandpass", 900, 2600, 1.4, 0.18); },
  // 때렸을 때: Mixkit 'Body punch quick hit' · 'Hard and quick punch' 를 섞어 씀. 센 공격(k ≥ 1)은 hard 를 더 자주, 같은 소리 연달아 줄임, 빠르기 0.92~1.08
  hit(k = 0.5) {
    if (!ok()) return;
    if (buf.hit_body && buf.hit_hard) {
      let n = Math.random() < (k >= 1 ? 0.7 : 0.35) ? "hit_hard" : "hit_body";
      if (n === lastHit && Math.random() < 0.5) n = n === "hit_hard" ? "hit_body" : "hit_hard";
      lastHit = n;
      const s = ctx.createBufferSource(); s.buffer = buf[n];
      s.playbackRate.value = 0.92 + Math.random() * 0.16;
      const g = ctx.createGain(); g.gain.value = Math.min(1.2, 0.75 + k * 0.3);
      s.connect(g).connect(sfxGain); s.start();
      return;
    }
    const t = ctx.currentTime;
    tone(t, 0.12 + k * 0.08, "sine", 150 + 40 * k, 45, 0.9);
    noise(t, 0.07 + k * 0.05, "lowpass", 3500, 600, 0.8, 0.55 + k * 0.25);
    noise(t, 0.03, "highpass", 4000, 2500, 0.7, 0.25);
  },
  block() {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.06, "square", 720, 380, 0.12);
    noise(t, 0.05, "bandpass", 2400, 1600, 3, 0.4);
  },
  land() { if (!ok()) return; noise(ctx.currentTime, 0.08, "lowpass", 600, 150, 0.7, 0.25); },
  thud() {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.25, "sine", 90, 35, 0.7);
    noise(t, 0.2, "lowpass", 900, 120, 0.7, 0.45);
  },
  roll() { if (!ok()) return; noise(ctx.currentTime, 0.3, "lowpass", 900, 300, 0.6, 0.18); },
  ko() {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.8, "sine", 120, 30, 1.0);
    noise(t, 0.6, "lowpass", 2000, 80, 0.7, 0.6);
  },
  superStart() {
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.45, "bandpass", 300, 5000, 2, 0.35);
    tone(t, 0.4, "sawtooth", 110, 440, 0.12);
  },
  // 필살기 공간으로 들어갈 때 '우웅'
  warp() {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.7, "sine", 60, 180, 0.5);
    noise(t, 0.6, "bandpass", 200, 3000, 1.5, 0.3);
  },
  tag() { if (!ok()) return; noise(ctx.currentTime, 0.18, "bandpass", 2500, 700, 1.2, 0.2); },
  // NO Featuring 전광판 '두둥' (2026-12-10): 낮게 깔리는 북 두 번 (0.42초 간격, 둘째가 더 크고 김)
  dudung() {
    if (!ok()) return;
    const t = ctx.currentTime;
    for (const [dt, k] of [[0, 0.8], [0.42, 1.15]]) {
      tone(t + dt, 0.55 * k, "sine", 95, 38, 0.95 * k);
      tone(t + dt, 0.25 * k, "triangle", 190, 70, 0.3 * k);
      noise(t + dt, 0.18 * k, "lowpass", 1800, 120, 0.8, 0.55 * k);
      noise(t + dt + 0.02, 0.9 * k, "lowpass", 400, 60, 0.5, 0.12 * k);   // 울림
    }
  },
  stamp() {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.18, "square", 220, 110, 0.12);
    noise(t, 0.12, "lowpass", 2500, 300, 0.8, 0.35);
  },
  // 꿀벌이 화면 벽에 '팅' 튕길 때
  ping(k = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, f = 1700 + Math.random() * 500;
    tone(t, 0.09, "sine", f, f * 1.35, 0.13 * k);
    tone(t, 0.05, "triangle", f * 2.1, f * 2.4, 0.05 * k);
  },
  // 꿀벌 붕붕 (날아들 때)
  buzz(dur = 0.5) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = 210 + Math.random() * 40;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 38; const lg = ctx.createGain(); lg.gain.value = 18;
    lfo.connect(lg).connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 1.2;
    const g = ctx.createGain(); env(g, t, 0.05, 0.07, dur);
    o.connect(f).connect(g).connect(sfxGain);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  },
  // 큰 돌이 날아갈 때 '휘익' · 부딪칠 때 '쿵'
  heave() { if (!ok()) return; noise(ctx.currentTime, 0.5, "bandpass", 300, 1400, 1.0, 0.3); },
  crash() {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.5, "sine", 70, 28, 1.0);
    noise(t, 0.45, "lowpass", 2200, 90, 0.7, 0.8);
    noise(t + 0.03, 0.3, "bandpass", 1200, 400, 1.5, 0.35);
  },
  ui() { if (!ok()) return; tone(ctx.currentTime, 0.06, "square", 880, 880, 0.06); },
};
