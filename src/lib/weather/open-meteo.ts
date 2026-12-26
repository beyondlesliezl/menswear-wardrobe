export interface WeatherForecast {
  available: boolean;
  city?: string;
  day: "today" | "tomorrow";
  date?: string;
  tempMinC?: number;
  tempMaxC?: number;
  tempAvgC?: number;
  weatherDesc?: string;
  weatherCode?: number;
}

const WMO_ZH: Record<number, string> = {
  0: "晴",
  1: "大部晴朗",
  2: "多云",
  3: "阴",
  45: "雾",
  48: "冻雾",
  51: "毛毛雨",
  53: "小雨",
  55: "中毛毛雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  80: "阵雨",
  81: "中阵雨",
  82: "强阵雨",
  95: "雷阵雨",
};

interface CacheEntry {
  expiresAt: number;
  value: WeatherForecast;
}

const weatherCache = new Map<string, CacheEntry>();

export async function fetchWeatherForCity(
  city: string,
  day: "today" | "tomorrow" = "today"
): Promise<WeatherForecast> {
  const trimmed = city.trim();
  if (!trimmed) {
    return { available: false, day };
  }

  const cacheKey = `${trimmed.toLowerCase()}::${day}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      trimmed
    )}&count=1&language=zh&format=json`;
    const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(5000) });
    if (!geoRes.ok) return { available: false, day };
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ latitude: number; longitude: number; name: string }>;
    };
    const place = geoJson.results?.[0];
    if (!place) return { available: false, day };

    const fcUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2`;
    const fcRes = await fetch(fcUrl, { signal: AbortSignal.timeout(5000) });
    if (!fcRes.ok) return { available: false, day };
    const fcJson = (await fcRes.json()) as {
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
      };
    };

    const idx = day === "tomorrow" ? 1 : 0;
    const minT = fcJson.daily?.temperature_2m_min?.[idx];
    const maxT = fcJson.daily?.temperature_2m_max?.[idx];
    const code = fcJson.daily?.weather_code?.[idx];
    const date = fcJson.daily?.time?.[idx];

    if (minT === undefined || maxT === undefined) {
      return { available: false, day };
    }

    const avgT = Math.round((minT + maxT) / 2);
    const result: WeatherForecast = {
      available: true,
      city: place.name || trimmed,
      day,
      date,
      tempMinC: Math.round(minT),
      tempMaxC: Math.round(maxT),
      tempAvgC: avgT,
      weatherCode: code,
      weatherDesc: code !== undefined ? WMO_ZH[code] ?? "多云" : "多云",
    };

    weatherCache.set(cacheKey, { expiresAt: Date.now() + 30 * 60 * 1000, value: result });
    return result;
  } catch {
    return { available: false, day };
  }
}
