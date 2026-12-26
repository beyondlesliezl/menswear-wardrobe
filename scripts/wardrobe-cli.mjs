import fs from "node:fs";
import { z } from "zod";
import { inferSeasonFromTemp, rankIdleGarments } from "../src/lib/domain/idle-ranker.ts";
import {
  AI_STATUSES,
  GARMENT_CATEGORIES,
  GARMENT_FITS,
  GARMENT_STATUSES,
  GARMENT_THICKNESSES,
  GapSuggestionSchema,
  OUTFIT_MODES,
  OUTFIT_TIERS,
  SEASONS,
  SKIN_UNDERTONES,
  StylistRationaleSchema,
  WEAR_RATINGS,
} from "../src/lib/domain/types.ts";
import { validateOutfitGarments } from "../src/lib/domain/validator.ts";
import { getStorage } from "../src/lib/storage/index.ts";

const CliUpdateGarmentSchema = z
  .object({
    name: z.string().min(1).optional(),
    category: z.enum(GARMENT_CATEGORIES).optional(),
    subcategory: z.string().optional(),
    primary_color: z.string().optional(),
    secondary_colors: z.array(z.string()).optional(),
    pattern: z.string().optional(),
    material: z.string().optional(),
    fit: z.enum(GARMENT_FITS).optional(),
    thickness: z.enum(GARMENT_THICKNESSES).optional(),
    seasons: z.array(z.enum(SEASONS)).min(1).optional(),
    formality: z.number().int().min(1).max(5).optional(),
    style_tags: z.array(z.string()).optional(),
    user_notes: z.string().optional(),
    ai_summary: z.string().optional(),
    use_cutout: z.boolean().optional(),
    status: z.enum(GARMENT_STATUSES).optional(),
    ai_status: z.enum(AI_STATUSES).optional(),
  })
  .strict();

const CliUpdateProfileSchema = z
  .object({
    height_cm: z.number().min(100).max(240).nullable().optional(),
    weight_kg: z.number().min(30).max(200).nullable().optional(),
    body_shape: z.string().optional(),
    proportion_notes: z.string().optional(),
    flattering_goals: z.array(z.string()).optional(),
    skin_undertone: z.enum(SKIN_UNDERTONES).optional(),
    style_preferences: z.string().optional(),
    dislikes: z.string().optional(),
    city: z.string().optional(),
    ai_body_assessment: z.string().optional(),
  })
  .strict();

const CliSaveOutfitSchema = z.object({
  title: z.string().min(1),
  mode: z.enum(OUTFIT_MODES).default("chat_custom"),
  tier: z.enum(OUTFIT_TIERS),
  anchor_garment_id: z.string().trim().min(1).nullable().optional(),
  occasion: z.string().optional(),
  temperature_c: z.number().nullable().optional(),
  weather_desc: z.string().nullable().optional(),
  garment_ids: z.array(z.string().trim().min(1)).min(2).max(8),
  stylist_rationale: StylistRationaleSchema,
  gap_suggestion: GapSuggestionSchema.nullable().optional(),
  is_favorite: z.boolean().optional(),
});

const CliLogWearSchema = z.object({
  outfit_id: z.string().nullable().optional(),
  garment_ids: z.array(z.string().trim().min(1)).min(1),
  worn_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  rating: z.enum(WEAR_RATINGS),
  feedback_note: z.string().max(500).optional(),
});

function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getFlagValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

function readJsonPayload(args) {
  const inline = getFlagValue(args, "--json");
  const filePath = getFlagValue(args, "--json-file");
  const raw = inline ?? (filePath ? fs.readFileSync(filePath, "utf8") : undefined);
  if (!raw) {
    throw new Error("Missing --json '<payload>' or --json-file <path>");
  }
  return JSON.parse(raw);
}

