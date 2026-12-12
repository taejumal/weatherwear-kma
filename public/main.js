const coats = [
  { id: "hoodie", name: "후드티", level: 1, warmth: "가벼움", emoji: "🧥", tone: "mint" },
  { id: "windbreaker", name: "바람막이", level: 2, warmth: "산뜻함", emoji: "🥼", tone: "blue" },
  { id: "leather", name: "가죽자켓", level: 3, warmth: "보통", emoji: "🧥", tone: "amber" },
  { id: "quilted", name: "깔깔이", level: 4, warmth: "따뜻함", emoji: "🧥", tone: "rose" },
  { id: "padding", name: "패딩", level: 5, warmth: "가장 따뜻함", emoji: "🧥", tone: "lavender" },
];

const koreanRegions = [
  { name: "서울특별시", aliases: ["서울", "서울특별시", "Seoul"] },
  { name: "부산광역시", aliases: ["부산", "부산광역시", "Busan", "Pusan"] },
  { name: "대구광역시", aliases: ["대구", "대구광역시", "Daegu", "Taegu"] },
  { name: "인천광역시", aliases: ["인천", "인천광역시", "Incheon"] },
  { name: "광주광역시", aliases: ["광주", "광주광역시", "Gwangju"] },
  { name: "대전광역시", aliases: ["대전", "대전광역시", "Daejeon", "Taejon"] },
  { name: "울산광역시", aliases: ["울산", "울산광역시", "Ulsan"] },
  { name: "세종특별자치시", aliases: ["세종", "세종시", "세종특별자치시", "Sejong"] },
  { name: "경기도", aliases: ["경기", "경기도", "Gyeonggi", "Gyeonggi-do"] },
  { name: "강원특별자치도", aliases: ["강원", "강원도", "강원특별자치도", "Gangwon", "Gangwon-do", "Gangwon State"] },
  { name: "충청북도", aliases: ["충북", "충청북도", "Chungcheongbuk", "Chungcheongbuk-do", "North Chungcheong"] },
  { name: "충청남도", aliases: ["충남", "충청남도", "Chungcheongnam", "Chungcheongnam-do", "South Chungcheong"] },
  { name: "전북특별자치도", aliases: ["전북", "전라북도", "전북특별자치도", "Jeollabuk", "Jeollabuk-do", "North Jeolla"] },
  { name: "전라남도", aliases: ["전남", "전라남도", "Jeollanam", "Jeollanam-do", "South Jeolla"] },
  { name: "경상북도", aliases: ["경북", "경상북도", "Gyeongsangbuk", "Gyeongsangbuk-do", "North Gyeongsang"] },
  { name: "경상남도", aliases: ["경남", "경상남도", "Gyeongsangnam", "Gyeongsangnam-do", "South Gyeongsang"] },
  { name: "제주특별자치도", aliases: ["제주", "제주도", "제주특별자치도", "Jeju", "Jeju-do"] },
];

const geocodingHints = [
  { aliases: ["anyang", "anyang-si", "안양", "안양시"], city: "Anyang", region: "경기도", apiRegion: "Gyeonggi-do" },
];

const coatList = document.querySelector("#coat-list");
const warmthLabels = ["가벼움", "산뜻함", "보통", "따뜻함", "가장 따뜻함"];
const warmthTones = ["mint", "blue", "amber", "rose", "lavender"];
const customCoats = readCustomCoats();
const savedCloset = readCloset();
let closet = savedCloset ?? coats.map((coat) => coat.id);
let currentWeather = null;
let currentPlace = "서울";

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  })[character]);
}

function getAllCoats() {
  return [...coats, ...customCoats];
}

function readCustomCoats() {
  try {
    const value = JSON.parse(localStorage.getItem("weatherwear-custom-coats"));
    if (!Array.isArray(value)) return [];
    return value.filter((coat) => coat && typeof coat.id === "string" && typeof coat.name === "string" && Number.isInteger(coat.level) && coat.level >= 1 && coat.level <= 5)
      .map((coat) => ({ ...coat, warmth: warmthLabels[coat.level - 1], emoji: "🧥", tone: warmthTones[coat.level - 1], custom: true }));
  } catch {
    return [];
  }
}

