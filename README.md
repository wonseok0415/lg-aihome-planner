# LG AI홈 플래너

[![Claude Hunt](https://img.shields.io/badge/Claude_Hunt-강의-000000)](https://www.claude-hunt.com)

고객이 자기 집 도면으로 LG 가전·IoT 배치와 자동화를 미리 체험하는 웹 시제품(학습용 개인 프로젝트).
4단계: 도면 올리기 → 도면 확인·3D 보기(왼쪽 2D 편집, 오른쪽 3D가 바로 반영) → 자동화 제안 → ThinQ 앱에 적용.

[Claude Hunt](https://www.claude-hunt.com) 강의 템플릿(Next.js 16)으로 만든 저장소이며, `main`에 올리면 Vercel이 자동으로 배포합니다.

## 실행

`index.html`을 더블클릭해 `file://`로 열면 첫 화면만 보이고 동작하지 않습니다. 아래 방법 중 하나로 작은 서버를 띄웁니다.

| 방법 | 명령 | 주소 |
|---|---|---|
| 빠른 확인(Windows) | `start.bat` 더블클릭 | http://localhost:5173 |
| 빠른 확인(Node/Python) | `node serve.mjs` 또는 `python3 serve.py` | http://localhost:5173 |
| 배포와 같은 구성 | `bun install` 후 `bun dev` | http://localhost:3000 |

빠른 확인용 서버는 `public/planner/`만 내보내며 설치가 필요 없습니다. 보는 동안 서버 창을 닫지 마세요.

## 오늘 우리 동네 날씨(4단계)

4단계 자동화는 고른 시·도의 오늘 날씨·미세먼지(기상청 단기예보, 에어코리아 대기오염정보)에 따라 몇 단계가 달라집니다.
플래너는 Next.js 중계 주소(`/api/weather?sido=서울`)만 부르고, 공공데이터포털 인증키는 서버에만 둡니다(`docs/decisions/public-data-api.md`).

- 키는 환경 변수 `DATA_GO_KR_SERVICE_KEY`(공공데이터포털 일반 인증키의 Decoding 값)에 넣습니다. 배포본은 Vercel 프로젝트 설정에, 로컬 `bun dev`는 `.env.local`에 둡니다. 키를 커밋하지 마세요.
- 빠른 확인용 서버(`node serve.mjs` 등)에는 중계 주소가 없어서 항상 "예시 날씨"로 보입니다. 실제 날씨는 `bun dev`에서 보입니다.
- 주소 옵션 `?weather=bad`(미세먼지 나쁨·비·31도·열대야)와 `?weather=good`(모두 좋음)은 실제 날씨 대신 예시 날씨로 엽니다. `?step=4`와 함께 쓸 수 있습니다.

## 인터넷 연결

3D에 쓰는 three.js 0.170.0과 Pretendard 1.3.9 글꼴은 `public/planner/vendor/`에 들어 있어 인터넷 없이 동작합니다.
PC에 다른 글꼴(LG스마트체 등)이 설치돼 있어도 누구에게나 Pretendard로 똑같이 보입니다(`docs/decisions/typography.md`).

## 파일 구성

플래너 앱(`public/planner/`)

| 파일 | 내용 |
|---|---|
| `index.html` | 화면 구조와 스타일(LG 레드 `#a50034`, 알약 버튼) |
| `app.js` | 단계 이동, 2D 편집기, 자동화 재생, 루틴 고르기·구매 완료 창·앱 설정 가이드 |
| `catalog.js` | 가구·가전·IoT 목록(크기·가격·모델명)과 기본 배치 규칙 |
| `automations.js` | 자동화 6개의 단계·동선·앱 설정 안내문, 오늘 날씨에 따라 바뀌는 단계 |
| `weather.js` | 4단계 날씨 띠: 중계 주소 호출, 예시 날씨, 날씨 조건 |
| `scene3d.js` | 3D 장면: 벽·가구 모델, 캐릭터, 카메라, 문 열림, 조명 효과 |
| `nav.js` | 캐릭터 길 찾기(0.1m 격자) |
| `plan.json` | 샘플 도면(방·문·창) |
| `images/` | 샘플 평면도, 로고 |
| `vendor/three/` | three.js 0.170.0 (MIT): 본체, 실내 반사 환경, 후처리(모서리 그늘·계단 현상 줄이기)에 필요한 파일만 |
| `vendor/pretendard/` | Pretendard 1.3.9 가변 글꼴, 한글 조각 파일(SIL OFL) |

저장소 루트

| 파일 | 내용 |
|---|---|
| `next.config.ts` | 첫 주소(`/`)를 `/planner/index.html`로 보내는 설정 |
| `app/`, `components/`, `lib/` | 강의 템플릿의 Next.js 뼈대(새 화면을 만들 때 사용) |
| `app/api/weather/route.ts`, `lib/weather.ts` | 4단계 날씨 중계(공공데이터포털 호출, 30분 저장)와 계산 |
| `serve.mjs`, `serve.py`, `start.bat` | 빠른 확인용 서버(캐시 방지) |
| `CLAUDE.md`, `AGENTS.md` | Claude와 이어서 작업할 때 읽히는 프로젝트 안내 |
| `.claude/skills/` | 강의 템플릿의 Skill(`/define-product`, `/shape-idea`, `/implement` 등) |

## 공개 전에 바꿀 것

- `public/planner/images/lg_logo.svg` — 임시로 그린 심벌입니다. CI 공식 파일로 같은 이름으로 교체하세요.
- `public/planner/images/sample_plan.png` — 포털 워터마크가 있는 평면도입니다. 직접 그린 도면으로 교체하세요.
- 5단계 "따라하기 가이드"의 ThinQ 앱 메뉴 이름 — 실제 앱 화면과 대조가 필요합니다.
- IoT 가격 — LGE.com 2026-12-15 판매가 기준입니다.

## 아직 없는 기능

- 도면 이미지 자동 인식(지금은 샘플 도면을 고쳐 맞추는 방식)
- 올린 이미지의 위치·크기 수동 맞춤
- ThinQ 앱에 루틴 자동 등록(공개 API에 루틴 생성 기능이 없음)

## 템플릿 스크립트

| 명령어 | 설명 |
|---|---|
| `bun dev` | 개발 서버 실행 |
| `bun run build` | 프로덕션 빌드 |
| `bun run lint` | ESLint 실행 |
| `bun run typecheck` | `tsc --noEmit` 타입 검사 |
| `bun run test` | Vitest 단위 테스트 |
| `bun run test:e2e` | Playwright E2E 테스트 |

## Claude Code 워크플로우

```mermaid
flowchart LR
    DP["define-product"] --> PRODUCT[/"PRODUCT.md"/]
    PRODUCT --> SI["shape-idea"]
    SI --> SPEC[/"docs/specs/&lt;slug&gt;/spec.md"/]
    SPEC --> IMP["implement"]
    IMP --> PR["pr"]
```

사용법은 [docs.claude-hunt.com](https://docs.claude-hunt.com)에서 확인하세요.
