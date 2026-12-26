import { describe, expect, it } from "vitest";
import type { Garment } from "@/lib/domain/types";
import {
  checkWardrobeReadiness,
  validateOutfitGarments,
} from "@/lib/domain/validator";
import { inferSeasonFromTemp, rankIdleGarments } from "@/lib/domain/idle-ranker";

function makeGarment(overrides: Partial<Garment>): Garment {
  return {
    id: overrides.id ?? "g_1",
    name: overrides.name ?? "测试单品",
    category: overrides.category ?? "top",
    subcategory: "",
    primary_color: "藏青",
    secondary_colors: [],
    pattern: "solid",
    material: "cotton",
    fit: "regular",
    thickness: "medium",
    seasons: ["spring", "autumn"],
    formality: 3,
    style_tags: [],
    user_notes: "",
    ai_summary: "",
    original_image_path: "originals/g.jpg",
    cutout_image_path: null,
    use_cutout: false,
    status: "active",
    ai_status: "analyzed",
    wear_count: 0,
    last_worn_at: null,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Zero-hallucination outfit validator & wardrobe readiness", () => {
  const wardrobe: Garment[] = [
    makeGarment({ id: "g_top", name: "牛津纺衬衫", category: "top" }),
    makeGarment({ id: "g_bottom", name: "卡其斜纹裤", category: "bottom" }),
    makeGarment({
      id: "g_laundry",
      name: "在洗牛仔裤",
      category: "bottom",
      status: "in_laundry",
    }),
    makeGarment({
      id: "g_archived",
      name: "收纳羽绒服",
      category: "outerwear",
      status: "archived",
    }),
    makeGarment({
      id: "g_pending",
      name: "刚拍的毛衣",
      category: "top",
      ai_status: "pending",
    }),
  ];

  it("accepts valid active analyzed garment IDs and returns resolved garments", () => {
    const res = validateOutfitGarments(["g_top", "g_bottom"], wardrobe);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.resolvedGarments.map((g) => g.id)).toEqual(["g_top", "g_bottom"]);
    }
  });

  it("rejects hallucinated, duplicate, in_laundry, archived, and pending garment IDs", () => {
    const fake = validateOutfitGarments(["g_top", "g_nonexistent"], wardrobe);
    expect(fake.ok).toBe(false);
    if (!fake.ok) {
      expect(fake.violations.join(" ")).toContain("g_nonexistent");
    }

    const laundry = validateOutfitGarments(["g_top", "g_laundry"], wardrobe);
    expect(laundry.ok).toBe(false);
    if (!laundry.ok) {
      expect(laundry.violations.join(" ")).toContain("in_laundry");
    }

    const archived = validateOutfitGarments(["g_top", "g_archived"], wardrobe);
    expect(archived.ok).toBe(false);
    if (!archived.ok) {
      expect(archived.violations.join(" ")).toContain("archived");
    }

    const pending = validateOutfitGarments(["g_top", "g_pending"], wardrobe);
    expect(pending.ok).toBe(false);
    if (!pending.ok) {
      expect(pending.violations.join(" ")).toContain("pending");
    }

    const dup = validateOutfitGarments(["g_top", "g_top"], wardrobe);
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.violations.join(" ")).toContain("重复");
    }

    const tooFew = validateOutfitGarments(["g_top"], wardrobe);
    expect(tooFew.ok).toBe(false);
  });

  it("reports missing bottom or insufficient active garments clearly in checkWardrobeReadiness", () => {
    const onlyTop = [
      makeGarment({ id: "g_top", category: "top" }),
      makeGarment({ id: "g_laundry_b", category: "bottom", status: "in_laundry" }),
    ];
    const notReady = checkWardrobeReadiness(onlyTop);
    expect(notReady.ready).toBe(false);
    if (!notReady.ready) {
      expect(notReady.missingCategories).toContain("bottom");
      expect(notReady.reason).toContain("下装");
    }

    const badAnchor = checkWardrobeReadiness(wardrobe, "g_laundry");
    expect(badAnchor.ready).toBe(false);

    const ready = checkWardrobeReadiness(wardrobe, "g_top");
    expect(ready.ready).toBe(true);
    if (ready.ready) {
      expect(ready.activeGarments.map((g) => g.id)).toEqual(["g_top", "g_bottom"]);
    }
  });
});

describe("Idle garment ranker & temperature season inference", () => {
  it("infers seasons cleanly from temperatures", () => {
    expect(inferSeasonFromTemp(5)).toBe("winter");
    expect(inferSeasonFromTemp(28)).toBe("summer");
    expect(inferSeasonFromTemp(14, new Date("2026-11-10"))).toBe("autumn");
    expect(inferSeasonFromTemp(14, new Date("2026-04-10"))).toBe("spring");
    expect(inferSeasonFromTemp(21)).toBe("spring");
  });

  it("orders active analyzed season-compatible garments by wear_count ASC, last_worn_at ASC NULLS FIRST, created_at ASC", () => {
    const items: Garment[] = [
      makeGarment({
        id: "g_worn_2",
        wear_count: 2,
        last_worn_at: "2026-12-01",
        seasons: ["autumn", "winter"],
      }),
      makeGarment({
        id: "g_unworn_newer",
        wear_count: 0,
        last_worn_at: null,
        created_at: "2026-12-10T00:00:00.000Z",
        seasons: ["autumn", "winter"],
      }),
      makeGarment({
        id: "g_unworn_older",
        wear_count: 0,
        last_worn_at: null,
        created_at: "2026-11-01T00:00:00.000Z",
        seasons: ["autumn", "winter"],
      }),
      makeGarment({
        id: "g_summer_only",
        wear_count: 0,
        seasons: ["summer"],
      }),
      makeGarment({
        id: "g_laundry",
        wear_count: 0,
        status: "in_laundry",
        seasons: ["winter"],
      }),
      makeGarment({
        id: "g_worn_1_recent",
        wear_count: 1,
        last_worn_at: "2026-12-20",
        seasons: ["winter"],
      }),
      makeGarment({
        id: "g_worn_1_older",
        wear_count: 1,
        last_worn_at: "2026-11-15",
        seasons: ["winter"],
      }),
    ];

    const ranked = rankIdleGarments(items, { season: "winter", limit: 10 });
    expect(ranked.map((g) => g.id)).toEqual([
      "g_unworn_older",
      "g_unworn_newer",
      "g_worn_1_older",
      "g_worn_1_recent",
      "g_worn_2",
    ]);
  });
});
