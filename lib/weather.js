// 날씨: 기상청 → 실패 시 Open-Meteo / 대기질: 에어코리아 → 실패 시 Open-Meteo
const KMA = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0";
const AIR = "https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty";
const STATIONS = "https://apis.data.go.kr/B552584/MsrstnInfoInqireSvc/getMsrstnList";
const MINUTE = 60 * 1000;

// 위경도 → 기상청 격자 좌표 (Lambert Conformal Conic, 5km)
function toGrid(latitude, longitude) {
  const rad = Math.PI / 180;
  const re = 6371.00877 / 5.0;
  const slat1 = 30 * rad, slat2 = 60 * rad, olon = 126 * rad, olat = 38 * rad;
  const t = (lat) => Math.tan(Math.PI * 0.25 + lat * 0.5);
  const sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(t(slat2) / t(slat1));
  const sf = (Math.pow(t(slat1), sn) * Math.cos(slat1)) / sn;
  const ro = (re * sf) / Math.pow(t(olat), sn);
  const ra = (re * sf) / Math.pow(t(latitude * rad), sn);
  let theta = longitude * rad - olon;
  if (theta > Math.PI) theta -= 2 * Math.PI;
  if (theta < -Math.PI) theta += 2 * Math.PI;
  theta *= sn;
  return { nx: Math.floor(ra * Math.sin(theta) + 43 + 0.5), ny: Math.floor(ro - ra * Math.cos(theta) + 136 + 0.5) };
}

// 한국 시간을 UTC 필드에 담은 Date
const toKst = (time) => new Date(time + 9 * 60 * MINUTE);
const ymd = (date) => date.toISOString().slice(0, 10).replace(/-/g, "");
const hhmm = (date) => date.toISOString().slice(11, 16).replace(":", "");

// 각 API가 실제로 제공되는 시각을 고려한 발표 시각
function baseTimes(now) {
  // 초단기실황: 매시 정각 발표, 10분 이후 제공
  const observed = toKst(now - 10 * MINUTE);
  observed.setUTCMinutes(0);
  // 초단기예보: 매시 30분 발표, 45분 이후 제공
  const nearForecast = toKst(now - 45 * MINUTE);
  nearForecast.setUTCMinutes(30);
  // 단기예보: 02시부터 3시간 간격 발표, 10분 이후 제공
  const shortForecast = toKst(now - 10 * MINUTE);
  shortForecast.setUTCHours(shortForecast.getUTCHours() - ((shortForecast.getUTCHours() + 1) % 3), 0);
  const pack = (date) => ({ base_date: ymd(date), base_time: hhmm(date) });
  return { observed: pack(observed), nearForecast: pack(nearForecast), shortForecast: pack(shortForecast) };
}

// 기상청 체감온도 산출식 (5~9월: 습도 반영, 10~4월: 바람 반영)
function apparentTemperature(temperature, humidity, windMs, month) {
  if (month >= 5 && month <= 9) {
    const tw = temperature * Math.atan(0.151977 * Math.sqrt(humidity + 8.313659)) + Math.atan(temperature + humidity)
      - Math.atan(humidity - 1.67633) + 0.00391838 * Math.pow(humidity, 1.5) * Math.atan(0.023101 * humidity) - 4.686035;
    return -0.2442 + 0.55399 * tw + 0.45535 * temperature - 0.0022 * tw * tw + 0.00278 * tw * temperature + 3.0;
  }
  if (temperature > 10 || windMs < 1.3) return temperature;
  const v = Math.pow(windMs * 3.6, 0.16);
  return 13.12 + 0.6215 * temperature - 11.37 * v + 0.3965 * v * temperature;
}

// 기상청 PTY·SKY → 화면에서 쓰는 WMO 날씨 코드
function weatherCode(pty, sky) {
  if ([1, 5].includes(pty)) return pty === 5 ? 51 : 61;
  if ([2, 6].includes(pty)) return 66;
  if ([3, 7].includes(pty)) return 71;
  return { 1: 0, 3: 2, 4: 3 }[sky] ?? -1;
}

// 측정값 문자열 변환. "-"나 빈 값은 null
const toNumber = (value) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) || Number(value) <= -900 ? null : Number(value));

