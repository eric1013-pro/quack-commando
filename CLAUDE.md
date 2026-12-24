# CLAUDE.md — 《꽥꽥 특공대》 (Quack Commando)

이 저장소는 Antigravity에서 v12.0(`d039c2f`)까지 개발한 뒤 **Claude Code로 인수인계된 HTML5 웹 서바이버 게임**입니다.

- **라이브 웹 주소 (GitHub Pages):** https://eric1013-pro.github.io/quack-commando/
- **GitHub 저장소:** `https://github.com/eric1013-pro/quack-commando` (`main` 브랜치 푸시 시 자동 배포)
- **Firebase 프로젝트:** `quack-commando-thre3ric` (`asia-northeast3` 서울 리전)
- **정본 파일:** 이 폴더의 `index.html`을 단일 정본으로 사용합니다. (상위 폴더 `Desktop\Antigravity\index.html`은 구 백업/복사본이므로 혼용하지 말 것)

---

## 1. 작업·소통 기본 규칙
- **한국어**로 소통합니다.
- **파일 삭제 금지:** 구버전이나 불필요한 파일은 삭제하지 말고 `_ARCHIVE/` 등으로 보관하거나 사용자 확인 후 처리합니다.
- **고정 명칭 (절대 변경 금지):**
  - 게임명: **`꽥꽥 특공대`** (`오리 서바이버`, `quack squad` 표기 금지 — 단, 로컬스토리지 키 `SAVE_KEY = 'quack_squad_save_v1'`은 기존 유저 세이브 호환을 위해 유지)
  - 흰 오리: **`하얀 오리`** (`하양 오리` 금지)
  - 보라색 오리: **`보라색 오리`** (`보라 오리` 금지)
- **웹 단독 배포(GitHub Pages):** 별도 서버 없이 `index.html` 정적 배포로 즉시 실행되어야 합니다. 추후 Vite 등으로 모듈화하더라도 GitHub Pages 배포 경로(`main` 루트 또는 `/docs`)와 로컬 오프라인 폴백이 깨지지 않게 유지합니다.

---

## 2. 저장소 구성
| 파일 | 역할 |
|---|---|
| `index.html` | 게임 전체 단일 파일 (약 `15,600`줄 — HTML + CSS + Canvas/Web Audio 엔진). 로그인·저장·랭킹은 스튜디오 공통 로그인 THRE3RIC ID(`thre3ric-id/v1/t3id.js`)를 부른다 |
| `firebase.json` / `.firebaserc` | **예전 저장소**(`quack-commando-thre3ric`) Auth & Firestore 배포 설정. 기록을 옮기는 동안 남겨 둔다 |
| `firestore.rules` | 예전 저장소의 보안 규칙 (`saves/{userId}`, `leaderboard/{userId}` 엄격한 스키마·범위 검증) |
| `firestore.indexes.json` | Firestore 인덱스 설정 (`saves.saveJson` 인덱싱 제외) |
| `README.md` | 게임 소개 및 조작법 |
| `tools/balance-sim.js` | 전투 밸런스 시뮬레이터 (Node 전용, 배포와 무관). `index.html`의 `GameEngine`을 봇으로 플레이해 승률·보스 시간·선택창 횟수를 표로 출력. `--lab`(무기별 초당 피해), `--career`(성장 속도), `--hurt`(무엇에 맞았는지) |
| `tools/save-check.js` / `tools/rules-check.js` | 세이브 안전 시험(46개) / `firestore.rules` 논리 시험(36개). 저장 항목이나 규칙을 바꾸면 반드시 실행 |
| `tools/id-check.js` | THRE3RIC ID 연결 시험(71개, 약 40초). 기록 합치기, 예전 저장소에서 옮기기(하는 일 하나하나에서 끊어 봄), 사람이 바뀔 때, ID 파일을 못 받을 때, 랭킹, 설정 화면. 저장 항목이나 `IdLink`를 바꾸면 반드시 실행. `--only 글자`로 골라 돌린다 |
| `ROUNDS.md` | 개선 라운드 기록과 남은 위험. 이어서 작업할 때 먼저 읽을 것 |
| `icons/` / `manifest.webmanifest` | 앱 아이콘(192·512·원형 안전 여백판·애플용·파비콘)과 홈 화면 설치 정보. `manifest`는 `file://`에서 막히므로 `installPwaManifest`가 웹 주소에서만 연결한다 |
| `promo/` | 홍보 이미지(게임 실행과 무관). `appstore/` 1290×2796 6컷, `googleplay/` 1080×1920 6컷과 그래픽 이미지, `ads/` 광고 4장. 게임 화면이 크게 바뀌면 다시 찍을 것 |

