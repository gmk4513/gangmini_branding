// 숫자 값 · 캐릭터 · 팀. 정한 이유와 날짜는 CLAUDE.md 에
export const CFG = {
  ROUND_TIME: 90,        // 라운드 시간 (초) — 2026-12-06 60초 → 2026-12-08 사용자 90초
  DMG_SCALE: 0.7,        // 모든 데미지 배율 (2026-12-08 사용자: 너무 빨리 죽지 않게 — 기술 · 필살기 다 0.7배)
  MAX_HP: 1000,
  BENCH_REGEN: 4,        // 쉬고 있는 캐릭터 체력 회복 (초당, 1000 중) — '아주 조금씩'
  SUPER_HITS: 10,        // 필살기 게이지를 채우는 유효타 수
  TAUNT_GAIN: 1.5,       // 도발을 끝까지 하면 유효타 몇 대만큼 차는지
  TAG_COOLDOWN: 2.0,     // 교대 뒤 다시 교대할 수 있을 때까지 (초)
  ROUNDS_TO_WIN: 2,      // 3판 2선승
  ARENA_HALF: 6.5,       // 싸우는 줄의 양쪽 끝 (m)
  GRAVITY: -22,
  JUMP_V: 7.2,
  WALK_F: 2.3,
  WALK_B: 1.7,
  RUN_F: 5.2,       // 앞 방향키 두 번 = 달리기 (2026-12-07 사용자)
  RUN_B: 3.6,       // 뒤 방향키 두 번 = 뒤로 달리기 (달리는 동안은 못 막음)
  DTAP: 0.28,           // 두 번 누르기로 보는 시간(초)
  BUFFER: 0.2,          // 기술 중에 미리 누른 키를 기억하는 시간(초). 지나면 버림 (2026-12-08)
  START_GAP: 1.7,        // 라운드 시작 때 화면 가운데에서 양쪽으로 떨어진 거리
  BODY_R: 0.26,          // 몸 반지름 (서로 겹치지 않게)
};

// 캐릭터마다 규칙 하나씩 (CLAUDE.md '등장인물 규칙')
// reach: 공격 거리 배율 · power: 공격력 배율 · atkSpeed: 공격 빠르기 배율 · speed: 걷기 배율 · jump: 점프 배율
export const CHARS = {
  nowimyoung: {
    name: "나우아임영", en: "NOWIMYOUNG", height: 1.86,
    reach: 1.15, power: 1.0, atkSpeed: 0.96, speed: 1.0, jump: 1.0,
    style: "tall",
    lines: ["힙합은 멋이야 이 XX아", "나는 KC 너는 계집", "키는 160 어린 애지"],
    tagCall: "사장님!!",                          // 나우아임영 → 식케이 교대 때 머리 위 글자 (소리 없음)
    tauntSound: "super_nowimyoung", tauntSoundCut: 0.6,   // 경동맥 키스 도발: '근데 난 카메라가 켜진 것처럼~' (2026-12-08 사용자). 도발이 끝나면 0.6초 동안 줄이며 끔
    super: { sound: "super_nowimyoung", hits: 8 },
    colors: { skin: 0xe9c6a8, hair: 0x15151a, top: 0x141824, top2: 0x1b9a4b, bottom: 0xecebe6, lower: 0xe9c6a8, sock: 0xf4f4f4, shoes: 0xf0f0f0, sleeve: "short" },
  },
  sikk: {
    name: "식케이", en: "SIK-K", height: 1.74,
    reach: 1.0, power: 1.18, atkSpeed: 0.9, speed: 0.95, jump: 0.95,
    style: "heavy",
    lines: [],
    tagCall: "야! 임영웅!",                       // 식케이 → 나우아임영
    tagInSound: "eungseok",                      // 식케이 등장: '또받아줘야돼응석'
    tauntSound: "taunt_sikk",                    // 도발: 붕붕 피처링 벌스
    super: { sound: "eungseok", hits: 5 },
    colors: { skin: 0xe6c3a2, hair: 0x101010, top: 0x2b2a29, top2: 0xefe9dc, bottom: 0x8ea3bf, lower: 0x8ea3bf, shoes: 0x3a2a22, sleeve: "long", glasses: true, bun: true },
  },
  kcharon: {
    name: "KC 김하온", en: "HAON", height: 1.63, tauntText: "(명상중)",
    reach: 0.92, power: 1.0, atkSpeed: 1.12, speed: 1.12, jump: 0.97,   // 점프 1.05 → 0.97 (2026-12-08 사용자: 김하온들만 상대를 잘 뛰어넘음)
    style: "quick",
    lines: ["힙합은 멋? 아니 실력이야 이 XX아", "꺽다리야 잘봐 160이 보여주는 기적!!!"],
    noFeaturing: true,
    super: { sound: "super_kcharon", hits: 9, finish: "yarr" },
    colors: { skin: 0xe8c3a3, hair: 0x0e0e0e, top: 0x121212, top2: 0xf2f2f2, bottom: 0x2a2a2c, lower: 0x2a2a2c, shoes: 0x1a1a1a, sleeve: "long", chain: true, curly: true },
  },
  beeharon: {
    name: "꿀벌 김하온", en: "BEE HAON", height: 1.63, tauntText: "(명상중)",
    reach: 0.95, power: 0.95, atkSpeed: 1.05, speed: 1.05, jump: 0.97,   // 점프 1.25 → 1.1 → 0.97 (2026-12-08 사용자: KC 김하온과 똑같이)
    style: "bouncy",
    lines: ["힙합은 멋? 아니 실력이야 이 XX아", "꺽다리야 잘봐 160이 보여주는 기적!!!"],
    noFeaturing: true,
    super: { sound: "super_bee", hits: 5 },          // 꿀벌 다섯 마리가 한 번씩 찌름 (소리는 두 번 이어서, cine.js)
    colors: { skin: 0xe8c3a3, hair: 0x8a4a22, top: 0xf2c522, top2: 0x16161a, bottom: 0xb08a5e, lower: 0xb08a5e, shoes: 0x1a1a1a, sleeve: "long", stripes: true },
  },
};

