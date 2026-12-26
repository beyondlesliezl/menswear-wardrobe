import type { Garment, GarmentCategory } from "./types.ts";

const UPPER_CATEGORIES = new Set<GarmentCategory>(["outerwear", "top", "inner"]);

export type OutfitValidationResult =
  | { ok: true; resolvedGarments: Garment[] }
  | { ok: false; violations: string[] };

export function validateOutfitGarments(
  garmentIds: string[],
  wardrobe: Garment[]
): OutfitValidationResult {
  const violations: string[] = [];

  if (!Array.isArray(garmentIds) || garmentIds.length < 2) {
    violations.push("一套搭配至少需要 2 件真实存在的可用单品。");
    return { ok: false, violations };
  }

  const byId = new Map<string, Garment>();
  for (const g of wardrobe) {
    byId.set(g.id, g);
  }

  const seen = new Set<string>();
  const resolved: Garment[] = [];

  for (const rawId of garmentIds) {
    const id = typeof rawId === "string" ? rawId.trim() : "";
    if (!id) {
      violations.push("存在空的 garment_id。");
      continue;
    }
    if (seen.has(id)) {
      violations.push(`单品 ID 重复：${id}`);
      continue;
    }
    seen.add(id);

    const found = byId.get(id);
    if (!found) {
      violations.push(`单品 ID 不存在于衣橱库（疑似幻觉单品）：${id}`);
      continue;
    }
    if (found.status !== "active") {
      violations.push(
        `单品 ${id}（${found.name}）当前状态为 ${found.status}，不可用于当前搭配。`
      );
      continue;
    }
    if (found.ai_status === "pending") {
      violations.push(
        `单品 ${id}（${found.name}）处于 pending（待识别）状态，请先完成属性识别后再参与搭配。`
      );
      continue;
    }
    resolved.push(found);
  }

  if (violations.length > 0) {
    return { ok: false, violations };
  }
  return { ok: true, resolvedGarments: resolved };
}

export type WardrobeReadinessResult =
  | { ready: true; activeGarments: Garment[] }
  | { ready: false; reason: string; missingCategories: GarmentCategory[] };

export function checkWardrobeReadiness(
  wardrobe: Garment[],
  anchorGarmentId?: string
): WardrobeReadinessResult {
  const activeGarments = wardrobe.filter(
    (g) => g.status === "active" && g.ai_status !== "pending"
  );

  if (anchorGarmentId) {
    const anchor = wardrobe.find((g) => g.id === anchorGarmentId);
    if (!anchor) {
      return {
        ready: false,
        reason: `指定的主角单品（${anchorGarmentId}）不存在。`,
        missingCategories: [],
      };
    }
    if (anchor.status !== "active") {
      return {
        ready: false,
        reason: `主角单品「${anchor.name}」当前状态为「${anchor.status === "in_laundry" ? "在洗" : "已收纳"}」，请先改为可用后再搭配。`,
        missingCategories: [],
      };
    }
    if (anchor.ai_status === "pending") {
      return {
        ready: false,
        reason: `主角单品「${anchor.name}」尚未完成 AI 识别，请先识别入库。`,
        missingCategories: [],
      };
    }
  }

  const hasUpper = activeGarments.some((g) => UPPER_CATEGORIES.has(g.category));
  const hasBottom = activeGarments.some((g) => g.category === "bottom");
  const missingCategories: GarmentCategory[] = [];
  if (!hasUpper) missingCategories.push("top");
  if (!hasBottom) missingCategories.push("bottom");

  if (activeGarments.length < 2 || missingCategories.length > 0) {
    const missingLabels: string[] = [];
    if (!hasUpper) missingLabels.push("上装（外套/上衣/内搭）");
    if (!hasBottom) missingLabels.push("下装");

    const pendingCount = wardrobe.filter(
      (g) => g.status === "active" && g.ai_status === "pending"
    ).length;
    const laundryCount = wardrobe.filter((g) => g.status === "in_laundry").length;

    const hintParts: string[] = [];
    if (missingLabels.length > 0) {
      hintParts.push(`缺少可用的${missingLabels.join("和")}`);
    } else {
      hintParts.push("当前可用且已识别的单品不足 2 件");
    }
    if (pendingCount > 0) {
      hintParts.push(`有 ${pendingCount} 件单品待 AI 识别`);
    }
    if (laundryCount > 0) {
      hintParts.push(`有 ${laundryCount} 件正在洗衣机中`);
    }

    return {
      ready: false,
      reason: `可用衣物不足：${hintParts.join("，")}。请先去「录入」添加衣物，或将洗衣机里的衣物标记为可用。`,
      missingCategories,
    };
  }

  return { ready: true, activeGarments };
}