function saveCustomCoats() {
  localStorage.setItem("weatherwear-custom-coats", JSON.stringify(customCoats));
}

function readCloset() {
  try {
    const value = JSON.parse(localStorage.getItem("weatherwear-closet"));
    return Array.isArray(value) ? value.filter((id) => getAllCoats().some((coat) => coat.id === id)) : null;
  } catch {
    return null;
  }
}

function saveCloset() {
  localStorage.setItem("weatherwear-closet", JSON.stringify(closet));
}

function renderCloset() {
  const allCoats = getAllCoats();
  coatList.innerHTML = allCoats.map((coat) => {
    const selected = closet.includes(coat.id);
    return `<div class="coat-option ${selected ? "is-selected" : ""} ${coat.custom ? "has-remove" : ""}">
      <button class="coat-toggle" type="button" data-coat="${escapeHTML(coat.id)}" aria-pressed="${selected}" aria-label="${escapeHTML(coat.name)} ${selected ? "추천에 포함됨" : "추천에서 제외됨"}">
        <span class="coat-illustration ${coat.tone}" aria-hidden="true">${coat.emoji}<i>${coat.level}</i></span>
        <span class="coat-info"><strong>${escapeHTML(coat.name)}</strong><small>${coat.warmth}</small></span>
        <span class="checkmark" aria-hidden="true">${selected ? "✓" : "+"}</span>
      </button>
      ${coat.custom ? `<button class="remove-coat" type="button" data-remove-coat="${escapeHTML(coat.id)}" aria-label="${escapeHTML(coat.name)} 삭제">×</button>` : ""}
    </div>`;
  }).join("");
  document.querySelector("#closet-count").textContent = `${allCoats.length}개 등록`;
  coatList.querySelectorAll("[data-coat]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.coat;
      closet = closet.includes(id) ? closet.filter((item) => item !== id) : [...closet, id];
      saveCloset();
      renderCloset();
      if (currentWeather) renderRecommendation(currentWeather);
    });
  });
  coatList.querySelectorAll("[data-remove-coat]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.removeCoat;
      const index = customCoats.findIndex((coat) => coat.id === id);
      if (index < 0) return;
      customCoats.splice(index, 1);
      closet = closet.filter((item) => item !== id);
      saveCustomCoats();
      saveCloset();
      renderCloset();
      if (currentWeather) renderRecommendation(currentWeather);
    });
  });
}

function getWeatherInfo(code) {
  if (code === 0) return { label: "맑음", icon: "☀️" };
  if ([1, 2].includes(code)) return { label: "구름 조금", icon: "🌤️" };
  if (code === 3) return { label: "흐림", icon: "☁️" };
  if ([45, 48].includes(code)) return { label: "안개", icon: "🌫️" };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: "이슬비", icon: "🌦️" };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: "비", icon: "🌧️" };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: "눈", icon: "🌨️" };
  if ([95, 96, 99].includes(code)) return { label: "뇌우", icon: "⛈️" };
  return { label: "날씨 정보", icon: "🌤️" };
}

function getTargetCoats(temperature) {
  const levels = [];
  if (temperature >= 20) levels.push(1);
  if (temperature >= 10 && temperature <= 20) levels.push(2);
  if (temperature >= 5 && temperature <= 15) levels.push(3);
  if (temperature > 0 && temperature < 5) levels.push(4);
  if (temperature <= 0) levels.push(5);
  return levels;
}

