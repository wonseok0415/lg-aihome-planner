import { CATALOG, autoLayout, iotLayout } from './catalog.js';
import { AUTOMATIONS, stepsFor, allStepsOf } from './automations.js';
import { createScene, windowOnRoom } from './scene3d.js';
import { buildNav } from './nav.js';
import { SIDOS, loadWeather, bandText, bandNote } from './weather.js';

// ---------- 공통 ----------
// 3D 기본 상태: 가전은 쉬고, 로봇청소기는 거실을 돌며 청소한다
const IDLE = { run: { aircon: 0, airconW: 0, purifier: 0, oven: 0 }, vac: 'clean', curtain: 0, window: 0 };
const QS = new URLSearchParams(location.search);   // 주소 옵션: ?step=2|3(도면 확인·3D 보기)|4(자동화), ?q=high(고화질), ?look=basic, ?fps(장 수 표시), ?weather=bad|good(예시 날씨)
// ?fps: 화면 오른쪽 위에 초당 장 수와 화질 상태를 띄운다(콘솔 없이 점검)
function showFps() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;top:8px;right:8px;z-index:99;padding:4px 8px;border-radius:6px;background:rgba(0,0,0,.7);color:#fff;font:12px/1.4 monospace;pointer-events:none';
  document.body.append(d);
  setInterval(() => { const q = scene.quality(); d.textContent = `${q.fps}fps ${q.ms}ms · ${q.look} · 후처리 ${q.post ? 'on' : 'off'} · 배율 ${q.pr}`; }, 500);
}
const ROOM_FILL = { living: '#efe2cb', bedroom: '#ecdcc2', bath: '#dfe4e5', balcony: '#ececea', entrance: '#dcd8cd', hall: '#efe2cb', storage: '#e6e2d6' };
const ROOM_TYPES = { living: '거실·주방', bedroom: '침실', bath: '욕실', hall: '복도', entrance: '현관', balcony: '발코니', storage: '창고' };
const OP_TYPES = { door: '문', window: '창', open: '트인 곳', entry: '현관문' };
const SIDES = ['N', 'S', 'W', 'E'];
const MIN = 0.6;
const snap = v => Math.round(v * 10) / 10;
const snap5 = v => Math.round(v * 20) / 20;
const r2 = v => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = id => document.getElementById(id);

let original = null;      // 처음 불러온 도면
let plan = null;          // 편집 중인 도면 { rooms, openings, items, touched }
let iot = [];             // 자동화 단계에서 제안하는 제품
let layoutCtx = {};
let step = 1, maxStep = 1;
let sel = null;           // { kind: 'room' | 'item' | 'op', id }
let tool = 'select';      // select | door | window
let seq = 0;
const newId = () => 'i' + (++seq);
const overlay = { on: false, url: '', rect: null };
const selRoom = () => sel && sel.kind === 'room' ? plan.rooms.find(r => r.id === sel.id) : null;
const selItem = () => sel && sel.kind === 'item' ? plan.items.find(i => i.id === sel.id) : null;
const selOp = () => sel && sel.kind === 'op' ? plan.openings[sel.id] : null;

// ---------- 벽 계산: 방 사각형 → 벽 선분, 문·창 자리는 비움 ----------
function sideLine(room, side) {
  if (side === 'N') return { axis: 'h', pos: room.y,          a: room.x, b: room.x + room.w };
  if (side === 'S') return { axis: 'h', pos: room.y + room.h, a: room.x, b: room.x + room.w };
  if (side === 'W') return { axis: 'v', pos: room.x,          a: room.y, b: room.y + room.h };
  return                   { axis: 'v', pos: room.x + room.w, a: room.y, b: room.y + room.h };
}
const keyOf = (axis, pos) => axis + ':' + Math.round(pos * 20);

function computeWalls(p) {
  const groups = new Map();
  for (const room of p.rooms) for (const side of SIDES) {
    const l = sideLine(room, side), k = keyOf(l.axis, l.pos);
    if (!groups.has(k)) groups.set(k, { axis: l.axis, pos: l.pos, iv: [] });
    groups.get(k).iv.push([l.a, l.b]);
  }
  const gapsByKey = new Map();
  for (const o of p.openings) {
    const room = p.rooms.find(r => r.id === o.room);
    if (!room) continue;
    const l = sideLine(room, o.side);
    const a = Math.min(l.a + o.offset, l.b), b = Math.min(a + o.width, l.b);
    if (b - a < 0.2) continue;
    const k = keyOf(l.axis, l.pos);
    if (!gapsByKey.has(k)) gapsByKey.set(k, []);
    gapsByKey.get(k).push({ a, b, type: o.type, side: o.side });
  }
  const solids = [], gaps = [];
  for (const [k, g] of groups) {
    g.iv.sort((p1, p2) => p1[0] - p2[0]);
    const merged = [];
    for (const [a, b] of g.iv) {
      const last = merged[merged.length - 1];
      if (last && a <= last[1] + 0.01) last[1] = Math.max(last[1], b); else merged.push([a, b]);
    }
    const cuts = (gapsByKey.get(k) || []).slice().sort((c1, c2) => c1.a - c2.a);
    for (const [a, b] of merged) {
      let cur = a;
      for (const c of cuts) {
        const ca = Math.max(c.a, a), cb = Math.min(c.b, b);
        if (cb - ca < 0.2) continue;
        if (ca > cur + 0.01) solids.push({ axis: g.axis, pos: g.pos, a: cur, b: ca });
        gaps.push({ axis: g.axis, pos: g.pos, a: ca, b: cb, type: c.type, side: c.side });
        cur = Math.max(cur, cb);
      }
      if (b > cur + 0.01) solids.push({ axis: g.axis, pos: g.pos, a: cur, b });
    }
  }
  return { solids, gaps };
}
function bbox(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of p.rooms) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
  return isFinite(x0) ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: 10, y1: 8 };
}
const roomAt = (x, y) => plan.rooms.find(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);

// ---------- 실행 취소 ----------
const undoStack = [], redoStack = [];
const shot = () => JSON.stringify({ rooms: plan.rooms, openings: plan.openings, items: plan.items, touched: plan.touched });
function mark() { undoStack.push(shot()); if (undoStack.length > 80) undoStack.shift(); redoStack.length = 0; }
function restore(s) {
  Object.assign(plan, JSON.parse(s)); sel = null;
  layoutCtx = autoLayout(plan, computeWalls(plan).gaps).ctx;   // 되돌린 방 구조에 맞춰 IoT 기준 위치도 다시 잡는다
  fitView(); draw2D();
}
function undo() { if (!undoStack.length) return; redoStack.push(shot()); restore(undoStack.pop()); }
function redo() { if (!redoStack.length) return; undoStack.push(shot()); restore(redoStack.pop()); }

// 가구·가전을 우리가 먼저 놓는다
function relayout() {
  const { gaps } = computeWalls(plan);
  const res = autoLayout(plan, gaps);
  plan.items = res.items.map(d => ({ id: newId(), ...d }));
  layoutCtx = res.ctx; plan.touched = false;
  if (sel && sel.kind === 'item') sel = null;
}
// 방 구조가 바뀐 뒤: 고객이 가구를 손대지 않았으면 새 구조에 맞춰 다시 놓고, 손댔으면 그대로 둔다
function afterStructure() {
  if (!plan.touched) relayout(); else layoutCtx = autoLayout(plan, computeWalls(plan).gaps).ctx;
}
function buildIot() { iot = iotFor(plan, layoutCtx); }
// 도면 p에 제안할 IoT 제품 자리(첫 화면 미리보기는 고객 도면과 따로 샘플 도면으로 부른다)
function iotFor(p, ctx) {
  const { gaps } = computeWalls(p);
  let list = iotLayout(p, gaps, ctx).map(d => ({ id: newId(), ...d }));
  // 허브와 공기질 센서는 TV장 위에 올려 두므로, TV장을 옮겼으면 따라간다
  const con = p.items.find(i => i.type === 'console');
  for (const [type, lx] of [['hub', 0.78], ['airsensor', -0.78]]) {
    const d = list.find(i => i.type === type); if (!d) continue;
    if (!con) { list = list.filter(i => i !== d); continue; }
    const rad = con.rot * Math.PI / 180;
    d.x = r2(con.x + Math.cos(rad) * lx); d.y = r2(con.y - Math.sin(rad) * lx);
  }
  return list;
}