function fail(msg) {
  process.stderr.write(`${msg}\n`);
  process.exit(1);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h") {
    console.log(
      JSON.stringify(
        {
          usage: "node scripts/wardrobe-cli.mjs <command> [args]",
          commands: [
            "status",
            "profile",
            "update-profile --json '<patch>'",
            "list-pending",
            "list-wardrobe [--active-only]",
            "list-idle [--season spring|summer|autumn|winter] [--limit 8]",
            "list-feedback [--limit 10]",
            "update-garment <id> --json '<patch>'",
            "save-outfit --json '<outfit>'",
            "log-wear --json '<log>'",
          ],
        },
        null,
        2
      )
    );
    return;
  }

  const { repo, media, homeDir, dbPath } = getStorage();

  switch (command) {
    case "status": {
      const all = repo.listGarments();
      const pending = all.filter((g) => g.ai_status === "pending");
      const active = all.filter((g) => g.status === "active" && g.ai_status !== "pending");
      const laundry = all.filter((g) => g.status === "in_laundry");
      console.log(
        JSON.stringify(
          {
            homeDir,
            dbPath,
            totalGarments: all.length,
            activeAnalyzedCount: active.length,
            pendingCount: pending.length,
            laundryCount: laundry.length,
            totalOutfits: repo.listOutfits(200).length,
          },
          null,
          2
        )
      );
      return;
    }

    case "profile": {
      const profile = repo.getProfile();
      const photoAbsolutePaths = profile.reference_photo_paths.map((p) =>
        media.resolveAbsolutePath(p)
      );
      console.log(JSON.stringify({ profile, photoAbsolutePaths }, null, 2));
      return;
    }

    case "update-profile": {
      const rawPatch = readJsonPayload(rest);
      const check = CliUpdateProfileSchema.safeParse(rawPatch);
      if (!check.success) {
        fail(`Invalid profile patch: ${check.error.message}`);
      }
      const profile = repo.updateProfile(check.data);
      console.log(JSON.stringify({ profile }, null, 2));
      return;
    }

    case "list-pending": {
      const pending = repo.listGarments({ aiStatus: "pending" }).map((g) => ({
        ...g,
        image_absolute_path: media.resolveAbsolutePath(g.original_image_path),
      }));
      console.log(JSON.stringify({ pending }, null, 2));
      return;
    }

    case "list-wardrobe": {
      const activeOnly = rest.includes("--active-only");
      const garments = repo
        .listGarments(activeOnly ? { status: "active" } : {})
        .filter((g) => (activeOnly ? g.ai_status !== "pending" : true))
        .map((g) => ({
          ...g,
          image_absolute_path: media.resolveAbsolutePath(g.original_image_path),
        }));
      console.log(JSON.stringify({ garments }, null, 2));
      return;
    }

    case "list-idle": {
      const seasonArg = getFlagValue(rest, "--season");
      if (seasonArg !== undefined && !SEASONS.includes(seasonArg)) {
        fail(`Invalid --season '${seasonArg}'. Expected one of: ${SEASONS.join(", ")}`);
      }
      const limitArg = Number(getFlagValue(rest, "--limit") ?? 8);
      const season = seasonArg || inferSeasonFromTemp(null);
      const idle = rankIdleGarments(repo.listGarments(), {
        season,
        limit: Number.isFinite(limitArg) ? limitArg : 8,
      });
      console.log(JSON.stringify({ season, idle }, null, 2));
      return;
    }

    case "list-feedback": {
      const limit = Number(getFlagValue(rest, "--limit") ?? 10);
      console.log(
        JSON.stringify(
          { wearLogs: repo.listWearLogs(Number.isFinite(limit) ? limit : 10) },
          null,
          2
        )
      );
      return;
    }

    case "update-garment": {
      const id = rest[0];
      if (!id || id.startsWith("--")) {
        fail("Usage: update-garment <id> --json '<patch>'");
      }
      const existing = repo.getGarment(id);
      if (!existing) {
        fail(`Garment not found: ${id}`);
      }
      const rawPatch = readJsonPayload(rest.slice(1));
      const check = CliUpdateGarmentSchema.safeParse(rawPatch);
      if (!check.success) {
        fail(`Invalid garment fields: ${check.error.message}`);
      }
      const patch = check.data;
      if (patch.ai_status === "analyzed") {
        const finalName = (patch.name ?? existing.name).trim();
        const finalColor = (patch.primary_color ?? existing.primary_color).trim();
        if (!finalName || finalName.includes("待识别") || !finalColor) {
          fail(
            "Marking ai_status='analyzed' requires a real non-placeholder name and non-empty primary_color"
          );
        }
      }
      const updated = repo.updateGarment(id, patch);
      console.log(JSON.stringify({ garment: updated }, null, 2));
      return;
    }

    case "save-outfit": {
      const rawPayload = readJsonPayload(rest);
      const check = CliSaveOutfitSchema.safeParse(rawPayload);
      if (!check.success) {
        fail(`Invalid outfit payload: ${check.error.message}`);
      }
      const payload = check.data;

      const wardrobe = repo.listGarments();
      const validation = validateOutfitGarments(payload.garment_ids, wardrobe);
      if (!validation.ok) {
        fail(`Outfit rejected (zero-hallucination guard): ${validation.violations.join(" ; ")}`);
      }
      const canonicalIds = validation.resolvedGarments.map((g) => g.id);

      if (payload.anchor_garment_id && !canonicalIds.includes(payload.anchor_garment_id)) {
        fail(
          `anchor_garment_id '${payload.anchor_garment_id}' must be included in garment_ids (${canonicalIds.join(", ")})`
        );
      }

      const outfit = repo.createOutfit({
        title: payload.title,
        mode: payload.mode,
        tier: payload.tier,
        anchor_garment_id: payload.anchor_garment_id ?? null,
        occasion: payload.occasion ?? "",
        temperature_c: payload.temperature_c ?? null,
        weather_desc: payload.weather_desc ?? null,
        garment_ids: canonicalIds,
        stylist_rationale: payload.stylist_rationale,
        gap_suggestion: payload.gap_suggestion ?? null,
        source: "app_chat",
        is_favorite: Boolean(payload.is_favorite),
      });
      console.log(JSON.stringify({ outfit }, null, 2));
      return;
    }

    case "log-wear": {
      const rawPayload = readJsonPayload(rest);
      const check = CliLogWearSchema.safeParse(rawPayload);
      if (!check.success) {
        fail(`Invalid wear log payload: ${check.error.message}`);
      }
      const payload = check.data;
      const uniqueIds = [...new Set(payload.garment_ids)];
      const missingIds = uniqueIds.filter((id) => !repo.getGarment(id));
      if (missingIds.length > 0) {
        fail(`log-wear references non-existent garment_ids: ${missingIds.join(", ")}`);
      }
      const wornDate = payload.worn_date || formatLocalDate();
      const wearLog = repo.createWearLog({
        outfit_id: payload.outfit_id ?? null,
        garment_ids: uniqueIds,
        worn_date: wornDate,
        rating: payload.rating,
        feedback_note: payload.feedback_note ?? "",
      });
      console.log(JSON.stringify({ wearLog }, null, 2));
      return;
    }

    default:
      fail(`Unknown command: ${command}`);
  }
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
});
