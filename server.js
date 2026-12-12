// 오늘 뭐 입지? 서버: 정적 파일 제공 + 기상청·에어코리아 중계 (인증키는 서버에만 둡니다)
const http = require("http");
const fs = require("fs");
const path = require("path");
const weather = require("./lib/weather");

// .env 파일의 값을 환경변수로 읽기
function loadEnv(file = path.join(__dirname, ".env")) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

// 이 목록의 파일만 외부에 공개
const files = {
  "/": ["index.html", "text/html"],
  "/index.html": ["index.html", "text/html"],
  "/main.js": ["main.js", "text/javascript"],
  "/styles.css": ["styles.css", "text/css"],
};

function createServer(getWeather) {
  return http.createServer(async (request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
      response.end(body);
    };
    const url = new URL(request.url, "http://localhost");

    if (url.pathname === "/api/weather") {
      const latitude = Number(url.searchParams.get("lat") || NaN);
      const longitude = Number(url.searchParams.get("lon") || NaN);
      if (!(latitude >= 32 && latitude <= 39.5 && longitude >= 124 && longitude <= 132)) {
        return send(400, "application/json", JSON.stringify({ error: "한국 지역의 좌표가 필요해요." }));
      }
      try {
        return send(200, "application/json", JSON.stringify(await getWeather(latitude, longitude)));
      } catch (error) {
        console.error("날씨 조회 실패:", error.message);
        return send(502, "application/json", JSON.stringify({ error: "날씨 정보를 가져오지 못했어요. 잠시 후 다시 시도해 주세요." }));
      }
    }

    const file = files[url.pathname];
    if (!file) return send(404, "text/plain", "Not found");
    fs.readFile(path.join(__dirname, "public", file[0]), (error, body) => (error ? send(500, "text/plain", "Server error") : send(200, file[1], body)));
  });
}

if (require.main === module) {
  loadEnv();
  const { KMA_KEY: kmaKey, AIRKOREA_KEY: airKey, STATION_KEY: stationKey } = process.env;
  if (!kmaKey) console.warn("KMA_KEY가 없어 날씨는 Open-Meteo 데이터를 사용합니다.");
  if (!airKey) console.warn("AIRKOREA_KEY가 없어 대기질은 Open-Meteo 데이터를 사용합니다.");
  const port = Number(process.env.PORT) || 3000;
  createServer(weather.createWeatherService({ kmaKey, airKey, stationKey: stationKey || airKey })).listen(port, () => console.log(`http://localhost:${port}`));
}

module.exports = { createServer, loadEnv };