// ---------- 벽 끌기: 같은 선 위에 맞닿은 방들이 함께 늘고 줄어 빈 바닥이 생기지 않는다 ----------
function lineGroup(room, side) {
  const l = sideLine(room, side), edges = [];
  for (const r of plan.rooms) for (const s of SIDES) {
    const m = sideLine(r, s);
    if (m.axis === l.axis && Math.abs(m.pos - l.pos) < 0.03) edges.push({ r, s, a: m.a, b: m.b });
  }
  let lo = l.a, hi = l.b, grew = true; const picked = new Set();
  while (grew) {
    grew = false;
    for (const e of edges) if (!picked.has(e) && e.a <= hi + 0.01 && e.b >= lo - 0.01) { picked.add(e); lo = Math.min(lo, e.a); hi = Math.max(hi, e.b); grew = true; }
  }
  return { line: l, edges: [...picked] };
}
function startWall(room, side) {
  const g = lineGroup(room, side);
  let dmin = -Infinity, dmax = Infinity;
  for (const e of g.edges) {
    const size = (e.s === 'N' || e.s === 'S') ? e.r.h : e.r.w;
    if (e.s === 'N' || e.s === 'W') dmax = Math.min(dmax, size - MIN); else dmin = Math.max(dmin, MIN - size);
  }
  const inGroup = new Set(g.edges.map(e => e.r.id + e.s)), lines = new Set();
  for (const r of plan.rooms) for (const s of SIDES) {
    const m = sideLine(r, s); if (m.axis === g.line.axis && !inGroup.has(r.id + s)) lines.add(r2(m.pos));
  }
  return {
    ...g, dmin, dmax, snapLines: [...lines],
    orig: g.edges.map(e => ({ r: e.r, s: e.s, x: e.r.x, y: e.r.y, w: e.r.w, h: e.r.h })),
    opsAbs: plan.openings.map(o => { const rm = plan.rooms.find(r => r.id === o.room); return rm ? sideLine(rm, o.side).a + o.offset : 0; }),
  };
}
function applyWall(w, raw) {
  let target = snap(w.line.pos + raw);
  for (const c of w.snapLines) if (Math.abs(w.line.pos + raw - c) < 0.12) target = c;   // 다른 벽 선에 맞춰 붙음
  const d = clamp(r2(target - w.line.pos), w.dmin, w.dmax);
  for (const o of w.orig) {
    const r = o.r; r.x = o.x; r.y = o.y; r.w = o.w; r.h = o.h;
    if (o.s === 'N') { r.y = r2(o.y + d); r.h = r2(o.h - d); }
    else if (o.s === 'S') r.h = r2(o.h + d);
    else if (o.s === 'W') { r.x = r2(o.x + d); r.w = r2(o.w - d); }
    else r.w = r2(o.w + d);
  }
  // 문·창은 원래 있던 자리에 그대로 둔다
  plan.openings.forEach((o, i) => {
    const rm = plan.rooms.find(r => r.id === o.room); if (!rm) return;
    const l = sideLine(rm, o.side), len = l.b - l.a;
    o.offset = r2(clamp(w.opsAbs[i] - l.a, 0, Math.max(0, len - o.width)));
  });
  return d;
}

