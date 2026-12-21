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
| `index.html` | 게임 전체 단일 파일 (`24,211`줄 — HTML + CSS + Canvas/Web Audio 엔진 + Firebase Modular SDK v13.5.1) |
| `firebase.json` / `.firebaserc` | Firebase 프로젝트(`quack-commando-thre3ric`) Auth & Firestore 배포 설정 |
| `firestore.rules` | Cloud Firestore 보안 규칙 (`saves/{userId}`, `leaderboard/{userId}` 엄격한 스키마·범위 검증) |
| `firestore.indexes.json` | Firestore 인덱스 설정 (`saves.saveJson` 인덱싱 제외) |
| `README.md` | 게임 소개 및 조작법 |
| `tools/balance-sim.js` | 전투 밸런스 시뮬레이터 (Node 전용, 배포와 무관). `index.html`의 `GameEngine`을 봇으로 플레이해 승률·보스 시간·선택창 횟수를 표로 출력 |

---

## 3. `index.html` 내부 섹션 지도 (24,211줄)
> 파일이 매우 크므로 수정 전 전체를 읽지 말고 아래 구간 또는 `grep`으로 정확히 찾아 편집하세요.

| 대략적 라인 | 영역 | 주요 내용 |
|---|---|---|
| `1 ~ 6839` | `<head>` & `<style>` | Artisanal Cotton Paper / Nintendo Toy-Book UI 디자인 시스템 (`--ink: #26211D`, `--cream: #FAF6ED`, `--cta: #F2B93B`), 모바일 11px+ 가독성 하한, 2-허브 로비, 페이퍼돌 장비창, 3탭 상점, 브롤식 모드 선택 시트 |
| `6840 ~ 7849` | `<body>` HTML | 5탭 로비(`Shop`/`Ducks`/`Play`/`Challenge`/`Talent`), 인게임 HUD(모바일 무기 슬롯 중심), 각종 모달, `#rewardFxLayer`, `#gameToast` |
| `7850 ~ 9077` | JS Part 1: 토큰·데이터 | `THEME`, `drawGameText`, `drawRoundBox`, `drawCanopyCluster`, `ICONS`(SVG), 15종 `DUCKS`, 38종 `WEAPONS`, `PASSIVES`, 10종 유물, 8개 챕터/바이옴, 원소·스쿼드 시너지, 배틀패스, 일일 작전/퀘스트, 전투력 계산 |
| `9078 ~ 9428` | `SaveManager` | `SAVE_KEY = 'quack_squad_save_v1'`, `schemaVersion: 2`, `QS1_` 코드 내보내기/복원, `mergeCloudSave()`, 2.5초 디바운스 `registerCloudSync()` |
| `9429 ~ 11718` | `SoundEngine` & 렌더러 | Web Audio 합성음 + `customTracks`(`assets/bgm_*.mp3`) 훅(**`assets/` 폴더는 아직 없음** → 합성음으로 폴백), `drawDuck`, `drawEnemy`, `drawBreadXp`, `drawItem`, `drawProjectile`, `drawChapterDiorama`, `drawScientistShopHeader` |
| `11719 ~ 13322` | `Terrain` & 월드 유틸 | `SpatialHash`, `ObjectPool`, `Terrain`(8개 바이옴 동화풍 구아슈 지형, 연못 겹침 금지 로직), `drawChestStageCanvas`, `drawBiomeBoundary` |
| `13323 ~ 18013` | `GameEngine` | 60/120fps 루프, 3인 오리 스쿼드, `DASH` 저스트 회피, 8바이옴 기믹, 보급 투하, 축소 안전 구역, 보스 패턴·빔·돌진 텔레그래프, 다형 셀 파티클·지면 데칼·다이내믹 카메라 줌 |
| `18014 ~ 23759` | `AppController` | 5탭 로비·HUD 동기화, 3탭 상점(천장/5연 할인/새로고침/조각 교환/스마트 확인창), 페이퍼돌 장비, 밴(Banish)·레벨업, 도감·리더보드 UI, `frameLoop` |
| `23760 ~ 24211` | `<script type="module">` | `FirebaseBridge` — Firebase v13.5.1 Auth(익명 자동 로그인 + Google `linkWithPopup`), Firestore `saves`/`leaderboard` 동기화, `file://`·오프라인 로컬 폴백 |