---

## 3. `index.html` 내부 섹션 지도 (약 15,600줄)
> 파일이 매우 크므로 수정 전 전체를 읽지 말고 아래 구간 또는 `grep`으로 정확히 찾아 편집하세요.

| 대략적 라인 | 영역 | 주요 내용 |
|---|---|---|
| `1 ~ 1130` | `<head>` & `<style>` | 디자인 시스템. 색·모서리 토큰(`:root`) → 버튼 → 움직임 → 로비 틀 → 탭별 → 전투 HUD → 팝업 → 고르는 카드(레벨 업·유물·룰렛·결과) → 알림 → 가로 화면 순서 |
| `1132 ~ 1773` | `<body>` HTML | 5탭 로비(`Shop`/`Ducks`/`Play`/`Challenge`/`Talent`), 인게임 HUD, 팝업, `#rewardFxLayer`, `#gameToast` |
| `1775 ~ 3006` | 1·2부: 토큰·데이터 | `THEME`, `drawSticker`, `ICONS`(SVG), 15종 `DUCKS`, 38종 `WEAPONS`, `PASSIVES`, 유물, 8개 챕터, 시너지, 상점·패스·퀘스트 표, 전투력 계산 |
| `3007 ~ 3411` | `SaveManager` | `cleanName`(이름 정리), `SAVE_RULES`(모든 저장 항목의 형식·범위 표), `MERGE_RULES`(두 기록을 합치는 표), `inspect`/`settle`, `merge`/`mergeCloudSave`, `sum`(기록의 지문)/`played`, `SAVE_KEY = 'quack_squad_save_v1'`, `schemaVersion: 2`, `QS1_` 코드 내보내기/복원 |
| `3412 ~ 4159` | 악보 & `SoundEngine` | `SCALES`·`TUNES`·`BEATS`·`SONGS`(로비·챕터 8곡·보스 악보), `DUCK_CALLS`(오리별 목소리), Web Audio 합성음 + `customTracks`(`assets/bgm_*.mp3`) 훅(**`assets/` 폴더는 아직 없음** → 합성음으로 폴백) |
| `4160 ~ 5600` | 3부: 그림 | `cel`/`flat`/`inkLine`/`dot`(기본 도구), `DUCK_ART`(색)·`DUCK_LOOK`(몸매·눈)·`DUCK_TAILS`/`BACK`/`WEAR`/`ARM`/`GEAR`(꼬리·등·몸·날개·머리), `drawDuck`, `drawStickerDuck`, `paintDuck`, `drawEnemy`, `putStamp`(미리 그려 두는 캐시), `drawItem`, `drawProjectile`, `drawZone`, `drawStrike` |
| `5601 ~ 5991` | 4부: 지형 | `SpatialHash`, `ObjectPool`, `Terrain`(8개 바이옴, 연못 겹침 금지 로직) |
| `5992 ~ 11044` | 5부: `GameEngine` | 상자 열기 무대, 안전 구역 경계, `PACING`, `BOSS_MOVES`, `CHAPTER_EVENTS`, `TRADES`, `RUN_RULES`, `DUCK_QUACK`, 60/120fps 루프, 스쿼드, `꽥!`, 챕터 기믹, 보급 투하, 보스 패턴, `render`/`renderHero`/`renderOverlay` |
| `11045 ~ 15088` | 6부: `AppController` | 로비·HUD 동기화, 상점, 도감·장비, 도전·랭킹, 진화, 팝업, 레벨 업·결과 화면, `frameLoop` |
| `15089 ~ 15559` | 7부: `IdLink` | THRE3RIC ID 연결(기록 맞추기 `settle`/`meet`/`put`, 사람이 바뀔 때, 랭킹 `sendRank`/`ranking`), 예전 저장소 `OldStore`에서 옮기기(`move`/`find`). 파일을 못 받거나 `file://`이면 기기 저장만 쓴다 |
| `15560 ~ 15589` | `<script type="module">` | 스튜디오 인트로 |

