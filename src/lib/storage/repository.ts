import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DEFAULT_APP_SETTINGS } from "../domain/types.ts";
import type {
  AppSettings,
  CreateGarmentInput,
  CreateOutfitInput,
  CreateWearLogInput,
  GapSuggestion,
  Garment,
  GarmentAiStatus,
  GarmentCategory,
  GarmentFilter,
  GarmentFit,
  GarmentStatus,
  GarmentThickness,
  Outfit,
  OutfitMode,
  OutfitSource,
  OutfitTier,
  Season,
  SkinUndertone,
  StylistRationale,
  UpdateGarmentInput,
  UpdateProfileInput,
  UserProfile,
  WearLog,
  WearRating,
} from "../domain/types.ts";

export interface StorageRepository {
  listGarments(filter?: GarmentFilter): Garment[];
  getGarment(id: string): Garment | null;
  createGarment(input: CreateGarmentInput): Garment;
  updateGarment(id: string, patch: UpdateGarmentInput): Garment | null;
  deleteGarment(id: string): boolean;

  getProfile(): UserProfile;
  updateProfile(patch: UpdateProfileInput): UserProfile;

  listOutfits(limit?: number): Outfit[];
  getOutfit(id: string): Outfit | null;
  createOutfit(input: CreateOutfitInput): Outfit;
  updateOutfit(
    id: string,
    patch: { is_favorite?: boolean; gap_suggestion?: GapSuggestion | null }
  ): Outfit | null;
  deleteOutfit(id: string): boolean;

  listWearLogs(limit?: number): WearLog[];
  createWearLog(input: CreateWearLogInput): WearLog;

