# LG AI홈 플래너 — 작업 안내

고객이 자기 집 도면으로 LG 가전·IoT 배치와 자동화를 체험하는 웹 시제품. 품질 기준은 ThinQ Real 가상 투어.
실행·파일 구성은 `README.md` 참고.

## 구조 규칙

- 빌드 없는 정적 웹앱: HTML + ES 모듈 + three.js 0.170(importmap). 프레임워크·번들러를 들이지 않는다.
- 좌표: 도면 단위 m. 도면 x → 3D x, 도면 y → 3D z. 가구는 앞면이 +z, `rot`(도)는 Y축 회전.
- 도면 모델: `rooms[{id,name,type,x,y,w,h}]`, `openings[{room,side(N/S/W/E),type(door/open/window/entry),offset,width}]`.
  벽은 `computeWalls(plan)`이 방 사각형에서 계산한다(`solids`, `gaps`).
- 제품 추가: `catalog.js`의 `CATALOG`에 항목 → `scene3d.js`의 `MODELS`에 같은 이름의 3D 모델 → `TOP`에 이름표 높이.
  `y0`가 있으면 바닥에서 띄워 놓고 길 찾기에서 제외된다. `wall: true`면 2D에서 가장 가까운 벽에 붙는다.
- 자동화 추가: `automations.js`의 `steps`에 `dev`(강조할 제품 종류), `walk`(이동할 자리), `fx`(조명·TV 효과), `pose`(sit/lie).
  자리 이름은 `app.js`의 `spots()`에 있다.
- 3D 카메라는 OrbitControls가 아니라 자체 리그(yaw/pitch/dist를 부드럽게 따라감). 벽은 캐릭터를 가릴 때만 투명해진다.

## 확인 방법

- `node --check *.js`로 문법 확인 후 브라우저에서 1→5단계를 직접 돌려 본다. 자동 시험은 없다.
- 고친 뒤에는 자동화 6개를 끝까지 재생해 콘솔 오류가 없는지 본다.

## 지킬 것

- 미출시 제품 정보, 사내 시험 데이터, ThinQ Real 쇼룸 도면 치수는 넣지 않는다.
- IoT 품목·가격은 LGE.com에서 실제 판매 중인 것만 쓴다(확인일을 주석에 남긴다).
- 화면 문구는 고객 눈높이의 쉬운 한국어로 쓴다.