---

### `GameEngine` 핵심 함수 (함수명으로 `grep`할 것 — 라인은 수정하면 밀림)
| 함수 | 역할 |
|---|---|
| `startRun` | 모드별 보스 시간표(`bossSchedule`), 플레이어·타이머 초기화 |
| `update` (약 1,340줄) | 입력 → 구역 → 무기 → 웨이브/보스 스폰 → 적 AI → 투사체 → XP → 이펙트 → 모달 순서의 단일 함수 |
| `PACING` (상수) | 전투 템포 조절값: 적 수·스폰 속도·적 체력/피해 곡선, 보스 체력, 경험치 곡선, 유물 상한, 피버. **밸런스는 여기부터 조정** |
| `mobsWanted` / `spawnSwarm` / `spawnWaveEnemy` | 화면 주변에 유지할 적 수, 무리 스폰, 개별 스폰(화면 가장자리 바로 밖에서 등장) |
| `spawnBoss` / `clearFieldForBoss` | 보스 등장과 잡몹 정리. `BOSS_GUARD`(초당 피해 완충), `BOSS_OVER`(초과 피해 비율), `BOSS_TIRE_AT`(26초 뒤 지침) 적용 |
| `findNearestEnemy` / `isOnScreen` | 자동 조준은 화면 안의 적만 대상으로 함 |
| `fireWeapon` | 무기별 발사. 38종 모두 자기 방식이 있다. 투사체는 `shoot`, 물줄기는 `jet`, 바닥에 남는 것은 `addZone`, 폭격은 `strikes`를 쓴다 |
| `triggerQuack` / `incomingHit` / `perfectQuack` | 유일한 조작 기술 `꽥!`. 적을 밀고 탄환을 지우고 0.45초 무적. 공격이 0.34초 안에 닿을 때 쓰면 "딱 맞춘 꽥!" |
| `bossAttack` | 보스 6종 × 공격 3가지. 잠시 뒤 할 동작은 `e.acts`에 넣는다 |
| `duckQuack` / `DUCK_QUACK` | 오리 15종마다 다른 `꽥!` 효과. 공통 효과 뒤에 얹는다 |
| `mobTrick` | 적마다 다른 버릇(내리꽂기·가시·불씨·순간 이동·도약). 한 번에 네 마리까지만 |
| `CHAPTER_EVENTS` / `updateChapterEvent` | 챕터 고유 이벤트 8종. 29초와 86초(무한 생존은 90초마다). `start`→`update`→`under`/`over`/`screen` |
| `callTrader` / `TRADES` | 보스를 잡은 뒤 나오는 떠돌이 상인. 거래 효과는 `this.deal`에 모이고 `syncPassivesToPlayer`가 적용 |
| `RUN_RULES` | 도전 규칙 5종. 하나마다 보상 +25%. **저장하지 않는다**(`AppController.runRules`) |
| `bossFall` / `winT` / `loseT` / `holdT` | 보스가 쓰러지는 1초, 마지막 승리 1.5초, 쓰러지는 1.25초, 보스 직후 창을 미루는 시간 |
| `updateFx` | 전투 결과에 영향이 없는 화면 효과의 시간 흐름 |
| `buildLevelUpChoices` / `applyLevelChoice` | 레벨업 3택, 초월·색채 조합 진화 조건 |
| `dispatchNextModal` | 룰렛 → 유물 → 레벨업 순으로 전투를 멈추고 모달 표시 |

---