  getSettings(): AppSettings;
  updateSettings(patch: Partial<AppSettings>): AppSettings;
}

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToGarment(row: Record<string, unknown>): Garment {
  return {
    id: String(row.id),
    name: String(row.name),
    category: row.category as GarmentCategory,
    subcategory: String(row.subcategory ?? ""),
    primary_color: String(row.primary_color ?? ""),
    secondary_colors: parseJson<string[]>(row.secondary_colors, []),
    pattern: String(row.pattern ?? "solid"),
    material: String(row.material ?? ""),
    fit: (row.fit ?? "regular") as GarmentFit,
    thickness: (row.thickness ?? "medium") as GarmentThickness,
    seasons: parseJson<Season[]>(row.seasons, ["spring", "autumn"]),
    formality: Number(row.formality ?? 3),
    style_tags: parseJson<string[]>(row.style_tags, []),
    user_notes: String(row.user_notes ?? ""),
    ai_summary: String(row.ai_summary ?? ""),
    original_image_path: String(row.original_image_path),
    cutout_image_path: row.cutout_image_path ? String(row.cutout_image_path) : null,
    use_cutout: Boolean(row.use_cutout),
    status: (row.status ?? "active") as GarmentStatus,
    ai_status: (row.ai_status ?? "pending") as GarmentAiStatus,
    wear_count: Number(row.wear_count ?? 0),
    last_worn_at: row.last_worn_at ? String(row.last_worn_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function rowToProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: 1,
    height_cm: row.height_cm === null || row.height_cm === undefined ? null : Number(row.height_cm),
    weight_kg: row.weight_kg === null || row.weight_kg === undefined ? null : Number(row.weight_kg),
    body_shape: String(row.body_shape ?? ""),
    proportion_notes: String(row.proportion_notes ?? ""),
    flattering_goals: parseJson<string[]>(row.flattering_goals, []),
    skin_undertone: (row.skin_undertone ?? "unknown") as SkinUndertone,
    style_preferences: String(row.style_preferences ?? ""),
    dislikes: String(row.dislikes ?? ""),
    city: String(row.city ?? ""),
    reference_photo_paths: parseJson<string[]>(row.reference_photo_paths, []),
    ai_body_assessment: String(row.ai_body_assessment ?? ""),
    updated_at: String(row.updated_at),
  };
}

function rowToOutfit(row: Record<string, unknown>): Outfit {
  return {
    id: String(row.id),
    title: String(row.title),
    mode: row.mode as OutfitMode,
    tier: row.tier as OutfitTier,
    anchor_garment_id: row.anchor_garment_id ? String(row.anchor_garment_id) : null,
    occasion: String(row.occasion ?? ""),
    temperature_c:
      row.temperature_c === null || row.temperature_c === undefined
        ? null
        : Number(row.temperature_c),
    weather_desc: row.weather_desc ? String(row.weather_desc) : null,
    garment_ids: parseJson<string[]>(row.garment_ids, []),
    stylist_rationale: parseJson<StylistRationale>(row.stylist_rationale, {
      overall_concept: "",
      body_shape_fit: "",
      color_and_texture: "",
      styling_tips: [],
    }),
    gap_suggestion: row.gap_suggestion
      ? parseJson<GapSuggestion | null>(row.gap_suggestion, null)
      : null,
    source: (row.source ?? "web_agy") as OutfitSource,
    is_favorite: Boolean(row.is_favorite),
    created_at: String(row.created_at),
  };
}

function rowToWearLog(row: Record<string, unknown>): WearLog {
  return {
    id: String(row.id),
    outfit_id: row.outfit_id ? String(row.outfit_id) : null,
    garment_ids: parseJson<string[]>(row.garment_ids, []),
    worn_date: String(row.worn_date),
    rating: row.rating as WearRating,
    feedback_note: String(row.feedback_note ?? ""),
    created_at: String(row.created_at),
  };
}

export class SqliteStorageRepository implements StorageRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  listGarments(filter: GarmentFilter = {}): Garment[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filter.category) {
      clauses.push("category = ?");
      params.push(filter.category);
    }
    if (filter.status) {
      clauses.push("status = ?");
      params.push(filter.status);
    }
    if (filter.aiStatus) {
      clauses.push("ai_status = ?");
      params.push(filter.aiStatus);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    let orderBy = "ORDER BY created_at DESC";
    if (filter.sortBy === "least_worn") {
      orderBy =
        "ORDER BY wear_count ASC, CASE WHEN last_worn_at IS NULL THEN 0 ELSE 1 END ASC, last_worn_at ASC, created_at ASC";
    } else if (filter.sortBy === "most_worn") {
      orderBy = "ORDER BY wear_count DESC, created_at DESC";
    }

    const rows = this.db
      .prepare(`SELECT * FROM garments ${where} ${orderBy}`)
      .all(...params) as Array<Record<string, unknown>>;

    const garments = rows.map(rowToGarment);
    if (filter.season) {
      return garments.filter((g) => g.seasons.includes(filter.season!));
    }
    return garments;
  }

  getGarment(id: string): Garment | null {
    const row = this.db.prepare("SELECT * FROM garments WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? rowToGarment(row) : null;
  }

  createGarment(input: CreateGarmentInput): Garment {
    const id = input.id ?? `g_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO garments (
          id, name, category, subcategory, primary_color, secondary_colors,
          pattern, material, fit, thickness, seasons, formality, style_tags,
          user_notes, ai_summary, original_image_path, cutout_image_path,
          use_cutout, status, ai_status, wear_count, last_worn_at,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.name ?? "未命名单品（待识别）",
        input.category ?? "top",
        input.subcategory ?? "",
        input.primary_color ?? "",
        JSON.stringify(input.secondary_colors ?? []),
        input.pattern ?? "solid",
        input.material ?? "",
        input.fit ?? "regular",
        input.thickness ?? "medium",
        JSON.stringify(input.seasons ?? ["spring", "autumn"]),
        input.formality ?? 3,
        JSON.stringify(input.style_tags ?? []),
        input.user_notes ?? "",
        input.ai_summary ?? "",
        input.original_image_path,
        input.cutout_image_path ?? null,
        input.use_cutout ? 1 : 0,
        input.status ?? "active",
        input.ai_status ?? "pending",
        input.wear_count ?? 0,
        input.last_worn_at ?? null,
        now,
        now
      );

    return this.getGarment(id)!;
  }

  updateGarment(id: string, patch: UpdateGarmentInput): Garment | null {
    const existing = this.getGarment(id);
    if (!existing) return null;

    const merged: Garment = {
      ...existing,
      ...patch,
      updated_at: new Date().toISOString(),
    };

    this.db
      .prepare(
        `UPDATE garments SET
          name = ?, category = ?, subcategory = ?, primary_color = ?,
          secondary_colors = ?, pattern = ?, material = ?, fit = ?,
          thickness = ?, seasons = ?, formality = ?, style_tags = ?,
          user_notes = ?, ai_summary = ?, original_image_path = ?,
          cutout_image_path = ?, use_cutout = ?, status = ?, ai_status = ?,
          wear_count = ?, last_worn_at = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        merged.name,
        merged.category,
        merged.subcategory,
        merged.primary_color,
        JSON.stringify(merged.secondary_colors),
        merged.pattern,
        merged.material,
        merged.fit,
        merged.thickness,
        JSON.stringify(merged.seasons),
        merged.formality,
        JSON.stringify(merged.style_tags),
        merged.user_notes,
        merged.ai_summary,
        merged.original_image_path,
        merged.cutout_image_path,
        merged.use_cutout ? 1 : 0,
        merged.status,
        merged.ai_status,
        merged.wear_count,
        merged.last_worn_at,
        merged.updated_at,
        id
      );

    return this.getGarment(id);
  }

  deleteGarment(id: string): boolean {
    const result = this.db.prepare("DELETE FROM garments WHERE id = ?").run(id);
    return Number(result.changes) > 0;
  }

  getProfile(): UserProfile {
    const row = this.db.prepare("SELECT * FROM user_profile WHERE id = 1").get() as Record<
      string,
      unknown
    >;
    return rowToProfile(row);
  }

  updateProfile(patch: UpdateProfileInput): UserProfile {
    const existing = this.getProfile();
    const merged: UserProfile = {
      ...existing,
      ...patch,
      id: 1,
      updated_at: new Date().toISOString(),
    };

    this.db
      .prepare(
        `UPDATE user_profile SET
          height_cm = ?, weight_kg = ?, body_shape = ?, proportion_notes = ?,
          flattering_goals = ?, skin_undertone = ?, style_preferences = ?,
          dislikes = ?, city = ?, reference_photo_paths = ?,
          ai_body_assessment = ?, updated_at = ?
        WHERE id = 1`
      )
      .run(
        merged.height_cm,
        merged.weight_kg,
        merged.body_shape,
        merged.proportion_notes,
        JSON.stringify(merged.flattering_goals),
        merged.skin_undertone,
        merged.style_preferences,
        merged.dislikes,
        merged.city,
        JSON.stringify(merged.reference_photo_paths),
        merged.ai_body_assessment,
        merged.updated_at
      );

    return this.getProfile();
  }

  listOutfits(limit = 50): Outfit[] {
    const rows = this.db
      .prepare("SELECT * FROM outfits ORDER BY created_at DESC LIMIT ?")
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map(rowToOutfit);
  }

  getOutfit(id: string): Outfit | null {
    const row = this.db.prepare("SELECT * FROM outfits WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? rowToOutfit(row) : null;
  }

  createOutfit(input: CreateOutfitInput): Outfit {
    const id = input.id ?? `o_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO outfits (
          id, title, mode, tier, anchor_garment_id, occasion, temperature_c,
          weather_desc, garment_ids, stylist_rationale, gap_suggestion,
          source, is_favorite, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.title,
        input.mode,
        input.tier,
        input.anchor_garment_id ?? null,
        input.occasion ?? "",
        input.temperature_c ?? null,
        input.weather_desc ?? null,
        JSON.stringify(input.garment_ids),
        JSON.stringify(input.stylist_rationale),
        input.gap_suggestion ? JSON.stringify(input.gap_suggestion) : null,
        input.source,
        input.is_favorite ? 1 : 0,
        now
      );

    return this.getOutfit(id)!;
  }

  updateOutfit(
    id: string,
    patch: { is_favorite?: boolean; gap_suggestion?: GapSuggestion | null }
  ): Outfit | null {
    const existing = this.getOutfit(id);
    if (!existing) return null;

    const isFavorite =
      patch.is_favorite !== undefined ? patch.is_favorite : existing.is_favorite;
    const gapSuggestion =
      patch.gap_suggestion !== undefined ? patch.gap_suggestion : existing.gap_suggestion;

    this.db
      .prepare("UPDATE outfits SET is_favorite = ?, gap_suggestion = ? WHERE id = ?")
      .run(isFavorite ? 1 : 0, gapSuggestion ? JSON.stringify(gapSuggestion) : null, id);

    return this.getOutfit(id);
  }

  deleteOutfit(id: string): boolean {
    const result = this.db.prepare("DELETE FROM outfits WHERE id = ?").run(id);
    return Number(result.changes) > 0;
  }

  listWearLogs(limit = 20): WearLog[] {
    const rows = this.db
      .prepare("SELECT * FROM wear_logs ORDER BY worn_date DESC, created_at DESC LIMIT ?")
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map(rowToWearLog);
  }

  createWearLog(input: CreateWearLogInput): WearLog {
    const id = input.id ?? `w_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    const uniqueGarmentIds = [...new Set(input.garment_ids)];

    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db
        .prepare(
          `INSERT INTO wear_logs (
            id, outfit_id, garment_ids, worn_date, rating, feedback_note, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.outfit_id ?? null,
          JSON.stringify(uniqueGarmentIds),
          input.worn_date,
          input.rating,
          input.feedback_note ?? "",
          now
        );

      const updateStmt = this.db.prepare(
        `UPDATE garments
         SET wear_count = wear_count + 1,
             last_worn_at = CASE
               WHEN last_worn_at IS NULL OR last_worn_at < ? THEN ?
               ELSE last_worn_at
             END,
             updated_at = ?
         WHERE id = ?`
      );
      for (const garmentId of uniqueGarmentIds) {
        updateStmt.run(input.worn_date, input.worn_date, now, garmentId);
      }

      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    const row = this.db.prepare("SELECT * FROM wear_logs WHERE id = ?").get(id) as Record<
      string,
      unknown
    >;
    return rowToWearLog(row);
  }

  getSettings(): AppSettings {
    const rows = this.db.prepare("SELECT key, value FROM app_settings").all() as Array<{
      key: string;
      value: string;
    }>;
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      tag_model: map.get("tag_model") ?? DEFAULT_APP_SETTINGS.tag_model,
      style_model: map.get("style_model") ?? DEFAULT_APP_SETTINGS.style_model,
    };
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    );
    if (patch.tag_model !== undefined) {
      stmt.run("tag_model", patch.tag_model.trim(), now);
    }
    if (patch.style_model !== undefined) {
      stmt.run("style_model", patch.style_model.trim(), now);
    }
    return this.getSettings();
  }
}