// ---------- 2D 도면 ----------
const svg = $('plan');
const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs, text) => {
  const n = document.createElementNS(NS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (text != null) n.textContent = text;
  return n;
};
function fitView() {
  const b = bbox(plan), pad = 1.0;
  svg.setAttribute('viewBox', `${b.x0 - pad} ${b.y0 - pad - 0.6} ${b.x1 - b.x0 + pad * 2} ${b.y1 - b.y0 + pad * 2 + 0.6}`);
}
const order = it => (CATALOG[it.type].flat ? 0 : CATALOG[it.type].kind === 'furn' ? 1 : 2);
const seg = (l, a, b, attrs) => el('line', l.axis === 'h' ? { x1: a, y1: l.pos, x2: b, y2: l.pos, ...attrs } : { x1: l.pos, y1: a, x2: l.pos, y2: b, ...attrs });

// 방 이름을 가구와 겹치지 않는 자리에 둔다 (왼쪽 위 → 오른쪽 위 → 아래 → 가운데)
function labelSpot(r, placed) {
  const tw = Math.max(0.3, r.name.length * 0.27), narrow = r.w < tw + 0.5;
  const mx = r.x + r.w / 2, L = r.x + 0.22, R = r.x + r.w - 0.22, top = r.y + 0.48, bot = r.y + r.h - 0.24;
  const cands = narrow
    ? [[mx, top, 'middle'], [mx, r.y + 0.95, 'middle'], [mx, r.y + r.h / 2, 'middle'], [mx, bot, 'middle']]
    : [[L, top, 'start'], [L + 0.7, top, 'start'], [mx, top, 'middle'], [R, top, 'end'], [mx, r.y + r.h / 2, 'middle'], [L, bot, 'start'], [R, bot, 'end']];
  const hit = ([x, y, an]) => {
    const x0 = an === 'start' ? x : an === 'end' ? x - tw : x - tw / 2, x1 = x0 + tw;
    if (x0 < r.x + 0.1 || x1 > r.x + r.w - 0.1) return !narrow;
    if (placed.some(q => x0 < q.x1 + 0.7 && x1 > q.x0 - 0.7 && Math.abs(y - q.y) < 0.36)) return true;
    return plan.items.some(it => {
      const c = CATALOG[it.type]; if (c.flat) return false;
      const turned = Math.round((it.rot || 0) / 90) % 2 !== 0, ex = (turned ? c.d : c.w) / 2, ey = (turned ? c.w : c.d) / 2;
      return x0 < it.x + ex + 0.04 && x1 > it.x - ex - 0.04 && y - 0.3 < it.y + ey && y + 0.08 > it.y - ey;
    });
  };
  const [x, y, anchor] = cands.find(c => !hit(c)) || cands[0];
  const x0 = anchor === 'start' ? x : anchor === 'end' ? x - tw : x - tw / 2;
  placed.push({ x0, x1: x0 + tw, y });
  return { x, y, anchor };
}
// 벽에 거는 제품은 가장 가까운 벽에 붙이고 방 안쪽을 보게 한다
function stickToWall(it) {
  const c = CATALOG[it.type]; if (!c.wall) return;
  const r = roomAt(it.x, it.y) || plan.rooms.slice().sort((a, b) => Math.hypot(a.x + a.w / 2 - it.x, a.y + a.h / 2 - it.y) - Math.hypot(b.x + b.w / 2 - it.x, b.y + b.h / 2 - it.y))[0];
  if (!r) return;
  const d = { N: it.y - r.y, S: r.y + r.h - it.y, W: it.x - r.x, E: r.x + r.w - it.x };
  const s = SIDES.slice().sort((a, b) => d[a] - d[b])[0], off = c.d / 2 + 0.09, hw = c.w / 2 + 0.1;
  if (s === 'N' || s === 'S') { it.y = r2(s === 'N' ? r.y + off : r.y + r.h - off); it.x = r2(clamp(it.x, r.x + Math.min(hw, r.w / 2), r.x + r.w - Math.min(hw, r.w / 2))); }
  else { it.x = r2(s === 'W' ? r.x + off : r.x + r.w - off); it.y = r2(clamp(it.y, r.y + Math.min(hw, r.h / 2), r.y + r.h - Math.min(hw, r.h / 2))); }
  it.rot = { N: 0, S: 180, W: 90, E: 270 }[s];
}

function draw2D() {
  svg.replaceChildren();
  svg.setAttribute('class', 'tool-' + tool);
  if (overlay.on && overlay.rect) svg.append(el('image', { href: overlay.url, ...overlay.rect, preserveAspectRatio: 'none', opacity: 0.8, 'pointer-events': 'none' }));
  const sr = selRoom();
  for (const r of plan.rooms) {
    svg.append(el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: ROOM_FILL[r.type] || ROOM_FILL.living, 'fill-opacity': overlay.on ? 0.3 : 1, class: 'room' + (r === sr ? ' sel' : ''), 'data-room': r.id }));
  }
  // 벽을 잡는 자리 (보이지 않음)
  for (const r of plan.rooms) for (const s of SIDES) {
    const l = sideLine(r, s);
    svg.append(seg(l, l.a, l.b, { class: 'whit ' + (l.axis === 'h' ? 'ns' : 'ew'), 'data-wall': r.id + '|' + s }));
  }
  // 문·창을 잡는 자리. 가구보다 먼저 그려, 벽 가까이 놓인 가구를 누르면 가구가 잡히게 한다
  plan.openings.forEach((o, i) => {
    const rm = plan.rooms.find(r => r.id === o.room); if (!rm) return;
    const l = sideLine(rm, o.side), a = l.a + o.offset;
    svg.append(seg(l, a, Math.min(l.b, a + o.width), { class: 'ophit ' + (l.axis === 'h' ? 'h' : 'v'), 'data-op': i }));
  });
  // 가구 · 가전 (러그 → 가구 → 가전 순)
  const labels = [], si = selItem();
  for (const it of plan.items.slice().sort((a, b) => order(a) - order(b))) {
    const c = CATALOG[it.type];
    const g = el('g', { class: `it ${c.kind}` + (it === si ? ' sel' : ''), 'data-item': it.id, transform: `rotate(${-it.rot} ${it.x} ${it.y})`, opacity: overlay.on ? 0.55 : 1 });
    if (c.round) g.append(el('circle', { cx: it.x, cy: it.y, r: c.w / 2, fill: c.fill, class: 'sh' }));
    else {
      g.append(el('rect', { x: it.x - c.w / 2, y: it.y - c.d / 2, width: c.w, height: c.d, rx: 0.05, fill: c.fill, class: 'sh', 'fill-opacity': c.flat ? 0.55 : 1 }));
      if (['sofa', 'bed', 'bedS'].includes(it.type)) g.append(el('rect', { x: it.x - c.w / 2, y: it.y - c.d / 2, width: c.w, height: 0.16, rx: 0.05, class: 'back' }));
    }
    g.append(el('title', {}, c.name));
    svg.append(g);
    if (c.kind === 'appl') labels.push([it, c.code, 'appl']);
    else if (!c.flat && c.w >= 0.9) labels.push([it, c.name, '']);
  }
  const { solids, gaps } = computeWalls(plan);
  for (const s of solids) svg.append(seg(s, s.a, s.b, { class: 'wall' }));
  for (const g of gaps) {
    if (g.type === 'window') svg.append(seg(g, g.a, g.b, { class: 'win' }));
    else if (g.type === 'entry') svg.append(seg(g, g.a, g.b, { class: 'entry' }));
    else if (g.type === 'door') {
      const w = g.b - g.a, inward = (g.side === 'N' || g.side === 'W') ? 1 : -1;
      const d = g.axis === 'h'
        ? `M ${g.a} ${g.pos} L ${g.a} ${g.pos + inward * w} A ${w} ${w} 0 0 ${inward > 0 ? 0 : 1} ${g.b} ${g.pos}`
        : `M ${g.pos} ${g.a} L ${g.pos + inward * w} ${g.a} A ${w} ${w} 0 0 ${inward > 0 ? 1 : 0} ${g.pos} ${g.b}`;
      svg.append(el('path', { d, class: 'door' }));
    }
  }
  // 선택한 문·창 표시
  plan.openings.forEach((o, i) => {
    const rm = plan.rooms.find(r => r.id === o.room); if (!rm || !(sel && sel.kind === 'op' && sel.id === i)) return;
    const l = sideLine(rm, o.side), a = l.a + o.offset;
    svg.append(seg(l, a, Math.min(l.b, a + o.width), { class: 'opsel' }));
  });
  for (const [it, text, cls] of labels) svg.append(el('text', { x: it.x, y: it.y, class: 'itl ' + cls }, text));
  const placed = [];
  for (const r of plan.rooms) { const q = labelSpot(r, placed); svg.append(el('text', { x: q.x, y: q.y, class: 'lbl', 'text-anchor': q.anchor }, r.name)); }
  if (sr) {
    // 치수: 누르면 숫자로 고칠 수 있다
    svg.append(el('text', { x: sr.x + sr.w / 2, y: sr.y - 0.32, class: 'dim', 'data-dim': 'w' }, `가로 ${r2(sr.w)}m`));
    svg.append(el('text', { x: sr.x - 0.32, y: sr.y + sr.h / 2, class: 'dim', 'data-dim': 'h', transform: `rotate(-90 ${sr.x - 0.32} ${sr.y + sr.h / 2})` }, `세로 ${r2(sr.h)}m`));
    for (const [side, x, y, cls] of [
      ['N', sr.x + sr.w / 2, sr.y, 'ns'], ['S', sr.x + sr.w / 2, sr.y + sr.h, 'ns'],
      ['W', sr.x, sr.y + sr.h / 2, 'ew'], ['E', sr.x + sr.w, sr.y + sr.h / 2, 'ew']]) {
      svg.append(el('circle', { cx: x, cy: y, r: 0.14, class: 'handle ' + cls, 'data-handle': side }));
    }
  }
  drawInspector();
  sync3D();
  $('undo').disabled = !undoStack.length; $('redo').disabled = !redoStack.length;
  for (const b of document.querySelectorAll('#editTools [data-tool]')) b.classList.toggle('on', b.dataset.tool === tool);
  $('overlayBtn').classList.toggle('on', overlay.on);
  $('hint2d').textContent = tool === 'door' ? '문을 낼 벽을 누르세요' : tool === 'window' ? '창을 낼 벽을 누르세요' : '벽을 끌면 맞닿은 방이 함께 바뀝니다 · 가구와 문·창도 끌어서 옮깁니다';
}

function svgPoint(e) {
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return { x: pt.x, y: pt.y };
}
function addOpening(key, p) {
  const [rid, side] = key.split('|'), room = plan.rooms.find(r => r.id === rid); if (!room) return;
  const l = sideLine(room, side), len = l.b - l.a;
  const width = Math.min(tool === 'window' ? 1.6 : 0.9, len - 0.2); if (width < 0.5) return;
  mark();
  const offset = clamp(snap5((l.axis === 'h' ? p.x : p.y) - l.a - width / 2), 0, len - width);
  plan.openings.push({ room: rid, side, type: tool, offset: r2(offset), width: r2(width) });
  sel = { kind: 'op', id: plan.openings.length - 1 }; tool = 'select';
  afterStructure();
}

