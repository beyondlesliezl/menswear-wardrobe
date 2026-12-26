import { z } from "zod";

export const GARMENT_CATEGORIES = [
  "outerwear",
  "top",
  "inner",
  "bottom",
  "footwear",
  "accessory",
] as const;
export type GarmentCategory = (typeof GARMENT_CATEGORIES)[number];

export const GARMENT_FITS = ["slim", "regular", "relaxed", "oversized"] as const;
export type GarmentFit = (typeof GARMENT_FITS)[number];

export const GARMENT_THICKNESSES = ["thin", "medium", "thick"] as const;
export type GarmentThickness = (typeof GARMENT_THICKNESSES)[number];

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof SEASONS)[number];

export const GARMENT_STATUSES = ["active", "in_laundry", "archived"] as const;
export type GarmentStatus = (typeof GARMENT_STATUSES)[number];

export const AI_STATUSES = ["pending", "analyzed", "manual"] as const;
export type GarmentAiStatus = (typeof AI_STATUSES)[number];

export const SKIN_UNDERTONES = ["warm", "cool", "neutral", "unknown"] as const;
export type SkinUndertone = (typeof SKIN_UNDERTONES)[number];

export const OUTFIT_MODES = [
  "daily",
  "activate_unworn",
  "anchor_item",
  "chat_custom",
] as const;
export type OutfitMode = (typeof OUTFIT_MODES)[number];

export const OUTFIT_TIERS = [
  "classic_safe",
  "smart_elevated",
  "creative_mix",
] as const;
export type OutfitTier = (typeof OUTFIT_TIERS)[number];

export const OUTFIT_SOURCES = ["web_agy", "app_chat"] as const;
export type OutfitSource = (typeof OUTFIT_SOURCES)[number];

export const WEAR_RATINGS = ["love", "ok", "miss"] as const;
export type WearRating = (typeof WEAR_RATINGS)[number];

export const StylistRationaleSchema = z.object({
  overall_concept: z.string().min(1),
  body_shape_fit: z.string().min(1),
  color_and_texture: z.string().min(1),
  styling_tips: z.array(z.string().min(1)).default([]),
});
export type StylistRationale = z.infer<typeof StylistRationaleSchema>;

export const GapRecommendedItemSchema = z.object({
  item_name: z.string().min(1),
  why_it_fits_body: z.string().min(1),
  unlocks_combinations: z.string().min(1),
});

export const GapSuggestionSchema = z.object({
  summary: z.string().min(1),
  recommended_items: z.array(GapRecommendedItemSchema).min(1).max(3),
});
export type GapSuggestion = z.infer<typeof GapSuggestionSchema>;

export const GarmentAnalysisResultSchema = z.object({
  name: z.string().min(1),
  category: z.enum(GARMENT_CATEGORIES),
  subcategory: z.string().default(""),
  primary_color: z.string().min(1),
  secondary_colors: z.array(z.string()).default([]),
  pattern: z.string().default("solid"),
  material: z.string().default(""),
  fit: z.enum(GARMENT_FITS).default("regular"),
  thickness: z.enum(GARMENT_THICKNESSES).default("medium"),
  seasons: z.array(z.enum(SEASONS)).min(1),
  formality: z.number().int().min(1).max(5).default(3),
  style_tags: z.array(z.string()).default([]),
  ai_summary: z.string().default(""),
});
export type GarmentAnalysisResult = z.infer<typeof GarmentAnalysisResultSchema>;

export const BodyAssessmentResultSchema = z.object({
  body_shape: z.string().min(1),
  proportion_notes: z.string().min(1),
  flattering_goals: z.array(z.string()).default([]),
  skin_undertone: z.enum(SKIN_UNDERTONES),
  ai_body_assessment: z.string().min(1),
});
export type BodyAssessmentResult = z.infer<typeof BodyAssessmentResultSchema>;

export const GeneratedOutfitDraftSchema = z.object({
  title: z.string().min(1),
  tier: z.enum(OUTFIT_TIERS),
  garment_ids: z.array(z.string().min(1)).min(2).max(8),
  stylist_rationale: StylistRationaleSchema,
});
export type GeneratedOutfitDraft = z.infer<typeof GeneratedOutfitDraftSchema>;

