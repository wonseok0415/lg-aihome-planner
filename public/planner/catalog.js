// 가구·가전·IoT 목록과 기본 배치 규칙
// 크기 단위 m. w=폭(벽을 따라), d=깊이(벽에서 방 안쪽으로), 앞면은 방 안쪽을 봄
// kind: furn(가구) / appl(가전) / iot / hub

export const CATALOG = {
  // 가구
  sofa:      { kind: 'furn', name: '소파',       w: 2.2,  d: 0.95, fill: '#d9d3c8' },
  ctable:    { kind: 'furn', name: '소파 테이블', w: 1.1,  d: 0.6,  fill: '#5a5148' },
  rug:       { kind: 'furn', name: '러그',       w: 2.6,  d: 1.8,  fill: '#e6dccb', flat: true },
  console:   { kind: 'furn', name: 'TV장',       w: 1.9,  d: 0.42, fill: '#efece6' },
  counter:   { kind: 'furn', name: '주방 조리대', w: 2.4,  d: 0.62, fill: '#e9e6df' },
  dining:    { kind: 'furn', name: '식탁',       w: 1.4,  d: 1.7,  fill: '#c9a57c' },
  bed:       { kind: 'furn', name: '침대',       w: 1.6,  d: 2.1,  fill: '#f1ede6' },
  bedS:      { kind: 'furn', name: '싱글 침대',  w: 1.1,  d: 2.0,  fill: '#f1ede6' },
  nstand:    { kind: 'furn', name: '협탁',       w: 0.45, d: 0.4,  fill: '#c9a57c' },
  wardrobe:  { kind: 'furn', name: '옷장',       w: 1.8,  d: 0.6,  fill: '#efece6' },
  desk:      { kind: 'furn', name: '책상',       w: 1.2,  d: 1.1,  fill: '#c9a57c' },
  shoes:     { kind: 'furn', name: '신발장',     w: 1.0,  d: 0.35, fill: '#efece6' },
  vanity:    { kind: 'furn', name: '세면대',     w: 0.8,  d: 0.48, fill: '#f5f4f1' },
  toilet:    { kind: 'furn', name: '변기',       w: 0.4,  d: 0.68, fill: '#f5f4f1' },
  plant:     { kind: 'furn', name: '화분',       w: 0.45, d: 0.45, fill: '#6a8a5c', round: true },

  // 가전
  tv:        { kind: 'appl', name: 'TV',          code: 'TV', w: 1.45, d: 0.1,  fill: '#22252a', y0: 0.47 },
  aircon:    { kind: 'appl', name: '스탠드 에어컨', code: '에', w: 0.42, d: 0.42, fill: '#8fb4c9', round: true },
  airconW:   { kind: 'appl', name: '벽걸이 에어컨', code: '벽', w: 0.84, d: 0.22, fill: '#8fb4c9', y0: 1.98, wall: true },
  purifier:  { kind: 'appl', name: '공기청정기',  code: '공', w: 0.38, d: 0.38, fill: '#8cc0b0', round: true },
  fridge:    { kind: 'appl', name: '냉장고',      code: '냉', w: 0.9,  d: 0.78, fill: '#b9b2a2' },
  oven:      { kind: 'appl', name: '오븐',        code: '오', w: 0.52, d: 0.42, fill: '#3a3d42', y0: 0.9 },
  styler:    { kind: 'appl', name: '스타일러',    code: '스', w: 0.45, d: 0.6,  fill: '#4a4744' },
  washer:    { kind: 'appl', name: '세탁·건조기', code: '세', w: 0.7,  d: 0.75, fill: '#cfd6cf' },
  robot:     { kind: 'appl', name: '로봇청소기',  code: '로', w: 0.42, d: 0.6,  fill: '#55585e' },

  // IoT · 허브 (자동화 단계에서 제안). LGE.com 'AI Home 제품' 판매 품목 기준 (2026-12-15 확인)
  hub:        { kind: 'hub', name: 'ThinQ ON AI',      model: 'HMAK4W',   price: 299000, code: 'ON', w: 0.1,  d: 0.1,  fill: '#a50034', y0: 0.47, round: true },
  doorlock:   { kind: 'iot', name: '스마트 도어락',     model: 'TZCDP14B', price: 561000, code: '락', w: 0.12, d: 0.14, fill: '#3b3f45', y0: 1.05 },
  doorsensor: { kind: 'iot', name: '도어 센서',         model: 'TMSDAA4W', price: 56000,  code: '문', w: 0.1,  d: 0.06, fill: '#e07a2f', y0: 1.1 },
  motion:     { kind: 'iot', name: '모션/조도 센서',    model: 'TMSMAA4W', price: 75000,  code: '동', w: 0.1,  d: 0.06, fill: '#d9534f', y0: 0.9 },
  temphumid:  { kind: 'iot', name: '온습도 센서',       model: 'TMSTAA4W', price: 54000,  code: '온', w: 0.1,  d: 0.04, fill: '#3aa0c2', y0: 0.95 },
  airsensor:  { kind: 'iot', name: '공기질 센서',       model: 'TMSA2A4W', price: 153000, code: '질', w: 0.1,  d: 0.1,  fill: '#2e9e6b', y0: 0.47 },
  switch:     { kind: 'iot', name: '스마트 조명 스위치', model: 'TMCS3W4W', price: 90000,  code: '스', w: 0.1,  d: 0.05, fill: '#e0b422', y0: 1.2 },
  button:     { kind: 'iot', name: '스마트 버튼',       model: 'TMCB2B4W', price: 42000,  code: '버', w: 0.08, d: 0.05, fill: '#b06ad9', y0: 0.455 },
  plug:       { kind: 'iot', name: '스마트 플러그',     model: 'TMCP114W', price: 67000,  code: '플', w: 0.06, d: 0.08, fill: '#7a8a99', y0: 0.3 },
  // 집에 원래 있는 천장등 (스마트 조명 스위치로 제어)
  light:      { kind: 'fix', name: '천장등', w: 0.3, d: 0.3, fill: '#e0b422', round: true },
};

