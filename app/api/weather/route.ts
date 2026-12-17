// 플래너 4단계 "오늘 우리 동네" 날씨 중계. 인증키는 서버 환경 변수에만 둔다(docs/decisions/public-data-api.md).
// 응답·로그·오류 어디에도 키나 키가 든 주소를 남기지 않는다.
import { unstable_cache } from "next/cache";
import {
  SIDO_GRID, fcstBase, isSido, ncstBase, ptyText, summarizeAir, summarizeForecast,
  type AirItem, type FcstItem,
} from "@/lib/weather";

const KEY_ENV = "DATA_GO_KR_SERVICE_KEY";
const UPSTREAM_TIMEOUT_MS = 4500;

class UpstreamError extends Error {}

// 공공데이터포털은 오류일 때 JSON 대신 XML을 돌려주기도 한다. 그런 응답은 실패로 본다.
async function getItems<T>(api: string, url: string): Promise<T[]> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  } catch {
    throw new UpstreamError(`${api} unreachable`);
  }
  if (!res.ok) throw new UpstreamError(`${api} http ${res.status}`);
  const body = await res.json().catch(() => null);
  const code = body?.response?.header?.resultCode;
  if (code !== "00") throw new UpstreamError(`${api} result ${code ?? "not json"}`);
  const items = body.response.body?.items;
  return (Array.isArray(items) ? items : items?.item ?? []) as T[];
}

async function fetchWeather(sido: string) {
  const key = encodeURIComponent(process.env[KEY_ENV] ?? "");
  const { nx, ny } = SIDO_GRID[sido];
  const now = new Date();
  const n = ncstBase(now), f = fcstBase(now);
  const kma = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0";
  console.log(`[weather] upstream call sido=${sido}`);

  const [ncst, fcst, air] = await Promise.all([
    getItems<{ category: string; obsrValue: string }>("kma-ncst",
      `${kma}/getUltraSrtNcst?serviceKey=${key}&dataType=JSON&numOfRows=20&pageNo=1&base_date=${n.date}&base_time=${n.time}&nx=${nx}&ny=${ny}`),
    getItems<FcstItem>("kma-fcst",
      `${kma}/getVilageFcst?serviceKey=${key}&dataType=JSON&numOfRows=1000&pageNo=1&base_date=${f.date}&base_time=${f.time}&nx=${nx}&ny=${ny}`),
    getItems<AirItem>("airkorea",
      `https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty?serviceKey=${key}&returnType=json&numOfRows=200&pageNo=1&sidoName=${encodeURIComponent(sido)}&ver=1.0`),
  ]);

  const temp = Number(ncst.find(i => i.category === "T1H")?.obsrValue);
  if (!Number.isFinite(temp)) throw new UpstreamError("kma-ncst no temperature");
  const forecast = summarizeForecast(fcst, now);
  const { pm, time } = summarizeAir(air);
  const raining = ptyText(ncst.find(i => i.category === "PTY")?.obsrValue);
  return { temp: Math.round(temp), sky: raining ?? (forecast.sky || "맑음"), rainLater: forecast.rainLater, tonightMin: forecast.tonightMin, pm, time };
}

// 같은 시·도 결과를 30분 동안 다시 쓴다. 실패는 저장하지 않는다.
const cachedWeather = unstable_cache(fetchWeather, ["planner-weather-v1"], { revalidate: 1800 });

export async function GET(request: Request) {
  const sido = new URL(request.url).searchParams.get("sido");
  if (!isSido(sido)) return Response.json({ error: "unknown-sido" }, { status: 400 });
  if (!process.env[KEY_ENV]) return Response.json({ error: "not-configured" }, { status: 503 });
  try {
    return Response.json(await cachedWeather(sido));
  } catch (e) {
    console.error(`[weather] failed sido=${sido}: ${e instanceof UpstreamError ? e.message : "unexpected"}`);
    return Response.json({ error: "upstream" }, { status: 502 });
  }
}