---

### `GameEngine` 핵심 함수 (함수명으로 `grep`할 것 — 라인은 수정하면 밀림)
| 함수 | 역할 |
|---|---|
| `startRun` | 모드별 보스 시간표(`bossSchedule`), 플레이어·타이머 초기화 |
| `update` (약 1,340줄) | 입력 → 구역 → 무기 → 웨이브/보스 스폰 → 적 AI → 투사체 → XP → 이펙트 → 모달 순서의 단일 함수 |
| `PACING` (상수) | 전투 템포 조절값: 적 수·스폰 속도·적 체력/피해 곡선, 보스 체력, 경험치 곡선, 유물 상한, 피버. **밸런스는 여기부터 조정** |
| `mobsWanted` / `spawnSwarm` / `spawnWaveEnemy` | 화면 주변에 유지할 적 수, 무리 스폰, 개별 스폰(화면 가장자리 바로 밖에서 등장) |
| `spawnBoss` / `clearFieldForBoss` | 보스 등장과 잡몹 정리. `BOSS_GUARD`(초당 피해 완충), `BOSS_TIRE_AT`(30초 뒤 지침) 적용 |
| `findNearestEnemy` / `isOnScreen` | 자동 조준은 화면 안의 적만 대상으로 함 |
| `fireWeapon` | 무기별 발사. 전용 분기가 없는 무기는 맨 아래 "가장 가까운 적 조준 + 부채꼴" 공용 코드를 사용 |
| `buildLevelUpChoices` / `applyLevelChoice` | 레벨업 3택, 초월·색채 조합 진화 조건 |
| `dispatchNextModal` | 룰렛 → 유물 → 레벨업 순으로 전투를 멈추고 모달 표시 |

---

## 4. Firebase & 보안 규칙 주의사항 (`firestore.rules`)
클라우드 세이브·랭킹이 이미 실서비스에 연동되어 있으므로 아래 계약을 반드시 지키세요.

1. **`saves/{userId}` (본인 전용 읽기/쓰기, `list` 금지):**
   - 허용 필드(8개, **정확히 일치 필수**): `schemaVersion` (`== 2`), `updatedAt` (`int`), `serverUpdatedAt` (`== request.time`), `nickname` (`1..20`자), `selectedDuck` (15종 enum), `trophies` (`0..1000000`), `accountLv` (`1..999`), `saveJson` (`2..32768`자).
   - **32KB 제한 주의:** `SaveManager`에 대용량 배열/히스토리를 무분별하게 추가하면 `saveJson`이 32KB를 초과해 동기화가 실패합니다.
2. **`leaderboard/{userId}` (공개 읽기, `limit <= 50`, 본인만 쓰기):**
   - 허용 필드(10개): `uid` (불변, `== userId == request.auth.uid`), `nickname`, `selectedDuck`, `accountLv`, `trophies`, `bestEndlessSec`, `bossRushClears`, `totalKills`, `isGoogle` (토큰 `sign_in_provider == 'google.com'` 일치 필수), `updatedAt` (`== request.time`).
   - 정렬 메트릭: `trophies`, `bestEndlessSec`, `totalKills`.
3. **로컬 테스트가 실서비스 DB에 기록될 수 있음:** `FirebaseBridge.init`은 `file://`에서만 로그인을 건너뜁니다. `http://localhost`로 열면 코드상 익명 로그인 후 실제 `saves`·`leaderboard`에 문서를 씁니다. 전투·밸런스 테스트는 `index.html`을 `file://`로 열어서 하고, `localhost`는 클라우드 기능을 확인할 때만 사용하세요.
4. **규칙/인덱스 변경 시 배포 명령:**
   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
   ```
   *(Firebase CLI는 반드시 `npx -y firebase-tools@latest` 사용)*

---

## 5. 아트·UI 및 검증 체크리스트
- **아트 톤:** 매트 코튼 페이퍼 / 동화 구아슈 / 닌텐도 토이북 스타일 유지 (`--ink: #26211D` 잉크선, 깔끔한 가독성, 모바일 11px+ 최소 폰트 크기, 과도한 AI풍 네온 그라데이션·블러 지양).
- **성능 안전장치:** `GameEngine` 내 투사체·파티클은 `ObjectPool` 재사용(풀에서 꺼낼 때 이전 좌표 `tx1/ty1/tx2/ty2` 등 반드시 초기화), 지형 소품은 `Terrain.isNearPond` 연못 겹침 방지 유지.
- **수정 후 검증:**
  - `<script>` 문법 검사 (Node `vm.Script` 또는 브라우저 콘솔 에러 0건)
  - `index.html`을 `file://`로 열어 모바일(390×844) & 데스크톱 화면 확인 (`localhost` 서버는 §4-3 주의)
  - 전투 수치를 바꿨다면 `node tools/balance-sim.js`(1챕터)와 `node tools/balance-sim.js --chap all --cp rec --n 8`(전 챕터, 약 40초)을 돌려 §6 기준 수치와 비교. `--pacing "{...}"`로 파일을 고치지 않고 `PACING` 값만 바꿔 시험 가능
  - 배포:
    ```bash
    git status
    git add index.html
    git commit -m "feat: 변경 내용 요약"
    git push origin main
    ```