function renderRecommendation(weather) {
  const targetLevels = getTargetCoats(weather.apparent);
  const owned = getAllCoats().filter((coat) => closet.includes(coat.id));
  const content = document.querySelector("#recommendation-content");
  const rain = weather.rainChance >= 50;

  if (!owned.length) {
    content.innerHTML = `<div class="empty-closet"><span class="placeholder-icon">🪹</span><div><strong>옷장을 먼저 채워주세요</strong><p>가지고 있는 겉옷을 선택하면 날씨에 맞춰 추천해드려요.</p></div></div>`;
    return;
  }

  let picks = targetLevels.map((level) => owned.find((coat) => coat.level === level)).filter(Boolean);
  const usingFallback = picks.length === 0;
  if (usingFallback) {
    const nearest = owned.flatMap((coat) => targetLevels.map((level) => ({ coat, distance: Math.abs(coat.level - level) })))
      .reduce((best, option) => option.distance < best.distance ? option : best);
    picks = [nearest.coat];
  }

  const overlap = targetLevels.length > 1;
  const advice = usingFallback
    ? `체감 ${Math.round(weather.apparent)}°C에 해당하는 옷이 없어, 등록한 옷 중 가장 가까운 겉옷을 골랐어요.`
    : overlap
      ? `체감 ${Math.round(weather.apparent)}°C가 겹치는 구간이라 해당 겉옷을 모두 추천해요.`
      : `체감 ${Math.round(weather.apparent)}°C에 잘 맞는 겉옷이에요.`;
  const missingLevels = targetLevels.filter((level) => !owned.some((coat) => coat.level === level));
  const picksMarkup = picks.map((pick) => `<div class="pick-result">
      <div class="pick-icon ${pick.tone}" aria-hidden="true">${pick.emoji}<span>${pick.level}</span></div>
      <div class="pick-copy"><span class="pick-kicker">${overlap ? "겹치는 온도 구간" : "오늘의 추천"}</span><h3>${escapeHTML(pick.name)}</h3><p>따뜻함 ${pick.level}단계${weather.wind >= 25 && pick.level < 3 ? " · 바람이 강해 안에 따뜻하게 입어주세요." : ""}</p></div>
    </div>`).join("");

  content.innerHTML = `<div class="pick-list">${picksMarkup}</div>
  <p class="recommendation-note">${advice}${missingLevels.length && overlap ? " 일부 온도 단계의 옷은 옷장에 등록되어 있지 않아 제외했어요." : ""}</p>
  <div class="outdoor-tip"><span aria-hidden="true">${rain ? "☂️" : "✨"}</span><span>${rain ? `외출 시간대 강수확률이 ${Math.round(weather.rainChance)}%예요. 우산을 챙겨주세요.` : "현재 예보 기준으로 우산은 필요하지 않을 것 같아요."}</span></div>${getDustGrade(weather.air).level >= 2 ? `<div class="outdoor-tip"><span aria-hidden="true">😷</span><span>미세먼지가 ${getDustGrade(weather.air).label}이에요. 마스크를 챙겨주세요.</span></div>` : ""}`;
}

// 환경부 등급 기준 (PM10, PM2.5 중 나쁜 쪽)
function getDustGrade(air) {
  const grade = (value, limits) => (value === null || value === undefined ? -1 : limits.filter((limit) => value > limit).length);
  const level = air ? Math.max(grade(air.pm10, [30, 80, 150]), grade(air.pm25, [15, 35, 75])) : -1;
  return { level, label: ["좋음", "보통", "나쁨", "매우 나쁨"][level] || "정보 없음" };
}

function describeAir(air) {
  if (!air) return "미세먼지 정보를 가져오지 못했어요.";
  const station = air.station ? ` · ${air.station} 측정소 ${air.distance}km` : "";
  return `미세먼지 ${air.pm10 ?? "-"} · 초미세먼지 ${air.pm25 ?? "-"}㎍/㎥ (${air.source}${station})`;
}

function setLoading(isLoading) {
  const button = document.querySelector("#location-form button");
  button.disabled = isLoading;
  button.textContent = isLoading ? "확인 중" : "검색";
}

function normalizePlaceName(value) {
  return String(value || "").toLocaleLowerCase("ko").replace(/[\s._-]/g, "");
}