export const TEAMS = {
  // win: 라운드 · 경기 이긴 글자 (2026-12-10 사용자: 캐릭터 한 명이 아니라 '팀 나우아임영X식케이 WIN' / '팀 김하온 WIN')
  now: { name: "나우아임영 팀", win: "팀 나우아임영X식케이", members: ["nowimyoung", "sikk"] },
  haon: { name: "김하온 팀", win: "팀 김하온", members: ["kcharon", "beeharon"] },
};

// 휘민: 싸우지 않고 경기장 뒤(철창 밖 벽 위 작은 단)에서 춤만 춤 (3단계에서 먼저 세움, 2026-12-07). 키는 정해 주지 않아 175 그대로
// 휘민 자리: 경기장(철창 반지름 9.5) 안 가운데 뒤쪽 모래 위 (2026-12-08 사용자). 예전엔 철창 밖 벽 위 단(2.6, 1.4, -10.75)
// look: 키는 그대로 두고 화면에서만 크게 (2026-12-10 사용자: 멀어서 잘 안 보여 휘민 · 제이민 1.2배 → 생각보다 커서 1.1배)
export const HWIMIN = { id: "hwimin", name: "휘민", height: 1.75, look: 1.1, style: "sikk", pos: [0, 0.7, -6.35], clip: "dm_hwimin1",
  // 배경음악 박자 맞추기 (2026-12-10 사용자: 실제로 이 노래에 춘 춤이니 박자가 맞아야). 영상 소리를 AH 와 맞춰 보니
  // 영상 = 노래 45.29초부터의 후렴 (100.15초에 같은 후렴이 또 나옴), 노래 빠르기 140 BPM (두 후렴 사이 54.86초 = 128박)
  // → 후렴 동안은 영상 그대로, 나머지는 춤 앞 32박(13.71초)을 마디에 맞춰 되풀이
  sync: { starts: [45.288, 100.145], dur: 14.9, loop: 32 * 60 / 140 } };   // 춤: DeepMotion(휘민 춤_1 영상, 2026-12-08). 춤 2 는 다른 도구로 만들어 이어 붙일 예정
// 제이민 (2026-12-10 사용자: 맵 뒤쪽에서 싸움 구경). 3면도 → Tripo HD 4K · 리토폴로지 2만 · 리깅 Mixamo. 키 188 (사용자)
//   휘민이 춤추는 단(높이 0.7, 앞면 z −5.82, 폭 ±1.8) 앞 왼쪽 끝에 걸터앉아 박수 (2026-12-10 사용자: Standing Clap, 단상 끄트머리에 앉아서)
//   동작: 앉아 박수(Sitting Clap) → 일어나 박수 치고 다시 앉기(Standing Clap) 를 번갈아. 둘 다 앉은 자세로 시작 · 끝남
//   hipY 0.68: 의자(X Bot 엉덩이 0.61m)보다 단이 높아서, 앉았을 때 엉덩이를 단 높이에 맞춤 → 발은 땅에서 살짝 뜸 (높은 데 걸터앉은 모양). 선 동안은 거의 그대로
export const JAYMIN = { id: "jaymin", name: "제이민", height: 1.88, look: 1.1, style: "sikk", pos: [-1.35, 0, -5.72], clips: ["sitting_clap", "standing_clap"], hipY: 0.68 };
