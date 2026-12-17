// 4단계 "오늘 우리 동네" 날씨. 같은 배포 주소의 중계 route(../api/weather)만 부른다.
// 인증키는 서버(Vercel 환경 변수)에만 있다 — docs/decisions/public-data-api.md
// 부를 수 없거나 늦으면(키 없음, node serve.mjs 등) 예시 날씨로 대신하고 화면에 예시임을 밝힌다.

export const SIDOS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];

// 날씨 한 벌: temp=지금 기온, sky=하늘, rainLater=오늘 남은 시간 비·눈 예보, tonightMin=오늘 밤 최저기온, pm=미세먼지 등급
export const EXAMPLES = {
  bad:  { temp: 31, sky: '흐림', rainLater: true,  tonightMin: 26, pm: '나쁨' },
  good: { temp: 20, sky: '맑음', rainLater: false, tonightMin: 15, pm: '좋음' },
};

const TIMEOUT_MS = 5000;   // 시연 중 4단계가 멈춰 보이지 않게, 이보다 늦으면 예시 날씨로 넘어간다

// 결과: { ...날씨, sido, time?, example?: 'bad'|'good', failed?: true }
export async function loadWeather(sido, forced) {
  if (EXAMPLES[forced]) return { ...EXAMPLES[forced], sido, example: forced };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`../api/weather?sido=${encodeURIComponent(sido)}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error('weather ' + res.status);
    const w = await res.json();
    if (typeof w.temp !== 'number' || !w.pm) throw new Error('weather shape');
    return { ...w, sido };
  } catch {
    return { ...EXAMPLES.bad, sido, example: 'bad', failed: true };
  } finally {
    clearTimeout(timer);
  }
}

// 자동화 조건
export const pmBad = w => !!w && (w.pm === '나쁨' || w.pm === '매우나쁨');
export const hot = w => !!w && w.temp >= 28;
export const cold = w => !!w && w.temp <= 5;
export const rainy = w => !!w && w.rainLater;
export const tropical = w => !!w && w.tonightMin != null && w.tonightMin >= 25;

// 날씨 띠 한 줄(지역은 옆의 선택 칸이 보여 준다). 예시 날씨에는 측정 시각이 없다.
export function bandText(w) {
  const sky = w.sky + (w.rainLater && !/비|눈/.test(w.sky) ? ', 비 예보' : '');
  return `지금 ${w.temp}도 · ${sky} · 미세먼지 ${w.pm}` + (w.time && !w.example ? ` · ${w.time} 기준` : '');
}

export function bandNote(w) {
  if (w.failed) return '예시 날씨예요. 지금 날씨를 불러오지 못했어요.';
  if (w.example) return `예시 날씨예요(${w.example === 'bad' ? '나쁜 날' : '좋은 날'}).`;
  return '출처: 기상청, 한국환경공단 에어코리아 · 실시간 측정값은 나중에 바뀔 수 있어요.';
}
