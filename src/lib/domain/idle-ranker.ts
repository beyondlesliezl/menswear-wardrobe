import type { Garment, Season } from "./types.ts";

export function inferSeasonFromTemp(
  tempC: number | null | undefined,
  date: Date = new Date()
): Season {
  const month = date.getMonth() + 1; // 1-12
  if (tempC === null || tempC === undefined || Number.isNaN(tempC)) {
    if (month === 12 || month <= 2) return "winter";
    if (month >= 3 && month <= 5) return "spring";
    if (month >= 6 && month <= 8) return "summer";
    return "autumn";
  }

  if (tempC < 10) return "winter";
  if (tempC >= 25) return "summer";
  if (tempC < 18) {
    return month >= 2 && month <= 6 ? "spring" : "autumn";
  }
  return month >= 8 && month <= 11 ? "autumn" : "spring";
}

export function rankIdleGarments(
  wardrobe: Garment[],
  options: { season?: Season; limit?: number } = {}
): Garment[] {
  const { season, limit = 10 } = options;

  const eligible = wardrobe.filter((g) => {
    if (g.status !== "active" || g.ai_status === "pending") return false;
    if (season && g.seasons.length > 0 && !g.seasons.includes(season)) return false;
    return true;
  });

  eligible.sort((a, b) => {
    if (a.wear_count !== b.wear_count) {
      return a.wear_count - b.wear_count;
    }
    if (a.last_worn_at === null && b.last_worn_at !== null) return -1;
    if (a.last_worn_at !== null && b.last_worn_at === null) return 1;
    if (a.last_worn_at !== null && b.last_worn_at !== null && a.last_worn_at !== b.last_worn_at) {
      return a.last_worn_at.localeCompare(b.last_worn_at);
    }
    return a.created_at.localeCompare(b.created_at);
  });

  return eligible.slice(0, limit);
}