let drag = null;
svg.addEventListener('pointerdown', e => {
  const t = e.target, p = svgPoint(e), d = t.dataset || {};
  if (d.dim) {   // 치수 글자를 누르면 숫자 입력으로
    e.preventDefault();
    setTimeout(() => { const inp = insp.querySelector(d.dim === 'w' ? '#iW' : '#iH'); if (inp) { inp.focus(); inp.select(); } });
    return;
  }
  if (tool !== 'select') { if (d.wall) addOpening(d.wall, p); else tool = 'select'; draw2D(); return; }
  const itEl = t.closest('[data-item]');
  if (d.op != null) {
    sel = { kind: 'op', id: +d.op };
    const o = plan.openings[+d.op];
    drag = { mode: 'op', start: p, o, orig: o.offset };
  } else if (itEl) {
    sel = { kind: 'item', id: itEl.dataset.item };
    const it = selItem();
    // TV장을 끌면 그 위의 TV도 함께 움직인다
    const riders = it.type === 'console' ? plan.items.filter(i => i.type === 'tv' && Math.hypot(i.x - it.x, i.y - it.y) < 0.4) : [];
    drag = { mode: 'item', start: p, orig: { ...it }, it, riders: riders.map(r => ({ r, o: { ...r } })) };
  } else if (d.handle && selRoom()) {
    drag = { mode: 'wall', start: p, wall: startWall(selRoom(), d.handle) };
  } else if (d.wall) {
    const [rid, side] = d.wall.split('|');
    sel = { kind: 'room', id: rid };
    drag = { mode: 'wall', start: p, wall: startWall(selRoom(), side) };
  } else if (d.room) sel = { kind: 'room', id: d.room };
  else sel = null;
  if (drag) svg.setPointerCapture(e.pointerId);
  draw2D();
});
svg.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = svgPoint(e), dx = p.x - drag.start.x, dy = p.y - drag.start.y;
  if (!drag.moved) { if (Math.hypot(dx, dy) < 0.04) return; drag.moved = true; mark(); }
  if (drag.mode === 'item') {
    const sx = snap5(dx), sy = snap5(dy);
    drag.it.x = r2(drag.orig.x + sx); drag.it.y = r2(drag.orig.y + sy);
    for (const { r, o } of drag.riders) { r.x = r2(o.x + sx); r.y = r2(o.y + sy); }
    drag.it.reason = ''; plan.touched = true;
  } else if (drag.mode === 'op') {
    const rm = plan.rooms.find(r => r.id === drag.o.room), l = sideLine(rm, drag.o.side);
    drag.o.offset = r2(clamp(snap5(drag.orig + (l.axis === 'h' ? dx : dy)), 0, Math.max(0, l.b - l.a - drag.o.width)));
  } else if (drag.mode === 'wall') {
    applyWall(drag.wall, drag.wall.line.axis === 'h' ? dy : dx);
  }
  draw2D();
});
function endDrag() {
  if (!drag) return;
  const structural = drag.moved && drag.mode !== 'item';
  if (drag.moved && drag.mode === 'item') stickToWall(drag.it);
  drag = null;
  if (!structural) draw2D();
  if (structural) { afterStructure(); fitView(); draw2D(); }
}
svg.addEventListener('pointerup', endDrag);
svg.addEventListener('pointercancel', endDrag);

// ---------- 선택한 방·가구·문 정보 ----------
const insp = $('insp');
function drawInspector() {
  const nF = plan.items.filter(i => CATALOG[i.type].kind === 'furn').length, nA = plan.items.filter(i => CATALOG[i.type].kind === 'appl').length;
  const key = sel ? sel.kind + ':' + sel.id : '';
  const it = selItem(), op = selOp(), r = selRoom();
  if (it) {
    const c = CATALOG[it.type], room = roomAt(it.x, it.y);
    insp.dataset.key = key;
    insp.innerHTML = `<b>${c.name}</b> <span class="mu">· ${c.kind === 'appl' ? '가전' : '가구'} · ${room ? room.name : '집 밖'}</span>
      <div class="why">${it.reason || (c.wall ? '끌어서 옮기면 가장 가까운 벽에 붙습니다.' : '끌어서 옮기거나 방향을 바꿀 수 있습니다.')}</div>
      <div class="row">${c.wall ? '' : '<button class="btn" data-act="rot">방향 돌리기</button>'}<button class="btn" data-act="rm">치우기</button></div>`;
    return;
  }
  if (op) {
    if (insp.dataset.key !== key) {
      insp.dataset.key = key;
      insp.innerHTML = `<b>문·창</b><br>
        <label>종류 <select id="oType">${Object.entries(OP_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label>폭 <input type="number" id="oW" step="0.1" min="0.5">m</label>
        <div class="row" style="margin-top:8px"><button class="btn" data-act="rmop">없애기</button></div>`;
      insp.querySelector('#oType').addEventListener('change', e => { mark(); op.type = e.target.value; afterStructure(); draw2D(); });
      insp.querySelector('#oW').addEventListener('change', e => {
        const rm = plan.rooms.find(x => x.id === op.room), l = sideLine(rm, op.side);
        mark(); op.width = r2(clamp(+e.target.value || op.width, 0.5, l.b - l.a)); op.offset = r2(clamp(op.offset, 0, l.b - l.a - op.width));
        afterStructure(); draw2D();
      });
    }
    insp.querySelector('#oType').value = op.type;
    const w = insp.querySelector('#oW'); if (document.activeElement !== w) w.value = op.width;
    return;
  }
  if (!r) {
    insp.dataset.key = '';
    const indoor = plan.rooms.filter(x => x.type !== 'balcony').reduce((s, x) => s + x.w * x.h, 0);
    insp.innerHTML = `<span class="mu">방·벽·가구·문을 누르면 여기에서 고칠 수 있습니다.</span>
      <div style="margin-top:8px">실내 <b>${indoor.toFixed(1)}㎡</b> · 방 ${plan.rooms.length}곳<br>가구 ${nF}개 · 가전 ${nA}개를 미리 놓았습니다</div>`;
    return;
  }
  if (insp.dataset.key !== key) {
    insp.dataset.key = key;
    insp.innerHTML = `<label>이름 <input type="text" id="iName"></label>
      <label>용도 <select id="iType">${Object.entries(ROOM_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><br>
      <label>가로 <input type="number" id="iW" step="0.1" min="${MIN}">m</label>
      <label>세로 <input type="number" id="iH" step="0.1" min="${MIN}">m</label>
      <div id="iArea" class="mu" style="margin:4px 0 8px"></div>
      <div class="row"><button class="btn" data-act="rmroom">이 방 없애기</button></div>`;
    const name = insp.querySelector('#iName');
    name.addEventListener('focus', mark, { once: true });
    name.addEventListener('input', e => { r.name = e.target.value; draw2D(); });
    insp.querySelector('#iType').addEventListener('change', e => { mark(); r.type = e.target.value; afterStructure(); draw2D(); });
    // 가로는 오른쪽 벽, 세로는 아래쪽 벽을 옮긴다
    const size = (k, side, e) => { const v = +e.target.value; if (!v) return; mark(); applyWall(startWall(r, side), v - r[k]); afterStructure(); fitView(); draw2D(); };
    insp.querySelector('#iW').addEventListener('change', e => size('w', 'E', e));
    insp.querySelector('#iH').addEventListener('change', e => size('h', 'S', e));
  }
  const set = (id, v) => { const n = insp.querySelector(id); if (document.activeElement !== n) n.value = v; };
  set('#iName', r.name); set('#iType', r.type); set('#iW', r2(r.w)); set('#iH', r2(r.h));
  insp.querySelector('#iArea').textContent = `넓이 ${(r.w * r.h).toFixed(1)}㎡`;
}
function removeSelected() {
  const it = selItem(), op = selOp(), r = selRoom();
  if (!it && !op && !r) return;
  mark();
  if (it) { plan.items = plan.items.filter(x => x !== it); plan.touched = true; }
  else if (op) { plan.openings.splice(sel.id, 1); sel = null; afterStructure(); }
  else { plan.rooms = plan.rooms.filter(x => x !== r); plan.openings = plan.openings.filter(o => o.room !== r.id); sel = null; afterStructure(); fitView(); }
  sel = null; draw2D();
}
insp.addEventListener('click', e => {
  const act = e.target.dataset.act; if (!act) return;
  if (act === 'rot') { const it = selItem(); if (!it) return; mark(); it.rot = (it.rot + 90) % 360; plan.touched = true; draw2D(); }
  else removeSelected();
});

