// 맨 먼저 실행 (main.js 의 첫 import): 게임 파일 받을 곳 · 받은 용량 세기 (2026-11-30 배포 준비)
//
// 1) 게임 파일(assets/...)을 받을 곳. 비워 두면 이 페이지와 같은 곳.
//    배포하면 tools/export_site.py 가 index.html 의 <meta name="asset-base"> 에 jsDelivr 커밋 고정 주소를 적는다
//    (gangmini.com 은 국내 일부 통신사에서 20KB/s 로 느렸다 — POV 술래잡기 때 잼). 코드는 그대로 "assets/..." 를 쓰고 여기서 바꿔 준다:
//    three.js 로더(GLB · FBX · 그림)는 DefaultLoadingManager 의 URL 바꾸기, 그냥 fetch(소리 · json)는 fetch 감싸기
// 2) 불러오는 중 막대: fetch 로 받는 바이트를 센다. 전체 크기는 assets/manifest.json 의 bytes (tools/asset_bytes.py 가 적음)
import * as THREE from "three";

export const ASSET_BASE = (document.querySelector('meta[name="asset-base"]') || {}).content || "";
const fix = (u) => (ASSET_BASE && typeof u === "string" && u.startsWith("assets/") ? ASSET_BASE + u : u);
THREE.DefaultLoadingManager.setURLModifier(fix);

export const load = { got: 0, total: 0, done: false, shown: 0, onChange: null };
// 불러오기 화면 (#loading) 막대 · 글자. 다 받기 전에는 시작 화면을 숨긴다 (2026-11-30 사용자: 받는 동안 시작 화면 정상수가 임시 인형으로 보였다)
let lastDraw = 0;
load.onChange = () => {
  const now = performance.now();
  if (load.done || now - lastDraw < 80) return;
  lastDraw = now;
  const frac = load.total ? Math.min(1, load.got / load.total) : 0;
  load.shown = Math.max(load.shown, Math.min(99, Math.round(frac * 100)));
  const bar = document.getElementById("loadBar"), pct = document.getElementById("loadPct");
  if (bar) bar.style.width = load.shown + "%";
  if (pct) pct.textContent = load.shown + "%" + (load.total ? ` · ${(load.got / 1048576).toFixed(1)} / ${(load.total / 1048576).toFixed(1)}MB` : "");
};
// 다 받음 → 불러오기 화면을 걷고 시작 화면을 띄운다 (main.js 가 부름)
export function loadDone(showStart = true) {
  load.done = true;
  document.getElementById("loadBar").style.width = "100%";
  document.getElementById("loadPct").textContent = "100%";
  setTimeout(() => {
    if (showStart) document.getElementById("start").hidden = false;
    document.getElementById("loading").classList.add("gone");
    document.body.classList.add("ready");
  }, 350);
}
const _fetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  if (typeof input === "string") input = fix(input);
  const res = await _fetch(input, init);
  const url = typeof input === "string" ? input : input.url;
  if (load.done || !/assets\//.test(url) || /manifest\.json/.test(url) || !res.body || !window.TransformStream) return res;
  const counted = res.body.pipeThrough(new TransformStream({ transform(chunk, ctl) { load.got += chunk.byteLength; load.onChange?.(); ctl.enqueue(chunk); } }));
  return new Response(counted, { status: res.status, statusText: res.statusText, headers: res.headers });
};
// manifest.json 은 늘 이 페이지와 같은 곳에서, 캐시 없이 (파일 목록 · 전체 크기 · 버전)
_fetch("assets/manifest.json", { cache: "no-cache" }).then((r) => r.json()).then((m) => { load.total = m.bytes || 0; load.onChange?.(); }).catch(() => {});
