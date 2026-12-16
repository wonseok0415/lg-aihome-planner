# Typography

## Decisions

- 플래너(`public/planner/`)의 모든 화면 글자는 Pretendard로 통일한다. 사용자의 PC에 LG스마트체 같은 다른 글꼴이 설치돼 있어도 Pretendard를 먼저 쓴다.
- Pretendard 파일은 앱 안에 포함해 배포한다. 외부 CDN에 기대지 않는다.
- 3D 화면 위 글자(기기 이름표 등)도 화면 글자와 같은 Pretendard로, 화면 해상도에 맞춰 선명하게 보여야 한다.

## Boundaries

- `app/` 아래 Next.js 화면의 글꼴은 이 결정에 포함되지 않는다.

## Why

LG스마트체를 앞에 두면 그 글꼴이 설치된 PC(사내 PC)에서만 다르게 보이고, 12–14px 작은 글자에서 흐리게 그려졌다. 일반 방문자 대부분은 LG스마트체가 없어 실제로는 Pretendard를 보므로, 작업자와 방문자가 서로 다른 화면을 보게 된다. CDN에만 기대면 연결이 막힌 곳에서 시스템 기본 글꼴로 바뀐다.

## Reconsider when

- 공식 브랜드 글꼴을 웹에서 쓸 수 있는 라이선스와 웹 글꼴 파일이 확보될 때

## Still-rejected alternatives

- LG스마트체 우선 + 작은 글자 굵기·크기만 키우기 — 설치된 PC와 아닌 PC의 화면이 계속 달라진다; 브랜드 웹 글꼴이 배포 가능해지면 다시 본다.