// ---------- 벽 기준 좌표 계산 ----------
const NRM = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] };   // 벽에서 방 안쪽 방향
const ALG = { N: [1, 0], S: [1, 0], W: [0, 1], E: [0, 1] };     // 벽을 따라가는 방향
const ROT = { N: 0, S: 180, W: 90, E: 270 };                    // 방 안쪽을 보는 회전
const OPP = { N: 'S', S: 'N', W: 'E', E: 'W' };
const SIDES = ['N', 'S', 'W', 'E'];
const WALL_HALF = 0.09;

const lenOf = (r, s) => (s === 'N' || s === 'S') ? r.w : r.h;
const depthOf = (r, s) => (s === 'N' || s === 'S') ? r.h : r.w;
const originOf = (r, s) => s === 'S' ? [r.x, r.y + r.h] : s === 'E' ? [r.x + r.w, r.y] : [r.x, r.y];

// 벽 위 t(0~1) 지점에서 방 안쪽으로 dist, 벽을 따라 along 만큼 옮긴 점
function at(room, side, t, dist, along = 0, rotAdd = 0) {
  const [ox, oy] = originOf(room, side), a = ALG[side], n = NRM[side];
  const k = lenOf(room, side) * t + along;
  return { x: ox + a[0] * k + n[0] * dist, y: oy + a[1] * k + n[1] * dist, rot: (ROT[side] + rotAdd) % 360 };
}
const flush = (type, room, side, t, along = 0) => at(room, side, t, CATALOG[type].d / 2 + WALL_HALF, along);

function sideLine(room, side) {
  if (side === 'N') return { axis: 'h', pos: room.y,          a: room.x, b: room.x + room.w };
  if (side === 'S') return { axis: 'h', pos: room.y + room.h, a: room.x, b: room.x + room.w };
  if (side === 'W') return { axis: 'v', pos: room.x,          a: room.y, b: room.y + room.h };
  return                   { axis: 'v', pos: room.x + room.w, a: room.y, b: room.y + room.h };
}
function gapsOn(room, side, gaps) {
  const l = sideLine(room, side);
  return gaps.filter(g => g.axis === l.axis && Math.abs(g.pos - l.pos) < 0.06 && Math.min(g.b, l.b) - Math.max(g.a, l.a) > 0.1);
}
const gapMid = g => g.axis === 'v' ? { x: g.pos, y: (g.a + g.b) / 2 } : { x: (g.a + g.b) / 2, y: g.pos };
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const r2 = v => Math.round(v * 100) / 100;