export const OutfitRecommendationPayloadSchema = z.object({
  outfits: z.array(GeneratedOutfitDraftSchema).min(1).max(4),
});

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory;
  subcategory: string;
  primary_color: string;
  secondary_colors: string[];
  pattern: string;
  material: string;
  fit: GarmentFit;
  thickness: GarmentThickness;
  seasons: Season[];
  formality: number;
  style_tags: string[];
  user_notes: string;
  ai_summary: string;
  original_image_path: string;
  cutout_image_path: string | null;
  use_cutout: boolean;
  status: GarmentStatus;
  ai_status: GarmentAiStatus;
  wear_count: number;
  last_worn_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateGarmentInput {
  id?: string;
  name?: string;
  category?: GarmentCategory;
  subcategory?: string;
  primary_color?: string;
  secondary_colors?: string[];
  pattern?: string;
  material?: string;
  fit?: GarmentFit;
  thickness?: GarmentThickness;
  seasons?: Season[];
  formality?: number;
  style_tags?: string[];
  user_notes?: string;
  ai_summary?: string;
  original_image_path: string;
  cutout_image_path?: string | null;
  use_cutout?: boolean;
  status?: GarmentStatus;
  ai_status?: GarmentAiStatus;
  wear_count?: number;
  last_worn_at?: string | null;
}

export interface UpdateGarmentInput {
  name?: string;
  category?: GarmentCategory;
  subcategory?: string;
  primary_color?: string;
  secondary_colors?: string[];
  pattern?: string;
  material?: string;
  fit?: GarmentFit;
  thickness?: GarmentThickness;
  seasons?: Season[];
  formality?: number;
  style_tags?: string[];
  user_notes?: string;
  ai_summary?: string;
  original_image_path?: string;
  cutout_image_path?: string | null;
  use_cutout?: boolean;
  status?: GarmentStatus;
  ai_status?: GarmentAiStatus;
  wear_count?: number;
  last_worn_at?: string | null;
}

export interface GarmentFilter {
  category?: GarmentCategory;
  status?: GarmentStatus;
  aiStatus?: GarmentAiStatus;
  season?: Season;
  sortBy?: "least_worn" | "most_worn" | "newest";
}

export interface UserProfile {
  id: 1;
  height_cm: number | null;
  weight_kg: number | null;
  body_shape: string;
  proportion_notes: string;
  flattering_goals: string[];
  skin_undertone: SkinUndertone;
  style_preferences: string;
  dislikes: string;
  city: string;
  reference_photo_paths: string[];
  ai_body_assessment: string;
  updated_at: string;
}

export interface UpdateProfileInput {
  height_cm?: number | null;
  weight_kg?: number | null;
  body_shape?: string;
  proportion_notes?: string;
  flattering_goals?: string[];
  skin_undertone?: SkinUndertone;
  style_preferences?: string;
  dislikes?: string;
  city?: string;
  reference_photo_paths?: string[];
  ai_body_assessment?: string;
}

export interface Outfit {
  id: string;
  title: string;
  mode: OutfitMode;
  tier: OutfitTier;
  anchor_garment_id: string | null;
  occasion: string;
  temperature_c: number | null;
  weather_desc: string | null;
  garment_ids: string[];
  stylist_rationale: StylistRationale;
  gap_suggestion: GapSuggestion | null;
  source: OutfitSource;
  is_favorite: boolean;
  created_at: string;
}

export interface CreateOutfitInput {
  id?: string;
  title: string;
  mode: OutfitMode;
  tier: OutfitTier;
  anchor_garment_id?: string | null;
  occasion?: string;
  temperature_c?: number | null;
  weather_desc?: string | null;
  garment_ids: string[];
  stylist_rationale: StylistRationale;
  gap_suggestion?: GapSuggestion | null;
  source: OutfitSource;
  is_favorite?: boolean;
}

export interface WearLog {
  id: string;
  outfit_id: string | null;
  garment_ids: string[];
  worn_date: string;
  rating: WearRating;
  feedback_note: string;
  created_at: string;
}

export interface CreateWearLogInput {
  id?: string;
  outfit_id?: string | null;
  garment_ids: string[];
  worn_date: string;
  rating: WearRating;
  feedback_note?: string;
}

export interface AppSettings {
  tag_model: string;
  style_model: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  tag_model: "gemini-helium-medium",
  style_model: "",
};

export const DEFAULT_STYLE_PREFERENCES =
  "以《柴犬绅士》（Menswear Dog）经典男装审美为底色：注重合身度与上下身比例、三色以内或同色系层次呼应、硬挺与柔软材质对比（牛津纺/丹宁/斜纹棉/羊毛/针织/皮革），以及正式与休闲之间的自然混搭（Smart Casual / Ivy / Americana）。拒绝敷衍的“白T配黑裤”套话，鼓励在合乎逻辑的前提下大胆盘活冷门单品。";
