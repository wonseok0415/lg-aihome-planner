import { describe, expect, it } from "vitest";
import { fcstBase, isSido, ncstBase, pmGrade, summarizeAir, summarizeForecast } from "./weather";

// 한국 시각(KST = UTC+9)으로 만든 Date
const kst = (s: string) => new Date(`${s}+09:00`);

describe("미세먼지 등급", () => {
  it("환경부 기준으로 PM10·PM2.5 중 더 나쁜 쪽을 따른다", () => {
    expect(pmGrade(30, 15)).toBe("좋음");
    expect(pmGrade(50, 20)).toBe("보통");
    expect(pmGrade(81, 10)).toBe("나쁨");
    expect(pmGrade(20, 36)).toBe("나쁨");
    expect(pmGrade(151, 0)).toBe("매우나쁨");
    expect(pmGrade(null, 40)).toBe("나쁨");
  });
});

describe("기상청 기준 시각", () => {
  it("초단기실황은 매시 40분부터 그 시각 자료를 쓴다", () => {
    expect(ncstBase(kst("2026-12-17T14:39:00"))).toEqual({ date: "20261217", time: "1300" });
    expect(ncstBase(kst("2026-12-17T14:40:00"))).toEqual({ date: "20261217", time: "1400" });
  });
  it("초단기실황은 자정 직후 전날 23시 자료를 쓴다", () => {
    expect(ncstBase(kst("2026-12-18T00:20:00"))).toEqual({ date: "20261217", time: "2300" });
  });
  it("단기예보는 발표 시각 10분 뒤부터 그 발표를 쓴다", () => {
    expect(fcstBase(kst("2026-12-17T14:09:00"))).toEqual({ date: "20261217", time: "1100" });
    expect(fcstBase(kst("2026-12-17T14:10:00"))).toEqual({ date: "20261217", time: "1400" });
    expect(fcstBase(kst("2026-12-18T02:10:00"))).toEqual({ date: "20261218", time: "0200" });
  });
  it("단기예보는 새벽 2시 10분 전이면 전날 23시 발표를 쓴다", () => {
    expect(fcstBase(kst("2026-12-18T01:00:00"))).toEqual({ date: "20261217", time: "2300" });
  });
});

describe("단기예보 요약", () => {
  const now = kst("2026-12-17T14:20:00");
  const item = (category: string, fcstDate: string, fcstTime: string, fcstValue: string) => ({ category, fcstDate, fcstTime, fcstValue });

  it("오늘 남은 시간에 비·눈 예보가 있으면 비 예보로 본다", () => {
    const items = [item("PTY", "20261217", "1500", "0"), item("PTY", "20261217", "1800", "1")];
    expect(summarizeForecast(items, now).rainLater).toBe(true);
  });
  it("이미 지난 시각이나 내일의 비는 오늘 비 예보가 아니다", () => {
    const items = [item("PTY", "20261217", "1300", "1"), item("PTY", "20261217", "1500", "0"), item("PTY", "20261218", "0900", "3")];
    expect(summarizeForecast(items, now).rainLater).toBe(false);
  });
  it("오늘 밤 최저기온은 내일 아침 최저기온(TMN)이다", () => {
    const items = [item("TMN", "20261217", "0600", "-3.0"), item("TMN", "20261218", "0600", "26.0")];
    expect(summarizeForecast(items, now).tonightMin).toBe(26);
  });
  it("자정부터 아침 6시 사이에는 지금 지나고 있는 밤의 최저기온(오늘 TMN)을 쓴다", () => {
    const dawn = kst("2026-12-18T02:00:00");
    const items = [item("TMN", "20261218", "0600", "26.0"), item("TMN", "20261219", "0600", "22.0")];
    expect(summarizeForecast(items, dawn).tonightMin).toBe(26);
  });
  it("하늘은 지금 이후 가장 가까운 시각의 예보를 쓴다", () => {
    const items = [item("SKY", "20261217", "1400", "1"), item("SKY", "20261217", "1500", "4"), item("SKY", "20261217", "1600", "3")];
    expect(summarizeForecast(items, now).sky).toBe("흐림");
  });
});

describe("대기오염 요약", () => {
  it("시·도 측정소 값의 평균으로 등급을 정하고 측정 시각을 'N시'로 쓴다", () => {
    const items = [
      { pm10Value: "80", pm25Value: "20", dataTime: "2026-12-17 14:00" },
      { pm10Value: "90", pm25Value: "30", dataTime: "2026-12-17 14:00" },
      { pm10Value: "-", pm25Value: "-", dataTime: "2026-12-17 14:00" },
    ];
    expect(summarizeAir(items)).toEqual({ pm: "나쁨", time: "14시" });
  });
});

describe("시·도", () => {
  it("17개 시·도만 받는다", () => {
    expect(isSido("서울")).toBe(true);
    expect(isSido("제주")).toBe(true);
    expect(isSido("뉴욕")).toBe(false);
    expect(isSido(null)).toBe(false);
  });
});
