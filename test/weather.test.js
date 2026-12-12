const test = require("node:test");
const assert = require("node:assert");
const w = require("../lib/weather");
const { createServer } = require("../server");

const NOW = Date.parse("2026-12-10T17:48:00+09:00");

test("격자 좌표 변환", () => {
  assert.deepStrictEqual(w.toGrid(37.5665, 126.978), { nx: 60, ny: 127 });
});

test("발표 시각 계산", () => {
  const times = w.baseTimes(NOW);
  assert.strictEqual(times.observed.base_time, "1700");
  assert.strictEqual(times.nearForecast.base_time, "1730");
  assert.strictEqual(w.baseTimes(Date.parse("2026-12-10T17:44:00+09:00")).nearForecast.base_time, "1630");
  assert.strictEqual(times.shortForecast.base_time, "1700");
  const early = w.baseTimes(Date.parse("2026-12-10T00:05:00+09:00"));
  assert.deepStrictEqual(early.observed, { base_date: "20261209", base_time: "2300" });
  assert.deepStrictEqual(early.shortForecast, { base_date: "20261209", base_time: "2300" });
  assert.strictEqual(w.baseTimes(Date.parse("2026-12-10T02:09:00+09:00")).shortForecast.base_time, "2300");
  assert.strictEqual(w.baseTimes(Date.parse("2026-12-10T02:10:00+09:00")).shortForecast.base_time, "0200");
});

test("겨울 체감온도", () => {
  assert.ok(Math.abs(w.apparentTemperature(-10, 50, 20 / 3.6, 12) - -17.9) < 0.1);
  assert.strictEqual(w.apparentTemperature(15, 50, 5, 12), 15);
});

const portal = (item) => ({ response: { header: { resultCode: "00" }, body: { items: item } } });
function fakeFetch(kmaWorks) {
  return async (url) => {
    const path = url.pathname;
    let data;
    if (path.includes("1360000") && !kmaWorks) data = { response: { header: { resultCode: "30", resultMsg: "SERVICE_KEY_IS_NOT_REGISTERED_ERROR" } } };
    else if (path.endsWith("getUltraSrtNcst")) data = portal({ item: [["T1H", "-2"], ["REH", "60"], ["WSD", "3"], ["PTY", "0"]].map(([category, obsrValue]) => ({ category, obsrValue })) });
    else if (path.endsWith("getUltraSrtFcst")) data = portal({ item: [{ category: "SKY", fcstDate: "20261210", fcstTime: "1800", fcstValue: "4" }] });
    else if (path.endsWith("getVilageFcst")) data = portal({ item: [{ category: "POP", fcstDate: "20261210", fcstTime: "1900", fcstValue: "60" }] });
    else if (path.endsWith("getMsrstnList")) data = portal([{ stationName: "중구", addr: "서울 중구", dmX: "37.564", dmY: "126.975" }, { stationName: "중구", addr: "부산광역시 중구", dmX: "35.1", dmY: "129.03" }]);
    else if (path.endsWith("getCtprvnRltmMesureDnsty")) data = portal([{ sidoName: "부산", stationName: "중구", pm10Value: "10", pm25Value: "5" }, { sidoName: "서울", stationName: "중구", pm10Value: "90", pm25Value: "-" }]);
    else if (url.hostname.startsWith("air-quality")) data = { current: { pm10: 20, pm2_5: 10 } };
    else data = { current: { time: "2026-12-10T17:45", temperature_2m: 1, apparent_temperature: -1, relative_humidity_2m: 50, weather_code: 3, wind_speed_10m: 5 }, hourly: { time: ["2026-12-10T17:00"], precipitation_probability: [20] } };
    return { ok: true, json: async () => data };
  };
}

test("기상청·에어코리아 응답 처리", async () => {
  const result = await w.createWeatherService({ key: "k", fetchImpl: fakeFetch(true), now: () => NOW })(37.5665, 126.978);
  assert.strictEqual(result.source, "기상청 실황");
  assert.strictEqual(result.temperature, -2);
  assert.strictEqual(result.code, 3);
  assert.strictEqual(result.rainChance, 60);
  assert.strictEqual(result.air.pm10, 90);
  assert.strictEqual(result.air.pm25, null);
});

test("인증키 오류면 Open-Meteo로 대체", async () => {
  const result = await w.createWeatherService({ key: "k", fetchImpl: fakeFetch(false), now: () => NOW })(37.5665, 126.978);
  assert.strictEqual(result.source, "Open-Meteo 예측");
});

test("서버는 .env를 공개하지 않고 잘못된 좌표를 거절", async (t) => {
  const server = createServer(async () => ({}));
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.strictEqual((await fetch(`${base}/.env`)).status, 404);
  assert.strictEqual((await fetch(`${base}/api/weather`)).status, 400);
  assert.strictEqual((await fetch(`${base}/api/weather?lat=37.5&lon=127`)).status, 200);
});

test("서비스마다 다른 인증키 사용", async () => {
  const used = {};
  const fake = fakeFetch(true);
  const fetchImpl = (url) => {
    if (url.searchParams.get("serviceKey")) used[url.pathname.split("/").pop()] = url.searchParams.get("serviceKey");
    return fake(url);
  };
  await w.createWeatherService({ kmaKey: "a", airKey: "b%3D", fetchImpl, now: () => NOW })(37.5665, 126.978);
  assert.strictEqual(used.getUltraSrtNcst, "a");
  assert.strictEqual(used.getCtprvnRltmMesureDnsty, "b=");
  assert.strictEqual(used.getMsrstnList, "b=");
});
