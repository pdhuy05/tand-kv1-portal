import { site } from "@/config/site";

export const dynamic = "force-dynamic";

const TTL_MS = 5 * 60_000;
type Wx = {
  label: string;
  now: { temp: number; feels: number; humidity: number; wind: number; code: number; isDay: boolean };
  days: { date: string; code: number; max: number; min: number; rain: number }[];
};
let cache: { at: number; data: Wx } | null = null;
const HEADERS = { "Cache-Control": "no-store" };
const r0 = (n: unknown) => Math.round(Number(n) || 0);

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) return Response.json(cache.data, { headers: HEADERS });
  try {
    const { lat, lon, label } = site.weather;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&timezone=${encodeURIComponent("Asia/Ho_Chi_Minh")}&forecast_days=3&wind_speed_unit=kmh`;
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const j = await res.json();
    const c = j.current;
    const d = j.daily;
    const data: Wx = {
      label,
      now: { temp: r0(c.temperature_2m), feels: r0(c.apparent_temperature), humidity: r0(c.relative_humidity_2m), wind: r0(c.wind_speed_10m), code: Number(c.weather_code) || 0, isDay: c.is_day === 1 },
      days: (d.time as string[]).map((date, i) => ({
        date,
        code: Number(d.weather_code[i]) || 0,
        max: r0(d.temperature_2m_max[i]),
        min: r0(d.temperature_2m_min[i]),
        rain: r0(d.precipitation_probability_max[i]),
      })),
    };
    cache = { at: Date.now(), data };
    return Response.json(data, { headers: HEADERS });
  } catch {
    // Mất mạng / Open-Meteo lỗi: dùng lại số liệu lần trước (nếu có) để màn hình không bị trống
    if (cache) return Response.json(cache.data, { headers: HEADERS });
    return Response.json({ error: "Không lấy được dữ liệu thời tiết." }, { status: 502, headers: HEADERS });
  }
}