// ---------- 도면 위 도구 ----------
$('addItem').innerHTML = '<option value="">＋ 가구·가전 놓기</option>' +
  [['furn', '가구'], ['appl', '가전']].map(([k, label]) => `<optgroup label="${label}">${Object.entries(CATALOG).filter(([, c]) => c.kind === k).map(([t, c]) => `<option value="${t}">${c.name}</option>`).join('')}</optgroup>`).join('');
$('addItem').addEventListener('change', e => {
  const type = e.target.value; e.target.value = ''; if (!type) return;
  const room = selRoom() || plan.rooms.find(r => r.type === 'living') || plan.rooms[0]; if (!room) return;
  mark();
  const it = { id: newId(), type, x: r2(room.x + room.w / 2), y: r2(room.y + room.h / 2), rot: 0, reason: '' };
  stickToWall(it);
  plan.items.push(it); plan.touched = true; sel = { kind: 'item', id: it.id }; draw2D();
});
$('editTools').addEventListener('click', e => {
  const b = e.target.closest('[data-tool]'); if (!b) return;
  tool = b.dataset.tool; draw2D();
});
$('addRoom').addEventListener('click', () => {
  mark();
  const b = bbox(plan), id = 'room_' + Date.now().toString(36);
  plan.rooms.push({ id, name: '새 방', type: 'bedroom', x: r2(b.x1), y: r2(b.y0), w: 3, h: 3 });   // 집 오른쪽 벽에 붙여 만든다
  plan.openings.push({ room: id, side: 'W', type: 'door', offset: 1, width: 0.9 });
  sel = { kind: 'room', id }; afterStructure(); fitView(); draw2D();
});
$('overlayBtn').addEventListener('click', () => { overlay.on = !overlay.on; draw2D(); });
$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);
$('relayout').addEventListener('click', () => { mark(); relayout(); draw2D(); });
window.addEventListener('keydown', e => {
  if (step !== 2 || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); removeSelected(); }
  else if (e.code === 'Escape') { tool = 'select'; sel = null; draw2D(); }
});

// ---------- 3D ----------
let scene = null, walls3d = null;
// 현관문 위치와 집 안쪽 방향
function entryOf(walls) {
  const g = walls.gaps.find(g => g.type === 'entry'); if (!g) return null;
  const n = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }[g.side];
  const mid = (g.a + g.b) / 2;
  return { x: g.axis === 'h' ? mid : g.pos, y: g.axis === 'h' ? g.pos : mid, nx: n[0], ny: n[1] };
}
// 현관문 바깥의 디딤 공간 (폭 2.4m, 깊이 2.2m)
function porchOf(e) {
  if (!e) return null;
  const ox = -e.nx * 2.2, oy = -e.ny * 2.2;
  return e.nx ? { x0: Math.min(e.x, e.x + ox), x1: Math.max(e.x, e.x + ox), y0: e.y - 1.2, y1: e.y + 1.2 }
              : { x0: e.x - 1.2, x1: e.x + 1.2, y0: Math.min(e.y, e.y + oy), y1: Math.max(e.y, e.y + oy) };
}
// 캐릭터가 서는 자리. 가구 기준 좌표(옆 lx, 앞 lz)를 도면 좌표로 바꾼다
const spots = () => spotsOf(plan, iot, walls3d);
function spotsOf(p, list, walls) {
  const from = (it, lx, lz) => { const a = (it.rot || 0) * Math.PI / 180; return { x: it.x + lx * Math.cos(a) + lz * Math.sin(a), y: it.y - lx * Math.sin(a) + lz * Math.cos(a) }; };
  const one = t => p.items.find(i => i.type === t);
  const liv = p.rooms.find(r => r.type === 'living') || p.rooms[0];
  const home = { x: liv.x + liv.w / 2, y: liv.y + liv.h / 2 };
  const e = entryOf(walls), s = { home };
  s.outside = e ? { x: e.x - e.nx * 1.6, y: e.y - e.ny * 1.6 } : home;
  s.doorFront = e ? { x: e.x - e.nx * 0.75, y: e.y - e.ny * 0.75 } : home;
  s.entryIn = e ? { x: e.x + e.nx * 0.9, y: e.y + e.ny * 0.9 } : home;
  s.sofa = one('sofa') ? from(one('sofa'), 0, 0.85) : home;
  s.bed = one('bed') ? from(one('bed'), 1.2, 0.3) : home;
  if (one('sofa')) s.sit = { ...from(one('sofa'), 0, 0.12), rot: one('sofa').rot };
  if (one('bed')) s.lie = { ...from(one('bed'), -0.38, 0.6), rot: one('bed').rot };
  s.kitchen = one('counter') ? from(one('counter'), 0, 0.8) : home;
  const ds = list.find(i => i.type === 'doorsensor');
  s.window = ds ? from(ds, 0.6, 0.7) : home;
  // 거실에서 가장 넓은 창 앞: 창쪽을 보고 서서 창을 민다(scene3d가 여는 창과 같은 창)
  const lr = p.rooms.filter(r => r.type === 'living').sort((a, b) => b.w * b.h - a.w * a.h)[0];
  const wg = lr && walls.gaps.filter(g => g.type === 'window' && windowOnRoom(g, lr)).sort((a, b) => (b.b - b.a) - (a.b - a.a))[0];
  if (wg) {
    const n = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }[wg.side], m = (wg.a + wg.b) / 2;
    const mx = wg.axis === 'h' ? m : wg.pos, my = wg.axis === 'h' ? wg.pos : m;
    s.window = s.push = { x: mx + n[0] * 0.62, y: my + n[1] * 0.62, rot: Math.atan2(-n[0], -n[1]) * 180 / Math.PI };
  }
  return s;
}
// 도면 확인 단계: 도면(방·문·창·가구)이 바뀌면 3D를 다시 짓는다. 선택만 바꾼 경우와 끌고 있는 중에는 건드리지 않는다
let built3d = '', syncTimer = 0;
function sync3D() {
  if (step !== 2 || !scene) return;
  clearTimeout(syncTimer);
  if (drag) return;
  if (shot() === built3d) return;
  syncTimer = setTimeout(() => { if (step === 2 && !drag) enter3D(false); }, 150);
}
function enter3D(withIot) {
  clearTimeout(syncTimer);
  built3d = shot();
  if (!plan.rooms.length) { $('three').hidden = true; return; }   // 방이 하나도 없으면 3D는 비워 둔다
  show3D(withIot);
  scene.applyFx({ mood: 1, lights: withIot ? 0.6 : 0, tv: false, door: false, ...IDLE }); scene.highlight([]);
  setView('iso');
}
function show3D(withIot) {
  $('three').hidden = false; closeCard();
  if (!scene) { scene = createScene($('three'), { look: QS.get('look') === 'basic' ? 'basic' : QS.get('q') === 'high' ? 'lit' : 'lite' }); window.plannerQuality = scene.quality; if (QS.has('fps')) showFps(); scene.onLabel(openCard); }   // 콘솔 확인용
  scene.resize();
  walls3d = buildInto(scene, plan, withIot ? iot : null);
  // 캐릭터는 현관문 밖에서 문을 바라보고 시작한다. 귀가 웰컴이 같은 자리에서 시작해 자연스럽게 이어진다
  const sp = spots(), e = entryOf(walls3d);
  scene.place(sp.outside.x, sp.outside.y, e ? Math.atan2(e.nx, e.ny) : undefined);
}
// 3D 장면 sc에 도면 p를 짓는다. list(IoT 제품)를 주면 함께 놓고 이름표를 단다. 계산한 벽을 돌려준다
function buildInto(sc, p, list) {
  const walls = computeWalls(p);
  // 카메라는 현관 바깥쪽에 둔다: 현관문 밖에서 시작하는 캐릭터와 현관문이 화면 앞쪽에 보인다.
  // 현관이 없으면 거실의 큰 창 쪽에 둔다
  const b = bbox(p), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const liv = p.rooms.find(r => r.type === 'living') || p.rooms[0];
  const win = p.openings.filter(o => o.room === liv.id && o.type === 'window').sort((a, c) => c.width - a.width)[0];
  const ent = entryOf(walls);
  const front = ent ? [-ent.nx, -ent.ny] : { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[win ? win.side : 'S'];
  let side = [-front[1], front[0]];
  if (side[0] * (liv.x + liv.w / 2 - cx) + side[1] * (liv.y + liv.h / 2 - cy) > 0) side = [-side[0], -side[1]];
  sc.build(p, walls, list ? [...p.items, ...list] : p.items, { showIot: !!list, labels: true, front, side, entry: ent, porch: porchOf(ent) });
  sc.setNav(buildNav(p, walls, p.items, porchOf(ent)));
  return walls;
}
// ---------- 제품 카드: 3D 이름표를 누르면 그 제품의 특징과 기능을 보여 준다 ----------
let cardType = null, cardFrom = null;
const won2 = n => n.toLocaleString('ko-KR') + '원';
function openCard(type, from) {
  const c = CATALOG[type]; if (!c || !c.about) return;
  cardType = type; cardFrom = from || null;
  const label = { appl: '가전', iot: 'IoT 기기', hub: '허브' }[c.kind] || '';
  $('pMeta').innerHTML = `<span class="pcat ${c.kind}">${label}</span>${c.model ? c.model : ''}`;
  $('pName').textContent = c.name; $('pAbout').textContent = c.about;
  $('pPoints').innerHTML = c.points.map(p => `<li>${p}</li>`).join('');
  const used = AUTOMATIONS.filter(a => a.steps.some(s => (s.dev || []).includes(type))).map(a => a.name);
  const rows = [];
  if (c.price) rows.push(['가격', won2(c.price)]);
  if (used.length) rows.push(['쓰이는 자동화', used.join(' · ')]);
  $('pRows').innerHTML = rows.map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join(''); $('pRows').hidden = !rows.length;
  $('pNote').textContent = c.kind === 'appl' ? '가전은 모델마다 지원하는 기능이 다를 수 있습니다. 위 내용은 일반적인 특징입니다.' : ''; $('pNote').hidden = c.kind !== 'appl';
  $('pcard').hidden = false; $('pcard').scrollTop = 0;
  $('pClose').focus({ preventScroll: true });
}
function closeCard(restore) {
  if (!cardType) return;
  cardType = null; $('pcard').hidden = true;
  if (restore && cardFrom && cardFrom.isConnected && cardFrom.style.display !== 'none') cardFrom.focus({ preventScroll: true });
  cardFrom = null;
}
$('pClose').addEventListener('click', () => closeCard(true));
window.addEventListener('keydown', e => { if (e.key === 'Escape' && cardType) { e.preventDefault(); closeCard(true); } });
function setView(kind, o) {
  for (const x of $('viewTools').children) x.classList.toggle('on', x.dataset.view === kind);
  scene.setView(kind, o);
}
$('viewTools').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });

// ---------- 자동화 재생: 캐릭터가 걸어가며 단계가 진행된다 ----------
let playToken = 0, playing = null, playSteps = [];
const wait = ms => new Promise(r => setTimeout(r, ms));
const WX_TAG = '<span class="wxTag">오늘 날씨</span>';
function stopPlay() { playToken++; }
async function play(a) {
  const steps = stepsFor(a, wx);   // 재생을 시작할 때의 날씨로 단계를 정한다
  const my = ++playToken; playing = a.id; playSteps = steps; drawAutos();
  const cap = $('caption');
  const lis = () => document.querySelectorAll(`#autos [data-auto="${a.id}"] li`);
  // 캐릭터를 따라가지 않고 집 전체를 한 화면에 두어, 기기들이 어떻게 함께 동작하는지 한눈에 보이게 한다
  setView('iso');
  const ok = await perform(scene, spots(), a, steps, () => my === playToken, {
    onWalk: () => { cap.hidden = false; cap.innerHTML = `<b>${a.name}</b>이동 중…`; },
    onStep: (i, s) => {
      cap.hidden = false; cap.innerHTML = `<b>${a.name} ${i + 1}/${steps.length}</b>${s.wx ? WX_TAG : ''}${s.text}`;
      lis().forEach((li, j) => { li.className = j === i ? 'now' : j < i ? 'past' : ''; });
    },
  });
  if (!ok) return;
  lis().forEach(li => { li.className = 'past'; });
  cap.innerHTML = `<b>${a.name}</b>완료 — 다시 누르면 처음부터 재생합니다`;
}
// 자동화 a의 단계를 장면 sc에서 차례로 보여 준다. alive()가 false가 되면(다른 재생이 시작되면) 멈추고 false를 돌려준다
async function perform(sc, sp, a, steps, alive, { hold = 2100, onWalk, onStep } = {}) {
  sc.highlight([]);
  if (a.start && sp[a.start]) sc.place(sp[a.start].x, sp[a.start].y);
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.pre) sc.applyFx(s.pre);
    if (s.walk && sp[s.walk]) {
      if (onWalk) onWalk();
      await sc.walkTo(sp[s.walk].x, sp[s.walk].y); if (!alive()) return false;
    }
    if (s.fx) sc.applyFx(s.fx);
    sc.highlight(s.dev);
    if (s.pose && sp[s.pose]) sc.pose(s.pose, sp[s.pose]);
    if (onStep) onStep(i, s);
    await wait(hold); if (!alive()) return false;
  }
  sc.highlight([]);
  return true;
}
function drawAutos() {
  $('autos').innerHTML = AUTOMATIONS.map(a => `
    <button class="auto${a.id === playing ? ' on' : ''}" data-auto="${a.id}">
      <span class="t"><span aria-hidden="true">${a.icon}</span>${a.name}</span>
      <span class="w">${a.when}</span>
      ${a.id === playing ? `<ol>${playSteps.map(s => `<li>${s.wx ? WX_TAG : ''}${s.text}</li>`).join('')}</ol>` : `<span class="s">${a.summary}</span>`}
    </button>`).join('');
}
$('autos').addEventListener('click', e => {
  const b = e.target.closest('[data-auto]'); if (!b) return;
  play(AUTOMATIONS.find(a => a.id === b.dataset.auto));
});