// 방의 벽을 "문에서 먼 순서"로 정렬한 빈 벽 목록 (문·창이 없는 벽)
function freeWalls(room, gaps, exclude = []) {
  const doors = SIDES.flatMap(s => gapsOn(room, s, gaps).filter(g => g.type !== 'window')).map(gapMid);
  const score = s => {
    const m = at(room, s, 0.5, 0);
    return doors.length ? Math.min(...doors.map(d => dist(d, m))) : lenOf(room, s);
  };
  const cand = SIDES.filter(s => !exclude.includes(s));
  const free = cand.filter(s => gapsOn(room, s, gaps).length === 0);
  return { list: (free.length ? free : cand).sort((a, b) => score(b) - score(a)), doors };
}
// 벽 위에서 피해야 할 점들과 가장 먼 t
function farT(room, side, avoid, cands = [0.3, 0.7]) {
  if (!avoid.length) return cands[0];
  const score = t => Math.min(...avoid.map(p => dist(p, at(room, side, t, 0.5))));
  return cands.slice().sort((a, b) => score(b) - score(a))[0];
}

// ---------- 가구·가전 기본 배치 ----------
export function autoLayout(plan, gaps) {
  const out = [];
  const put = (type, p, reason = '') => { out.push({ type, x: r2(p.x), y: r2(p.y), rot: p.rot || 0, reason }); return p; };
  const byType = t => plan.rooms.filter(r => r.type === t);
  const area = r => r.w * r.h;
  const ctx = {};

  const living = byType('living').sort((a, b) => area(b) - area(a))[0];
  if (living) {
    const winSide = SIDES.find(s => gapsOn(living, s, gaps).some(g => g.type === 'window'));
    const kitchenSide = winSide ? OPP[winSide] : freeWalls(living, gaps).list[0];
    const tvSide = freeWalls(living, gaps, [kitchenSide, winSide].filter(Boolean)).list[0];
    // 주방이 TV 벽의 끝 쪽에 붙어 있으면 거실 가구를 반대쪽으로 민다
    const perp = (tvSide === 'N' || tvSide === 'S') !== (kitchenSide === 'N' || kitchenSide === 'S');
    const tTv = !perp ? 0.5 : (kitchenSide === 'E' || kitchenSide === 'S') ? 0.36 : 0.64;
    const depth = depthOf(living, tvSide);
    const sofaDist = Math.min(3.0, depth - 0.65);

    put('console', flush('console', living, tvSide, tTv));
    put('tv', flush('console', living, tvSide, tTv), '문과 창이 없는 가장 긴 벽입니다. 화면 반사가 적고 소파를 마주 놓기 좋습니다.');
    put('rug', at(living, tvSide, tTv, sofaDist * 0.58));
    put('ctable', at(living, tvSide, tTv, sofaDist * 0.52));
    put('sofa', at(living, tvSide, tTv, sofaDist, 0, 180));
    const dir = tTv <= 0.5 ? 1 : -1;
    put('purifier', flush('purifier', living, tvSide, tTv, dir * 2.55), '사람이 가장 오래 머무는 거실에서 벽을 등지고 공기를 순환시킵니다.');
    if (winSide) {
      // 창가 모서리: TV 벽과 창 벽이 만나는 곳
      const tc = (winSide === 'W' || winSide === 'N') ? 0 : 1;
      const p = at(living, tvSide, tc, 0.36, tc ? -0.36 : 0.36);
      put('aircon', p, '창가 모서리에 두면 바람이 거실 전체로 대각선으로 퍼지고 실외기와 가깝습니다.');
      const q = at(living, OPP[tvSide], tc, 0.42, tc ? -0.42 : 0.42);
      put('plant', q);
    } else {
      put('aircon', at(living, tvSide, 0.04, 0.36), '거실 모서리에 두면 바람이 대각선으로 퍼집니다.');
    }
    // 주방
    const kLen = lenOf(living, kitchenSide);
    const tK = 0.56;
    const cp = put('counter', flush('counter', living, kitchenSide, tK));
    // 로봇청소기: 조리대 하부장에 넣은 빌트인(히든) 스테이션. 본체는 3D에서 거실을 돌며 청소한다
    put('robot', flush('robot', living, kitchenSide, tK, -0.15), '조리대 하부장에 넣은 빌트인 스테이션입니다. 청소기는 평소 거실을 돌며 청소합니다.');
    put('oven', flush('counter', living, kitchenSide, tK, 0.88), '조리대 끝자리입니다. 요리 완료 알림과 환기가 여기서 이어집니다.');
    if (kLen > 3.6) put('fridge', flush('fridge', living, kitchenSide, tK, -(1.2 + 0.5 + 0.06)), '조리대 옆, 창에서 가장 먼 안쪽입니다. 직사광선이 닿지 않습니다.');
    if (depthOf(living, kitchenSide) > 5) put('dining', at(living, kitchenSide, 0.5, 2.2));
    ctx.living = { room: living, winSide, kitchenSide, tvSide, tTv, counter: cp, tK };
  }

  // 벽걸이 에어컨: 문·창과 키 큰 가구가 없는 벽 위쪽. 침대 옆벽 → 맞은편 → 머리맡 순으로 찾는다
  function wallAircon(room, bedSide, from) {
    const hw = CATALOG.airconW.w / 2 + 0.25;
    const perp = SIDES.filter(s => s !== bedSide && s !== OPP[bedSide]);
    for (const s of [...perp, OPP[bedSide], bedSide]) {
      const l = sideLine(room, s), len = l.b - l.a; if (len < hw * 2 + 0.2) continue;
      for (const t of [0.5, 0.3, 0.7, 0.2, 0.8]) {
        const k = l.a + len * t;
        if (k - hw < l.a + 0.1 || k + hw > l.b - 0.1) continue;
        if (gapsOn(room, s, gaps).some(g => g.a < k + hw && g.b > k - hw)) continue;
        const p = flush('airconW', room, s, t);
        const tall = out.slice(from).some(o => (o.type === 'wardrobe' || o.type === 'styler') && dist(o, p) < CATALOG[o.type].w / 2 + hw);
        if (tall) continue;
        put('airconW', p, `${room.name}의 문·창이 없는 벽 위쪽입니다. 방마다 따로 켜고 끌 수 있어 자는 방만 시원하게 맞춥니다.`);
        return;
      }
    }
  }
  // 침실: 가장 큰 방은 안방
  const isMaster = r => /안방|부부/.test(r.name) ? 1 : 0;
  const beds = byType('bedroom').sort((a, b) => isMaster(b) - isMaster(a) || area(b) - area(a));
  beds.forEach((room, i) => {
    const winSide = SIDES.find(s => gapsOn(room, s, gaps).some(g => g.type === 'window'));
    const { list, doors } = freeWalls(room, gaps, winSide ? [winSide] : []);
    const bedSide = list[0], i0 = out.length;
    if (i === 0) {
      const bp = put('bed', flush('bed', room, bedSide, 0.5));
      if (lenOf(room, bedSide) >= 2.8) {
        put('nstand', flush('nstand', room, bedSide, 0.5, -1.08));
        put('nstand', flush('nstand', room, bedSide, 0.5, 1.08));
      }
      const wSide = list.find(s => s !== bedSide && (s === OPP[bedSide] || depthOf(room, bedSide) > 2.6)) || list[1];
      if (wSide) {
        const t = farT(room, wSide, doors, [0.32, 0.68]);
        const sgn = t < 0.5 ? 1 : -1;
        const L = lenOf(room, wSide);
        const room4styler = L * (t < 0.5 ? 1 - t : t) - 0.9 > 1.3;
        put('wardrobe', flush('wardrobe', room, wSide, t));
        put('styler', room4styler ? flush('styler', room, wSide, t, sgn * 1.2) : flush('styler', room, wSide, t < 0.5 ? 0.85 : 0.15),
          '옷장 바로 옆입니다. 일정에 맞춘 외출복 관리가 옷 갈아입는 동선에서 끝납니다.');
      }
      ctx.master = { room, bed: bp, side: bedSide };
      wallAircon(room, bedSide, i0);
    } else {
      const t = farT(room, bedSide, doors, [0.25, 0.75]);
      const bp = put('bedS', flush('bedS', room, bedSide, t));
      const dSide = list.find(s => s !== bedSide);
      if (dSide) put('desk', flush('desk', room, dSide, farT(room, dSide, [bp, ...doors], [0.28, 0.72])));
      wallAircon(room, bedSide, i0);
    }
  });

  for (const room of byType('bath')) {
    const { list, doors } = freeWalls(room, gaps);
    if (list[0]) put('vanity', flush('vanity', room, list[0], farT(room, list[0], doors)));
    if (list[1]) put('toilet', flush('toilet', room, list[1], farT(room, list[1], doors)));
  }
  const entrance = byType('entrance')[0];
  if (entrance) {
    const { list } = freeWalls(entrance, gaps);
    if (list[0] && lenOf(entrance, list[0]) >= 1.3) put('shoes', flush('shoes', entrance, list[0], 0.5));
  }
  const laundry = byType('balcony')[0] || byType('bath')[1];
  if (laundry) {
    const side = laundry.h >= laundry.w ? 'S' : 'E';
    put('washer', flush('washer', laundry, side, 0.5), `${laundry.name} 끝자리입니다. 급수·배수가 가깝고 소음이 거실에서 멉니다.`);
    if (laundry.type === 'balcony') put('plant', at(laundry, OPP[side], 0.5, 0.45));
  }
  return { items: out, ctx };
}

