import { NextResponse, type NextRequest } from "next/server";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { getStorage } from "@/lib/storage/index";
import { fetchWeatherForCity } from "@/lib/weather/open-meteo";

export async function GET(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const dayParam = req.nextUrl.searchParams.get("day");
  const day = dayParam === "tomorrow" ? "tomorrow" : "today";
  let city = req.nextUrl.searchParams.get("city")?.trim() ?? "";

  if (!city) {
    const { repo } = getStorage();
    city = repo.getProfile().city.trim();
  }

  const forecast = await fetchWeatherForCity(city, day);
  return NextResponse.json(forecast);
}