function normalizeCityName(value) {
  return normalizePlaceName(value).replace(/(?:specialselfgoverningcity|metropolitancity|city|si|gun|county|특별자치시|특별시|광역시|시|군)$/u, "");
}

function rankPlaceResults(results, query) {
  const queryName = normalizeCityName(query);
  return [...results].sort((left, right) => {
    const leftExact = normalizeCityName(left.name) === queryName ? 1 : 0;
    const rightExact = normalizeCityName(right.name) === queryName ? 1 : 0;
    if (leftExact !== rightExact) return rightExact - leftExact;
    return (Number(right.importance) || 0) - (Number(left.importance) || 0);
  });
}

function getRegionForPlace(place) {
  const admin1 = normalizePlaceName(place.admin1);
  return koreanRegions.find((region) => region.aliases.some((alias) => normalizePlaceName(alias) === admin1));
}

let lastGeocodingRequest = 0;
let locationCache = {};
try {
  locationCache = JSON.parse(localStorage.getItem("weatherwear-location-cache")) || {};
} catch {
  locationCache = {};
}

async function searchGeocoding(query) {
  const cacheKey = `nominatim-settlement-v2:${query.trim().toLocaleLowerCase("ko")}`;
  if (locationCache[cacheKey]) return locationCache[cacheKey];

  const delay = Math.max(0, 1100 - (Date.now() - lastGeocodingRequest));
  if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
  lastGeocodingRequest = Date.now();

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    q: `${query}, South Korea`,
    format: "jsonv2",
    addressdetails: "1",
    countrycodes: "kr",
    "accept-language": "ko",
    layer: "address",
    featureType: "settlement",
    limit: "10",
  });
  const response = await fetch(url, { headers: { Accept: "application/json" }, referrerPolicy: "strict-origin" });
  if (!response.ok) throw new Error("한국 지역 검색에 실패했어요. 잠시 후 다시 시도해 주세요.");
  const data = await response.json();
  const results = data.map((item) => {
    const address = item.address || {};
    return {
      name: address.city || address.town || address.municipality || address.village || address.county || item.name,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      country_code: address.country_code?.toUpperCase(),
      admin1: address.state || address.province || address.region || "",
      importance: item.importance,
      address,
    };
  }).filter((place) => place.country_code === "KR");

  if (results.length) {
    locationCache[cacheKey] = results;
    const recentEntries = Object.entries(locationCache).slice(-30);
    locationCache = Object.fromEntries(recentEntries);
    try {
      localStorage.setItem("weatherwear-location-cache", JSON.stringify(locationCache));
    } catch {
      // Search still works if browser storage is unavailable.
    }
  }
  return results;
}

async function getCoordinates(city) {
  const trimmedLocation = city.trim();
  const [typedCity, ...typedRegionParts] = trimmedLocation.split(",").map((part) => part.trim());
  const typedRegion = typedRegionParts.join(", ");
  const explicitRegion = koreanRegions.find((region) => region.aliases.some((alias) => normalizePlaceName(alias) === normalizePlaceName(typedRegion)));
  const hint = geocodingHints.find((place) => place.aliases.some((alias) => normalizePlaceName(alias) === normalizePlaceName(typedCity)));
  const expectedRegion = explicitRegion || koreanRegions.find((region) => region.name === hint?.region);
  const cityVariants = [...new Set([hint?.city, typedCity, typedCity.replace(/(?:특별자치시|특별시|광역시|시|군|읍|면|[- ]?(?:si|gun|eup|myeon))$/iu, "").trim()].filter(Boolean))];
  let results = [];

  for (const cityName of cityVariants) {
    const qualifiers = expectedRegion
      ? [...new Set([hint?.apiRegion, expectedRegion.name].filter(Boolean))]
      : typedRegion ? [typedRegion] : [];
    const queries = [...qualifiers.map((qualifier) => `${cityName}, ${qualifier}`), ...(qualifiers.length ? [cityName] : [cityName])];
    for (const query of queries) {
      const candidates = await searchGeocoding(query);
      if (expectedRegion) {
        results = candidates.filter((place) => getRegionForPlace(place)?.name === expectedRegion.name);
        if (!results.length) continue;
      } else {
        results = candidates;
      }
      if (results.length) break;
    }
    if (results.length) break;
  }

  results = rankPlaceResults(results, hint?.city || typedCity);
  const place = results[0];
  if (!place) {
    throw new Error(`'${trimmedLocation}' 지역을 찾지 못했어요. 도시 이름을 확인해 주세요.`);
  }

  const region = getRegionForPlace(place) || expectedRegion;
  const isProvinceItself = region?.aliases.some((alias) => normalizePlaceName(alias) === normalizePlaceName(place.name));
  const cityLabel = isProvinceItself ? region.name : place.name;
  const regionName = region?.name || place.admin1 || "";
  return { ...place, region: regionName, label: [cityLabel, regionName].filter((item, index, all) => item && all.indexOf(item) === index).join(", ") };
}