// ---------- 오늘 우리 동네 날씨(4단계) ----------
let wx = null, wxSido = '서울', wxSeq = 0;   // 고른 시·도는 이번 방문 동안만 기억한다
let wxMode = ['good', 'bad'].includes(QS.get('weather')) ? QS.get('weather') : 'live';   // live=오늘 실제 날씨, good·bad=예시 날씨
$('wxSido').innerHTML = SIDOS.map(s => `<option>${s}</option>`).join('');
async function refreshWeather() {
  const my = ++wxSeq;
  $('wxSido').value = wxSido; $('wxMode').value = wxMode; $('wxSido').disabled = wxMode !== 'live'; wx = null;   // 예시 날씨는 지역과 상관없다
  scene.setWeather(null);
  $('wxText').textContent = '날씨를 불러오는 중…'; $('wxNote').textContent = '';
  const w = await loadWeather(wxSido, wxMode === 'live' ? null : wxMode);
  if (my !== wxSeq) return;   // 그사이 시·도를 또 바꿨으면 늦게 온 결과는 버린다
  wx = w; scene.setWeather(w);
  $('wxText').textContent = bandText(w); $('wxNote').textContent = bandNote(w);
}
$('wxMode').addEventListener('change', e => { wxMode = e.target.value; refreshWeather(); });
$('wxSido').addEventListener('change', e => { wxSido = e.target.value; refreshWeather(); });

// ---------- 앱에 적용: 루틴 고르기 → 필요한 기기 → 구매하기 ----------
const won = n => n.toLocaleString('ko-KR') + '원';
const CART_KINDS = new Set(['iot', 'hub']);   // 장바구니에는 IoT 기기만 담는다. 가전은 이미 배치한 것으로 본다
const devsOf = a => [...new Set(allStepsOf(a).flatMap(s => s.dev || []))].filter(t => CATALOG[t]);   // 날씨 때문에 생길 수 있는 단계의 기기까지 센다
let picked = new Set();
function cart() {
  const need = new Set(AUTOMATIONS.filter(a => picked.has(a.id)).flatMap(devsOf));
  if (picked.size) need.add('hub');   // 허브는 자동화를 실행하는 중심이라 루틴을 하나라도 고르면 넣는다
  const count = {};
  for (const i of iot) if (need.has(i.type) && CART_KINDS.has(CATALOG[i.type].kind)) count[i.type] = (count[i.type] || 0) + 1;
  const rows = Object.entries(count).map(([t, n]) => ({ c: CATALOG[t], n }));
  return { rows, qty: rows.reduce((s, r) => s + r.n, 0), sum: rows.reduce((s, r) => s + r.c.price * r.n, 0) };
}
function drawRoutines() {
  $('routines').innerHTML = '<legend class="sr">루틴 선택</legend>' + AUTOMATIONS.map(a => `
    <label class="rt">
      <input type="checkbox" value="${a.id}"${picked.has(a.id) ? ' checked' : ''}>
      <b><span aria-hidden="true">${a.icon}</span>${a.name}</b>
      <small>${a.when}</small>
      <span class="tags">${devsOf(a).map(t => `<i${CART_KINDS.has(CATALOG[t].kind) ? '' : ' class="own"'}>${CATALOG[t].name}</i>`).join('')}</span>
    </label>`).join('') + '<p class="tagNote">점선 꼬리표는 이미 배치한 가전이라 구매 목록에 넣지 않았습니다.</p>';
}
function drawCart() {
  const { rows, sum } = cart();
  $('buy').innerHTML = rows.map(({ c, n }) => `<span><b>${c.name}</b> ${n}개 · ${c.model} · ${won(c.price * n)}</span>`).join('')
    || '<span class="empty">고른 루틴이 없습니다.</span>';
  $('buySum').innerHTML = `<b>합계 약 ${won(sum)}</b>LGE.com 2026-12-15 판매가 기준, 설치비·결합할인 제외`;
  $('buyBtn').disabled = !rows.length; $('buyMsg').hidden = !!picked.size;
  const sel = AUTOMATIONS.filter(a => picked.has(a.id));
  $('guides').innerHTML = sel.map((a, i) => `
    <details${i === 0 ? ' open' : ''}>
      <summary><span aria-hidden="true" style="margin:0 6px 0 0">${a.icon}</span>${a.name}<span>${a.when}</span></summary>
      <ol>
        <li>ThinQ 앱을 열고 <kbd>루틴</kbd> 탭에서 <kbd>+ 새 루틴</kbd>을 누릅니다.</li>
        <li><b>언제</b> 실행할지 고릅니다: <kbd>${a.guide.trigger}</kbd></li>
        ${a.guide.conditions.length ? `<li><b>조건</b>을 더합니다:<ul>${a.guide.conditions.map(c => `<li>${c}</li>`).join('')}</ul></li>` : ''}
        <li><b>무엇을</b> 할지 차례로 더합니다:<ul>${a.guide.actions.map(c => `<li>${c}</li>`).join('')}</ul></li>
        <li>이름을 <kbd>${a.name}</kbd>으로 저장합니다.</li>
      </ol>
    </details>`).join('');
}
function drawGuide() {   // 5단계에 들어올 때마다 루틴 6개를 모두 고른 상태로 시작한다
  picked = new Set(AUTOMATIONS.map(a => a.id));
  drawRoutines(); drawCart();
}
$('routines').addEventListener('change', e => {
  const box = e.target.closest('input[type=checkbox]'); if (!box) return;
  if (box.checked) picked.add(box.value); else picked.delete(box.value);
  drawCart();
});
// 구매 완료 창: 학습용이라 실제 결제 없이 완료 화면만 보여 준다
$('buyBtn').addEventListener('click', () => {
  const { rows, qty, sum } = cart(); if (!rows.length) return;
  $('doneRoutines').textContent = AUTOMATIONS.filter(a => picked.has(a.id)).map(a => a.name).join(', ');
  $('doneCount').textContent = `${rows.length}종 ${qty}개`;
  $('doneTotal').textContent = `약 ${won(sum)}`;
  $('done').showModal();
});
$('doneClose').addEventListener('click', () => $('done').close());
$('doneRestart').addEventListener('click', () => { $('done').close(); maxStep = 1; go(1); });

// ---------- 첫 화면 미리보기: 샘플 집에서 자동화 6가지가 저절로 이어서 재생된다 ----------
// 고객이 고치는 도면(plan)과 섞이지 않게 도면과 3D 장면을 따로 둔다. 3단계(자동화 제안)의 재생보다 빠르게 돌린다
const HERO = { speed: 1.8, hold: 1100, gap: 900 };   // speed: 걷기·조명 변화 배율, hold: 단계마다 머무는 시간(ms), gap: 자동화 사이 쉬는 시간(ms)
let hero = null, heroToken = 0, heroAt = 0;
async function heroPrepare() {
  if (hero) return hero;
  if (!original) original = await (await fetch('plan.json', { cache: 'no-cache' })).json();
  if (step !== 1) return null;   // 주소 옵션(?step=)으로 바로 다른 단계를 연 경우에는 만들지 않는다
  const p = structuredClone(original);
  const res = autoLayout(p, computeWalls(p).gaps);
  p.items = res.items.map(d => ({ id: newId(), ...d }));
  const list = iotFor(p, res.ctx);
  const sc = createScene($('heroScene'), { look: 'lite', speed: HERO.speed, interactive: false });
  sc.resize();
  const walls = buildInto(sc, p, list);
  sc.applyFx({ mood: 1, lights: 0.6, tv: false, door: false, ...IDLE }); sc.highlight([]);
  sc.setView('iso');
  $('heroSpin').hidden = true;
  $('heroBar').innerHTML = AUTOMATIONS.map(() => '<i></i>').join('');
  return (hero = { sc, sp: spotsOf(p, list, walls) });
}
function heroShow(i, text) {
  const a = AUTOMATIONS[i];
  $('heroIc').textContent = a.icon; $('heroName').textContent = a.name; $('heroText').textContent = text;
  [...$('heroBar').children].forEach((x, j) => x.classList.toggle('on', j === i));
}
async function heroRun() {
  const my = ++heroToken, alive = () => my === heroToken && step === 1;
  let h = null;
  try { h = await heroPrepare(); } catch (e) { console.warn('첫 화면 미리보기를 만들지 못했습니다', e); }
  if (!h || !alive()) return;
  // 움직임 줄이기를 켠 고객에게는 장면만 보여 주고 재생하지 않는다
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { heroShow(heroAt, AUTOMATIONS[heroAt].summary); return; }
  while (alive()) {
    const a = AUTOMATIONS[heroAt];
    heroShow(heroAt, '이동 중…');
    const ok = await perform(h.sc, h.sp, a, stepsFor(a, null), alive, {
      hold: HERO.hold,
      onWalk: () => { $('heroText').textContent = '이동 중…'; },
      onStep: (i, s) => { $('heroText').textContent = s.text; },
    });
    if (!ok) return;
    heroAt = (heroAt + 1) % AUTOMATIONS.length;
    await wait(HERO.gap);
  }
}