---

## 6. 전투 밸런스 기준 (2026-12-22 재조정, 수치를 바꾸면 이 절도 갱신)

**목표**
- 모바일 화면 안의 적: 평균 15~25마리, 보스전 20~30초
- 한 판 선택창 12~17회 (레벨업 9~12, 유물 3~4, 룰렛 2)
- 권장 전투력에서 casual 봇 승률 50~90%

**기준 수치** (`tools/balance-sim.js`, 390×844, 정규 3분, 봇 기준 — 사람 플레이와는 다를 수 있고 8~10판이라 승률 오차가 큼)

| 조건 | 승률 | 화면 안 적 | 보스 시간(중앙값) | 선택창 | v12.0 원본 |
|---|---|---|---|---|---|
| 1챕터 새 계정 casual | 9/10 | 21.7 | 29/30/29초 | 14.8 | 10/10승, 2.2마리, 2/3/2초, 31.5회 |
| 1챕터 새 계정 novice(카드 무작위) | 6/10 | 21.5 | 21/32/34초 | 14.2 | 10/10승, 2.6마리, 3/3/2초, 32회 |
| 2~8챕터 권장 전투력 casual (56판) | 36/56 | 9~19 | 16~39초 | 13~18 | 51/56승, 2.0~3.3마리, 2~6초, 28~35회 |
| 보스 러시 | 6/6 | - | 18~25초 | 13.3 | 6/6승, 2~6초, 19.7회 |

v12.0보다 전체적으로 어려워졌습니다. 너무 어렵다는 반응이 나오면 챕터별 `dmgMult`와 `PACING.mobDmg`를 먼저 낮추세요.

**알아 둘 규칙**
- 한 판 처치 수가 약 2,000~3,000으로 v12.0의 3배입니다. 처치 수를 쓰는 조건(보라색 오리 해금 `PURPLE_UNLOCK_KILLS` = 7,500, 일일 퀘스트, 유물, 계정 XP)은 이에 맞춰 조정했습니다. 리더보드 `totalKills`는 v12.0 기록보다 빠르게 오릅니다.
- 피버는 150콤보마다 7초 동안 켜집니다. (`feverTimer`)
- 에너지가 5 미만이면 출격이 막힙니다. (2분당 1 회복, `SaveManager.tickEnergy`)
- `this.hash.query`에 `this.queryBuf`를 넘기는 순회 안에서 다른 피해 함수를 부르면 목록이 덮어써집니다. 중첩될 수 있는 곳은 새 배열 `[]`을 넘기세요.

**남은 과제**
- 무기 38종 중 27종이 `fireWeapon` 공용 발사 코드를 사용, 보스 6종 중 5종이 같은 거위 몸체를 색만 바꿔 사용
- 오리별 1챕터 보스 시간 차이가 큼 (하얀 오리 약 40초, 보라색·회색 오리 약 10~18초)
- 실제 휴대폰에서의 프레임 수는 아직 확인하지 못함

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

> **모듈화 시 주의:** ES Module(`import`)과 Vite 기본 산출물은 `file://`에서 CORS로 막혀 더블클릭 실행이 깨집니다. 우선은 빌드 없이 일반 `<script src="js/...">` 파일로 순서대로 나누는 방식을 권장합니다. (최상위 `const`는 일반 스크립트끼리 공유됩니다)
