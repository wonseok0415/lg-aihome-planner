@AGENTS.md

# LG AI홈 플래너 — 작업 안내

고객이 자기 집 도면으로 LG 가전·IoT 배치와 자동화를 체험하는 웹 시제품. 제품 방향은 `PRODUCT.md` 참고.
실행·파일 구성은 `README.md` 참고.

## 저장소 구성

- 강의 템플릿(Next.js 16)으로 만든 저장소이고, Vercel이 `main`을 배포한다.
- 플래너 앱 본체는 `public/planner/`에 있는 정적 웹앱이다. Next.js는 이 폴더를 그대로 내보내는 그릇 역할만 한다.
  첫 주소(`/`)는 `next.config.ts`의 redirect로 `/planner/index.html`로 보낸다.
- 예외로, 인증키가 필요한 외부 API는 Next.js 중계 route(`app/api/`)를 거친다. 지금은 4단계 날씨(`app/api/weather`)뿐이고, 키는 환경 변수 `DATA_GO_KR_SERVICE_KEY`에만 둔다(`docs/decisions/public-data-api.md`).
- 아래 "구조 규칙"의 파일 이름은 모두 `public/planner/` 기준이다.
- 템플릿의 Next.js·shadcn 지침(AGENTS.md)은 `app/` 아래 새 화면을 만들 때 적용한다. 플래너 앱을 React로 옮기는 일은 따로 정하기 전까지 하지 않는다.

## 구조 규칙 (public/planner)

- 빌드 없는 정적 웹앱: HTML + ES 모듈 + three.js 0.170(importmap). 이 폴더 안에는 프레임워크·번들러를 들이지 않는다.
- 좌표: 도면 단위 m. 도면 x → 3D x, 도면 y → 3D z. 가구는 앞면이 +z, `rot`(도)는 Y축 회전.
- 도면 모델: `rooms[{id,name,type,x,y,w,h}]`, `openings[{room,side(N/S/W/E),type(door/open/window/entry),offset,width}]`.
  벽은 `computeWalls(plan)`이 방 사각형에서 계산한다(`solids`, `gaps`).
- 제품 추가: `catalog.js`의 `CATALOG`에 항목 → `scene3d.js`의 `MODELS`에 같은 이름의 3D 모델 → `TOP`에 이름표 높이.
  `y0`가 있으면 바닥에서 띄워 놓고 길 찾기에서 제외된다. `wall: true`면 2D에서 가장 가까운 벽에 붙는다.
- 자동화 추가: `automations.js`의 `steps`에 `dev`(강조할 제품 종류), `walk`(이동할 자리), `fx`(조명·TV 효과), `pose`(sit/lie).
  자리 이름은 `app.js`의 `spotsOf()`에 있다. 오늘 날씨에 따라 바뀌는 단계는 같은 파일의 `WEATHER`에 둔다.
- 첫 화면(1단계)은 샘플 집 3D를 따로 하나 만들어 자동화 6개를 차례로 재생한다(`app.js`의 `heroRun`). 고객이 고치는 도면과는 섞이지 않는다.
  재생 속도는 같은 파일의 `HERO`(걷기·조명 배율 `speed`, 단계마다 머무는 `hold`)로 정하고, 3단계 자동화 제안의 재생 속도는 그대로다.
- 3D 카메라는 OrbitControls가 아니라 자체 리그(yaw/pitch/dist를 부드럽게 따라감). 벽은 캐릭터를 가릴 때만 투명해진다.
- 파일 안의 경로는 모두 상대 경로(`./app.js`, `./images/…`)로 쓴다. 배포 주소에서 `/planner/` 아래에 놓이기 때문이다.

## 확인 방법

- `node --check public/planner/*.js`로 문법 확인 후 브라우저에서 1→5단계를 직접 돌려 본다. 플래너 앱에는 자동 시험이 없다.
- 고친 뒤에는 자동화 6개를 끝까지 재생해 콘솔 오류가 없는지 본다.
- 빠른 확인은 `node serve.mjs`(http://localhost:5173, 플래너만), 배포와 같은 구성은 `bun dev`(http://localhost:3000 → `/planner/index.html`).
- 주소 옵션: `?step=2`(`?step=3`도 같음)는 도면 확인·3D 보기 화면을, `?step=4`는 자동화 화면을 샘플 도면으로 바로 연다. 화면에는 1~4단계로 보이지만 코드의 단계 번호는 1·2·4·5이고, 3은 예전 "3D로 보기"와 합친 번호라 비워 두었다(옛 주소 호환). 3D 기본 화질은 가벼운 설정(그림자·후처리·안티앨리어싱 없음, 해상도 1배, 초당 30장)이고, `?q=high`는 그림자·모서리 그늘·SMAA를 켠 고화질, `?look=basic`은 조명·후처리 이전 모습(전후 비교)이다. `?fps`를 붙이면 화면 오른쪽 위에 초당 장 수와 화질 상태가 뜬다(콘솔의 `plannerQuality()`와 같은 값). `?weather=bad`·`?weather=good`은 4단계를 예시 날씨로 연다.
- `node serve.mjs`에는 날씨 중계 route가 없어 4단계가 항상 예시 날씨로 보인다. 실제 날씨는 `bun dev`(`.env.local`에 키 필요)에서 확인한다.
- Claude 앱의 Browser 패널이 화면에 보이지 않으면 3D 애니메이션이 멈춘다. 그럴 때는 `agent-browser`(헤드리스 Chrome)로 자동화 재생과 프레임 수를 확인한다.
- `main`에 올리기 전에 `bun run build`가 통과하는지 본다.

## 지킬 것

- 공개 저장소다. 미출시 제품 정보, 사내 시험 데이터, ThinQ Real 쇼룸 도면 치수는 넣지 않는다.
- IoT 품목·가격은 LGE.com에서 실제 판매 중인 것만 쓴다(확인일을 주석에 남긴다).
- 화면 문구는 고객 눈높이의 쉬운 한국어로 쓴다.
