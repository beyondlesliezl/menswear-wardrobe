import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { AGY_CLI_CONFIG } from "@/lib/ai/agy-probe-config";
import { getAIProvider } from "@/lib/ai/index";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { rankIdleGarments } from "@/lib/domain/idle-ranker";
import { getLanAccessInfo } from "@/lib/network/lan-info";
import { getStorage } from "@/lib/storage/index";

export async function GET(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { repo, homeDir } = getStorage();
  const garments = repo.listGarments();
  const outfits = repo.listOutfits(50);
  const wearLogs = repo.listWearLogs(10);

  const byCategory: Record<string, number> = {};
  let activeCount = 0;
  let laundryCount = 0;
  let pendingCount = 0;
  let unwornCount = 0;

  for (const g of garments) {
    byCategory[g.category] = (byCategory[g.category] ?? 0) + 1;
    if (g.status === "active") activeCount++;
    if (g.status === "in_laundry") laundryCount++;
    if (g.ai_status === "pending") pendingCount++;
    if (g.status === "active" && g.wear_count === 0) unwornCount++;
  }

  const topIdle = rankIdleGarments(garments, { limit: 6 }).map((g) => ({
    id: g.id,
    name: g.name,
    category: g.category,
    wear_count: g.wear_count,
    last_worn_at: g.last_worn_at,
    image_path: g.use_cutout && g.cutout_image_path ? g.cutout_image_path : g.original_image_path,
  }));

  const globalSkillPath = path.join(
    os.homedir(),
    ".gemini",
    "config",
    "skills",
    "wardrobe-stylist",
    "SKILL.md"
  );
  const cutoutBinPath = path.join(homeDir, "bin", "cutout");

  const [lan, agy] = await Promise.all([
    getLanAccessInfo(Number(process.env.PORT || 3000)),
    getAIProvider().checkHealth(),
  ]);

  return NextResponse.json({
    lan,
    agy,
    settings: repo.getSettings(),
    knownModels: AGY_CLI_CONFIG.knownModels,
    globalSkillInstalled: fs.existsSync(globalSkillPath),
    cutoutReady: fs.existsSync(cutoutBinPath),
    passcodeEnabled: Boolean(process.env.WARDROBE_PASSCODE?.trim()),
    homeDir,
    stats: {
      totalGarments: garments.length,
      activeCount,
      laundryCount,
      pendingCount,
      unwornCount,
      totalOutfits: outfits.length,
      recentWearLogsCount: wearLogs.length,
      byCategory,
      topIdle,
    },
  });
}