async function loadWeather(city, presetPlace = null) {
  setLoading(true);
  document.querySelector("#weather-message").textContent = "날씨 정보를 가져오고 있어요…";
  try {
    const place = presetPlace || await getCoordinates(city);
    const response = await fetch(`/api/weather?lat=${place.latitude}&lon=${place.longitude}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    const info = getWeatherInfo(data.code);
    currentWeather = { ...data, ...info };
    const rainChance = data.rainChance;
    const dust = getDustGrade(data.air);
    currentPlace = place.label || place.name;

    document.querySelector("#place-name").textContent = currentPlace;
    document.querySelector("#weather-summary").textContent = info.label;
    document.querySelector("#weather-icon").textContent = info.icon;
    document.querySelector("#current-temp").textContent = Math.round(data.temperature);
    document.querySelector("#feels-like").textContent = `${Math.round(data.apparent)}°`;
    document.querySelector("#humidity").textContent = `${data.humidity}%`;
    document.querySelector("#rain-chance").textContent = `${Math.round(rainChance)}%`;
    document.querySelector("#weather-message").textContent = `${data.time} ${data.source} 기준이에요.`;
    document.querySelector("#dust").textContent = dust.label;
    document.querySelector("#dust-source").textContent = describeAir(data.air);
    document.querySelector("#city-input").value = place.name;
    renderRecommendation(currentWeather);
  } catch (error) {
    currentWeather = null;
    document.querySelector("#weather-message").textContent = error.message || "날씨 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
    document.querySelector("#recommendation-content").innerHTML = `<div class="recommendation-placeholder"><span class="placeholder-icon">🌦️</span><p>지역을 확인한 뒤 다시 검색해 주세요.</p></div>`;
  } finally {
    setLoading(false);
  }
}

document.querySelector("#location-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const city = document.querySelector("#city-input").value.trim();
  if (city) loadWeather(city);
});

document.querySelector("#reset-closet").addEventListener("click", () => {
  closet = getAllCoats().map((coat) => coat.id);
  saveCloset();
  renderCloset();
  if (currentWeather) renderRecommendation(currentWeather);
});

document.querySelector("#add-coat-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#new-coat-name");
  const name = input.value.trim();
  const level = Number(document.querySelector("#new-coat-warmth").value);
  if (!name || !Number.isInteger(level) || level < 1 || level > 5) return;

  const id = `custom-${Date.now()}`;
  customCoats.push({ id, name, level, warmth: warmthLabels[level - 1], emoji: "🧥", tone: warmthTones[level - 1], custom: true });
  closet.push(id);
  saveCustomCoats();
  saveCloset();
  input.value = "";
  renderCloset();
  if (currentWeather) renderRecommendation(currentWeather);
});

renderCloset();
loadWeather("서울", {
  name: "서울특별시",
  latitude: 37.5665,
  longitude: 126.978,
  admin1: "Seoul",
  label: "서울특별시",
});
