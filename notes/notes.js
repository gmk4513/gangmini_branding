/* =========================================================================
   기록 목록. 글을 추가할 때 고치는 곳은 여기 하나입니다.

   새 글을 올릴 때:
   1. notes/<slug>/index.html 을 만든다 (글 본문)
   2. 아래 배열 맨 위에 한 덩어리 추가한다
   3. git push → 1~2분 뒤 자동 반영

   slug  주소가 된다. 영문 소문자·숫자·하이픈만.
         → gangmini.com/notes/expo-stack/
   cat   카테고리. 하나만. 아래 CATS에 없는 값을 쓰면 칩이 안 생긴다.
   tags  태그. 여러 개. 자유롭게 늘려도 된다.
   date  "YYYY-MM-DD" 고정. 정렬에 쓰인다.
   desc  목록에 보이는 한 줄. 글을 안 열어도 뭔지 알게 쓴다.
   mine  내가 만든 것과 직접 엮인 글이면 true. 목록에서 표시가 붙는다.
   ========================================================================= */

/* 카테고리는 적게 유지한다. 늘어나면 필터가 아니라 목록이 된다.
   순서가 화면에 그대로 나온다. */
const CATS = [
  { id: "stack",   label: "스택",   note: "내가 쓴 프레임워크와 도구" },
  { id: "money",   label: "수익화", note: "결제·구독이 실제로 도는 구조" },
];
/* 이론·용어·직무·쓰임새는 /learn/learn.js 로 옮겼다. 만든 것과 엮인 글은 여기, 공부한 것은 거기. */