## 4. 로그인·저장·랭킹 (THRE3RIC ID)과 예전 저장소
저장과 랭킹은 THRE3RIC ID(작품 폴더 `THRE3RIC STUDIO/ID`, 붙이는 법은 그쪽 `README.md`)에 있고, 서버 규칙도 그쪽 `firestore.rules`에 있습니다. 게임이 지킬 것:

- **기기 기록이 정본이다.** `SAVE_KEY`에 늘 그대로 저장하고 `t3.save`는 그 위에 얹는다. 게임은 ID를 기다리지 않는다.
- **기록의 주인**(`idOwner`)은 기기 기록 안에 함께 적힌다. 주인이 다르면 섞지 않는다. 건네지 못한 앞 사람의 기록은 `..._aside`에 따로 두고, 게스트 기록은 물어본 다음에만 합친다.
- **지문**(`..._link`의 `sum`)으로 어느 쪽이 바뀌었는지 가린다. 한쪽만 바뀌었으면 그쪽을 쓰고, 둘 다 바뀌었을 때만 `MERGE_RULES`로 합친다. 늘 합치면 쓴 옥수수가 되살아난다. 날이 바뀌면 저절로 바뀌는 항목을 새로 만들면 `SAVE_DRIFT`에도 넣는다. 같은 지문을 기기 기록 안에도 적는다(`idSum`). 탭이 두 개면 `..._link`는 다른 탭의 것일 수 있어서, 지금 기록의 지문과 같을 때만 믿는다.
- **저장 공간이 꽉 찼을 때:** 적지 못한 것을 적었다고 하지 않는다. 따로 둘 자리가 없으면 주인을 바꾸지 않고 알린다. 게스트의 ID 칸이 기기 기록보다 옛것이면 가져오지 않고 합친다.
- **문제가 생기면 옛 커밋으로 되돌리지 않는다.** 옛 버전은 `idOwner`를 몰라, 다른 사람이 로그인한 기기에서 그 사람의 기록을 주인의 예전 저장에 섞어 올린다. 대신 `T3_URL`만 없는 주소로 바꾼 판을 올린다. "ID 파일을 못 받음"과 같은 길이라 기록과 주인이 그대로 남는다.
- **새 저장 항목**은 `createDefault`, `SAVE_RULES`, `MERGE_RULES`(와 그 위의 표)에 함께 넣는다. 저장 전체는 32,768자까지다.
- **옮기기**(`IdLink.move`)는 새 저장에 넣고 다시 읽어 확인한 다음에만 `..._moved`에 적는다. 예전 저장소는 이름 없는 기본 앱으로 연다(이름을 붙이면 예전 로그인을 못 찾는다). 예전 세이브는 지우지 않고, 게스트 로그인을 새로 만들지 않는다.
- **예전 랭킹**은 `OLD_RANK_END`(2027-02-28)까지 함께 보여 준다. 지난 뒤에는 그 코드를 지워도 된다. 예전 저장소와 `OldStore`는 1년 뒤에 정리한다.
- **시험용 ID**는 `http://localhost`에서 `?t3=/같은 주소의 파일.js`로 바꾼다. 다른 주소에서는 무시된다.

아래는 **예전 저장소**(`quack-commando-thre3ric`)의 계약입니다. 옮기는 동안 읽고 지우기만 하지만, 옛 화면을 열어 둔 사람이 아직 쓸 수 있으므로 규칙을 바꾸지 마세요.

1. **`saves/{userId}` (본인 전용 읽기/쓰기, `list` 금지):**
   - 허용 필드(8개, **정확히 일치 필수**): `schemaVersion` (`== 2`), `updatedAt` (`int`), `serverUpdatedAt` (`== request.time`), `nickname` (`1..20`자), `selectedDuck` (15종 enum), `trophies` (`0..1000000`), `accountLv` (`1..999`), `saveJson` (`2..32768`자).
   - **32KB 제한 주의:** ID 쪽 저장도 한도가 같습니다. `SaveManager`에 대용량 배열/히스토리를 무분별하게 추가하면 저장이 거절됩니다.
