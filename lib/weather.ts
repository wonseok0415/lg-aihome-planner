// 4단계 "오늘 우리 동네" 날씨 계산. 외부 호출은 app/api/weather/route.ts가 하고, 여기는 받은 값을 요약만 한다.
// 기준: docs/specs/planner-weather-automation/spec.md

export type PmGrade = "좋음" | "보통" | "나쁨" | "매우나쁨";
export type Base = { date: string; time: string };
export type FcstItem = { category: string; fcstDate: string; fcstTime: string; fcstValue: string };
export type AirItem = { pm10Value?: string; pm25Value?: string; dataTime?: string };

// 시·도 대표 지점(시청·도청 소재지)의 기상청 격자 좌표. 키는 에어코리아 sidoName과 같다.
export const SIDO_GRID: Record<string, { nx: number; ny: number }> = {
  서울: { nx: 60, ny: 127 }, 부산: { nx: 98, ny: 76 }, 대구: { nx: 89, ny: 90 }, 인천: { nx: 55, ny: 124 },
  광주: { nx: 58, ny: 74 }, 대전: { nx: 67, ny: 100 }, 울산: { nx: 102, ny: 84 }, 세종: { nx: 66, ny: 103 },
  경기: { nx: 60, ny: 121 }, 강원: { nx: 73, ny: 134 }, 충북: { nx: 69, ny: 106 }, 충남: { nx: 68, ny: 100 },
  전북: { nx: 63, ny: 89 }, 전남: { nx: 51, ny: 67 }, 경북: { nx: 91, ny: 106 }, 경남: { nx: 90, ny: 77 },
  제주: { nx: 52, ny: 38 },
};
export const isSido = (s: string | null): s is string => s != null && Object.hasOwn(SIDO_GRID, s);

// 환경부 등급 기준(㎍/㎥). PM10: 30/80/150, PM2.5: 15/35/75
const GRADES: PmGrade[] = ["좋음", "보통", "나쁨", "매우나쁨"];
const level = (v: number | null, cuts: number[]) => (v == null ? 0 : cuts.filter(c => v > c).length);
export function pmGrade(pm10: number | null, pm25: number | null): PmGrade {
  return GRADES[Math.max(level(pm10, [30, 80, 150]), level(pm25, [15, 35, 75]))];
}

// 한국 시각의 날짜·시·분. 서버(Vercel)는 UTC로 돌기 때문에 직접 9시간을 더한다.
const pad = (n: number) => String(n).padStart(2, "0");
function kstParts(d: Date) {
  const k = new Date(d.getTime() + 9 * 3600_000);
  return { date: `${k.getUTCFullYear()}${pad(k.getUTCMonth() + 1)}${pad(k.getUTCDate())}`, h: k.getUTCHours(), m: k.getUTCMinutes() };
}
const minus = (d: Date, minutes: number) => new Date(d.getTime() - minutes * 60_000);

// 초단기실황: 매시 정각 자료가 40분쯤 나온다
export function ncstBase(now: Date): Base {
  const k = kstParts(minus(now, 40));
  return { date: k.date, time: `${pad(k.h)}00` };
}

// 단기예보: 02·05·08·11·14·17·20·23시 발표, 10분 뒤부터 받을 수 있다
export function fcstBase(now: Date): Base {
  const k = kstParts(minus(now, 10));
  const h = [23, 20, 17, 14, 11, 8, 5, 2].find(x => x <= k.h);
  if (h != null) return { date: k.date, time: `${pad(h)}00` };
  return { date: kstParts(minus(now, 10 + 24 * 60)).date, time: "2300" };
}

const SKY: Record<string, string> = { "1": "맑음", "3": "구름많음", "4": "흐림" };

export function summarizeForecast(items: FcstItem[], now: Date) {
  const k = kstParts(now);
  const nowKey = `${k.date}${pad(k.h)}${pad(k.m)}`;
  // 오늘 밤 최저기온 = 다가오는 아침 6시의 TMN. 자정~6시에는 지금 지나고 있는 밤이라 오늘 날짜다.
  const tmnDate = k.h < 6 ? k.date : kstParts(new Date(now.getTime() + 24 * 3600_000)).date;
  const later = items.filter(i => `${i.fcstDate}${i.fcstTime}` > nowKey).sort((a, b) => (a.fcstDate + a.fcstTime).localeCompare(b.fcstDate + b.fcstTime));
  const rainLater = later.some(i => i.category === "PTY" && i.fcstDate === k.date && i.fcstValue !== "0");
  const sky = SKY[later.find(i => i.category === "SKY")?.fcstValue ?? ""] ?? "";
  const tmn = items.find(i => i.category === "TMN" && i.fcstDate === tmnDate);
  return { sky, rainLater, tonightMin: tmn ? Math.round(Number(tmn.fcstValue)) : null };
}

const num = (v?: string) => (v != null && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const avg = (vs: (number | null)[]) => {
  const ok = vs.filter((v): v is number => v != null);
  return ok.length ? ok.reduce((s, v) => s + v, 0) / ok.length : null;
};

export function summarizeAir(items: AirItem[]) {
  const pm10 = avg(items.map(i => num(i.pm10Value))), pm25 = avg(items.map(i => num(i.pm25Value)));
  if (pm10 == null && pm25 == null) throw new Error("no air values");
  const latest = items.map(i => i.dataTime ?? "").sort().at(-1) ?? "";
  const hour = /\s(\d{1,2}):/.exec(latest)?.[1];
  return { pm: pmGrade(pm10, pm25), time: hour ? `${Number(hour)}시` : "" };
}

// 초단기실황 강수형태(PTY)가 있으면 지금 하늘 대신 쓴다
const PTY: Record<string, string> = { "1": "비", "2": "비/눈", "3": "눈", "5": "비", "6": "비/눈", "7": "눈" };
export const ptyText = (v?: string) => (v ? PTY[v] : undefined);
