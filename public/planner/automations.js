// 우리가 먼저 제안하는 자동화 6가지. LGE.com 'AI Home 제품'으로 살 수 있는 품목만 사용 (2026-12-15 확인)
// steps: 3D에서 차례로 재생. dev=강조할 기기 종류, fx=화면 효과(run: 가전 동작 정도 0~1, vac: 로봇청소기 'clean'|'home', curtain: 전동 커튼 0=열림~1=닫힘, 3D 연출만 하고 제품 목록에는 없다, window: 거실 창 0=닫힘~1=열림)
// start=캐릭터가 서 있는 곳, walk=그 단계 전에 캐릭터가 걸어갈 곳, pre=걷기 전에 먼저 줄 효과
// guide: ThinQ 앱에서 따라 만드는 순서 (초안 — 앱 메뉴 이름은 실제 앱과 대조해 확인 필요)
// 오늘 날씨에 따라 바뀌는 단계는 맨 아래 WEATHER에 있다(docs/specs/planner-weather-automation/)
import { pmBad, hot, cold, rainy, tropical, EXAMPLES } from './weather.js';

export const AUTOMATIONS = [
  {
    id: 'welcome', name: '귀가 웰컴', icon: '🏠', start: 'outside',
    when: '도어락으로 현관문을 열면',
    summary: '문을 여는 순간 조명과 온도가 맞춰지고, 집을 비운 동안의 상태를 알려줍니다.',
    steps: [
      { dev: ['doorlock'], text: '스마트 도어락이 문 열림을 알림', walk: 'doorFront', pre: { run: { aircon: 0 }, vac: 'clean', curtain: 1 }, fx: { mood: 0.35, lights: 0, tv: false, door: true } },
      { dev: ['switch'], text: '현관·복도·거실 조명이 켜짐', walk: 'entryIn', fx: { lights: 1, door: false } },
      { dev: [], text: '전동 커튼이 열림', fx: { curtain: 0 } },
      { dev: ['robot'], text: '로봇청소기가 청소를 멈추고 주방 하부장 스테이션으로 돌아감', fx: { vac: 'home' } },
      { dev: ['aircon'], text: '에어컨이 평소 좋아하는 온도로 가동', walk: 'sofa', fx: { run: { aircon: 1 } } },
      { dev: ['tv'], text: 'TV에 환영 화면', fx: { tv: true }, pose: 'sit' },
      { dev: ['hub'], text: 'ThinQ ON이 "부재 중 이상 없었어요"라고 안내' },
    ],
    guide: {
      trigger: '기기 → 스마트 도어락 → 잠금 해제',
      conditions: ['외출 모드가 켜져 있을 때만'],
      actions: ['스마트 조명 스위치(현관·복도·거실) 켜기', '로봇청소기 청소 멈추고 충전대로 복귀', '에어컨 켜기 · 희망 온도 설정', 'TV 켜기', 'ThinQ ON 음성 안내 문구 입력'],
    },
  },
  {
    id: 'away', name: '외출 모드', icon: '🚪', start: 'sofa',
    when: '도어락이 잠긴 뒤 10분간 움직임이 없으면',
    summary: '나가면서 아무것도 끄지 않아도 집이 알아서 절전하고 청소를 시작합니다.',
    steps: [
      { dev: ['doorlock'], text: '스마트 도어락이 밖에서 잠김', walk: 'outside', pre: { mood: 1, lights: 1, tv: true, door: true, curtain: 0, run: { aircon: 1, airconW: 1 }, vac: 'home' }, fx: { door: false } },
      { dev: ['motion'], text: '모션/조도 센서가 10분간 움직임 없음을 확인' },
      { dev: ['switch', 'tv', 'plug'], text: '조명·TV·플러그 전원이 꺼짐', fx: { lights: 0, tv: false, mood: 0.55 } },
      { dev: [], text: '전동 커튼이 닫힘', fx: { curtain: 1 } },
      { dev: ['aircon', 'airconW'], text: '에어컨이 외출 절전으로 전환', fx: { run: { aircon: 0.2, airconW: 0.2 } } },
      { dev: ['robot'], text: '로봇청소기가 청소 시작', fx: { vac: 'clean' } },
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
      { dev: ['oven'], text: '오븐이 조리 완료를 알림', pre: { run: { oven: 1, purifier: 0.35 } }, fx: { mood: 1, lights: 0.6, tv: false, run: { oven: 0 } } },
      { dev: ['airsensor'], text: '공기질 센서가 "나쁨"을 감지' },
      { dev: ['purifier'], text: '공기청정기가 강풍으로 전환', fx: { run: { purifier: 1 } } },
      { dev: ['hub'], text: 'ThinQ ON이 "환기하면 더 빨리 좋아져요"라고 안내' },
      { dev: ['airsensor', 'purifier'], text: '"좋음"으로 돌아오면 평소 세기로 복귀', fx: { run: { purifier: 0.35 } } },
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
      { dev: ['aircon'], text: '에어컨 가동 중', pre: { window: 0 }, fx: { mood: 1, lights: 0.4, tv: false, run: { aircon: 1 } } },
      { dev: ['doorsensor'], text: '도어 센서가 거실 창 열림을 감지', walk: 'window', pose: 'push', fx: { window: 1 } },
      { dev: ['aircon'], text: '에어컨이 잠시 멈춤', fx: { run: { aircon: 0 } } },
      { dev: ['hub'], text: 'ThinQ ON이 "창이 열려 있어 냉방을 멈췄어요"라고 안내' },
      { dev: ['doorsensor', 'aircon'], text: '창을 닫으면 에어컨이 다시 가동', fx: { window: 0, run: { aircon: 1 } } },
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
      { dev: ['hub'], text: 'ThinQ ON이 "영화 볼래"를 알아들음', walk: 'sofa', pre: { mood: 1, lights: 1, tv: false, run: { aircon: 1 } }, fx: {} },
      { dev: ['switch'], text: '거실 조명이 꺼짐', fx: { lights: 0.1, mood: 0.3 }, pose: 'sit' },
      { dev: ['tv'], text: 'TV가 켜지고 영화 화면 모드로 전환', fx: { tv: true } },
      { dev: ['aircon'], text: '에어컨이 조용한 바람으로 전환', fx: { run: { aircon: 0.4 } } },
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
      { dev: ['button'], text: '침대 옆 스마트 버튼을 누름', walk: 'bed', pre: { mood: 0.5, lights: 0.7, tv: true, run: { airconW: 0, purifier: 1 } }, fx: {} },
      { dev: ['tv'], text: 'TV가 꺼짐', fx: { tv: false } },
      { dev: ['switch'], text: '집 전체 조명이 꺼짐', fx: { lights: 0, mood: 0.22 }, pose: 'lie' },
      { dev: ['doorlock'], text: '현관 도어락 잠김 여부를 확인' },
      { dev: ['temphumid', 'airconW'], text: '온습도 센서 기준으로 에어컨이 수면 모드로 전환', fx: { run: { airconW: 0.5 } } },
      { dev: ['purifier'], text: '공기청정기가 취침(저소음) 모드로 전환', fx: { run: { purifier: 0.3 } } },
    ],
    guide: {
      trigger: '기기 → 스마트 버튼 → 1번 버튼 누름',
      conditions: [],
      actions: ['스마트 조명 스위치 전체 끄기', 'TV 끄기', '에어컨 수면 모드', '공기청정기 취침 모드'],
    },
  },
];