2. **`leaderboard/{userId}` (공개 읽기, `limit <= 50`, 본인만 쓰기):**
   - 허용 필드(10개): `uid` (불변, `== userId == request.auth.uid`), `nickname`, `selectedDuck`, `accountLv`, `trophies`, `bestEndlessSec`, `bossRushClears`, `totalKills`, `isGoogle` (토큰 `sign_in_provider == 'google.com'` 일치 필수), `updatedAt` (`== request.time`).
   - 정렬 메트릭: `trophies`, `bestEndlessSec`, `totalKills`.
3. **로컬 테스트가 실서비스 DB에 기록될 수 있음:** `IdLink.start`는 `file://`에서만 ID를 부르지 않습니다. `http://localhost`로 열면 진짜 ID 저장소의 랭킹에 줄이 올라갈 수 있습니다. ID를 볼 때는 위의 `?t3=`나 ID 폴더의 `test/live/stand.mjs`를 쓰세요. 전투·밸런스 테스트는 `index.html`을 `file://`로 열어서 하고, `localhost`는 클라우드 기능을 확인할 때만 사용하세요.
4. **외부에서 온 값은 믿지 않는다:** 기기 저장·백업 코드·클라우드 기록은 모두 `SaveManager.inspect`를 거친다. 새 저장 항목은 `createDefault`와 `SAVE_RULES`, `MERGE_RULES`에 함께 추가하지 않으면 버려진다. 이름은 `cleanName` + `escapeHtml`로만 화면에 넣는다. CSP가 `onclick=""` 같은 인라인 이벤트를 막으므로 이벤트는 JS로 붙인다.
5. **적용 중인 규칙:** 저장소의 `firestore.rules`와 라이브 규칙이 같다(2026-12-22 배포, 닉네임의 태그·제어 문자 금지 포함). 규칙을 고치면 배포 전에 `node tools/rules-check.js`, `--dry-run` 배포, 그리고 공식 에뮬레이터(Java 필요)나 콘솔 플레이그라운드로 확인할 것. 이름 검사가 잘못되면 모든 저장이 거부된다.
6. **규칙/인덱스 변경 시 배포 명령:**
   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
   ```
   *(Firebase CLI는 반드시 `npx -y firebase-tools@latest` 사용)*

---

## 5. 아트·UI 및 검증 체크리스트
- **디자인 방향:** 선명한 단색 판 + 굵은 잉크선 캐릭터. 기울기와 스티커 효과(흰 테두리·별 딱지·두꺼운 글자 테두리)는 **절제한다** (사용자 요청, 2026-12-22)
  - **색:** 잉크 `#1B1A17`, 노랑 `#FFC91F`, 토마토 `#D5361E`, 파랑 `#1B5FC4`, 초록 `#18794D`, 청록 `#1FC7B4`, 자두 `#B8166F`, 종이 `#ECE9DF`. CSS는 `:root` 변수, 캔버스는 `THEME`를 쓴다. 탭 바탕은 상점=토마토, 도감=파랑, 도전=잉크, 진화=초록, 출격=챕터별 `LOBBY_PAL`
  - **모양:** 판과 버튼은 똑바로, 모서리는 `--rad`(12px). 번진 그림자·그라데이션·블러는 쓰지 않는다
  - **기울기:** 로비 바탕 띠와 보스 등장 장면에만, 4도 안쪽. 읽거나 누르는 것은 기울이지 않는다
  - **흰 테두리:** 전투 중 주인공(1.5px)과 바닥 아이템에만. 메뉴의 오리·아이콘·보스에는 두르지 않는다
  - **글꼴:** 34px 이상 제목만 `--title`(Black Han Sans). 나머지는 `--display`/`--body`(Noto Sans KR 굵은 체). 최소 11px
  - **버튼:** 누를 수 있는 것은 아래쪽 턱(`--edge`)이 있다. **노랑은 지금 고른 것과 가장 중요한 버튼 하나에만** 쓴다(`.btn-yellow`). 종류를 나타낼 때는 옅은 색(`--tint-evo` 등)을 쓴다. `.btn-ink` = 노란 바탕 위, `.btn-red` = 승급, `.is-poor` = 재화 부족. 높이 40px 이상
  - **고르는 카드(`.band`):** 왼쪽 그림 칸 색으로 종류를 구분한다(무기=종이색, 능력=파랑, 초월=노랑 카드, 유물=등급색). 카드 사이는 반드시 떨어뜨린다
  - **빨간 점(`.dot.show`)**은 지금 받을 수 있는 것이 있을 때만. 장비는 가장 싸게 올릴 수 있는 칸 하나에만
  - **가로 휴대폰:** `<style>` 끝의 `max-height: 480px` 구간에서 머리말과 탭을 한 줄로 합친다. 새 화면을 만들면 844×390도 확인
  - **움직임:** 짧게 올라오거나(rise) 눌리는 정도. `prefers-reduced-motion`을 지킨다
  - **문구:** 짧은 해요체. `QUACK!`·`LV.` 같은 영어와 '천장·리롤·쿨감·치피' 같은 줄임말 대신 '꽥!·레벨'처럼 쓴다