const NOTES = [

  {
    slug: "home-alone-winter",
    title: "나 홀로 집에 · 겨울밤 — 케빈이 되어 도둑 둘을 골탕 먹이는 3D 게임",
    desc: "크리스마스 밤, 해리와 마브를 함정 · 눈뭉치 · 공기총으로 골탕 먹인다. ChatGPT 로 세운 4.0 을 Claude Code 로 옮겨 렉을 반으로, Mixamo 동작 옮기기, 계단 구멍 순간이동, 꿈틀대던 말리 아저씨, 강체로 넘어지는 사다리, 받은 만큼 차는 로딩 막대, 게임 코드까지 jsDelivr 로.",
    date: "2026-12-20",
    cat: "stack",
    tags: ["Three.js", "WebGL", "ChatGPT", "Claude Code", "Blender", "조명 굽기", "Tripo", "Mixamo", "리타게팅", "IK", "강체 물리", "길찾기", "성능 최적화", "esbuild", "jsDelivr", "Cloudflare Pages", "리틀리"],
    mine: true,
  },

  {
    slug: "kc-daejeon",
    title: "KC대전 — 나우아임영 vs 김하온, 태그 교대 3D 대전 격투",
    desc: "KC 멤버 넷이 둘씩 태그 교대로 싸운다. 3면도에서 뽑은 Tripo 모델 여섯, 골반이 120° 돌아가던 Mixamo 동작 옮기기, 얼굴 속으로 들어가던 경동맥 키스 손가락, CPU 로 23분 구운 경기장, 노래 박자에 묶은 휘민 춤, NORMAL · HARD 컴퓨터, jsDelivr 403 까지.",
    date: "2026-12-13",
    cat: "stack",
    tags: ["Three.js", "WebGL", "Tripo", "Mixamo", "DeepMotion", "리타게팅", "IK", "Blender", "조명 굽기", "meshopt", "게임 AI", "Web Audio API", "jsDelivr", "Cloudflare Pages", "리틀리"],
    mine: true,
  },

  {
    slug: "gta-busan",
    title: "GTA in Busan with 정상수 — 노을 지는 광안리를 누비는 3D 오픈월드",
    desc: "래퍼 정상수가 노을 진 광안리를 누빈다. Blender 스크립트로 지은 휜 해변과 광안대교, 세 번에 나눠 구운 조명, 문을 떼어 여는 차와 바퀴 네 점 서스펜션, 수배 별과 테이저건, 영상에서 뽑은 춤, 소리 시계로 맞춘 대사, 처음부터 jsDelivr 로 받는 63MB 까지.",
    date: "2026-12-13",
    cat: "stack",
    tags: ["Three.js", "WebGL", "Blender", "조명 굽기", "Tripo", "Mixamo", "DeepMotion", "Fish Audio", "Web Audio API", "차량 물리", "jsDelivr", "Cloudflare Pages", "리틀리"],
    mine: true,
  },

  {
    slug: "pov-tag",
    title: "POV 술래잡기 — 3층 건물에 숨은 셋을 잡는 3D 술래잡기",
    desc: "라프산두가 3층 건물에 숨은 제프리화이트·메이슨홈·키드밀리를 잡는다. 글자 설계도 하나로 만든 건물, Blender 로 구운 조명, 방에 들어와야 도망가는 AI, Mixamo 동작 옮겨 붙이기, 지지직 순간이동 버그, 34%에서 멈추던 로딩, 프레임 단위로 찍은 릴스까지.",
    date: "2026-11-16",
    cat: "stack",
    tags: ["Three.js", "WebGL", "Blender", "조명 굽기", "Tripo", "Mixamo", "glTF", "Draco", "길찾기", "jsDelivr", "ffmpeg", "Node.js", "Fly.io", "Cloudflare Pages", "리틀리"],
    mine: true,
  },

  {
    slug: "viceversa-chase",
    title: "바이스벌사의 보이스발사 — 경찰차를 피해 몇 초 버티나, 3D 추격 게임",
    desc: "페라리 탄 바이스벌사가 경찰차 7대를 피해 달린다. 그림 좌표를 그대로 옮긴 1km 동네, 경찰 길찾기와 각도별 돌진, '갇혔다'를 정의하기, 다섯 번 바꾼 경찰 속도, 분수를 넘는 원형 점프대, 폰 화면까지.",
    date: "2026-11-09",
    cat: "stack",
    tags: ["Three.js", "WebGL", "Web Audio API", "Tripo", "glTF", "길찾기", "헤드리스 Chrome", "Node.js", "Fly.io", "Cloudflare Pages", "리틀리"],
    mine: true,
  },

  {
    slug: "gamst-shotgun",
    title: "감스트의 뽀또 샷건치기 — 사진 몇 장으로 만든 책상 내려치기 게임",
    desc: "주먹으로 책상을 내려쳐 뽀또를 부수는 2D 게임. 그림을 통째로 갈아 끼워 움직이게 하기, 주먹이 닿는 순간의 판정, 점수 대신 입력을 보내는 순위표, 겹치지 않는 대사와 카드 영상, 갑자기 사라진 소리까지.",
    date: "2026-11-03",
    cat: "stack",
    tags: ["Canvas", "Web Audio API", "결정론적 시뮬레이션", "OpenCV", "Python", "Node.js", "Fly.io", "Cloudflare Pages", "리틀리"],
    mine: true,
  },

  {
    slug: "gamst-scooter",
    title: "감스트의 전동 스쿠터 라이딩 — 동네 사람에게 길을 묻는 3D 웹 게임",
    desc: "AI 로 만든 3D 주인공을 스쿠터에 앉혀 동네를 달리게. 얼굴은 두고 몸만 고치기, 두 사람을 같이 잡는 대화 카메라, 귀 아프지 않은 엔진 합성음, 아이폰에서만 안 나던 목소리, DM 으로만 나눠 준 링크까지.",
    date: "2026-10-28",
    cat: "stack",
    tags: ["Three.js", "WebGL", "Web Audio API", "Tripo", "glTF", "Python", "Cloudflare Pages", "리틀리"],
    mine: true,
  },

  {
    slug: "rhyme-play",
    title: "라임놀이 — 박자에 맞춰 한글을 던져 주는 프리스타일 랩 게임",
    desc: "비트 위로 단어·모음·제시어·초성이 떨어진다. 소리 시계 하나로 맞춘 박자, 한글을 쪼개 만든 라임 문제, 코드로 만든 찐 힙합 비트, 아이폰에서만 나던 문제들까지.",
    date: "2026-10-20",
    cat: "stack",
    tags: ["Web Audio API", "JavaScript", "한글 자모 분해", "헤드리스 Chrome", "ffmpeg", "Cloudflare Pages", "Fly.io"],
    mine: true,
  },

  {
    slug: "bumpercar-2026",
    title: "범퍼카 2026 — 그림 세 장으로 3D 범퍼카 게임 만들기",
    desc: "도트 캐릭터를 3D 로 태워 서로 들이받게. 그대로는 못 쓰는 AI 3D 모델 고치기, 판이 끝나게 하는 박기의 물리, 다섯 번 고친 철창 속 얼굴, 빈 화면처럼 보이던 첫 접속까지.",
    date: "2026-10-14",
    cat: "stack",
    tags: ["Three.js", "WebGL", "Tripo", "glTF", "Python", "Cloudflare Pages", "Fly.io"],
    mine: true,
  },

  {
    slug: "bfree-desktop-pet",
    title: "학사모 비프리 데스크톱 펫 — 바탕화면에 캐릭터를 살게 하기",
    desc: "모니터만 한 투명 창 하나로 바탕화면에 사는 캐릭터를. 클릭 통과, 키보드 소유권, 맥 없이 맥 검증하기까지.",
    date: "2026-10-07",
    cat: "stack",
    tags: ["Tauri", "Rust", "WebView", "GitHub Actions", "macOS"],
    mine: true,
  },

  {
    slug: "school-diary-stack",
    title: "학창시절 다이어리 — 무엇으로, 어떻게 만들었나",
    desc: "앱 하나를 두 스토어에 올리기까지. 세 번 갈아엎은 줄공책 입력, 데이터를 깨뜨리는 규칙들, 한 번 반려된 심사, 서버가 딱 하나인 이유.",
    date: "2026-09-23",
    cat: "stack",
    tags: ["Expo", "React Native", "Skia", "SQLite", "RevenueCat", "Vercel", "네이티브 모듈"],
    mine: true,
  },

  {
    slug: "bfree-construction",
    title: "학사모 비프리의 아파트 건설현장 — 버튼 두 개짜리 무한 계단",
    desc: "빌드 없는 캔버스 게임과, 남는 서버에 얹은 순위표. 폰에서만 생기는 문제들과 요청 한 번에 서버가 죽은 이야기까지.",
    date: "2026-09-11",
    cat: "stack",
    tags: ["Canvas", "JavaScript", "Node.js", "Fly.io", "Cloudflare Pages"],
    mine: true,
  },

  {
    slug: "snake-pet",
    title: "Snake Pet — 사진 속 뱀을 바탕화면에 풀어놓기",
    desc: "사진에서 벗겨 낸 뱀 피부를 척추에 입혀 화면 위를 기어다니게. 브라우저 프로토타입에서 Tauri 앱까지, 클릭 통과의 닭과 달걀 문제와 유휴 CPU 0.8%.",
    date: "2026-09-07",
    cat: "stack",
    tags: ["Tauri", "Rust", "Canvas", "WebView", "Claude Design"],
    mine: true,
  },

  {
    slug: "bamti-bomb",
    title: "Bamti Bomb — 서버가 판정하지 않는 온라인 대전",
    desc: "껌으로 붙여 잡는 2인 대전 게임. 기획서의 서버 권위를 버리고 방장 권위 + WebRTC 직통 + 소유권 분할로 간 이유와, 재 보고 뺀 것들.",
    date: "2026-08-19",
    cat: "stack",
    tags: ["WebRTC", "WebSocket", "Node.js", "Fly.io", "JavaScript", "Claude Design"],
    mine: true,
  },

];