const sidoNames = { 서울: "서울", 부산: "부산", 대구: "대구", 인천: "인천", 광주: "광주", 대전: "대전", 울산: "울산", 세종: "세종", 경기: "경기", 강원: "강원", 충청북: "충북", 충북: "충북", 충청남: "충남", 충남: "충남", 전라북: "전북", 전북: "전북", 전라남: "전남", 전남: "전남", 경상북: "경북", 경북: "경북", 경상남: "경남", 경남: "경남", 제주: "제주" };
const shortSido = (text) => sidoNames[Object.keys(sidoNames).find((prefix) => String(text || "").startsWith(prefix))] || "";

function distanceKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

// 가까운 순서로, 값이 있는 측정소 선택
function nearestStation(latitude, longitude, stations, measurements) {
  const byName = new Map(measurements.map((item) => [`${shortSido(item.sidoName)}/${item.stationName}`, item]));
  return stations.map((station) => {
    // 측정소정보의 dmX/dmY는 자료에 따라 순서가 달라 큰 값을 경도로 사용
    const [lat, lon] = [Number(station.dmX), Number(station.dmY)].sort((a, b) => a - b);
    const item = byName.get(`${shortSido(station.addr)}/${station.stationName}`);
    return { item, distance: distanceKm(latitude, longitude, lat, lon) };
  }).filter(({ item, distance }) => item && distance <= 50 && (toNumber(item.pm10Value) !== null || toNumber(item.pm25Value) !== null))
    .sort((a, b) => a.distance - b.distance)
    .map(({ item, distance }) => ({
      pm10: toNumber(item.pm10Value), pm25: toNumber(item.pm25Value),
      station: item.stationName, distance: Math.round(distance * 10) / 10, time: item.dataTime, source: "에어코리아 측정",
    }))[0] || null;
}

