import type {
  Garment,
  GarmentCategory,
  GarmentFit,
  GarmentStatus,
  GarmentThickness,
  OutfitTier,
  Season,
  SkinUndertone,
} from "@/lib/domain/types";

export const CATEGORY_LABELS: Record<GarmentCategory, string> = {
  outerwear: "外套",
  top: "上衣",
  inner: "内搭",
  bottom: "下装",
  footwear: "鞋履",
  accessory: "配饰",
};

export const FIT_LABELS: Record<GarmentFit, string> = {
  slim: "修身",
  regular: "合身常规",
  relaxed: "宽松直筒",
  oversized: "廓形大版",
};

export const THICKNESS_LABELS: Record<GarmentThickness, string> = {
  thin: "轻薄",
  medium: "适中",
  thick: "厚实",
};

export const SEASON_LABELS: Record<Season, string> = {
  spring: "春",
  summer: "夏",
  autumn: "秋",
  winter: "冬",
};

export const STATUS_LABELS: Record<GarmentStatus, string> = {
  active: "可用",
  in_laundry: "在洗中",
  archived: "换季收纳",
};

export const UNDERTONE_LABELS: Record<SkinUndertone, string> = {
  warm: "暖调（偏黄/暖棕）",
  cool: "冷调（偏粉/冷白）",
  neutral: "中性调",
  unknown: "暂未判断",
};

export const TIER_LABELS: Record<OutfitTier, { label: string; tone: string }> = {
  classic_safe: {
    label: "稳妥经典",
    tone: "bg-[#2F4538]/10 text-[#2F4538] border-[#2F4538]/20",
  },
  smart_elevated: {
    label: "进阶层次",
    tone: "bg-[#8B5E3C]/12 text-[#8B5E3C] border-[#8B5E3C]/25",
  },
  creative_mix: {
    label: "创意混搭",
    tone: "bg-[#1C1B19] text-[#F7F5F0] border-[#1C1B19]",
  },
};

export function garmentImageUrl(garment: Pick<Garment, "original_image_path" | "cutout_image_path" | "use_cutout">): string {
  const rel =
    garment.use_cutout && garment.cutout_image_path
      ? garment.cutout_image_path
      : garment.original_image_path;
  return `/api/images/${rel}`;
}

export function getSavedModelOverride(kind: "tag" | "style"): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(`wardrobe_model_${kind}`) ?? "";
}

export function setSavedModelOverride(kind: "tag" | "style", value: string): void {
  if (typeof window === "undefined") return;
  if (!value) {
    window.localStorage.removeItem(`wardrobe_model_${kind}`);
  } else {
    window.localStorage.setItem(`wardrobe_model_${kind}`, value);
  }
}

export function parseStyleTags(input: string): string[] {
  return input
    .split(/[,，、]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function matchTempPreset(tempC: number): 6 | 15 | 21 | 28 {
  if (tempC < 10) return 6;
  if (tempC < 18) return 15;
  if (tempC <= 25) return 21;
  return 28;
}

export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

