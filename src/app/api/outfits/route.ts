import { NextResponse, type NextRequest } from "next/server";
import { hydrateOutfit } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { inferSeasonFromTemp, rankIdleGarments } from "@/lib/domain/idle-ranker";
import { getStorage } from "@/lib/storage/index";

export async function GET(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const limit = Math.min(100, Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? 40)));
  const tempParam = req.nextUrl.searchParams.get("tempC");
  const tempC = tempParam !== null && tempParam !== "" ? Number(tempParam) : null;

  const { repo } = getStorage();
  const wardrobe = repo.listGarments();
  const byId = new Map(wardrobe.map((g) => [g.id, g]));

  const outfits = repo.listOutfits(limit).map((o) => hydrateOutfit(o, byId));
  const season = inferSeasonFromTemp(tempC);
  const seasonalIdle = rankIdleGarments(wardrobe, { season, limit: 8 });
  const idleCandidates =
    seasonalIdle.length >= 3 ? seasonalIdle : rankIdleGarments(wardrobe, { limit: 8 });

  return NextResponse.json({ outfits, idleCandidates, inferredSeason: season });
}
