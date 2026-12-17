// 3D 장면: 벽·바닥·가구·가전·IoT 모델과 조명, 자동화 재생 효과
// 재질·질감·둥근 상자 기법은 ThinQ Real 가상 투어(원석님 제작)에서 가져옴. 쇼룸 도면 치수는 가져오지 않음
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CATALOG } from './catalog.js';
// 후처리: three.js 0.170.0 공식 파일 (docs/specs/planner-3d-lighting)
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// 3D 모습: 'lit'은 비교 화면에서 고른 C(모서리 그늘·따뜻한 햇빛·부드러운 그림자), 'basic'은 이전 모습(?look=basic으로 비교)
// 햇빛·주변 빛·반사 세기는 장면 밝기(mood)에 따라 매 프레임 정해지므로 여기서 바꾸지 않는다
const LOOKS = {
  // lite(기본): 느린 PC용 가벼운 설정. 그림자 · 후처리 · 안티앨리어싱 없이 해상도 1배, 초당 30장
  lite: { post: false, shadows: false, aa: false, ao: 0, aoRadius: 0.6, exposure: 1.05, sunColor: new THREE.Color(0xffefdc).lerp(new THREE.Color(0xffd9b0), 0.6), shadowType: THREE.PCFShadowMap, shadowRadius: 3, shadowMap: 1024 },
  // lit(?q=high): 그림자 + 모서리 그늘 + SMAA. basic(?look=basic): 조명 · 후처리 이전 모습(비교용)
  lit: { post: true, shadows: true, aa: false, ao: 1.1, aoRadius: 0.6, exposure: 1.05, sunColor: new THREE.Color(0xffefdc).lerp(new THREE.Color(0xffd9b0), 0.6), shadowType: THREE.PCFShadowMap, shadowRadius: 5, shadowMap: 2048 },
  basic: { post: false, shadows: true, aa: true, ao: 0, aoRadius: 0.6, exposure: 0.95, sunColor: new THREE.Color(0xffefdc), shadowType: THREE.PCFSoftShadowMap, shadowRadius: 3, shadowMap: 1536 },
};

const PI = Math.PI;
const H = 2.4, T = 0.14, DOOR_H = 2.08;
// 창·문 틈(gap)이 방 r의 바깥 가장자리(틈이 향한 쪽 벽)에 있는가
export function windowOnRoom(gp, r) {
  const e = 0.05, mid = (gp.a + gp.b) / 2;
  if (gp.axis === 'h') return (gp.side === 'N' || gp.side === 'S') && mid >= r.x - e && mid <= r.x + r.w + e && Math.abs(gp.pos - (gp.side === 'N' ? r.y : r.y + r.h)) < e;
  return (gp.side === 'W' || gp.side === 'E') && mid >= r.y - e && mid <= r.y + r.h + e && Math.abs(gp.pos - (gp.side === 'W' ? r.x : r.x + r.w)) < e;
}
const NRM = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] };

// ---------- 도우미 ----------
const mats = new Map();
function mat(color, o) {
  const key = color + Object.entries(o || {}).map(([k, v]) => k + ':' + (v && v.isTexture ? v.uuid : v)).join(',');
  if (!mats.has(key)) {
    const p = Object.assign({ color: new THREE.Color(color), roughness: 0.8, metalness: 0 }, o || {});
    if (p.emissive) p.emissive = new THREE.Color(p.emissive);
    mats.set(key, new THREE.MeshStandardMaterial(p));
  }
  return mats.get(key);
}
function add(o, x, y, z, parent, cast = true) { o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; }
const box = (w, h, d, x, y, z, m, p, cast) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z, p, cast);
const cyl = (rt, rb, h, x, y, z, m, p, seg = 32) => add(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m), x, y, z, p);
function sph(r, x, y, z, m, p, s) { const o = add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), m), x, y, z, p); if (s) o.scale.set(...s); return o; }
const lathe = (pts, x, y, z, m, p) => add(new THREE.Mesh(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), 32), m), x, y, z, p);
function rrShape(w, d, r) {
  r = Math.max(0.0005, Math.min(r, w / 2 - 0.0005, d / 2 - 0.0005));
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d); s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
// 모서리가 둥근 상자. r=평면 모서리 반경, b=위아래 가장자리 라운드
function rbox(w, h, d, x, y, z, m, p, r = 0.06, b) {
  if (Math.min(w, h, d) < 0.006) return box(w, h, d, x, y, z, m, p);   // 아주 얇은 판은 둥글릴 여유가 없음
  b = b == null ? Math.min(r, 0.03) : b; b = Math.max(0.001, Math.min(b, h / 2 - 0.001, w * 0.25, d * 0.25));
  const g = new THREE.ExtrudeGeometry(rrShape(w - 2 * b, d - 2 * b, r - b), { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 8 });
  g.rotateX(-PI / 2); g.translate(0, -(h - 2 * b) / 2, 0);
  return add(new THREE.Mesh(g, m), x, y, z, p);
}
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function ctex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}

// ---------- 질감 ----------
const wood = ctex(512, 512, (g, w, h) => {
  const r = rng(7), n = 8, ph = h / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = `hsl(${33 + r() * 4},${30 + r() * 6}%,${67 + r() * 6}%)`; g.fillRect(0, i * ph, w, ph);
    for (let j = 0; j < 26; j++) {
      g.strokeStyle = `rgba(120,86,52,${0.03 + r() * 0.05})`; g.lineWidth = 1 + r() * 1.5; g.beginPath();
      const y = i * ph + r() * ph; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 6, w * 0.7, y + (r() - 0.5) * 6, w, y + (r() - 0.5) * 4); g.stroke();
    }
    g.fillStyle = 'rgba(95,68,42,.3)'; g.fillRect(0, i * ph, w, 2); g.fillRect(r() * w, i * ph, 2, ph);
  }
}, [1, 1]);
const tile = ctex(512, 512, (g, w, h) => {
  const r = rng(3), n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = `hsl(36,8%,${86 + r() * 4}%)`; g.fillRect(i * s, j * s, s, s); }
  g.fillStyle = '#c9c4bc'; for (let i = 0; i <= n; i++) { g.fillRect(i * s - 1, 0, 3, h); g.fillRect(0, i * s - 1, w, 3); }
}, [1, 1]);
const rugTex = ctex(512, 512, (g, w, h) => {
  g.fillStyle = '#ddd2c0'; g.fillRect(0, 0, w, h); const r = rng(11);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.14})`; g.fillRect(r() * w, r() * h, 2, 2); }
  g.strokeStyle = '#b39a7c'; g.lineWidth = 6; g.strokeRect(22, 22, w - 44, h - 44); g.lineWidth = 2; g.strokeRect(40, 40, w - 80, h - 80);
});
// 화면 글자와 같은 Pretendard (docs/decisions/typography.md)
const FONT = '"Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';
const TV_TEXT = ['어서 오세요', '실내 24°C  ·  습도 45%  ·  공기질 좋음'];
const drawTv = (g, w, h) => {
  g.fillStyle = '#0b2140'; g.fillRect(0, 0, w, h);
  const a = g.createRadialGradient(w * 0.78, h * 0.25, 10, w * 0.78, h * 0.25, w * 0.55); a.addColorStop(0, 'rgba(210,90,60,.75)'); a.addColorStop(1, 'rgba(210,90,60,0)'); g.fillStyle = a; g.fillRect(0, 0, w, h);
  const b = g.createRadialGradient(w * 0.15, h * 0.95, 10, w * 0.15, h * 0.95, w * 0.5); b.addColorStop(0, 'rgba(40,170,160,.55)'); b.addColorStop(1, 'rgba(40,170,160,0)'); g.fillStyle = b; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.font = `600 76px ${FONT}`; g.fillText(TV_TEXT[0], 72, 260);
  g.font = `400 32px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(TV_TEXT[1], 74, 330);
};
const tvTex = ctex(1024, 576, drawTv);
// 웹 글꼴은 필요한 글자를 쓸 때 내려받으므로, 받은 뒤 TV 화면을 다시 그린다
if (document.fonts) Promise.all(TV_TEXT.map(t => document.fonts.load(`600 76px ${FONT}`, t))).then(() => {
  drawTv(tvTex.image.getContext('2d'), tvTex.image.width, tvTex.image.height); tvTex.needsUpdate = true;
}).catch(() => {});
const dots = ctex(128, 128, (g, w, h) => {
  g.fillStyle = '#f1f0ec'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,66,72,.55)';
  for (let y = 4; y < h; y += 8) for (let x = (y / 8 % 2) * 4 + 2; x < w; x += 8) { g.beginPath(); g.arc(x, y, 1.5, 0, PI * 2); g.fill(); }
}, [6, 3]);

// ---------- 공통 재질 ----------
const WHITE = () => mat('#f4f3ef', { roughness: 0.45 });
const LPM = () => mat('#efece6', { roughness: 0.6 });
const OAK = () => mat('#c9a57c', { roughness: 0.6 });
const DARK = () => mat('#26282c', { roughness: 0.4, metalness: 0.15 });
const FAB = () => mat('#d9d3c8', { roughness: 0.95 });
const FAB2 = () => mat('#e5dfd4', { roughness: 0.95 });
const led = (c, i = 1.4) => mat('#ffffff', { emissive: c, emissiveIntensity: i });
// 기류: 휘어지는 얇은 띠에 흐르는 무늬를 입힌다(ThinQ Real 투어와 같은 방식). 무늬 하나를 모든 띠가 같이 쓰고, tick에서 흘린다.
// prof = [기기에서 앞쪽 거리, 높이] 경로, dirs = 뻗는 방향(기기 기준 x,z), spread = 옆으로 갈라지는 띠
let flowTex = null;
function flowTexture() {
  if (flowTex) return flowTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 64); bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.5, 'rgba(255,255,255,0.22)'); bg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 64);   // 옅은 바탕: 띠가 어디로 흐르는지 멀리서도 보이게
  for (let k = 0; k < 5; k++) { const y = 7 + k * 12; for (let x = 0; x < 256; x += 2) { const a = Math.pow(Math.max(0, Math.sin(x / 256 * PI * 2 + k * 1.9)), 2) * 0.95; if (a < 0.01) continue;
    g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, y, 2, 3); g.fillStyle = `rgba(255,255,255,${a * 0.3})`; g.fillRect(x, y - 1, 2, 1); g.fillRect(x, y + 2, 2, 1); } }
  flowTex = new THREE.CanvasTexture(c); flowTex.wrapS = THREE.RepeatWrapping; return flowTex;
}
function flow(g, st, type, prof, dirs, o = {}) {
  const pos = [], uv = [], col = [], idx = []; let base = 0; const n = 24;
  for (const d of dirs) { const lx = -d[1], lz = d[0];
    for (const j of o.spread || [-1, 0, 1]) {
      const c = new THREE.CatmullRomCurve3(prof.map(q => { const f = j * ((o.f0 ?? 0.16) + q[0] * (o.f1 ?? 0.2)); return new THREE.Vector3(d[0] * q[0] + lx * f, q[1] - (j ? 0.04 : 0), d[1] * q[0] + lz * f); }));
      for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), w = (o.w0 ?? 0.09) + t * (o.w1 ?? 0.22), fa = Math.pow(Math.sin(PI * t), 0.7);
        pos.push(p.x - lx * w, p.y, p.z - lz * w, p.x + lx * w, p.y, p.z + lz * w); uv.push(t, 0, t, 1); col.push(1, 1, 1, fa, 1, 1, 1, fa);   // 끝으로 갈수록 투명하게(어두워지지 않게 알파로)
        if (i < n) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      base += (n + 1) * 2; } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
  // 밝은 실내에서는 빛을 더하는 방식(투어)이 흰 바닥에 묻혀서, 하늘색 띠를 덮어 그린다
  const m = new THREE.MeshBasicMaterial({ map: flowTexture(), color: new THREE.Color(o.color || 0x4fb4ff), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, vertexColors: true, toneMapped: false });
  const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 2; mesh.visible = false; mesh.userData.fx = true; g.add(mesh);
  st?.flows.push({ type, m, mesh, gain: o.gain || 0.85 });
}
// 켜지면 빛나는 부분: 기기마다 따로 둔 재질(밝기 = base + k × 동작 정도)
function glow(st, type, color, base, k, c = '#ffffff') {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c), emissive: new THREE.Color(color), emissiveIntensity: base, roughness: 0.2 });
  st?.glows.push({ type, m, base, k }); return m;
}
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]];