// 오늘 날씨가 바꾸는 단계. 단계 순서가 바뀌어도 맞도록 번호 대신 기기로 찾는다.
// at=그 기기가 처음 나오는 단계의 문구를 바꾼다, before=그 기기가 처음 나오는 단계 앞에 step을 끼워 넣는다.
// 바뀐 단계에는 wx: true가 붙어 화면에 "오늘 날씨" 표시가 나온다.
const WEATHER = {
  vent: [{ when: pmBad, at: 'hub', text: () => 'ThinQ ON이 "바깥 공기도 나빠서 창문은 닫고 공기청정기로 맑게 할게요"라고 안내' }],
  window: [{ when: pmBad, at: 'hub', text: () => 'ThinQ ON이 "창이 열려 있어 냉방을 멈췄어요. 바깥 미세먼지가 나빠요, 짧게만 열어 주세요"라고 안내' }],
  welcome: [
    { when: hot, at: 'aircon', text: w => `바깥이 ${w.temp}도라 에어컨이 미리 시원하게 가동` },
    { when: cold, at: 'aircon', text: w => `바깥이 ${w.temp}도라 에어컨이 따뜻하게 가동` },
  ],
  away: [{ when: rainy, before: 'switch', step: { dev: ['doorsensor'], text: 'ThinQ ON이 "비 소식이 있어요, 거실 창이 닫혀 있는지 확인했어요"라고 알림' } }],
  sleep: [{ when: tropical, at: 'temphumid', text: () => '열대야라 에어컨이 꺼지지 않고 수면 냉방을 이어 가요' }],
};

// 오늘 날씨(w)에서 재생할 단계. w가 없으면(아직 불러오는 중) 원래 단계 그대로.
export function stepsFor(a, w) {
  const steps = a.steps.map(s => ({ ...s }));
  const find = dev => steps.findIndex(s => (s.dev || []).includes(dev));
  for (const r of WEATHER[a.id] || []) {
    if (!r.when(w)) continue;
    const i = find(r.step ? r.before : r.at);
    if (i < 0) continue;
    if (r.step) steps.splice(i, 0, { ...r.step, wx: true });
    else steps[i] = { ...steps[i], text: r.text(w), wx: true };
  }
  return steps;
}

// 날씨 때문에 생길 수 있는 단계까지 모두 담은 단계(5단계 품목 계산용). 품목은 그날 날씨와 상관없이 같다.
// '나쁜 날' 예시는 모든 날씨 조건에 해당한다(추운 날의 귀가 웰컴도 더운 날과 같은 기기를 쓴다).
export const allStepsOf = a => stepsFor(a, EXAMPLES.bad);