// ---------- IoT 제안: 자동화 시나리오에 필요한 것만 ----------
export function iotLayout(plan, gaps, ctx) {
  const out = [];
  const put = (type, p, reason) => out.push({ type, x: r2(p.x), y: r2(p.y), rot: p.rot || 0, reason });
  const byType = t => plan.rooms.filter(r => r.type === t);
  const L = ctx.living, M = ctx.master;
  const entrance = byType('entrance')[0];

  // 현관문: 집 바깥과 닿은 문
  let entry = null;
  for (const r of entrance ? [entrance] : plan.rooms) for (const s of SIDES) for (const g of gapsOn(r, s, gaps)) {
    if (g.type === 'entry' && !entry) entry = { room: r, s, g };
  }
  if (entry) {
    const { s, g } = entry, m = gapMid(g), a = ALG[s];
    const k = (g.b - g.a) / 2 - 0.13;
    put('doorlock', { x: m.x + a[0] * k, y: m.y + a[1] * k, rot: ROT[s] },
      '현관문입니다. 누가 들어오고 나가는지를 아는 AI홈의 시작점으로, 귀가·외출 자동화가 여기서 출발합니다.');
  }
  if (L) {
    const { room, tvSide, tTv, winSide } = L;
    put('hub', flush('console', room, tvSide, tTv, 0.78), 'TV장 위, 집 한가운데입니다. 목소리가 잘 들리고 모든 센서와 거리가 고릅니다.');
    put('airsensor', flush('console', room, tvSide, tTv, -0.78), 'TV장 위입니다. 전원이 필요한 제품이라 콘센트가 있고, 주방과 거실 공기를 함께 잽니다.');
    if (winSide) {
      const g = gapsOn(room, winSide, gaps).find(g => g.type === 'window');
      const l = sideLine(room, winSide);
      const edge = Math.max(g.a, l.a) + 0.25;
      const base = at(room, winSide, 0, 0.08);
      put('doorsensor', g.axis === 'v' ? { x: base.x, y: edge, rot: base.rot } : { x: edge, y: base.y, rot: base.rot },
        '거실 큰 창의 창틀입니다. 창이 열렸는지 알아야 냉난방을 낭비하지 않습니다.');
    }
  }
  // 조명 스위치: 방마다 드나드는 문 옆 벽
  const lit = [L && L.room, ...byType('bedroom'), ...byType('hall'), entrance].filter(Boolean);
  for (const r of lit) {
    put('light', { x: r.x + r.w / 2, y: r.y + r.h / 2, rot: 0 }, '');
    let done = false;
    for (const s of SIDES) {
      if (done) break;
      const l = sideLine(r, s), n = NRM[s];
      for (const g of gapsOn(r, s, gaps).filter(g => g.type !== 'window')) {
        const k = g.b + 0.25 < l.b - 0.15 ? g.b + 0.25 : g.a - 0.25 > l.a + 0.15 ? g.a - 0.25 : null;
        if (k == null) continue;
        put('switch', l.axis === 'h' ? { x: k, y: l.pos + n[1] * 0.083, rot: ROT[s] } : { x: l.pos + n[0] * 0.083, y: k, rot: ROT[s] },
          `${r.name}에 들어서며 손이 닿는 문 옆 벽입니다. 기존 스위치 자리에 바꿔 달면 천장등이 자동화에 들어옵니다.`);
        done = true; break;
      }
    }
  }
  const passage = byType('hall')[0] || entrance || (L && L.room);
  if (passage) {
    const side = freeWalls(passage, gaps).list[0];
    put('motion', at(passage, side, 0.5, 0.083), '모든 방으로 통하는 길목입니다. 사람의 이동과 밝기를 한 곳에서 감지합니다.');
  }
  if (M && M.side) {
    const { room, side } = M, wide = lenOf(room, side) >= 2.8;
    put('button', at(room, side, 0.5, WALL_HALF + 0.33, wide ? 0.95 : 0.82), '침대 머리맡 협탁 위입니다. 누운 채로 한 번 눌러 집 전체를 재울 수 있습니다.');
    put('plug', at(room, side, 0.5, 0.083, wide ? -1.5 : -0.95), '침대 옆 콘센트입니다. 스탠드나 가습기처럼 스마트 기능이 없는 제품도 자동화에 넣습니다.');
    put('temphumid', at(room, side, 0.5, 0.083, wide ? 1.5 : 0.95), '침대 머리맡 벽입니다. 자는 사람이 느끼는 온도와 습도를 기준으로 에어컨을 맞춥니다.');
  }
  return out;
}
