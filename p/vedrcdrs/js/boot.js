// 맨 먼저 실행 (main.js 의 첫 import): 게임 파일 받을 곳 · 받은 용량 세기 (2026-12-11 배포 준비, GTA 정상수 버전의 boot.js 를 가져옴)
//
// 1) 게임 파일(assets/...)을 받을 곳. 비워 두면 이 페이지와 같은 곳.
//    배포하면 tools/export_site.py 가 index.html 의 <meta name="asset-base"> 에 jsDelivr 커밋 고정 주소를 적는다
//    (gangmini.com 은 국내 일부 통신사에서 매우 느림). 코드는 그대로 "assets/..." 를 쓰고 여기서 바꿔 준다:
//    three.js 로더(GLB · 그림)는 DefaultLoadingManager 의 URL 바꾸기, 그냥 fetch(소리 · json · 동작)는 fetch 감싸기
// 2) 불러오는 중 막대 (2026-12-11 사용자: 받는 용량 전부로): fetch 로 받는 바이트를 다 센다 (캐릭터 · 경기장 · 빛 지도 · 소리 · 동작 · 소품).
//    전체 크기는 assets/manifest.json 의 bytes (tools/asset_bytes.py 가 적음)
import * as THREE from "three";

export const ASSET_BASE = (document.querySelector('meta[name="asset-base"]') || {}).content || "";
const fix = (u) => (ASSET_BASE && typeof u === "string" && u.startsWith("assets/") ? ASSET_BASE + u : u);
THREE.DefaultLoadingManager.setURLModifier(fix);

// got: 받은 바이트, total: 받을 전체 바이트, onChange: 화면 글자 바꾸기 (main.js 가 넣음)
export const load = { got: 0, total: 0, done: false, onChange: null };
let lastTell = 0;
const tell = (force) => {
  const now = performance.now();
  if (load.done || (!force && now - lastTell < 80)) return;
  lastTell = now;
  load.onChange?.(load.got, load.total);
};

const _fetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  if (typeof input === "string") input = fix(input);
  const res = await _fetch(input, init);
  const url = typeof input === "string" ? input : input.url;
  if (load.done || !/assets\//.test(url) || /manifest\.json/.test(url) || !res.body || !window.TransformStream) return res;
  const counted = res.body.pipeThrough(new TransformStream({ transform(chunk, ctl) { load.got += chunk.byteLength; tell(); ctl.enqueue(chunk); } }));
  return new Response(counted, { status: res.status, statusText: res.statusText, headers: res.headers });
};
// manifest.json 은 늘 이 페이지와 같은 곳에서, 캐시 없이 (파일 목록 · 전체 크기)
_fetch("assets/manifest.json", { cache: "no-cache" }).then((r) => r.json()).then((m) => { load.total = m.bytes || 0; tell(true); }).catch(() => {});