// ---------- 단계 이동 ----------
// 단계 번호는 1·2·4·5를 쓴다(3은 예전의 "3D로 보기"로, 지금은 2단계와 한 화면이다. ?step=3 같은 옛 주소가 그대로 열리도록 번호를 비워 둔다)
const NEXT = { 2: '자동화 제안 받기 →', 4: '내 ThinQ 앱에 적용하기 →', 5: '처음부터 다시' };
const FOOT = {
  2: '왼쪽 도면을 고치면 3D에 바로 반영됩니다. 가구와 가전은 일반적인 배치로 먼저 놓았습니다. 실제 집과 맞으면 다음으로 넘어가세요.',
  4: '하늘색·붉은색 이름표가 새로 제안하는 제품입니다. 모두 LGE.com에서 판매 중인 품목입니다.',
  5: '',
};
const HINT3D = '바닥을 누르면 캐릭터가 걸어갑니다 (방향키도 가능) · 끌기: 회전 · Ctrl+끌기: 화면 이동 · 휠: 확대';
function go(n) {
  if (n === 3) n = 2;
  if (n >= 4 && (!plan || !plan.rooms.length)) { n = 2; }   // 방이 하나도 없으면 자동화로 넘어가지 않는다
  stopPlay(); playing = null; $('caption').hidden = true;
  step = n; maxStep = Math.max(maxStep, n);
  if (n === 1) heroRun(); else heroToken++;   // 첫 화면을 떠나면 미리보기 재생을 멈춘다
  $('s1').hidden = n !== 1; $('work').hidden = !(n === 2 || n === 4); $('s5').hidden = n !== 5;
  $('work').classList.toggle('dual', n === 2);
  for (const p of [2, 4]) $('p' + p).hidden = n !== p;
  $('stage2d').hidden = n !== 2;
  $('three').hidden = !(n === 2 || n === 4); $('viewTools').hidden = $('three').hidden;
  $('followBtn').hidden = n !== 4;   // 캐릭터 따라가기는 자동화를 재생할 때만 쓴다
  $('hint').textContent = HINT3D;
  document.querySelector('footer').hidden = n === 1;
  $('next').textContent = NEXT[n] || ''; $('footNote').textContent = FOOT[n] || '';
  for (const b of document.querySelectorAll('.stepper button')) {
    const s = +b.dataset.step;
    b.classList.toggle('on', s === n); b.classList.toggle('done', s < n);
    b.disabled = s > maxStep && s !== n;
    if (s === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  }
  if (n !== 2 && n !== 4) closeCard();
  if (n === 2) { tool = 'select'; fitView(); }
  if (n !== 4) { wxSeq++; if (scene) scene.setWeather(null); }   // 날씨 배경은 4단계에서만
  if (n === 2) { enter3D(false); draw2D(); }   // 3D를 먼저 만들어 두면 draw2D 안의 sync3D가 다시 짓지 않는다
  if (n === 4) { buildIot(); enter3D(true); drawAutos(); refreshWeather(); }
  if (n === 5) { buildIot(); drawGuide(); }
}
document.querySelector('.stepper').addEventListener('click', e => {
  const b = e.target.closest('[data-step]'); if (!b || b.disabled) return;
  const n = +b.dataset.step; if (n >= 2 && !plan) return; go(n);
});
$('prev').addEventListener('click', () => go(step === 4 ? 2 : Math.max(1, step - 1)));
$('next').addEventListener('click', () => { if (step === 5) { maxStep = 1; go(1); } else go(step === 2 ? 4 : step + 1); });

// ---------- 시작: 도면 읽기 ----------
async function start(imgUrl, own) {
  if (!original) original = await (await fetch('plan.json', { cache: 'no-cache' })).json();
  plan = structuredClone(original); plan.items = []; plan.touched = false; sel = null; iot = [];
  undoStack.length = 0; redoStack.length = 0;
  // 원본 이미지를 도면 밑에 겹쳐 볼 자리. 샘플은 이미지 안에서 집이 차지하는 범위를 알고 있다
  const b = bbox(plan), f = own ? [0.03, 0.03, 0.97, 0.97] : [20 / 640, 18 / 500, 620 / 640, 478 / 500];
  const w = (b.x1 - b.x0) / (f[2] - f[0]), h = (b.y1 - b.y0) / (f[3] - f[1]);
  Object.assign(overlay, { on: false, url: imgUrl, rect: { x: b.x0 - f[0] * w, y: b.y0 - f[1] * h, width: w, height: h } });
  if (own) {   // 올린 이미지는 찌그러지지 않게 원래 비율을 지켜 도면 가운데에 맞춘다
    const im = new Image();
    im.onload = () => {
      const ar = im.naturalWidth / im.naturalHeight, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
      const iw = Math.min(bw, bh * ar) * 1.06, ih = iw / ar;
      overlay.rect = { x: (b.x0 + b.x1) / 2 - iw / 2, y: (b.y0 + b.y1) / 2 - ih / 2, width: iw, height: ih };
      if (step === 2) draw2D();
    };
    im.src = imgUrl;
  }
  relayout();
  go(2);
  // 샘플은 미리 읽어 둔 결과를 불러온다. 실제 인식이 연결되면 이 자리에서 기다린다
  $('busy').hidden = false;
  $('busyText').textContent = own ? '샘플 도면을 불러오는 중' : '도면을 2D로 옮기는 중';
  $('busySub').textContent = own ? '올린 이미지는 "원본 겹쳐 보기"로 대조할 수 있습니다 (자동 인식 준비 중)' : `방 ${plan.rooms.length}곳, 문·창 ${plan.openings.length}곳 · 가구와 가전 배치`;
  setTimeout(() => { $('busy').hidden = true; }, 1100);
}
$('useSample').addEventListener('click', () => start('images/sample_plan.png', false));
$('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) start(URL.createObjectURL(f), true); });

go(1);
// 주소 옵션: ?step=2|3|4 는 샘플 도면으로 그 단계 화면을 바로 연다(2·3은 같은 화면. 전후 비교·확인용, ?look=basic과 함께 쓴다)
{
  const n = +QS.get('step');
  if (n >= 2 && n <= 4) start('images/sample_plan.png', false).then(() => { $('busy').hidden = true; if (n === 4) go(4); });
}