// ---------- 모델. 원점은 바닥 가운데, 앞면은 +z ----------
const MODELS = {
  sofa(g) {
    rbox(2.2, 0.3, 0.95, 0, 0.19, 0, FAB(), g, 0.16, 0.07);
    for (const x of [-0.52, 0.52]) { rbox(1.02, 0.2, 0.78, x, 0.43, 0.07, FAB2(), g, 0.14, 0.08); rbox(0.98, 0.5, 0.28, x, 0.68, -0.33, FAB2(), g, 0.12, 0.1); }
    for (const x of [-1.0, 1.0]) rbox(0.22, 0.44, 0.95, x, 0.42, 0, FAB(), g, 0.1, 0.09);
    sph(0.2, -0.6, 0.68, -0.16, mat('#7a7066', { roughness: 0.95 }), g, [0.95, 0.95, 0.5]);
    sph(0.19, 0.55, 0.67, -0.16, mat('#9a8f83', { roughness: 0.95 }), g, [0.95, 0.95, 0.5]);
  },
  ctable(g) {
    rbox(1.1, 0.05, 0.6, 0, 0.37, 0, mat('#2a2b2e', { roughness: 0.5 }), g, 0.04, 0.02);
    rbox(0.8, 0.33, 0.36, 0, 0.165, 0, mat('#2a2b2e', { roughness: 0.5 }), g, 0.03, 0.015);
    lathe([[0, 0], [0.06, 0], [0.085, 0.07], [0.05, 0.17], [0.035, 0.22], [0.047, 0.25]], 0.28, 0.395, 0.05, mat('#f1ece2', { roughness: 0.45, side: THREE.DoubleSide }), g);
    sph(0.06, 0.28, 0.72, 0.05, mat('#6a8a5c'), g, [1, 1.4, 1]);
  },
  rug(g) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.8), mat('#ffffff', { map: rugTex, roughness: 1 }));
    m.rotation.x = -PI / 2; m.position.y = 0.012; m.receiveShadow = true; g.add(m);
  },
  console(g) {
    rbox(1.9, 0.4, 0.42, 0, 0.26, 0, LPM(), g, 0.03, 0.015);
    box(1.8, 0.06, 0.36, 0, 0.03, 0, DARK(), g);
    for (const x of [-0.475, 0.475]) box(0.008, 0.34, 0.01, x, 0.26, 0.212, mat('#c9c4bb'), g, false);
    box(0.008, 0.34, 0.01, 0, 0.26, 0.212, mat('#c9c4bb'), g, false);
  },
  counter(g) {
    rbox(2.4, 0.84, 0.6, 0, 0.42, 0, LPM(), g, 0.02, 0.01);
    box(2.36, 0.08, 0.5, 0, 0.04, -0.02, DARK(), g);
    rbox(2.44, 0.04, 0.64, 0, 0.87, 0, mat('#d7d3cb', { roughness: 0.35 }), g, 0.02, 0.01);
    for (const x of [-0.6, 0, 0.6]) box(0.006, 0.7, 0.01, x, 0.44, 0.302, mat('#c9c4bb'), g, false);
    // 싱크
    rbox(0.52, 0.012, 0.4, -0.72, 0.892, 0.02, mat('#8e9499', { roughness: 0.25, metalness: 0.7 }), g, 0.05, 0.004);
    cyl(0.014, 0.014, 0.26, -0.72, 1.02, -0.22, mat('#b9bec3', { roughness: 0.2, metalness: 0.8 }), g, 12);
    box(0.02, 0.02, 0.16, -0.72, 1.14, -0.15, mat('#b9bec3', { roughness: 0.2, metalness: 0.8 }), g);
    // 인덕션
    rbox(0.58, 0.01, 0.5, 0.08, 0.893, 0, mat('#131417', { roughness: 0.15 }), g, 0.03, 0.004);
    for (const [x, z, r] of [[-0.07, -0.1, 0.09], [0.22, -0.1, 0.07], [0.08, 0.13, 0.1]]) {
      const t = add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 6, 32), mat('#5b5f66')), x, 0.9, z, g, false); t.rotation.x = PI / 2;
    }
  },
  dining(g) {
    rbox(1.4, 0.04, 0.8, 0, 0.73, 0, OAK(), g, 0.05, 0.015);
    for (const [x, z] of [[-0.6, -0.32], [0.6, -0.32], [-0.6, 0.32], [0.6, 0.32]]) cyl(0.025, 0.02, 0.71, x, 0.355, z, DARK(), g, 12);
    for (const [x, z, s] of [[-0.35, -0.62, 1], [0.35, -0.62, 1], [-0.35, 0.62, -1], [0.35, 0.62, -1]]) {
      rbox(0.42, 0.06, 0.42, x, 0.45, z, FAB(), g, 0.08, 0.025);
      rbox(0.42, 0.4, 0.05, x, 0.68, z - s * 0.19, FAB(), g, 0.05, 0.02);
      for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) cyl(0.015, 0.012, 0.42, x + dx, 0.21, z + dz, DARK(), g, 8);
    }
  },
  bed(g, it, st, w = 1.6, d = 2.1) {
    rbox(w, 0.28, d, 0, 0.14, 0, mat('#b9ab99', { roughness: 0.95 }), g, 0.06, 0.03);
    rbox(w - 0.08, 0.2, d - 0.12, 0, 0.38, 0.03, mat('#f7f5f0', { roughness: 0.9 }), g, 0.1, 0.06);
    rbox(w - 0.02, 0.1, d * 0.62, 0, 0.5, d * 0.17, mat('#8fa0a8', { roughness: 0.95 }), g, 0.1, 0.045);
    rbox(w + 0.06, 0.95, 0.09, 0, 0.475, -d / 2 + 0.03, mat('#a39382', { roughness: 0.95 }), g, 0.04, 0.03);
    const n = w > 1.3 ? [-w * 0.24, w * 0.24] : [0];
    for (const x of n) rbox(Math.min(0.62, w * 0.5), 0.13, 0.38, x, 0.53, -d / 2 + 0.36, mat('#ffffff', { roughness: 0.9 }), g, 0.12, 0.06);
  },
  bedS(g, it) { MODELS.bed(g, it, null, 1.1, 2.0); },
  nstand(g) {
    rbox(0.45, 0.45, 0.4, 0, 0.225, 0, OAK(), g, 0.03, 0.015);
    cyl(0.05, 0.06, 0.02, 0, 0.46, 0, DARK(), g, 16); cyl(0.008, 0.008, 0.2, 0, 0.56, 0, DARK(), g, 8);
    lathe([[0.06, 0], [0.11, 0], [0.085, 0.16], [0.055, 0.16]], 0, 0.64, 0, mat('#fff3dc', { emissive: '#ffcf96', emissiveIntensity: 0.5, side: THREE.DoubleSide }), g);
  },
  wardrobe(g) {
    rbox(1.8, 2.2, 0.6, 0, 1.1, 0, LPM(), g, 0.02, 0.01);
    for (const x of [-0.45, 0, 0.45]) box(0.008, 2.1, 0.01, x, 1.1, 0.302, mat('#c9c4bb'), g, false);
    for (const x of [-0.5, -0.4, 0.4, 0.5]) box(0.012, 0.3, 0.02, x, 1.1, 0.31, mat('#8d8a84', { metalness: 0.5, roughness: 0.3 }), g, false);
  },
  desk(g) {
    rbox(1.2, 0.035, 0.6, 0, 0.73, -0.25, OAK(), g, 0.03, 0.012);
    for (const x of [-0.56, 0.56]) box(0.03, 0.71, 0.54, x, 0.355, -0.25, LPM(), g);
    rbox(0.55, 0.33, 0.025, 0, 1.0, -0.42, DARK(), g, 0.015, 0.008); cyl(0.012, 0.012, 0.1, 0, 0.8, -0.42, DARK(), g, 8); cyl(0.09, 0.09, 0.012, 0, 0.755, -0.42, DARK(), g, 20);
    rbox(0.44, 0.07, 0.44, 0, 0.46, 0.28, mat('#4c5560', { roughness: 0.9 }), g, 0.09, 0.03);
    rbox(0.42, 0.42, 0.06, 0, 0.76, 0.48, mat('#4c5560', { roughness: 0.9 }), g, 0.08, 0.025);
    cyl(0.025, 0.025, 0.4, 0, 0.22, 0.28, DARK(), g, 10); cyl(0.22, 0.24, 0.03, 0, 0.02, 0.28, DARK(), g, 5);
  },
  shoes(g) {
    rbox(1.0, 1.0, 0.35, 0, 0.5, 0, LPM(), g, 0.02, 0.01);
    rbox(1.04, 0.03, 0.38, 0, 1.015, 0, OAK(), g, 0.02, 0.01);
    box(0.008, 0.94, 0.01, 0, 0.5, 0.177, mat('#c9c4bb'), g, false);
  },
  vanity(g) {
    rbox(0.8, 0.78, 0.46, 0, 0.39, 0, LPM(), g, 0.02, 0.01);
    rbox(0.84, 0.05, 0.48, 0, 0.805, 0, WHITE(), g, 0.03, 0.015);
    rbox(0.46, 0.012, 0.3, 0, 0.833, 0.02, mat('#dfe4e7', { roughness: 0.2 }), g, 0.1, 0.004);
    cyl(0.012, 0.012, 0.16, 0, 0.91, -0.17, mat('#b9bec3', { metalness: 0.8, roughness: 0.2 }), g, 10);
  },
  toilet(g) {
    rbox(0.38, 0.38, 0.5, 0, 0.19, 0.08, WHITE(), g, 0.14, 0.05);
    rbox(0.39, 0.04, 0.46, 0, 0.4, 0.09, WHITE(), g, 0.17, 0.015);
    rbox(0.4, 0.36, 0.18, 0, 0.58, -0.25, WHITE(), g, 0.05, 0.03);
  },
  plant(g) {
    const s = 1;
    lathe([[0, 0], [0.15 * s, 0], [0.21 * s, 0.3 * s], [0.18 * s, 0.34 * s]], 0, 0, 0, mat('#a79c90', { roughness: 0.9, side: THREE.DoubleSide }), g);
    const a = mat('#4d6b48', { roughness: 0.85 }), b = mat('#6a8a5c', { roughness: 0.85 });
    [[0, 0.72, 0, 0.28], [0.16, 0.56, 0.1, 0.2], [-0.14, 0.58, -0.08, 0.21], [0.05, 0.92, -0.06, 0.19], [-0.08, 0.84, 0.12, 0.15]]
      .forEach((q, i) => sph(q[3] * s, q[0] * s, q[1] * s, q[2] * s, i % 2 ? b : a, g, [1, 1.12, 1]));
  },

  // ---- 가전 ----
  tv(g, it, st) {
    rbox(1.45, 0.84, 0.035, 0, 0.47, 0.02, mat('#16181b', { roughness: 0.3, metalness: 0.2 }), g, 0.02, 0.008);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.41, 0.79), new THREE.MeshBasicMaterial({ map: tvTex, color: 0x000000, toneMapped: false }));
    scr.position.set(0, 0.475, 0.039); g.add(scr); st.screens.push(scr.material);
    for (const x of [-0.5, 0.5]) rbox(0.22, 0.02, 0.2, x, 0.01, 0.02, DARK(), g, 0.02, 0.006);
    for (const x of [-0.5, 0.5]) box(0.03, 0.06, 0.02, x, 0.04, 0.02, DARK(), g);
    rbox(1.0, 0.07, 0.09, 0, 0.035, 0.15, mat('#2a2d32', { roughness: 0.5 }), g, 0.03, 0.015);   // 사운드바
  },
  airconW(g, it, st) {   // 벽걸이: 벽에 붙는 가로로 긴 몸체, 아래쪽 바람 날개
    rbox(0.84, 0.28, 0.2, 0, 0.14, 0, WHITE(), g, 0.05, 0.035);
    box(0.8, 0.012, 0.02, 0, 0.2, 0.094, mat('#e2e1dc'), g, false);              // 앞판 이음선
    box(0.74, 0.03, 0.09, 0, 0.022, 0.05, mat('#2d3136', { roughness: 0.6 }), g, false);   // 토출구
    const vane = box(0.74, 0.008, 0.075, 0, 0.012, 0.075, mat('#ecebe7', { roughness: 0.4 }), g, false); vane.rotation.x = 0.5;
    add(new THREE.Mesh(new THREE.CircleGeometry(0.009, 12), led('#6fd0ff')), 0.33, 0.085, 0.101, g, false);
    box(0.05, 0.03, 0.02, 0.3, 0.3, -0.1, mat('#d9d7d2'), g, false);             // 배관 덮개
    flow(g, st, 'airconW', [[0.12, 0.0], [0.5, -0.1], [1.0, -0.42], [1.45, -0.9], [1.7, -1.4]], [[0, 1]], { spread: [-1.6, -0.5, 0.5, 1.6], f0: 0.18, f1: 0.05 });
  },
  aircon(g, it, st) {   // 타워형: 흰 원통, 위쪽 원형 토출구
    cyl(0.2, 0.21, 0.03, 0, 0.015, 0, mat('#d9d7d2'), g);
    cyl(0.17, 0.185, 1.72, 0, 0.89, 0, WHITE(), g, 40);
    sph(0.17, 0, 1.75, 0, WHITE(), g, [1, 0.35, 1]);
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.016, 12, 40), mat('#c9ccd0', { metalness: 0.6, roughness: 0.25 })), 0, 1.42, 0.158, g, false);
    const fan = add(new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), mat('#2d3136', { roughness: 0.5 })), 0, 1.42, 0.16, g, false);
    ring.rotation.x = -0.08; fan.rotation.x = -0.08;
    add(new THREE.Mesh(new THREE.CircleGeometry(0.035, 24), mat('#e9eaec', { metalness: 0.4, roughness: 0.3 })), 0, 1.42, 0.163, g, false).rotation.x = -0.08;
    for (let i = 0; i < 9; i++) box(0.12, 0.006, 0.004, 0, 0.5 + i * 0.045, 0.178, mat('#d3d5d6'), g, false);
    add(new THREE.Mesh(new THREE.CircleGeometry(0.012, 12), led('#6fd0ff')), 0, 1.12, 0.176, g, false);
    flow(g, st, 'aircon', [[0.2, 1.42], [0.7, 1.38], [1.3, 1.16], [1.9, 0.82], [2.4, 0.45]], [[0, 1]], { f0: 0.12, f1: 0.28 });
  },
  purifier(g, it, st) {   // 원통 2단, 아래는 타공망
    cyl(0.175, 0.185, 0.5, 0, 0.27, 0, mat('#ffffff', { map: dots, roughness: 0.6 }), g, 40);
    cyl(0.185, 0.19, 0.03, 0, 0.015, 0, mat('#d9d7d2'), g);
    cyl(0.165, 0.165, 0.025, 0, 0.535, 0, mat('#3a3f45'), g);
    cyl(0.17, 0.175, 0.3, 0, 0.7, 0, WHITE(), g, 40);
    cyl(0.15, 0.17, 0.05, 0, 0.875, 0, mat('#3a3f45', { roughness: 0.4 }), g, 40);
    const r = add(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.006, 8, 40), glow(st, 'purifier', '#4aa8ff', 0.25, 1.6)), 0, 0.902, 0, g, false); r.rotation.x = PI / 2;
    flow(g, st, 'purifier', [[0.03, 0.92], [0.1, 1.17], [0.24, 1.47], [0.4, 1.77]], DIAG, { spread: [0], w0: 0.04, w1: 0.12, color: 0x5cc8f0, gain: 0.85 });
  },
  fridge(g) {   // 4도어: 위는 베이지, 아래는 그린 패널
    rbox(0.9, 1.8, 0.72, 0, 0.9, -0.03, mat('#3b3d40', { roughness: 0.5 }), g, 0.02, 0.01);
    const up = mat('#d9cfbf', { roughness: 0.35 }), dn = mat('#9aa694', { roughness: 0.35 });
    for (const x of [-0.226, 0.226]) {
      rbox(0.44, 1.05, 0.05, x, 1.265, 0.345, up, g, 0.012, 0.008);
      rbox(0.44, 0.7, 0.05, x, 0.375, 0.345, dn, g, 0.012, 0.008);
    }
    rbox(0.2, 0.34, 0.008, 0.226, 1.32, 0.373, mat('#1c1e21', { roughness: 0.08, metalness: 0.3 }), g, 0.01, 0.003);   // 유리 창
  },
  oven(g, it, st) {   // 조리 중에는 유리문이 주황빛으로 빛난다
    rbox(0.52, 0.33, 0.42, 0, 0.165, 0, mat('#2b2d31', { roughness: 0.35, metalness: 0.3 }), g, 0.03, 0.015);
    rbox(0.36, 0.22, 0.01, -0.06, 0.17, 0.212, glow(st, 'oven', '#ff8a3c', 0, 2.2, '#0e0f11'), g, 0.015, 0.004);
    box(0.34, 0.012, 0.02, -0.06, 0.3, 0.225, mat('#b9bec3', { metalness: 0.8, roughness: 0.2 }), g);
    add(new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), mat('#c9ccd0', { metalness: 0.6, roughness: 0.3 })), 0.2, 0.2, 0.212, g, false);
    box(0.07, 0.02, 0.004, 0.2, 0.1, 0.212, led('#ffb45e', 1.2), g, false);
  },
  styler(g) {   // 키 큰 장, 앞면은 거울처럼 반짝이는 유리
    rbox(0.45, 1.85, 0.58, 0, 0.925, -0.01, mat('#2b2a2c', { roughness: 0.5 }), g, 0.02, 0.01);
    rbox(0.43, 1.78, 0.012, 0, 0.94, 0.286, mat('#4a4744', { roughness: 0.08, metalness: 0.75 }), g, 0.012, 0.004);
    box(0.012, 0.5, 0.012, 0.19, 1.0, 0.298, mat('#b08d5e', { metalness: 0.6, roughness: 0.3 }), g, false);
    box(0.1, 0.012, 0.004, -0.1, 1.5, 0.294, led('#ffffff', 0.9), g, false);
  },
  washer(g) {   // 위 건조기, 아래 세탁기, 가운데 조작부
    rbox(0.7, 1.9, 0.72, 0, 0.95, 0, mat('#dfe3dc', { roughness: 0.4 }), g, 0.03, 0.015);
    box(0.66, 0.11, 0.01, 0, 0.97, 0.362, mat('#17191c', { roughness: 0.2 }), g, false);
    box(0.16, 0.03, 0.004, 0.14, 0.97, 0.369, led('#8fd0ff', 1.1), g, false);
    for (const y of [0.5, 1.45]) {
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 12, 40), mat('#2a2c30', { roughness: 0.25, metalness: 0.4 })), 0, y, 0.365, g, false);
      add(new THREE.Mesh(new THREE.CircleGeometry(0.19, 32), mat('#0f1114', { roughness: 0.05, metalness: 0.5 })), 0, y, 0.372, g, false);
      ring.castShadow = false;
    }
  },
  robot(g) {   // 조리대 하부장 안의 히든 스테이션: 걸레받이 높이의 어두운 입구 + 표시등. 본체(청소기)는 장면에서 따로 움직인다
    box(0.42, 0.14, 0.3, 0, 0.07, 0.17, mat('#121315', { roughness: 0.9 }), g, false);
    box(0.44, 0.01, 0.012, 0, 0.145, 0.318, mat('#9a968f', { metalness: 0.5, roughness: 0.3 }), g, false);
    box(0.06, 0.006, 0.004, 0, 0.125, 0.322, led('#59e0a8', 1.4), g, false);
  },

  // ---- 허브 · IoT ----
  hub(g) {   // ThinQ ON AI: 95×95×37.5mm 납작한 원반, 회색 패브릭 옆면과 흰 윗면
    cyl(0.0475, 0.0475, 0.03, 0, 0.015, 0, mat('#9fa1a5', { roughness: 0.95 }), g);
    cyl(0.0475, 0.0475, 0.008, 0, 0.034, 0, mat('#f6f5f2', { roughness: 0.35 }), g);
    const r = add(new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.004, 8, 36), led('#8f8bff', 1.8)), 0, 0.006, 0, g, false); r.rotation.x = PI / 2;
  },
  doorlock(g) {   // 푸시풀 도어락 (91×386mm): 위는 번호판, 아래는 밀고 당기는 손잡이 블록. 원점은 문 두께 가운데
    const body = mat('#1d1f23', { roughness: 0.3, metalness: 0.45 }), grip = mat('#d5d8dc', { roughness: 0.25, metalness: 0.35 });   // 짙은 현관문에서 보이도록 손잡이는 크롬
    for (const s of [1, -1]) {
      rbox(0.086, 0.386, 0.024, 0, 0, s * 0.037, body, g, 0.018, 0.008);                 // 몸체
      rbox(0.07, 0.17, 0.044, 0, -0.098, s * 0.068, grip, g, 0.014, 0.01);               // 푸시풀 손잡이
      box(0.05, 0.004, 0.002, 0, -0.022, s * 0.0495, mat('#6b7078', { metalness: 0.6, roughness: 0.3 }), g, false);
    }
    box(0.066, 0.17, 0.002, 0, 0.09, -0.0495, mat('#0b0c0e', { roughness: 0.05, metalness: 0.2 }), g, false);   // 바깥: 번호판 유리
    for (let r = 0; r < 4; r++) for (let c = -1; c <= 1; c++) box(0.006, 0.006, 0.001, c * 0.018, 0.135 - r * 0.026, -0.051, led('#dfe6ee', 0.9), g, false);
    const fp = add(new THREE.Mesh(new THREE.CircleGeometry(0.012, 20), led('#6fd0ff', 1.4)), 0, -0.045, -0.0905, g, false); fp.rotation.y = PI;   // 바깥: 지문
    rbox(0.03, 0.05, 0.012, 0, 0.1, 0.055, grip, g, 0.008, 0.004);                       // 안쪽: 수동 잠금 레버
    add(new THREE.Mesh(new THREE.CircleGeometry(0.005, 10), led('#59e0a8', 2)), 0, 0.165, 0.0495, g, false);
  },
  doorsensor(g) {   // 본체 32×32mm + 자석 32×12.7mm
    rbox(0.032, 0.032, 0.013, -0.012, 0, 0, WHITE(), g, 0.006, 0.003); rbox(0.013, 0.032, 0.013, 0.016, 0, 0, WHITE(), g, 0.004, 0.003);
    add(new THREE.Mesh(new THREE.CircleGeometry(0.003, 8), led('#ff9a3d', 2)), -0.012, 0.009, 0.007, g, false);
  },
  motion(g) {   // 37×37×42mm
    rbox(0.037, 0.042, 0.03, 0, 0, 0.005, WHITE(), g, 0.012, 0.006);
    sph(0.014, 0, 0.004, 0.02, mat('#eef0f2', { roughness: 0.2 }), g, [1, 1, 0.6]);
    add(new THREE.Mesh(new THREE.CircleGeometry(0.003, 8), led('#ff6b60', 2)), 0, -0.014, 0.0205, g, false);
  },
  temphumid(g) {   // 33×33×13.5mm
    rbox(0.033, 0.033, 0.0135, 0, 0, 0, WHITE(), g, 0.008, 0.003);
    box(0.016, 0.01, 0.001, 0, 0.002, 0.0072, mat('#2a2d32', { roughness: 0.2 }), g, false);
  },
  airsensor(g) {   // 70×70×21.8mm, 전원 연결형이라 탁자 위에 세워 둠
    rbox(0.07, 0.07, 0.022, 0, 0.04, 0, WHITE(), g, 0.016, 0.005);
    box(0.05, 0.004, 0.03, 0, 0.002, 0, mat('#d9d7d2'), g, false);
    for (let i = -1; i <= 1; i++) box(0.036, 0.003, 0.001, 0, 0.05 + i * 0.01, 0.0115, mat('#c9ccd0'), g, false);
    box(0.026, 0.005, 0.001, 0, 0.02, 0.0115, led('#59e0a8', 2), g, false);
  },
  switch(g) {   // 벽 스위치 75×120mm, 3구 + 가장자리 불빛
    rbox(0.075, 0.12, 0.012, 0, 0, 0, WHITE(), g, 0.01, 0.003);
    for (let i = -1; i <= 1; i++) {
      box(0.068, 0.034, 0.004, 0, i * 0.037, 0.008, mat('#fbfaf8', { roughness: 0.35 }), g, false);
      box(0.012, 0.003, 0.001, 0.02, i * 0.037 - 0.011, 0.0105, led('#ffcf7a', 1.8), g, false);
    }
  },
  button(g) {   // 66×33×13.5mm, 협탁 위에 눕혀 둠
    rbox(0.066, 0.0135, 0.033, 0, 0.007, 0, WHITE(), g, 0.008, 0.003);
    for (const x of [-0.015, 0.015]) cyl(0.009, 0.009, 0.002, x, 0.0145, 0, mat('#e6e3dd', { roughness: 0.3 }), g, 20);
  },
  plug(g) {   // 42×42×77mm, 벽 콘센트에 꽂힌 모습
    rbox(0.08, 0.12, 0.008, 0, 0, -0.004, mat('#ecebe7', { roughness: 0.6 }), g, 0.01, 0.003);
    rbox(0.042, 0.042, 0.07, 0, 0, 0.035, WHITE(), g, 0.012, 0.006);
    add(new THREE.Mesh(new THREE.CircleGeometry(0.004, 10), led('#59e0a8', 2)), 0, 0.012, 0.0705, g, false);
  },
  light(g, it, st) {   // 천장 조명: 줄에 매달린 원반 + 빛 기둥
    const y = 2.22;
    cyl(0.004, 0.004, H - y, 0, (H + y) / 2, 0, DARK(), g, 6).castShadow = false;
    cyl(0.15, 0.17, 0.045, 0, y, 0, mat('#f1efe9', { roughness: 0.4 }), g, 36).castShadow = false;
    const glow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color('#ffd9a8'), emissiveIntensity: 0 });
    const d = add(new THREE.Mesh(new THREE.CircleGeometry(0.14, 32), glow), 0, y - 0.024, 0, g, false); d.rotation.x = PI / 2;
    const beamM = new THREE.MeshBasicMaterial({ color: 0xffe2b8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.72, y - 0.03, 32, 1, true), beamM); beam.position.y = (y - 0.03) / 2; g.add(beam);
    const pl = new THREE.PointLight(0xffd9a8, 0, 6.5, 1.6); pl.position.y = y - 0.25; g.add(pl);
    st.lamps.push({ glow, beamM, pl });
  },
};
const TOP = { tv: 0.95, aircon: 1.85, airconW: 0.3, purifier: 0.95, fridge: 1.85, oven: 0.4, styler: 1.9, washer: 1.95, robot: 1.0, hub: 0.08, doorlock: 0.24, doorsensor: 0.06, motion: 0.06, temphumid: 0.05, airsensor: 0.12, switch: 0.1, button: 0.05, plug: 0.1, light: 2.3 };

