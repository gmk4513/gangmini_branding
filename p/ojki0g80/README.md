# GTA in Busan with 정상수(BLASTA)

노을 지는 부산 광안리를 래퍼 정상수가 누비는 3인칭 3D 오픈월드 웹게임 (비공식 팬 게임 · 비영리 · 수익화 없음).

차를 뺏고, 오토바이로 광안대교를 달리고, 라디오를 틀고, 테이저건을 든 경찰을 따돌린다.
행인에게 다가가면 말을 걸고, 정상수가 실제 방송 클립 목소리로 대답한다.

> 정상수(BLASTA)님 및 등장 아티스트와 관계가 없으며 공식 승인을 받지 않았습니다. 권리자가 요청하면 바로 내립니다.
> "GTA" 는 Rockstar Games 의 상표이며, 이 게임은 로고 · 글꼴 · HUD 를 따라 하지 않은 패러디입니다.

![미리보기](assets/ui/og.jpg)

## 조작 (PC 전용 · 키보드 + 마우스)
| 키 | 동작 |
|---|---|
| WASD · Shift · Space · C | 이동 · 달리기 · 점프 · 앉기 |
| 마우스 | 시점 |
| 좌클릭 / 우클릭 (연타) | 주먹 / 카포에라 · 비보잉 |
| 1 ~ 6 | 이모션 (6 = "L을 가져가") |
| F | 차 · 오토바이 타기 · 뺏기 · 내리기 |
| R | 차 안에서 라디오 |
| M · [ ] · H · Esc | 소리 · 마우스 감도 · 도움말 · 멈춤 |

## 만든 방식
- **three.js** (CDN importmap) — 빌드 없이 파일만 있는 사이트. 모델은 GLB
- **맵**: Blender 스크립트(`tools/blender/build_map.py`)로 광안리 해변 · 도로 · 골목 · 광안대교를 짓고, Cycles 로 노을빛을 구워(`bake_lights.py`) 넣음. 건물 정면 · 벽 · 보도블록 · 하늘은 GPT 이미지, 모래 · 아스팔트는 Poly Haven(CC0)
- **캐릭터 · 차**: A자세 3면도(GPT 이미지) → Tripo (모델 · 리토폴로지 · 뼈대) → 동작은 Mixamo, "L을 가져가" 춤은 DeepMotion
- **소리**: 정상수 대사는 방송 클립, NPC 목소리는 Fish Audio, 효과음 · 라디오 지지직 · 엔진은 Web Audio 로 직접 만듦
- 자세한 결정 · 숫자 · 요청 기록은 [CLAUDE.md](CLAUDE.md), 출처는 [CREDITS.md](CREDITS.md)

## 실행
```
python tools/serve.py          # http://127.0.0.1:8062/  (?nointro 인트로 없이 · ?test 자동 시험 · ?mobile=1 휴대폰 안내 보기)
python tools/asset_bytes.py    # 게임이 받는 파일 목록 · 크기 → assets/manifest.json
python tools/export_site.py --publish   # gangmini.com 비공개 주소로 올리기 (게임 파일은 jsDelivr)
```

## 파일
- `index.html` · `css/style.css` — 화면 (불러오기 · 휴대폰 안내 · 시작 · 멈춤 · HUD · 라디오 · 인트로)
- `js/boot.js` 파일 받을 곳 · 받은 용량 / `main.js` 시작 · 입력 · 프레임 / `player.js` · `avatar.js` 정상수 / `npcs.js` · `people.js` · `talk.js` 행인 · 대화 /
  `vehicles.js` 차 / `police.js` 경찰 · 수배 별 / `world.js` · `facades.js` · `scenery.js` · `bridgeLights.js` · `cityLights.js` 맵 / `intro.js` 인트로 / `sound.js` 소리
- `assets/` 게임 파일 (원본 `orig/` 은 배포에 안 올림). 3면도 · 레퍼런스 · 원본 소리는 저장소에 없음