- **전투 화면:** 폭발은 옅은 원과 고리로 가볍게 그린다. 적 탄환(흰 테+잉크+빨강)이 언제나 가장 눈에 띄어야 하므로 내 공격 위에 그린다. 보스는 0.3초에 한 번만 옅게 번쩍이고, 피해 숫자는 0.24초씩 모아 띄운다. 크기가 변하는 투사체는 `lw / 배율`로 선 굵기를 유지한다
- **캔버스에 그릴 때:** 반복해서 나오는 그림은 `putStamp(ctx, key, half, paint)`로 캐시한다. `Path2D`·`document`는 함수 안에서만 쓴다(맨 위에서 쓰면 `balance-sim.js`가 멈춘다)
- **HUD:** `tickHud`가 매 프레임 불리지만 `꽥!` 버튼만 매번 갱신하고 나머지는 1초에 14번 쓴다. HUD를 바로 맞춰야 하면 `syncGameHud()`를 직접 부른다
- **오리 그림:** `drawDuck`은 같은 그림을 두 번 지난다(굵은 바깥 윤곽 → 색과 가는 안쪽 선). 오리마다 몸매·꼬리·옷이 다르고, 새 장비를 달면 `DUCK_LOOK`의 `top`(맨 위 높이)을 맞춰야 메뉴에서 잘리지 않는다. 작게 따라다니는 오리는 `crowd: true`로 미리 그린 그림을 쓴다
- **소리:** 효과음(`bus`)·배경음악(`music`)·울림(`verb`)이 따로 모인다. 자주 나는 소리(처치·타격·발사 0.02~0.09)는 작게, 맞는 소리(0.26)는 분명하게. 음이 있는 효과음은 `tuned(i)`로 흐르는 곡의 조에 맞춘다. 새 소리는 `playX` 이름을 지켜야 시뮬레이터가 건너뛴다
- **음악:** 0.2초 앞까지만 예약한다(`tickBgm`). `setScene(heat, veiled)`의 heat(0~3)가 오르면 악기가 늘고, 창이 열리면 소리가 멀어진다. '전투 효과'가 보통이면 악기를 줄인다. 저장 항목은 `soundVolume`(효과음)과 `musicVolume`(배경음악)
- **성능 안전장치:** `GameEngine` 내 투사체·파티클은 `ObjectPool` 재사용(풀에서 꺼낼 때 이전 좌표 `tx1/ty1/tx2/ty2` 등 반드시 초기화. `projPool`은 꺼낼 때 기본값이 자동으로 채워지므로 새 속성은 그 기본값 목록에도 추가), 지형 소품은 `Terrain.isNearPond` 연못 겹침 방지 유지.
- **수정 후 검증:**
  - `<script>` 문법 검사 (Node `vm.Script` 또는 브라우저 콘솔 에러 0건)
  - `index.html`을 `file://`로 열어 모바일(390×844), 작은 휴대폰(360×640), 가로(844×390), 데스크톱 화면 확인 (`localhost` 서버는 §4-3 주의)
  - 전투 수치를 바꿨다면 `node tools/balance-sim.js`(1챕터)와 `node tools/balance-sim.js --chap all --cp rec --n 20`(전 챕터, 약 2분)을 돌려 §6 기준 수치와 비교. `--pacing "{...}"`로 파일을 고치지 않고 `PACING` 값만 바꿔 시험 가능
  - 배포:
    ```bash
    git status
    git add index.html
    git commit -m "feat: 변경 내용 요약"
    git push origin main
    ```