// 이름표는 3D 그림이 아니라 화면 글자로 3D 위에 띄운다. 3D 해상도가 낮아져도 글자는 선명하다
// (docs/decisions/typography.md). 크기는 예전 스프라이트와 같게 화면 높이에 비례한다
const LABEL_H = 0.024;   // 화면 높이 대비 이름표 높이 계수(예전 스프라이트 scale.y)
function labelEl(text, color = '#111111', bg = 'rgba(255,255,255,0.92)') {
  const el = document.createElement('span');
  el.className = 'tag3d'; el.textContent = text; el.style.color = color; el.style.background = bg;
  return el;
}

// 캐릭터: ThinQ Real 가상 투어와 같은 머리 큰 인형 체형
function makeChar() {
  const g = new THREE.Group(), b = new THREE.Group(); b.scale.setScalar(0.66); g.add(b);
  const skin = mat('#e9bd94', { roughness: 0.65 }), shirt = mat('#3f7f6d', { roughness: 0.8 }), pants = mat('#2d3644', { roughness: 0.85 });
  const shoe = mat('#f1efe9', { roughness: 0.6 }), hair = mat('#2a211c', { roughness: 0.9 }), dark = new THREE.MeshBasicMaterial({ color: 0x17181c });
  const piv = (x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); b.add(p); return p; };
  const limb = (p, r, len, m, y0 = 0) => { cyl(r, r, len, 0, y0 - len / 2, 0, m, p, 18); sph(r, 0, y0, 0, m, p); sph(r, 0, y0 - len, 0, m, p); };
  const lL = piv(-0.15, 0.94), lR = piv(0.15, 0.94), aL = piv(-0.4, 1.56), aR = piv(0.4, 1.56);
  for (const p of [lL, lR]) { limb(p, 0.125, 0.72, pants); sph(0.14, 0, -0.83, 0.06, shoe, p, [1, 0.72, 1.55]); }
  for (const p of [aL, aR]) { limb(p, 0.098, 0.28, shirt); limb(p, 0.08, 0.24, skin, -0.32); sph(0.095, 0, -0.62, 0, skin, p); }
  aL.rotation.z = -0.13; aR.rotation.z = 0.13;
  rbox(0.6, 0.72, 0.36, 0, 1.28, 0, shirt, b, 0.17, 0.11);
  cyl(0.1, 0.11, 0.12, 0, 1.67, 0, skin, b, 18);
  sph(0.275, 0, 1.955, 0, skin, b, [1, 0.98, 1]);
  const hc = add(new THREE.Mesh(new THREE.SphereGeometry(0.292, 32, 18, 0, PI * 2, 0, PI * 0.42), hair), 0, 1.965, -0.018, b); hc.rotation.x = -0.42;
  for (const x of [-0.096, 0.096]) add(new THREE.Mesh(new THREE.SphereGeometry(0.033, 14, 12), dark), x, 1.948, 0.249, b, false).scale.set(1, 1.25, 0.5);
  sph(0.024, 0, 1.893, 0.268, mat('#dca985', { roughness: 0.65 }), b);
  const sm = add(new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.009, 8, 20, PI), dark), 0, 1.852, 0.25, b, false); sm.rotation.z = PI;
  return { g, b, lL, lR, aL, aR };
}
const lerpA = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// ---------- 장면 ----------
// speed: 시간 배율(첫 화면 미리보기는 걷기·조명 변화를 빠르게 돌린다). interactive=false면 끌기·키보드 입력을 받지 않는다
export function createScene(host, { look = 'lite', speed = 1, interactive = true } = {}) {
  const L = LOOKS[look] || LOOKS.lite;
  // lit은 계단 현상을 SMAA가 맡고, lite는 속도를 위해 끈다
  const renderer = new THREE.WebGLRenderer({ antialias: L.aa, powerPreference: 'high-performance' });
  // 해상도 배율은 1로 시작한다(고해상도 화면에서 1.5배면 그릴 점이 2.25배). 느리면 0.8까지 낮춘다
  let pr = 1, slow = 0, fast = 0;
  renderer.setPixelRatio(pr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = L.exposure;
  renderer.shadowMap.enabled = L.shadows; renderer.shadowMap.type = L.shadowType;
  // 그림자는 매 장 다시 그리지 않고, 장면을 지을 때와 문이 움직일 때만 다시 굽는다. 캐릭터는 발밑 가짜 그림자를 쓴다
  renderer.shadowMap.autoUpdate = false;
  host.append(renderer.domElement);
  const canvas = renderer.domElement; canvas.style.touchAction = 'none';
  const labelLayer = document.createElement('div'); labelLayer.className = 'tag3dLayer';
  host.append(labelLayer);
  const lblV = new THREE.Vector3(); let lastTagH = 0;

  const scene = new THREE.Scene();
  const DAY = new THREE.Color('#d3dbe2'), DUSK = new THREE.Color('#252935'), DAYG = new THREE.Color('#c6c3bc'), DUSKG = new THREE.Color('#1e2129');
  scene.background = DAY.clone(); scene.fog = new THREE.Fog(DAY.clone(), 34, 95);
  // 주변 반사: 금속·유리·광택 면이 밋밋하지 않게
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  scene.environmentIntensity = 0.45;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  // ---- 날씨: 배경색·안개·햇빛 세기·비/눈. setWeather(null)이면 맑은 낮으로 되돌린다
  const DAY0 = DAY.clone(), DAYG0 = DAYG.clone(), GRAY = new THREE.Color('#9aa2ab'), GRAYG = new THREE.Color('#aaa9a5'), HAZE = new THREE.Color('#d2c4a8');
  let wxSun = 1, precip = null;
  const DROPS = 900;
  // 비·눈은 집 지붕 밖에서만 내린다(집 안으로 떨어지면 어색하다). 집 바닥판 바깥 둘레에서 떨어질 자리를 고른다
  function dropXZ() {
    const hx = ext.dx / 2 + 0.7, hz = ext.dz / 2 + 0.7, bx = hx + 5, bz = hz + 5;
    for (let k = 0; k < 20; k++) {
      const x = (Math.random() * 2 - 1) * bx, z = (Math.random() * 2 - 1) * bz;
      if (Math.abs(x) > hx || Math.abs(z) > hz) return [x, z];
    }
    return [bx, bz];
  }
  function makePrecip(snow) {
    const n = snow ? 3 : 6, pos = new Float32Array(DROPS * n), vel = new Float32Array(DROPS);
    for (let i = 0; i < DROPS; i++) {
      vel[i] = snow ? 0.8 + Math.random() * 0.8 : 11 + Math.random() * 4;
      const o = i * n, [x, z] = dropXZ(), y = Math.random() * 14;
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
      if (!snow) { pos[o + 3] = x; pos[o + 4] = y + 0.55; pos[o + 5] = z; }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const obj = snow ? new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, transparent: true, opacity: 0.85, depthWrite: false }))
                     : new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x5f7a99, transparent: true, opacity: 0.5, depthWrite: false }));
    obj.frustumCulled = false; obj.renderOrder = 6; scene.add(obj);
    return { obj, pos, vel, snow, n };
  }
  function setWeather(w) {
    if (precip) { scene.remove(precip.obj); precip.obj.geometry.dispose(); precip.obj.material.dispose(); precip = null; }
    const cloud = w ? Math.max({ '맑음': 0, '구름많음': 0.5, '흐림': 1 }[w.sky] ?? 0, w.rainLater ? 0.85 : 0) : 0;
    const haze = w ? ({ '나쁨': 0.4, '매우나쁨': 0.65 }[w.pm] ?? 0) : 0;
    DAY.copy(DAY0).lerp(GRAY, cloud * 0.7).lerp(HAZE, haze); DAYG.copy(DAYG0).lerp(GRAYG, cloud * 0.5).lerp(HAZE, haze * 0.5);
    scene.fog.near = 34 - haze * 20; scene.fog.far = 95 - haze * 50;
    wxSun = 1 - 0.38 * cloud - 0.15 * haze;
    if (w && w.rainLater) precip = makePrecip(w.temp <= 1);
  }
  function stepPrecip(dt) {
    if (!precip) return;
    const { pos, vel, snow, n } = precip;
    for (let i = 0; i < DROPS; i++) {
      const o = i * n; let y = pos[o + 1] - vel[i] * dt;
      if (snow) pos[o] += Math.sin(t0 + i) * dt * 0.25;
      if (y < -0.3) { y += 14.3; [pos[o], pos[o + 2]] = dropXZ(); if (!snow) { pos[o + 3] = pos[o]; pos[o + 5] = pos[o + 2]; } }
      pos[o + 1] = y; if (!snow) pos[o + 4] = y + 0.55;
    }
    precip.obj.geometry.attributes.position.needsUpdate = true;
  }

  const hemi = new THREE.HemisphereLight(0xffffff, 0xe6dfd2, 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(L.sunColor, 2.3); sun.position.set(-7, 15, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(L.shadowMap, L.shadowMap); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = L.shadowRadius; scene.add(sun);
  // 후처리: 장면 → 모서리 그늘(GTAO) → 계단 현상 줄이기(SMAA) → 색 출력. 'basic'이면 쓰지 않는다
  let composer = null, gtao = null, usePost = L.post, ema = 1 / 60;
  const drops = { ao: 0, post: 0 };   // 다시 켜면 또 느려져 깜박이지 않도록, 두 번 꺼진 단계는 다시 켜지 않는다
  if (L.post) {
    composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, 1, 1); gtao.blendIntensity = L.ao; gtao.updateGtaoMaterial({ radius: L.aoRadius, samples: 8 }); composer.addPass(gtao);
    composer.addPass(new SMAAPass(1, 1)); composer.addPass(new OutputPass());
  }
  const setPR = v => { pr = v; renderer.setPixelRatio(pr); if (composer) { composer.setPixelRatio(pr); composer.setSize(host.clientWidth, host.clientHeight); } };
  function stepDown() {
    if (gtao && gtao.enabled) { gtao.enabled = false; drops.ao++; }
    else if (usePost) { usePost = false; drops.post++; }
    else if (pr > 0.8) setPR(Math.max(0.8, pr - 0.2));
  }
  function stepUp() {
    if (pr < 1) setPR(Math.min(1, pr + 0.1));
    else if (composer && !usePost && drops.post < 2) usePost = true;
    else if (gtao && usePost && !gtao.enabled && drops.ao < 2) gtao.enabled = true;
  }
  const groundM = new THREE.MeshStandardMaterial({ color: DAYG.clone(), roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundM); ground.rotation.x = -PI / 2; ground.position.y = -0.31; ground.receiveShadow = true; scene.add(ground);

  // world 안은 도면 좌표(m)를 그대로 쓴다
  const world = new THREE.Group(); scene.add(world);
  const house = new THREE.Group(); world.add(house);
  const ch = makeChar(), hero = ch.g; world.add(hero);
  hero.traverse(o => { o.castShadow = false; });
  { // 발밑 가짜 그림자: 캐릭터는 움직여서 그림자를 굽지 않는다
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    blob.rotation.x = -PI / 2; blob.position.y = 0.012; hero.add(blob);
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.19, 36), new THREE.MeshBasicMaterial({ color: 0xa50034, transparent: true, opacity: 0.9, toneMapped: false, depthTest: false }));
  marker.rotation.x = -PI / 2; marker.position.y = 0.02; marker.visible = false; marker.renderOrder = 8; world.add(marker);

  const SPEED = 1.9;
  const walk = { path: [], done: null, phase: 0, mv: 0 };
  const keys = new Set();
  let nav = null, last = performance.now(), t0 = 0, onUserWalk = null, onLabel = null;
  const FRAME_MS = 1000 / 30; let lastDraw = 0;
  // 앉기·눕기: 서 있던 자리(from)에서 가구 위(to)로 옮겨 자세를 바꾼다. 다시 움직이면 일어난다
  let pose = null;
  function standUp() {
    if (!pose) return;
    hero.position.x = pose.from.x; hero.position.z = pose.from.z; ch.b.rotation.x = 0; ch.b.position.y = 0; pose = null;
  }
  function setPose(kind, t) {
    standUp(); if (!kind || !t) return;
    finishWalk(false);
    pose = { kind, from: { x: hero.position.x, z: hero.position.z }, to: { x: t.x, z: t.y }, face: (t.rot || 0) * PI / 180, k: 0 };
  }
  function finishWalk(ok) { const d = walk.done; walk.done = null; walk.path = []; marker.visible = false; if (d) d(ok); }
  function walkTo(x, y, mark) {
    standUp(); finishWalk(false);
    if (!nav) return Promise.resolve(false);
    const p = nav.path({ x: hero.position.x, y: hero.position.z }, { x, y });
    if (!p.length) return Promise.resolve(true);
    walk.path = p;
    if (mark) { const e = p[p.length - 1]; marker.position.set(e.x, 0.02, e.y); marker.visible = true; }
    return new Promise(r => { walk.done = r; });
  }
  function place(x, y, face) {
    standUp(); finishWalk(false);
    const p = nav ? nav.nearestFree(x, y) : { x, y };
    hero.position.set(p.x, 0, p.y); if (face != null) hero.rotation.y = face;
  }
  function tryMove(mx, mz) {   // 막히면 벽을 따라 미끄러진다
    const p = hero.position, ok = (x, z) => !nav || nav.free(x, z);
    let ax = 0, az = 0;
    if (ok(p.x + mx, p.z + mz)) { ax = mx; az = mz; } else if (ok(p.x + mx, p.z)) ax = mx; else if (ok(p.x, p.z + mz)) az = mz;
    p.x += ax; p.z += az; return [ax, az];
  }

  const st = { lamps: [], screens: [], pieces: [], meshes: [], doors: [], labels: [], byType: new Map(), marks: [], hot: new Set(), flows: [], glows: [], curtains: [], sash: null, vac: null };
  // run: 가전별 동작 정도(0~1, 자동화가 바꾼다), vac: 로봇청소기 'clean'(거실 청소) | 'home'(스테이션 복귀)
  const fx = { lights: 0.6, tv: false, mood: 1, door: false, curtain: 0, window: 0, run: {}, vac: 'clean' }, cur = { lights: 0.6, tv: 0, mood: 1, curtain: 0, window: 0, push: 0, run: {} };
  let entry = null, isoYaw = 0.5, size = 10, ext = { dx: 10, dz: 8 }, center = { x: 0, z: 0 };

  // 카메라: 목표 값(yawT·pitchT·distT)을 정해 두면 매 장면 부드럽게 따라간다
  let mode = 'iso', yaw = 0.5, yawT = 0.5, pitch = 1.08, pitchT = 1.08, dist = 14, distT = 14, snap = true;
  const tgt = new THREE.Vector3(), want = new THREE.Vector3(), tmp = new THREE.Vector3();
  let panX = 0, panZ = 0, panning = false;   // Ctrl+끌기로 옮긴 화면 중심. 캐릭터가 움직이면 서서히 돌아온다

  function disposeAll() {
    house.traverse(n => {
      if (n.geometry) n.geometry.dispose();
      if (n.material && (n.userData.own || n.material.userData.own)) { n.material.map?.dispose(); n.material.dispose(); }
    });
    house.clear(); labelLayer.replaceChildren();
    Object.assign(st, { lamps: [], screens: [], pieces: [], meshes: [], doors: [], labels: [], byType: new Map(), marks: [], hot: new Set(), flows: [], glows: [], curtains: [], sash: null, vac: null });
  }
  // 벽·창·문 조각: 조각마다 재질을 따로 두어 캐릭터를 가릴 때 그 조각만 투명하게 한다
  function piece(o, cx, cz) {
    const p = { o, cx, cz, op: 1, mats: [] }, map = new Map();
    o.traverse(n => {
      if (!n.isMesh || n.userData.fx) return;   // 바람 띠처럼 효과가 직접 다루는 것은 뺀다
      let m = map.get(n.material);
      if (!m) {
        const src = n.material; m = src.clone();
        m.userData = { own: true, base: src.transparent ? src.opacity : 1 }; m.transparent = true;
        if (src.userData.own) src.dispose();
        map.set(src, m); p.mats.push(m);
      }
      n.material = m; n.userData.piece = p; st.meshes.push(n);
    });
    st.pieces.push(p); return p;
  }

  // 전동 커튼: 창 안쪽에 양쪽 두 폭 주름 커튼 + 커튼 박스. 벽(흰색)과 구분되게 노란빛 베이지. 열림(양 끝에 모임, scale.x 0.2) ~ 닫힘(1)은 fx.curtain이 정한다
  let foldTex = null;
  function curtain(gp, len, px, pz) {
    if (!foldTex) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, '#e6d3a4'); gr.addColorStop(0.25, '#f7ead0'); gr.addColorStop(0.5, '#e6d3a4'); gr.addColorStop(0.78, '#c2a875'); gr.addColorStop(1, '#e6d3a4');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 8); foldTex = new THREE.CanvasTexture(c); foldTex.colorSpace = THREE.SRGBColorSpace; foldTex.wrapS = THREE.RepeatWrapping;
    }
    const n = NRM[gp.side] || [0, 1], off = T / 2 + 0.07, half = len / 2, h = H - 0.14, open = 0.2;
    const g = new THREE.Group(); g.position.set(px + n[0] * off, 0, pz + n[1] * off); if (gp.axis === 'v') g.rotation.y = PI / 2; house.add(g);
    const folds = Math.max(4, Math.round(half / 0.16));
    const cm = mat('#ffffff', { map: foldTex.clone(), roughness: 0.95, side: THREE.DoubleSide });
    cm.map.repeat.set(folds, 1); cm.map.needsUpdate = true;
    for (const sd of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(half, h, folds * 4, 1), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / half + 0.5) * folds * PI * 2) * 0.035);
      geo.computeVertexNormals(); geo.translate(-sd * half / 2, h / 2 + 0.03, 0);
      const pv = new THREE.Group(); pv.position.x = sd * half; pv.scale.x = open; g.add(pv); st.curtains.push(pv);
      const m = new THREE.Mesh(geo, cm); pv.add(m);
      box(half, 0.03, 0.012, -sd * half / 2, 0.045, 0, mat('#c9b88f', { roughness: 0.8 }), pv, false);   // 밑단
    }
    rbox(len + 0.16, 0.1, 0.15, 0, H - 0.07, -0.005, mat('#cfc9bd', { roughness: 0.6 }), g, 0.03, 0.015);   // 커튼 박스
    piece(g, px, pz);
  }
  // 창이 발코니 방의 바깥 벽(창 방향과 같은 쪽 가장자리)에 있으면 발코니 창이다. 거실 창은 발코니의 안쪽 가장자리에 있어 해당되지 않는다
  const onBalcony = (gp, rooms) => rooms.some(r => r.type === 'balcony' && windowOnRoom(gp, r));
  function build(plan, walls, items, opts = {}) {
    disposeAll(); renderer.shadowMap.needsUpdate = true;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const r of plan.rooms) { x0 = Math.min(x0, r.x); z0 = Math.min(z0, r.y); x1 = Math.max(x1, r.x + r.w); z1 = Math.max(z1, r.y + r.h); }
    const slab = { dx: x1 - x0, dz: z1 - z0, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };   // 집 바닥판은 방 범위만
    // 화면 가운데와 맞춤 범위에는 현관 밖 디딤 공간도 넣는다: 캐릭터가 현관문 밖에서 시작한다
    if (opts.porch) { const q = opts.porch; x0 = Math.min(x0, q.x0); z0 = Math.min(z0, q.y0); x1 = Math.max(x1, q.x1); z1 = Math.max(z1, q.y1); }
    center = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }; ext = { dx: x1 - x0, dz: z1 - z0 }; size = Math.max(ext.dx, ext.dz);
    world.position.set(-center.x, 0, -center.z);
    entry = opts.entry || null;
    const base = mat('#cfcbc4', { roughness: 0.95 });
    rbox(slab.dx + 1.2, 0.3, slab.dz + 1.2, slab.x, -0.155, slab.z, base, house, 0.3, 0.06);

    // 현관 앞 (집 밖에서 문을 열고 들어오는 장면용)
    if (opts.porch) {
      const q = opts.porch, w = q.x1 - q.x0, d = q.y1 - q.y0, cx = (q.x0 + q.x1) / 2, cz = (q.y0 + q.y1) / 2;
      rbox(w + 0.5, 0.3, d + 0.5, cx, -0.156, cz, base, house, 0.2, 0.06);
      const tex = tile.clone(); tex.needsUpdate = true; tex.repeat.set(w / 2.4, d / 2.4);
      const m = new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color('#a9a8a4'), roughness: 0.75 }); m.userData.own = true;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); f.rotation.x = -PI / 2; f.position.set(cx, 0.0005, cz); f.receiveShadow = true; house.add(f);
    }
    // 바닥
    for (const r of plan.rooms) {
      const isTile = ['bath', 'entrance', 'balcony'].includes(r.type);
      const tex = (isTile ? tile : wood).clone(); tex.needsUpdate = true;
      tex.repeat.set(isTile ? r.w / 2.4 : r.w / 2.2, isTile ? r.h / 2.4 : r.h / 1.52);
      const tint = r.type === 'entrance' ? '#8a8b8e' : r.type === 'bath' ? '#c4c2be' : r.type === 'balcony' ? '#d2d0ca' : '#ffffff';
      const m = new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color(tint), roughness: isTile ? 0.45 : 0.62 }); m.userData.own = true;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), m);
      f.rotation.x = -PI / 2; f.position.set(r.x + r.w / 2, 0.001, r.y + r.h / 2); f.receiveShadow = true; house.add(f);
    }
    // 벽 (걸레받이 포함)
    const wallM = mat('#f3f1ec', { roughness: 0.9 }), skirtM = mat('#e3ded4', { roughness: 0.7 }), capM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#dedbd5') });
    const jamb = mat('#d8cfbf', { roughness: 0.6 });
    for (const s of walls.solids) {
      const len = s.b - s.a + T, mid = (s.a + s.b) / 2;
      const g = new THREE.Group(); g.position.set(s.axis === 'h' ? mid : s.pos, 0, s.axis === 'h' ? s.pos : mid); house.add(g);
      const w = s.axis === 'h' ? len : T, d = s.axis === 'h' ? T : len;
      box(w, H, d, 0, H / 2, 0, wallM, g);
      box(w + 0.014, 0.08, d + 0.014, 0, 0.04, 0, skirtM, g, false);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.012, d + 0.004), capM); cap.position.y = H + 0.006; g.add(cap);
      piece(g, g.position.x, g.position.z);
    }
    // 거실에서 가장 넓은 창 하나는 한 짝이 옆으로 밀려 열린다(창문 열림 절전 자동화)
    const livR = plan.rooms.filter(r => r.type === 'living').sort((p, q) => q.w * q.h - p.w * p.h)[0];
    const slider = livR && walls.gaps.filter(g => g.type === 'window' && windowOnRoom(g, livR)).sort((p, q) => (q.b - q.a) - (p.b - p.a))[0];
    for (const gp of walls.gaps) {
      const len = gp.b - gp.a, mid = (gp.a + gp.b) / 2;
      const px = gp.axis === 'h' ? mid : gp.pos, pz = gp.axis === 'h' ? gp.pos : mid;
      if (gp.type !== 'open') {
        const g = new THREE.Group(); g.position.set(px, 0, pz); house.add(g);
        const w = gp.axis === 'h' ? len : T, d = gp.axis === 'h' ? T : len;
        box(w, H - DOOR_H, d, 0, (H + DOOR_H) / 2, 0, wallM, g);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d + 0.004), capM); cap.position.y = H + 0.006; g.add(cap);
        piece(g, px, pz);
      }
      if (gp.type === 'window') {
        const g = new THREE.Group(); g.position.set(px, 0, pz); if (gp.axis === 'v') g.rotation.y = PI / 2; house.add(g);
        const glass = new THREE.MeshStandardMaterial({ color: 0xcfe6f3, transparent: true, opacity: 0.22, roughness: 0.04, metalness: 0.1 });
        const fr = mat('#3a3d42', { roughness: 0.4, metalness: 0.3 });
        if (gp === slider) {   // 왼쪽 반은 고정 유리, 오른쪽 반은 안쪽 레일 위를 미는 한 짝
          box(len / 2, DOOR_H, 0.012, -len / 4, DOOR_H / 2, 0, glass, g, false);
          const sg = new THREE.Group(); sg.position.z = 0.06; g.add(sg);
          const sw = len / 2;
          box(sw, DOOR_H - 0.1, 0.012, sw / 2, DOOR_H / 2, 0, glass, sg, false);
          box(sw, 0.05, 0.04, sw / 2, 0.05, 0, fr, sg); box(sw, 0.05, 0.04, sw / 2, DOOR_H - 0.05, 0, fr, sg);
          for (const x of [0.025, sw - 0.025]) box(0.05, DOOR_H - 0.05, 0.04, x, DOOR_H / 2, 0, fr, sg);
          box(0.025, 0.16, 0.03, 0.06, 1.0, 0.02, mat('#b9bcc0', { roughness: 0.3, metalness: 0.6 }), sg, false);   // 손잡이
          st.sash = { g: sg, travel: sw - 0.05 };
        } else box(len, DOOR_H, 0.012, 0, DOOR_H / 2, 0, glass, g, false);
        box(len, 0.05, 0.07, 0, 0.025, 0, fr, g); box(len, 0.05, 0.07, 0, DOOR_H - 0.025, 0, fr, g);
        const n = Math.max(1, Math.round(len / 1.4));
        for (let i = 0; i <= n; i++) box(0.045, DOOR_H, 0.07, -len / 2 + (len * i) / n, DOOR_H / 2, 0, fr, g);
        piece(g, px, pz);
        if (!onBalcony(gp, plan.rooms)) curtain(gp, len, px, pz);   // 발코니 창에는 커튼을 달지 않는다
      }
      if (gp.type === 'door') {   // 방문: 닫혀 있다가 캐릭터가 다가가면 열린다
        const n = NRM[gp.side] || [0, 1];
        const fg = new THREE.Group(); fg.position.set(px, 0, pz); if (gp.axis === 'v') fg.rotation.y = PI / 2; house.add(fg);
        for (const s of [-1, 1]) box(0.035, DOOR_H, T + 0.03, s * (len / 2 - 0.0175), DOOR_H / 2, 0, jamb, fg, false);
        box(len, 0.035, T + 0.03, 0, DOOR_H - 0.0175, 0, jamb, fg, false);
        piece(fg, px, pz);
        const pv = new THREE.Group();
        pv.position.set(gp.axis === 'h' ? gp.a + 0.04 : gp.pos, 0, gp.axis === 'h' ? gp.pos : gp.a + 0.04);
        const closed = gp.axis === 'h' ? 0 : -PI / 2, open = gp.axis === 'h' ? -n[1] * 1.45 : -PI / 2 + n[0] * 1.45;
        pv.rotation.y = closed; house.add(pv);
        const lw = len - 0.08;
        rbox(lw, DOOR_H - 0.05, 0.04, lw / 2, (DOOR_H - 0.05) / 2 + 0.005, 0, mat('#ebe5da', { roughness: 0.55 }), pv, 0.008, 0.006);
        for (const s of [1, -1]) {
          cyl(0.011, 0.011, 0.05, lw - 0.07, 1.0, s * 0.04, mat('#9a968f', { metalness: 0.7, roughness: 0.3 }), pv, 10).rotation.x = PI / 2;
          rbox(0.11, 0.018, 0.018, lw - 0.115, 1.0, s * 0.062, mat('#9a968f', { metalness: 0.7, roughness: 0.3 }), pv, 0.006, 0.005);
        }
        piece(pv, px, pz);
        st.doors.push({ pv, closed, open, x: px, z: pz, k: 0, want: 0 });
      }
      if (gp.type === 'entry') {   // 현관문: 패널 장식 없는 차콜색 한 장(둥근 모서리) + 문틀. 도어락은 단계와 상관없이 늘 문에 붙어 있다
        const g = new THREE.Group(); g.position.set(px, 0, pz); g.rotation.y = { N: 0, S: PI, W: PI / 2, E: -PI / 2 }[gp.side] || 0; house.add(g);
        const fr = mat('#3a3c40', { roughness: 0.5, metalness: 0.2 }), slab = mat('#2a2b2e', { roughness: 0.5 });
        box(0.05, DOOR_H, T + 0.03, -len / 2 + 0.025, DOOR_H / 2, 0, fr, g); box(0.05, DOOR_H, T + 0.03, len / 2 - 0.025, DOOR_H / 2, 0, fr, g);
        box(len, 0.05, T + 0.03, 0, DOOR_H - 0.025, 0, fr, g);
        const pv = new THREE.Group(); pv.position.set(-len / 2 + 0.05, 0, 0); g.add(pv);
        const w = len - 0.1;
        rbox(w, DOOR_H - 0.06, 0.06, w / 2, (DOOR_H - 0.06) / 2 + 0.005, 0, slab, pv, 0.02, 0.01);
        const lockG = new THREE.Group(); lockG.position.set(w - 0.08, 1.05, 0); pv.add(lockG);
        MODELS.doorlock(lockG);
        piece(g, px, pz);
        st.doors.push({ pv, closed: 0, open: -1.5, x: px, z: pz, k: 0, want: 0, entry: true });
        st.lockOnDoor = true;
      }
    }
    // 가구 · 가전 · IoT
    for (const it of items) {
      const c = CATALOG[it.type]; if (!c || !MODELS[it.type]) continue;
      if (c.kind !== 'furn' && c.kind !== 'appl' && !opts.showIot) continue;
      const g = new THREE.Group(); g.position.set(it.x, c.y0 || 0, it.y); g.rotation.y = (it.rot || 0) * PI / 180; house.add(g);
      if (!(it.type === 'doorlock' && st.lockOnDoor)) MODELS[it.type](g, it, st);   // 도어락은 문짝에 붙어 함께 움직임
      if (!st.byType.has(it.type)) st.byType.set(it.type, []);
      st.byType.get(it.type).push({ it, g, c });
      if (['wardrobe', 'styler', 'fridge', 'washer', 'aircon'].includes(it.type)) piece(g, it.x, it.y);   // 키 큰 가구도 캐릭터를 가리면 투명하게
      const showLabel = c.kind === 'appl' ? opts.labels !== false : (c.kind === 'iot' || c.kind === 'hub');
      if (showLabel) {
        const iot = c.kind !== 'appl';
        const lift = { hub: 0.32, airsensor: 0.2, switch: 0.3, temphumid: 0.2, plug: 0.2 }[it.type] || 0.22;   // 가까이 붙은 이름표가 겹치지 않게
        const el = c.kind === 'hub' ? labelEl(c.name, '#ffffff', 'rgba(165,0,52,0.96)') : iot ? labelEl(c.name, '#12384d', 'rgba(204,234,250,0.97)') : labelEl(c.name, '#274712', 'rgba(220,243,190,0.97)');   // 가전=연두, IoT=하늘, 허브=붉은색
        el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', `${c.name} 설명 보기`);   // 누르거나 Tab·Enter로 제품 카드를 연다
        const open = () => { if (onLabel) onLabel(it.type, el); };
        el.addEventListener('click', open);
        el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
        labelLayer.append(el);
        st.labels.push({ el, at: new THREE.Vector3(it.x, (c.y0 || 0) + (TOP[it.type] || 1) + lift, it.y), type: it.type, x: it.x, z: it.y, shown: null });
      }
    }
    // 로봇청소기 본체: 스테이션(조리대 하부장)에서 나와 거실을 돌며 청소한다(ThinQ Real 투어와 같은 움직임)
    const rb = (st.byType.get('robot') || [])[0];
    if (rb) {
      const a = (rb.it.rot || 0) * PI / 180, fx0 = Math.sin(a), fz0 = Math.cos(a);
      const g = new THREE.Group(); house.add(g);
      rbox(0.34, 0.08, 0.34, 0, 0.05, 0, mat('#26292e', { roughness: 0.35, metalness: 0.1 }), g, 0.17, 0.025);
      cyl(0.14, 0.14, 0.008, 0, 0.094, 0, mat('#d9dcdf', { roughness: 0.3 }), g, 36);
      cyl(0.045, 0.045, 0.03, 0, 0.105, -0.04, mat('#3a3e45'), g, 20);
      const vLed = new THREE.MeshBasicMaterial({ color: 0x5fd0b3, toneMapped: false });
      add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, 0.02), vLed), 0, 0.1, 0.1, g, false);
      const room = plan.rooms.filter(r => r.type === 'living').sort((p, q) => q.w * q.h - p.w * p.h)[0]
        || plan.rooms.find(r => rb.it.x >= r.x && rb.it.x <= r.x + r.w && rb.it.y >= r.y && rb.it.y <= r.y + r.h);
      const dock = { x: rb.it.x + fx0 * 0.17, y: rb.it.y + fz0 * 0.17 }, out = { x: rb.it.x + fx0 * 0.8, y: rb.it.y + fz0 * 0.8 };
      g.position.set(out.x, 0, out.y); g.rotation.y = a;
      st.vac = { g, led: vLed, room, dock, out, path: [], mode: 'clean', retry: 0 };
    }
    // 그림자 없는 실내등은 계산이 무거워 거실·복도·현관 세 곳만 실제 빛을 낸다
    st.lamps.forEach((l, i) => { if (i > 0 && i < st.lamps.length - 2) { l.pl.parent.remove(l.pl); l.pl = null; } });
    if (opts.front) isoYaw = Math.atan2(opts.front[0] + opts.side[0] * 0.45, opts.front[1] + opts.side[1] * 0.45);
    snap = true;
  }

  function fit(p, y) {   // 집 전체가 화면에 들어오는 거리
    const t = Math.tan(camera.fov * PI / 360), c = Math.abs(Math.cos(y)), s = Math.abs(Math.sin(y));
    const hw = (c * ext.dx + s * ext.dz) / 2 + 0.7, hd = ((s * ext.dx + c * ext.dz) / 2) * Math.sin(p) + H * Math.cos(p) / 2 + 0.7;
    return Math.max(hd / t, hw / (t * camera.aspect));
  }
  function setView(kind, o) {
    mode = kind === 'entry' && !entry ? 'iso' : ['follow', 'top', 'entry'].includes(kind) ? kind : 'iso';
    const nearYaw = a => yaw + Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw));
    panX = panZ = 0;
    if (mode === 'follow') { pitchT = 0.95; distT = 7.2; if (o && o.yaw != null) yawT = nearYaw(o.yaw); }
    else if (mode === 'entry') { yawT = nearYaw(Math.atan2(-entry.nx * 3.1 + entry.ny * 1.1, -entry.ny * 3.1 - entry.nx * 1.1)); pitchT = 0.2; distT = 3.4; }
    else if (mode === 'top') { yawT = nearYaw(0); pitchT = 1.5; distT = fit(1.5, 0); }
    else { yawT = nearYaw(isoYaw); pitchT = 1.08; distT = fit(1.08, isoYaw); }
  }

  // 강조: 지금 동작하는 기기의 이름표만 남기고, ThinQ ON에서 그 기기로 신호가 한 번 날아간다
  const dotGeo = new THREE.SphereGeometry(0.05, 12, 10);
  function clearMarks() { for (const m of st.marks) { house.remove(m.ln, m.dot); m.ln.geometry.dispose(); m.ln.material.dispose(); m.dot.material.dispose(); } st.marks = []; }
  function highlight(types) {
    clearMarks(); st.hot = new Set(types || []);
    const hub = (st.byType.get('hub') || [])[0]; if (!hub) return;
    const a = new THREE.Vector3(hub.it.x, (hub.c.y0 || 0) + 0.06, hub.it.y);
    for (const t of types || []) for (const e of st.byType.get(t) || []) {
      if (e === hub) continue;
      const b = new THREE.Vector3(e.it.x, (e.c.y0 || 0) + (TOP[t] || 1) * 0.6, e.it.y);
      const mid = a.clone().lerp(b, 0.5); mid.y = Math.max(a.y, b.y) + 0.5 + a.distanceTo(b) * 0.12;
      const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(24);
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe4003f, transparent: true, opacity: 0, depthTest: false, toneMapped: false }));
      const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xff6a8c, transparent: true, opacity: 0, depthTest: false, toneMapped: false }));
      ln.renderOrder = 9; dot.renderOrder = 9; house.add(ln, dot); st.marks.push({ ln, dot, pts, t: 0 });
    }
  }
  function applyFx(f) { const { run, ...rest } = f; Object.assign(fx, rest); if (run) Object.assign(fx.run, run); }

  // 로봇청소기: 'clean'이면 거실 안 빈 바닥을 골라 길 찾기로 옮겨 다니고, 'home'이면 스테이션 앞 → 안으로 들어간다.
  // 캐릭터가 가까우면 그쪽으로 가는 성분을 빼고 옆으로 돌아간다(투어와 같은 회피)
  const vt = new THREE.Vector3();
  function moveVac(dt, hp) {
    const V = st.vac, p = V.g.position;
    if (fx.vac === 'home' && V.mode !== 'home') {
      V.mode = 'home'; V.path = [...nav.path({ x: p.x, y: p.z }, V.out), V.out, V.dock];
    } else if (fx.vac !== 'home' && V.mode !== 'clean') {
      V.mode = 'clean'; V.path = [V.out];   // 스테이션 안에서는 곧장 앞으로 나온다
    }
    if (!V.path.length && V.mode === 'clean' && (V.retry -= dt) <= 0) {
      const r = V.room, q = nav.nearestFree(r.x + 0.6 + Math.random() * Math.max(0.1, r.w - 1.2), r.y + 0.6 + Math.random() * Math.max(0.1, r.h - 1.2));
      V.path = nav.path({ x: p.x, y: p.z }, q); V.retry = 0.8;
    }
    if (!V.path.length) { V.led.color.set(V.mode === 'home' ? 0xffb347 : 0x5fd0b3); return; }
    const w = V.path[0]; vt.set(w.x - p.x, 0, w.y - p.z); const d = vt.length();
    if (d < 0.06) { V.path.shift(); return; }
    vt.normalize();
    const docking = V.mode === 'home' && V.path.length <= 2;
    if (!docking) {
      const ax = p.x - hp.x, az = p.z - hp.z, cd = Math.hypot(ax, az) || 1e-3;
      if (cd < 0.62) {
        const nx = ax / cd, nz = az / cd, k = vt.x * nx + vt.z * nz;
        if (k < 0) { vt.x -= k * nx; vt.z -= k * nz; if (Math.hypot(vt.x, vt.z) < 0.25) { vt.x = -nz; vt.z = nx; } }
        if (cd < 0.46) { vt.x += nx * 1.5; vt.z += nz * 1.5; }
        vt.normalize();
      }
    }
    const step = Math.min(d, 0.5 * dt), nx = p.x + vt.x * step, nz = p.z + vt.z * step;
    if (docking || nav.free(nx, nz) || !nav.free(p.x, p.z)) { p.x = nx; p.z = nz; } else V.path = [];   // 막히면 새 목적지
    V.g.rotation.y = lerpA(V.g.rotation.y, Math.atan2(vt.x, vt.z), Math.min(1, dt * 6));
    V.led.color.set(V.mode === 'home' ? 0xffb347 : 0x5fd0b3);
  }
  const ray = new THREE.Raycaster(), hits = new Set();
  function tick(nowArg) {
    const now = nowArg ?? performance.now();
    // ---- 초당 30장으로 묶는다: 남는 힘을 다 쓰지 않고 장 간격을 고르게 해서 끊김 없이 보이게 한다.
    // -3ms 여유는 화면 갱신 간격이 조금 흔들려도 30장이 15장으로 떨어지지 않게 하기 위해서다
    if (now - lastDraw < FRAME_MS - 3) return;
    lastDraw = now;
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw) * speed; last = now;
    if (!host.offsetParent) return;
    // ---- 자동 품질: 30장도 못 지키면(평균 45ms 넘음) 모서리 그늘 끄기 → 후처리 전체 끄기 → 해상도 낮추기 순으로 줄이고,
    // 10초 넘게 여유가 있으면 반대 순서로 되돌린다. 1초 넘게 멈춘 건 창 전환으로 보고 건너뛴다
    if (raw < 1) {
      ema += (Math.min(raw, 0.5) - ema) * 0.1;
      if (ema > 0.045) { fast = 0; if (++slow > 10) { stepDown(); slow = 0; } }
      else if (ema < 0.037) { slow = 0; if (++fast > 300) { stepUp(); fast = 0; } }
    }
    t0 += dt;
    // ---- 캐릭터 이동: 키보드가 우선, 없으면 경로 따라가기
    const pos = hero.position, sp = SPEED * dt; let mx = 0, mz = 0;
    let f = 0, r = 0;
    if (keys.has('up')) f += 1; if (keys.has('down')) f -= 1; if (keys.has('right')) r += 1; if (keys.has('left')) r -= 1;
    if (f || r) {   // 화면 기준: 위쪽 키는 화면 안쪽으로
      standUp(); if (walk.path.length || walk.done) finishWalk(false);
      const ix = -Math.sin(yaw) * f + Math.cos(yaw) * r, iz = -Math.cos(yaw) * f - Math.sin(yaw) * r, l = Math.hypot(ix, iz);
      [mx, mz] = tryMove(ix / l * sp, iz / l * sp);
    } else if (walk.path.length) {
      const w = walk.path[0], dx = w.x - pos.x, dz = w.y - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.05) { walk.path.shift(); if (!walk.path.length) finishWalk(true); }
      else { const s = Math.min(d, sp); mx = dx / d * s; mz = dz / d * s; pos.x += mx; pos.z += mz; }
    }
    const moving = Math.hypot(mx, mz) > 1e-5;
    walk.mv += ((moving ? 1 : 0) - walk.mv) * Math.min(1, dt * 10);
    if (moving) hero.rotation.y = lerpA(hero.rotation.y, Math.atan2(mx, mz), Math.min(1, dt * 12));
    walk.phase += dt * 9 * walk.mv;
    const sw = Math.sin(walk.phase) * 0.7 * walk.mv, idle = Math.sin(t0 * 1.8) * 0.04 * (1 - walk.mv);
    ch.lL.rotation.x = sw; ch.lR.rotation.x = -sw; ch.aL.rotation.x = -sw * 0.8 + idle; ch.aR.rotation.x = sw * 0.8 - idle;
    ch.b.position.y = Math.abs(Math.sin(walk.phase)) * 0.035 * walk.mv; ch.b.rotation.z = Math.sin(walk.phase) * 0.03 * walk.mv;
    if (pose) {
      pose.k = Math.min(1, pose.k + dt * (pose.kind === 'lie' ? 1.0 : 1.4));
      const e = pose.k * pose.k * (3 - 2 * pose.k);
      pos.x = pose.from.x + (pose.to.x - pose.from.x) * e; pos.z = pose.from.z + (pose.to.z - pose.from.z) * e;
      hero.rotation.y = lerpA(hero.rotation.y, pose.face, Math.min(1, dt * 6));
      if (pose.kind === 'push') {   // 창을 보고 서서, 창이 움직이는 동안 두 팔을 앞으로 뻗어 민다
        cur.push += ((Math.abs(fx.window - cur.window) > 0.02 ? 1 : 0) - cur.push) * Math.min(1, dt * 6);
        ch.aL.rotation.x = ch.aR.rotation.x = -(0.25 + 1.2 * cur.push) * e; ch.b.rotation.x = 0.08 * cur.push * e;
      } else if (pose.kind === 'lie') { ch.b.rotation.x = -PI / 2 * e; ch.b.position.y = 0.67 * e; }
      else { ch.lL.rotation.x = ch.lR.rotation.x = -1.5 * e; ch.aL.rotation.x = ch.aR.rotation.x = -0.55 * e; ch.b.position.y = -0.03 * e; }
    }
    if (marker.visible) { const s = 1 + Math.sin(t0 * 5) * 0.12; marker.scale.set(s, s, s); }

    // ---- 문: 다가가면 열리고 멀어지면 닫힌다. 현관문은 도어락이 열어 줄 때도 열린다
    for (const d of st.doors) {
      const dd = Math.hypot(pos.x - d.x, pos.z - d.z);
      if (dd < 1.35) d.want = 1; else if (dd > 1.75) d.want = 0;
      const w = d.entry && fx.door ? 1 : d.want;
      d.k += (w - d.k) * Math.min(1, dt * 5);
      const e = d.k * d.k * (3 - 2 * d.k), ry = d.closed + (d.open - d.closed) * e;
      if (Math.abs(ry - d.pv.rotation.y) > 1e-4) { d.pv.rotation.y = ry; renderer.shadowMap.needsUpdate = true; }
    }
    // ---- 조명 · TV · 밝기
    const k = Math.min(1, dt * 5);
    cur.lights += (fx.lights - cur.lights) * k; cur.tv += ((fx.tv ? 1 : 0) - cur.tv) * k; cur.mood += (fx.mood - cur.mood) * k;
    if (Math.abs(fx.curtain - cur.curtain) > 1e-3) { cur.curtain += (fx.curtain - cur.curtain) * Math.min(1, dt * 1.6); for (const pv of st.curtains) pv.scale.x = 0.2 + 0.8 * cur.curtain; renderer.shadowMap.needsUpdate = true; }
    if (st.sash && Math.abs(fx.window - cur.window) > 1e-3) { cur.window += (fx.window - cur.window) * Math.min(1, dt * 1.4); st.sash.g.position.x = -st.sash.travel * cur.window; renderer.shadowMap.needsUpdate = true; }
    for (const l of st.lamps) { l.glow.emissiveIntensity = cur.lights * 2.4; l.beamM.opacity = cur.lights * 0.034 * (1.5 - cur.mood * 0.6); if (l.pl) l.pl.intensity = cur.lights * 4.6 * (1.4 - cur.mood * 0.8); }
    for (const s of st.screens) s.color.setScalar(cur.tv);
    // ---- 가전 동작: 바람 띠는 흐르고, 조리 중 오븐 · 공기청정기 표시등은 빛난다
    for (const t in fx.run) cur.run[t] = (cur.run[t] || 0) + ((fx.run[t] || 0) - (cur.run[t] || 0)) * Math.min(1, dt * 2.5);
    if (flowTex) flowTex.offset.x -= dt * 0.5;
    for (const f of st.flows) { f.m.opacity = (cur.run[f.type] || 0) * f.gain; f.mesh.visible = f.m.opacity > 0.004; }
    for (const g of st.glows) g.m.emissiveIntensity = g.base + g.k * (cur.run[g.type] || 0) * (g.type === 'oven' ? 1 + Math.sin(t0 * 3) * 0.07 : 1);
    if (st.vac && nav) moveVac(dt, pos);
    const md = Math.pow(Math.max(0, cur.mood), 1.8);   // 어두운 장면이 확실히 어두워지도록
    hemi.intensity = 0.1 + 0.6 * md; sun.intensity = (0.04 + 2.36 * md) * wxSun; scene.environmentIntensity = 0.06 + 0.26 * md;
    stepPrecip(dt);
    scene.background.copy(DUSK).lerp(DAY, cur.mood); scene.fog.color.copy(scene.background); groundM.color.copy(DUSKG).lerp(DAYG, cur.mood);
    for (const m of st.marks) {
      m.t += dt; const u = Math.min(1, m.t / 0.8), i = Math.min(23, Math.floor(u * 24)), fr = u * 24 - i;
      m.dot.position.copy(m.pts[i]).lerp(m.pts[i + 1], fr);
      const o = m.t < 1.0 ? 0.75 : Math.max(0, 0.75 * (1 - (m.t - 1.0) / 0.6)); m.ln.material.opacity = o * 0.7; m.dot.material.opacity = o;
    }
    if (st.marks.length && st.marks[0].t > 1.7) clearMarks();

    // ---- 카메라
    if (mode === 'follow') tmp.set(pos.x - center.x, 0.7, pos.z - center.z);
    else if (mode === 'entry') tmp.set(entry.x - center.x, 1.05, entry.y - center.z);
    else tmp.set(0, 0.3, 0);
    if (mode === 'follow' && moving && !panning) { const d = Math.min(1, dt * 1.5); panX -= panX * d; panZ -= panZ * d; }
    tmp.x += panX; tmp.z += panZ;
    if (snap) { yaw = yawT; pitch = pitchT; dist = distT; tgt.copy(tmp); }
    yaw += (yawT - yaw) * Math.min(1, dt * 6); pitch += (pitchT - pitch) * Math.min(1, dt * 6); dist += (distT - dist) * Math.min(1, dt * 5);
    tgt.lerp(tmp, Math.min(1, dt * 5));
    const cp = Math.cos(pitch);
    want.set(tgt.x + Math.sin(yaw) * cp * dist, tgt.y + Math.sin(pitch) * dist, tgt.z + Math.cos(yaw) * cp * dist);
    if (snap) camera.position.copy(want); else camera.position.lerp(want, Math.min(1, dt * 8));
    camera.lookAt(tgt); snap = false;

    // ---- 캐릭터를 가리는 벽만 투명하게. 전체 보기에서도 벽·현관문은 불투명하게 두고, 안은 화면을 돌려 본다
    hits.clear();
    if (mode !== 'entry') {
      world.updateMatrixWorld();
      for (const y of [0.55, 1.2]) {
        tmp.set(pos.x - center.x, y, pos.z - center.z).sub(camera.position); const len = tmp.length();
        ray.set(camera.position, tmp.normalize()); ray.far = len - 0.25;
        for (const h of ray.intersectObjects(st.meshes, false)) hits.add(h.object.userData.piece);
      }
    }
    for (const p of st.pieces) {
      const t = hits.has(p) ? 0.14 : 1;
      p.op += (t - p.op) * Math.min(1, dt * 8);
      for (const m of p.mats) { m.opacity = m.userData.base * p.op; m.depthWrite = m.userData.base === 1 && p.op > 0.95; }
    }
    // ---- 이름표: 따라가기에서는 캐릭터 근처와 지금 동작하는 기기만, 현관 시점에서는 문 근처만
    if (usePost) composer.render(); else renderer.render(scene, camera);
    const lw = host.clientWidth, lh = host.clientHeight;
    const tagH = Math.round(LABEL_H * camera.projectionMatrix.elements[5] * lh / 2);   // 정수 픽셀: 소수 높이는 글자 가장자리를 흐리게 한다
    if (tagH !== lastTagH) { labelLayer.style.setProperty('--lh', `${tagH}px`); lastTagH = tagH; for (const l of st.labels) l.w = 0; }
    const placed = [], gap = 3;
    // 같은 종류(스위치처럼 방마다 하나씩 있는 기기)가 여러 개 강조되면 캐릭터에 가장 가까운 하나만 이름표를 보인다
    const nearest = new Map();
    for (const l of st.labels) if (st.hot.has(l.type)) {
      const d = Math.hypot(l.x - pos.x, l.z - pos.z), b = nearest.get(l.type);
      if (!b || d < b.d) nearest.set(l.type, { l, d });
    }
    for (const l of st.labels) {
      const hot = st.hot.has(l.type);
      let vis = st.hot.size ? hot && nearest.get(l.type).l === l
        : mode === 'entry' ? Math.hypot(l.x - entry.x, l.z - entry.y) < 1.2
        : mode === 'follow' || l.type === 'switch' ? hot || Math.hypot(l.x - pos.x, l.z - pos.z) < 3.6 : true;
      // 이름표 자리는 집(house) 기준 좌표라, 집을 화면 가운데로 옮긴 변환을 거쳐 화면에 투영한다. 카메라 뒤면 숨긴다
      if (vis) { lblV.copy(l.at).applyMatrix4(house.matrixWorld).project(camera); vis = lblV.z < 1; }
      if (vis !== l.shown) { l.el.style.display = vis ? '' : 'none'; l.shown = vis; }
      if (!vis) continue;
      if (!l.w) l.w = l.el.offsetWidth;   // 너비는 글자 크기가 바뀔 때만 다시 잰다
      const w = l.w + gap, h = tagH + gap;
      const x = (lblV.x + 1) / 2 * lw;
      let y = (1 - lblV.y) / 2 * lh;
      // 겹치면 위로 비켜 놓는다: 이미 놓인 이름표와 부딪히지 않을 때까지 한 칸씩 올린다
      for (let k = 0; k < 8; k++) {
        const hit = placed.find(r => Math.abs(r.x - x) < (r.w + w) / 2 && Math.abs(r.y - y) < (r.h + h) / 2);
        if (!hit) break;
        y = hit.y - (hit.h + h) / 2;
      }
      placed.push({ x, y, w, h });
      // 위치는 정수 픽셀로 맞춘다(소수 위치·배율이면 글자가 뭉개진다). 강조는 배율 대신 CSS 테두리 맥박으로 한다
      l.el.style.transform = `translate(${Math.round(x - l.w / 2)}px, ${Math.round(y - tagH / 2)}px)`;
      if (hot !== l.hot) { l.hot = hot; l.el.classList.toggle('hot', hot); l.el.style.zIndex = hot ? 2 : 1; }
    }
  }
  renderer.setAnimationLoop(tick);
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h); if (composer) composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (mode === 'top' || mode === 'iso') distT = fit(pitchT, yawT);
  }
  new ResizeObserver(resize).observe(host);

  // ---- 입력: 끌기 = 회전, 휠·두 손가락 = 확대, 바닥 누르기 = 그곳으로 걸어감
  const ptrs = new Map(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), tap = new THREE.Raycaster();
  let down = null, dragged = false, pinch0 = 0, dist0 = 0;
  const zoom = v => Math.max(2.4, Math.min(size * 3.4, v));
  canvas.addEventListener('pointerdown', e => {
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      down = { x: e.clientX, y: e.clientY, b: e.button }; dragged = false;
      panning = e.ctrlKey || e.shiftKey || e.metaKey || e.button === 1 || e.button === 2;
      if (panning) { dragged = true; canvas.style.cursor = 'grabbing'; }
    }
    else if (ptrs.size === 2) { const v = [...ptrs.values()]; pinch0 = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); dist0 = distT; dragged = true; }
  });
  canvas.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    const pv = ptrs.get(e.pointerId), c = { x: e.clientX, y: e.clientY }; ptrs.set(e.pointerId, c);
    if (ptrs.size === 1 && panning) {   // 지도를 손으로 끌듯이 화면을 옮긴다
      const k = dist * 0.0016, dx = c.x - pv.x, dy = c.y - pv.y, lim = size * 0.9;
      panX = Math.max(-lim, Math.min(lim, panX - Math.cos(yaw) * dx * k - Math.sin(yaw) * dy * k * 1.4));
      panZ = Math.max(-lim, Math.min(lim, panZ + Math.sin(yaw) * dx * k - Math.cos(yaw) * dy * k * 1.4));
    } else if (ptrs.size === 1) {
      if (Math.hypot(c.x - down.x, c.y - down.y) > 6) dragged = true;
      if (dragged) { yawT -= (c.x - pv.x) * 0.006; pitchT = Math.max(0.12, Math.min(1.5, pitchT + (c.y - pv.y) * 0.004)); }
    } else if (ptrs.size === 2) { const v = [...ptrs.values()], d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); if (d > 0) distT = zoom(dist0 * pinch0 / d); }
  });
  function endPtr(e) {
    if (e.type === 'pointerup' && ptrs.size === 1 && !dragged && down && down.b === 0) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      tap.setFromCamera(ndc, camera);
      if (tap.ray.intersectPlane(floorPlane, hit)) { walkTo(hit.x + center.x, hit.z + center.z, true); if (onUserWalk) onUserWalk(); }
    }
    ptrs.delete(e.pointerId);
    if (!ptrs.size) { panning = false; canvas.style.cursor = ''; }
  }
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener('wheel', e => { e.preventDefault(); distT = zoom(distT * (1 + e.deltaY * 0.001)); }, { passive: false });
  // 한글 입력 상태에서도 되도록 글자가 아니라 키 위치(e.code)를 읽는다
  const KEY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  window.addEventListener('keydown', e => {
    const k = KEY[e.code];
    if (!k || !interactive || !host.offsetParent || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    keys.add(k); e.preventDefault();
  });
  window.addEventListener('keyup', e => { const k = KEY[e.code]; if (k) keys.delete(k); });
  window.addEventListener('blur', () => keys.clear());

  // quality(): 지금 효과 상태(확인용). 버벅이면 ao → post 순으로 꺼지고 pr이 낮아진다. ms는 프레임 시간 평균
  const quality = () => ({ look, post: usePost, ao: !!(usePost && gtao && gtao.enabled), pr: +pr.toFixed(2), ms: Math.round(ema * 1000), fps: Math.round(1 / ema), run: Object.fromEntries(Object.entries(cur.run).map(([k, v]) => [k, +v.toFixed(2)])), flows: st.flows.filter(f => f.mesh.visible).length, vac: st.vac ? (st.vac.mode === 'home' && !st.vac.path.length ? 'docked' : st.vac.mode) : null });
  return { build, setView, highlight, applyFx, setWeather, resize, walkTo, place, quality, pose: setPose, setNav: n => { nav = n; }, onUserWalk: f => { onUserWalk = f; }, onLabel: f => { onLabel = f; } };
}