function createWeatherService({ key, kmaKey = key, airKey = key, stationKey = airKey, fetchImpl = fetch, now = Date.now }) {
  // 포털의 Encoding 키를 넣어도 동작하도록 처리
  const decode = (value) => (value && value.includes("%") ? decodeURIComponent(value) : value);
  const keys = { kma: decode(kmaKey), air: decode(airKey), station: decode(stationKey) };
  const cache = new Map();

  function cached(name, ttl, load) {
    const hit = cache.get(name);
    if (hit && hit.expires > now()) return hit.value;
    if (cache.size > 500) cache.clear();
    const value = load();
    cache.set(name, { value, expires: now() + ttl });
    value.catch(() => cache.delete(name)); // 실패는 저장하지 않음
    return value;
  }

  async function getJson(base, params) {
    const url = new URL(base);
    url.search = new URLSearchParams(params);
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`${url.pathname} HTTP ${response.status}`); // 키가 로그에 남지 않게 경로만 기록
    try {
      return await response.json();
    } catch {
      throw new Error(`${url.pathname} 응답이 JSON이 아님 (인증키 또는 활용신청 확인)`);
    }
  }

  // 공공데이터포털 응답에서 항목 목록 꺼내기
  async function getItems(base, params) {
    const serviceKey = base.startsWith(KMA) ? keys.kma : base === STATIONS ? keys.station : keys.air;
    const data = await getJson(base, { serviceKey, ...params });
    const header = data.response?.header;
    if (header?.resultCode !== "00") throw new Error(`${new URL(base).pathname} ${header?.resultCode} ${header?.resultMsg}`);
    const body = data.response.body;
    const items = body.items?.item ?? body.items ?? [];
    if (!items.length) throw new Error(`${new URL(base).pathname} 데이터 없음`);
    return items;
  }

  async function fromKma(latitude, longitude) {
    const grid = toGrid(latitude, longitude);
    const times = baseTimes(now());
    const call = (operation, base, numOfRows) => cached(`${operation}:${grid.nx},${grid.ny}:${base.base_date}${base.base_time}`, 10 * MINUTE,
      () => getItems(`${KMA}/${operation}`, { dataType: "JSON", pageNo: "1", numOfRows, ...base, ...grid }));
    const [observed, near, short] = await Promise.all([
      call("getUltraSrtNcst", times.observed, "20"),
      call("getUltraSrtFcst", times.nearForecast, "100").catch(() => []),
      call("getVilageFcst", times.shortForecast, "300").catch(() => []),
    ]);
    const value = Object.fromEntries(observed.map((item) => [item.category, toNumber(item.obsrValue)]));
    const { T1H: temperature, REH: humidity, WSD: wind, PTY: pty } = value;
    if ([temperature, humidity, wind].some((item) => item === null || item === undefined)) throw new Error("초단기실황 값 누락");

    const nowKst = toKst(now());
    const nowKey = ymd(nowKst) + hhmm(nowKst).slice(0, 2) + "00";
    const upcoming = (items, category) => items.filter((item) => item.category === category && item.fcstDate + item.fcstTime >= nowKey)
      .sort((a, b) => (a.fcstDate + a.fcstTime).localeCompare(b.fcstDate + b.fcstTime));
    const rain = upcoming(short, "POP").slice(0, 6).map((item) => Number(item.fcstValue));
    const sky = upcoming(near, "SKY")[0];

    return {
      temperature,
      humidity,
      apparent: Math.round(apparentTemperature(temperature, humidity, wind, nowKst.getUTCMonth() + 1) * 10) / 10,
      wind: Math.round(wind * 36) / 10,
      code: weatherCode(pty, sky ? Number(sky.fcstValue) : null),
      rainChance: rain.length ? Math.max(...rain) : null,
      time: `${times.observed.base_time.slice(0, 2)}:00`,
      source: "기상청 실황",
    };
  }

  async function fromOpenMeteo(latitude, longitude) {
    const data = await getJson("https://api.open-meteo.com/v1/forecast", {
      latitude, longitude, timezone: "Asia/Seoul", forecast_days: "2",
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
      hourly: "precipitation_probability",
    });
    const current = data.current;
    const start = Math.max(0, data.hourly.time.findIndex((time) => time.startsWith(current.time.slice(0, 13))));
    return {
      temperature: current.temperature_2m,
      humidity: current.relative_humidity_2m,
      apparent: current.apparent_temperature,
      wind: current.wind_speed_10m,
      code: current.weather_code,
      rainChance: Math.max(0, ...data.hourly.precipitation_probability.slice(start, start + 6).map((value) => value ?? 0)),
      time: current.time.slice(11, 16),
      source: "Open-Meteo 예측",
    };
  }

  async function fromAirKorea(latitude, longitude) {
    const [stations, measurements] = await Promise.all([
      cached("stations", 24 * 60 * MINUTE, () => getItems(STATIONS, { returnType: "json", numOfRows: "1000", pageNo: "1" })),
      cached("air", 10 * MINUTE, () => getItems(AIR, { returnType: "json", numOfRows: "1000", pageNo: "1", sidoName: "전국", ver: "1.0" })),
    ]);
    const result = nearestStation(latitude, longitude, stations, measurements);
    if (!result) throw new Error("가까운 측정소 값 없음");
    return result;
  }

  async function airFromOpenMeteo(latitude, longitude) {
    const data = await getJson("https://air-quality-api.open-meteo.com/v1/air-quality", { latitude, longitude, current: "pm10,pm2_5", timezone: "Asia/Seoul" });
    return { pm10: data.current.pm10, pm25: data.current.pm2_5, source: "CAMS 예측" };
  }

  async function withFallback(enabled, primary, fallback) {
    if (enabled) {
      try {
        return await primary();
      } catch (error) {
        console.warn("대체 데이터 사용:", error.message);
      }
    }
    return fallback();
  }

  return async function getWeather(latitude, longitude) {
    const [current, air] = await Promise.all([
      withFallback(keys.kma, () => fromKma(latitude, longitude), () => fromOpenMeteo(latitude, longitude)),
      withFallback(keys.air, () => fromAirKorea(latitude, longitude), () => airFromOpenMeteo(latitude, longitude)).catch(() => null),
    ]);
    // 실황에 강수확률(예보)이 없으면 Open-Meteo 값으로 보완
    if (current.rainChance === null) current.rainChance = await fromOpenMeteo(latitude, longitude).then((data) => data.rainChance).catch(() => 0);
    return { ...current, air };
  };
}

module.exports = { createWeatherService, toGrid, baseTimes, apparentTemperature, weatherCode, nearestStation };
