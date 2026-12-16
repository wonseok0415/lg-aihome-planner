// 우리가 먼저 제안하는 자동화 6가지. LGE.com 'AI Home 제품'으로 살 수 있는 품목만 사용 (2026-12-15 확인)
// steps: 3D에서 차례로 재생. dev=강조할 기기 종류, fx=화면 효과
// start=캐릭터가 서 있는 곳, walk=그 단계 전에 캐릭터가 걸어갈 곳, pre=걷기 전에 먼저 줄 효과
// guide: ThinQ 앱에서 따라 만드는 순서 (초안 — 앱 메뉴 이름은 실제 앱과 대조해 확인 필요)

export const AUTOMATIONS = [
  {
    id: 'welcome', name: '귀가 웰컴', icon: '🏠', start: 'outside',
    when: '도어락으로 현관문을 열면',
    summary: '문을 여는 순간 조명과 온도가 맞춰지고, 집을 비운 동안의 상태를 알려줍니다.',
    steps: [
      { dev: ['doorlock'], text: '스마트 도어락이 문 열림을 알림', walk: 'doorFront', fx: { mood: 0.35, lights: 0, tv: false, door: true } },
      { dev: ['switch'], text: '현관·복도·거실 조명이 켜짐', walk: 'entryIn', fx: { lights: 1, door: false } },
      { dev: ['aircon'], text: '에어컨이 평소 좋아하는 온도로 가동', walk: 'sofa' },
      { dev: ['tv'], text: 'TV에 환영 화면', fx: { tv: true }, pose: 'sit' },
      { dev: ['hub'], text: 'ThinQ ON이 "부재 중 이상 없었어요"라고 안내' },
    ],
    guide: {
      trigger: '기기 → 스마트 도어락 → 잠금 해제',
      conditions: ['외출 모드가 켜져 있을 때만'],
      actions: ['스마트 조명 스위치(현관·복도·거실) 켜기', '에어컨 켜기 · 희망 온도 설정', 'TV 켜기', 'ThinQ ON 음성 안내 문구 입력'],
    },
  },
  {
    id: 'away', name: '외출 모드', icon: '🚪', start: 'sofa',
    when: '도어락이 잠긴 뒤 10분간 움직임이 없으면',
    summary: '나가면서 아무것도 끄지 않아도 집이 알아서 절전하고 청소를 시작합니다.',
    steps: [
      { dev: ['doorlock'], text: '스마트 도어락이 밖에서 잠김', walk: 'outside', pre: { mood: 1, lights: 1, tv: true, door: true }, fx: { door: false } },
      { dev: ['motion'], text: '모션/조도 센서가 10분간 움직임 없음을 확인' },
      { dev: ['switch', 'tv', 'plug'], text: '조명·TV·플러그 전원이 꺼짐', fx: { lights: 0, tv: false, mood: 0.55 } },
      { dev: ['aircon', 'airconW'], text: '에어컨이 외출 절전으로 전환' },
      { dev: ['robot'], text: '로봇청소기가 청소 시작' },
    ],
    guide: {
      trigger: '기기 → 스마트 도어락 → 잠김',
      conditions: ['모션/조도 센서 10분간 감지 없음'],
      actions: ['스마트 조명 스위치 전체 끄기', 'TV 끄기', '스마트 플러그 끄기', '에어컨 절전(외출) 모드', '로봇청소기 청소 시작'],
    },
  },
  {
    id: 'vent', name: '요리 후 공기 관리', icon: '🌬️', start: 'kitchen',
    when: '오븐 조리가 끝나거나 공기질이 나빠지면',
    summary: '요리 냄새와 미세먼지를 스스로 알아채 공기청정기를 돌리고, 좋아지면 되돌립니다.',
    steps: [
      { dev: ['oven'], text: '오븐이 조리 완료를 알림', fx: { mood: 1, lights: 0.6, tv: false } },
      { dev: ['airsensor'], text: '공기질 센서가 "나쁨"을 감지' },
      { dev: ['purifier'], text: '공기청정기가 강풍으로 전환' },
      { dev: ['hub'], text: 'ThinQ ON이 "환기하면 더 빨리 좋아져요"라고 안내' },
      { dev: ['airsensor', 'purifier'], text: '"좋음"으로 돌아오면 평소 세기로 복귀' },
    ],
    guide: {
      trigger: '기기 → 공기질 센서 → 나쁨 이상',
      conditions: ['오전 8시 ~ 오후 10시 사이'],
      actions: ['공기청정기 켜기 · 풍량 강', 'ThinQ ON 음성 안내 문구 입력', '(두 번째 루틴) 공기질 좋음 → 공기청정기 자동 모드'],
    },
  },
  {
    id: 'window', name: '창문 열림 절전', icon: '🪟', start: 'sofa',
    when: '에어컨을 켠 채 거실 창이 열리면',
    summary: '환기하느라 창을 열면 냉난방을 잠시 멈추고, 닫으면 다시 이어갑니다.',
    steps: [
      { dev: ['aircon'], text: '에어컨 가동 중', fx: { mood: 1, lights: 0.4, tv: false } },
      { dev: ['doorsensor'], text: '도어 센서가 거실 창 열림을 감지', walk: 'window' },
      { dev: ['aircon'], text: '에어컨이 잠시 멈춤' },
      { dev: ['hub'], text: 'ThinQ ON이 "창이 열려 있어 냉방을 멈췄어요"라고 안내' },
      { dev: ['doorsensor', 'aircon'], text: '창을 닫으면 에어컨이 다시 가동' },
    ],
    guide: {
      trigger: '기기 → 도어 센서(거실 창) → 열림',
      conditions: ['에어컨이 켜져 있을 때만'],
      actions: ['에어컨 끄기', 'ThinQ ON 음성 안내 문구 입력', '(두 번째 루틴) 도어 센서 닫힘 → 에어컨 켜기'],
    },
  },
  {
    id: 'cinema', name: '시네마 모드', icon: '🎬', start: 'kitchen',
    when: '"영화 볼래"라고 말하면',
    summary: '한마디로 조명·TV·에어컨이 영화 보기 좋은 상태로 함께 바뀝니다.',
    steps: [
      { dev: ['hub'], text: 'ThinQ ON이 "영화 볼래"를 알아들음', walk: 'sofa', pre: { mood: 1, lights: 1, tv: false }, fx: {} },
      { dev: ['switch'], text: '거실 조명이 꺼짐', fx: { lights: 0.1, mood: 0.3 }, pose: 'sit' },
      { dev: ['tv'], text: 'TV가 켜지고 영화 화면 모드로 전환', fx: { tv: true } },
      { dev: ['aircon'], text: '에어컨이 조용한 바람으로 전환' },
    ],
    guide: {
      trigger: '음성 → "영화 볼래" (또는 앱에서 직접 실행)',
      conditions: [],
      actions: ['스마트 조명 스위치(거실) 끄기', 'TV 켜기 · 화면 모드 영화', '에어컨 풍량 약'],
    },
  },
  {
    id: 'sleep', name: '취침 준비', icon: '🌙', start: 'sofa',
    when: '침대 옆 스마트 버튼을 누르면',
    summary: '누운 채로 버튼 한 번에 집 전체 조명을 끄고 침실 온도를 수면에 맞춥니다.',
    steps: [
      { dev: ['button'], text: '침대 옆 스마트 버튼을 누름', walk: 'bed', pre: { mood: 0.5, lights: 0.7, tv: true }, fx: {} },
      { dev: ['tv'], text: 'TV가 꺼짐', fx: { tv: false } },
      { dev: ['switch'], text: '집 전체 조명이 꺼짐', fx: { lights: 0, mood: 0.22 }, pose: 'lie' },
      { dev: ['doorlock'], text: '현관 도어락 잠김 여부를 확인' },
      { dev: ['temphumid', 'airconW'], text: '온습도 센서 기준으로 에어컨이 수면 모드로 전환' },
      { dev: ['purifier'], text: '공기청정기가 취침(저소음) 모드로 전환' },
    ],
    guide: {
      trigger: '기기 → 스마트 버튼 → 1번 버튼 누름',
      conditions: [],
      actions: ['스마트 조명 스위치 전체 끄기', 'TV 끄기', '에어컨 수면 모드', '공기청정기 취침 모드'],
    },
  },
];

// 자동으로 설정해 줄 수 있는가 — 2026-12 조사 결과 요약
export const AUTO_SETUP = [
  { level: '지금 가능', title: '따라하기 가이드', body: '아래 순서대로 ThinQ 앱에서 직접 만듭니다. 자동화 하나에 2~3분입니다.' },
  { level: '개발하면 가능', title: '우리 서버가 대신 실행', body: 'ThinQ Connect 공개 API는 기기 상태 읽기·제어·이벤트 수신을 지원합니다. 앱에 루틴을 만들어 넣는 대신, 우리 서버가 센서 신호를 받아 가전을 제어하는 방식으로 같은 자동화를 돌릴 수 있습니다.' },
  { level: '확인 필요', title: '앱에 루틴을 바로 넣기', body: '공개 API에서는 루틴을 생성하는 기능을 찾지 못했습니다. 루틴 공유 링크나 사내 전용 API가 있는지는 ThinQ 플랫폼 담당 부서 확인이 필요합니다.' },
];