---

## 6. 밸런스 기준 (2026-12-22 라운드 11, 수치를 바꾸면 이 절도 갱신)

**목표**
- 화면 안의 적 평균 12~20마리(화산은 8), 보스전 중앙값 20~30초, 한 판 선택창 15~19회
- 권장 전투력에서 casual 봇 승률은 전 챕터 50~90%. 공격에 맞춰 `꽥!`을 쓰는 skilled 봇은 거의 모두 이겨야 한다
- 새 계정이 8챕터를 처음 깨기까지 20판 이상

**기준 수치** (`tools/balance-sim.js`, 390×844, 정규 3분, 권장 전투력 casual 봇. 사람 플레이와는 다를 수 있음)

| 챕터 | 판 | 승률 | 보스 중앙값 | 1·2·3번째 보스 | 화면 안 적 | 선택창 |
|---|---|---|---|---|---|---|
| 1 공원 | 40 | 85% | 23초 | 22/24/24 | 16.3 | 15.7 |
| 2 도시 | 30 | 77% | 23초 | 21/23/25 | 12.7 | 16.0 |
| 3 해변 | 30 | 80% | 24초 | 22/24/26 | 14.2 | 16.6 |
| 4 사막 | 20 | 70% | 23초 | 22/23/29 | 12.9 | 15.4 |
| 5 설원 | 20 | 75% | 22초 | 20/22/24 | 15.6 | 18.8 |
| 6 화산 | 20 | 75% | 23초 | 20/24/23 | 8.3 | 17.2 |
| 7 야시장 | 30 | 80% | 24초 | 20/29/25 | 11.6 | 15.8 |
| 8 심연 | 20 | 60% | 23초 | 20/24/29 | 15.0 | 17.6 |

1챕터 novice(카드 무작위) 65%, skilled는 1·6·8챕터 10/10. 보스 러시 casual 7/10.

**무기 세기** (`--lab`): 점수 = 잡몹초당/1500 + 보스초당/260 (기본 5레벨), 잡몹초당/3000 + 보스초당/700 (초월). 목표 2.05, 색채 조합 2.4, 허용 오차 약 15%. 무리를 쓰는 무기는 `bossK`로 보스 피해를 보정한다.

**성장 속도** (`--career`): 하루 7판 기준 8챕터 첫 승리가 21~22판째. 조정 전에는 12판째였다(방패 거북이 죽을 때마다 옥수수를 떨어뜨려 한 판에 약 5,000개가 나왔음). 조절값: `equipCost`(지수 1.9), 재능 `cost`, 챕터 `coinMult`, `onEnemyKilled`의 옥수수 확률, `patrolRate`.

**알아 둘 규칙**
- **회피 버튼은 없다.** 봇 실험에서 회피가 있을 때 25/28승, 없을 때 26/28승으로 쓸모가 없어 `꽥!`에 합쳤다. 저장 항목 `stats.totalJustDodges`는 이름만 그대로이고 "딱 맞춘 꽥!" 횟수를 담는다
- 보스와 그냥 부딪힌 피해는 공격 피해의 55%(`PACING.BOSS_TOUCH`)이고, 부딪힌 보스는 0.55초 멈춘다
- 처치 수가 한 판 약 2,000~4,000이다. 처치당 보상(옥수수·경험치)을 바꾸면 몇 배로 불어나니 반드시 `--career`로 확인한다
- 피버는 150콤보마다 7초 동안 켜진다. (`feverTimer`)
- 에너지가 5 미만이면 출격이 막힌다. (2분당 1 회복, `SaveManager.tickEnergy`)
- `this.hash.query`에 `this.queryBuf`를 넘기는 순회 안에서 다른 피해 함수를 부르면 목록이 덮어써진다. 중첩될 수 있는 곳은 새 배열 `[]`을 넘긴다

