// 캐릭터가 걸을 수 있는 곳 계산: 벽·창·가구를 피해 가는 길 찾기
// 좌표는 도면 좌표(m). 격자 한 칸 0.1m
import { CATALOG } from './catalog.js';

const C = 0.1, MARGIN = 2.6, BODY = 0.16, WALL = 0.07;

export function buildNav(plan, walls, items, porch) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const r of plan.rooms) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
  x0 -= MARGIN; y0 -= MARGIN; x1 += MARGIN; y1 += MARGIN;
  const nx = Math.ceil((x1 - x0) / C), ny = Math.ceil((y1 - y0) / C);
  const blocked = new Uint8Array(nx * ny);
  const cx = i => x0 + (i + 0.5) * C, cy = j => y0 + (j + 0.5) * C;
  const ix = x => Math.floor((x - x0) / C), iy = y => Math.floor((y - y0) / C);
  const inside = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny;

  // 방 안과 현관 앞만 걸을 수 있다
  const areas = plan.rooms.map(r => ({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h })); if (porch) areas.push(porch);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = cx(i), y = cy(j);
    if (!areas.some(a => x > a.x0 - 0.08 && x < a.x1 + 0.08 && y > a.y0 - 0.08 && y < a.y1 + 0.08)) blocked[j * nx + i] = 1;
  }
  // 벽과 창: 선분에서 일정 거리 안쪽은 막힘
  const segs = [...walls.solids, ...walls.gaps.filter(g => g.type === 'window')];
  for (const s of segs) {
    const ax = s.axis === 'h' ? s.a : s.pos, ay = s.axis === 'h' ? s.pos : s.a;
    const bx = s.axis === 'h' ? s.b : s.pos, by = s.axis === 'h' ? s.pos : s.b;
    const R = WALL + BODY;
    for (let i = ix(Math.min(ax, bx) - R); i <= ix(Math.max(ax, bx) + R); i++) for (let j = iy(Math.min(ay, by) - R); j <= iy(Math.max(ay, by) + R); j++) {
      if (!inside(i, j)) continue;
      const px = Math.max(ax, Math.min(bx, cx(i))), py = Math.max(ay, Math.min(by, cy(j)));
      if (Math.hypot(cx(i) - px, cy(j) - py) < R) blocked[j * nx + i] = 1;
    }
  }
  // 가구·가전: 돌려 놓은 사각형
  for (const it of items) {
    const c = CATALOG[it.type];
    if (!c || c.flat || c.y0 || (c.kind !== 'furn' && c.kind !== 'appl')) continue;
    const rad = (it.rot || 0) * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad);
    const hw = c.w / 2 + 0.12, hd = c.d / 2 + 0.12, R = Math.hypot(hw, hd);
    for (let i = ix(it.x - R); i <= ix(it.x + R); i++) for (let j = iy(it.y - R); j <= iy(it.y + R); j++) {
      if (!inside(i, j)) continue;
      const dx = cx(i) - it.x, dy = cy(j) - it.y;
      if (Math.abs(dx * cs - dy * sn) < hw && Math.abs(dx * sn + dy * cs) < hd) blocked[j * nx + i] = 1;
    }
  }

  const free = (x, y) => { const i = ix(x), j = iy(y); return inside(i, j) && !blocked[j * nx + i]; };
  function nearestFree(x, y) {
    if (free(x, y)) return { x, y };
    let best = null, bd = 1e9;
    const i0 = ix(x), j0 = iy(y);
    for (let r = 1; r < 30 && !best; r++) for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) {
      if (!inside(i, j) || blocked[j * nx + i]) continue;
      const d = Math.hypot(cx(i) - x, cy(j) - y); if (d < bd) { bd = d; best = { x: cx(i), y: cy(j) }; }
    }
    return best || { x, y };
  }
  const sight = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05);
    for (let k = 1; k < n; k++) if (!free(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n)) return false;
    return true;
  };

  // 출발점에서 갈 수 있는 모든 칸까지의 거리를 구한 뒤, 목적지에 가장 가까운 칸으로 감
  function path(from, to) {
    const s = nearestFree(from.x, from.y), si = ix(s.x), sj = iy(s.y);
    const dist = new Float64Array(nx * ny).fill(Infinity), prev = new Int32Array(nx * ny).fill(-1);
    const heap = [[0, sj * nx + si]]; dist[sj * nx + si] = 0;
    const push = e => { heap.push(e); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let k = 0; for (;;) { let m = k; const l = 2 * k + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } }
      return top;
    };
    let goal = sj * nx + si, gd = Math.hypot(s.x - to.x, s.y - to.y);
    while (heap.length) {
      const [d, id] = pop(); if (d > dist[id]) continue;
      const i = id % nx, j = (id / nx) | 0;
      const g = Math.hypot(cx(i) - to.x, cy(j) - to.y); if (g < gd) { gd = g; goal = id; }
      if (g < C * 0.75) break;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj; if (!inside(a, b) || blocked[b * nx + a]) continue;
        if (di && dj && (blocked[j * nx + a] || blocked[b * nx + i])) continue;   // 모서리를 가로지르지 않음
        const nd = d + (di && dj ? 1.4142 : 1), nid = b * nx + a;
        if (nd < dist[nid]) { dist[nid] = nd; prev[nid] = id; push([nd, nid]); }
      }
    }
    const cells = [];
    for (let id = goal; id !== -1; id = prev[id]) cells.push({ x: cx(id % nx), y: cy((id / nx) | 0) });
    cells.reverse();
    // 꺾이는 점만 남김
    const out = []; let k = 0;
    while (k < cells.length - 1) { let m = cells.length - 1; while (m > k + 1 && !sight(cells[k], cells[m])) m--; out.push(cells[m]); k = m; }
    return out;
  }
  return { free, nearestFree, path };
}