**남은 과제**
- 실제 휴대폰에서의 프레임 수와 터치감은 아직 확인하지 못함 (개발 PC에서 휴대폰 크기로 재면 시작 시점보다 느리지 않음)
- THRE3RIC ID로 바꾼 뒤 라이브 주소에서 Google 창이 열리는 것과 예전 게스트 로그인을 찾는 것까지 확인함. 로그인을 끝까지 하는 것, Google로 연동했던 기록 옮기기, "예전 기록 찾기"는 사람이 해 봐야 함
- 점수 조작은 서버 없이 막을 수 없음 (규칙은 본인·범위만 검사)
- 실제 배경음악 파일(`assets/bgm_*.mp3`)이 없어 합성음을 쓴다. 소리는 파형으로만 쟀고 사람이 귀로 확인하지 않았다

---

## 7. 최근 버전 히스토리 (참고)
- `v5.0`: 토이북 UI, DASH 저스트 회피, 10종 유물, 진화 컷인, 보스 빔, 스탬프북
- `v6.0`: 모바일 레벨업 UI, 3오리 스쿼드, 8바이옴 기믹, 보급 투하, 날씨 디오라마
- `v7.0`: 아이리스 화면 전환, 표정 애니메이션, 무기 데모, 자동 스쿼드
- `v8.0`: XP/자석 페이싱, 초중후반 밸런스 커브, 전투력(CP) & 성장 가이드
- `v9.0`: 브롤식 모드 선택 시트, 3탭 상점(천장·5연 할인·리롤·교환·확인 모달)
- `v10.0`: 원소 시너지, 밴(Banish), 일일 작전, 일일 퀘스트 리셋+상자, 챕터 마스터리, 장비 패시브, 도감 보너스
- `v11.0`: 모바일 페이퍼돌 장비창, 인스펙터 카드, 최대 강화, 인라인 밴
- `v12.0`: 시각 명료화 & UI 다이어트 (2-허브 로비, 고대비 보스 컷인, 모바일 HUD 무기 슬롯 집중, 11px+ 가독성 하한, 4요소 카드)
- `스티커 특공대 개편` (2026-12-22): 화면·버튼·아이콘·오리·적·보스·지형·움직임·문구 전면 교체, 가로 화면 배치 추가
- `플레이 개편` (2026-12-22): 회피 버튼을 없애고 `꽥!` 하나로 통합, 무기 38종 고유 공격, 보스 6종 고유 공격, 기울기·스티커 효과 절제, 무기·오리·챕터·성장 속도 재조정. 세이브 구조는 그대로
- `개선 라운드 1~11` (2026-12-22): 세이브·이름 검사와 CSP, 오리별 `꽥!`, 적의 버릇, 챕터 이벤트, 상인과 도전 규칙, 보상 창구 정리, 노랑 규칙, 보스 가독성과 새 소리, 가로 화면, 밸런스 재조정. 자세한 내용은 `ROUNDS.md`
- `오리·소리·화면 개편` (2026-12-22): 오리 15마리를 몸매·꼬리·옷까지 다르게 새로 그림, 효과음 전부와 음악 10곡 새로 작성, 배경음악 크기 따로 조절, 전투 정보판·로비·도감 카드 정리. 자세한 내용은 `ROUNDS.md` 라운드 13
- `THRE3RIC ID` (2026-12-24): 로그인·저장·랭킹을 스튜디오 공통 로그인으로 바꾸고, 예전 저장소의 기록을 자동으로 옮김. 자세한 내용은 `ROUNDS.md` 라운드 15

> **모듈화 시 주의:** ES Module(`import`)과 Vite 기본 산출물은 `file://`에서 CORS로 막혀 더블클릭 실행이 깨집니다. 우선은 빌드 없이 일반 `<script src="js/...">` 파일로 순서대로 나누는 방식을 권장합니다. (최상위 `const`는 일반 스크립트끼리 공유됩니다)
