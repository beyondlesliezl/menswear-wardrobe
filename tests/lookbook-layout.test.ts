import { describe, expect, it } from "vitest";
import type { Garment } from "@/lib/domain/types";
import { computeLookbookSlots } from "@/components/outfits/lookbookLayout";

function g(id: string, category: Garment["category"], name = id): Garment {
  return {
    id,
    name,
    category,
    subcategory: "",
    primary_color: "藏青",
    secondary_colors: [],
    pattern: "solid",
    material: "",
    fit: "regular",
    thickness: "medium",
    seasons: ["spring", "autumn"],
    formality: 3,
    style_tags: [],
    user_notes: "",
    ai_summary: "",
    original_image_path: `originals/${id}.jpg`,
    cutout_image_path: `cutouts/${id}.png`,
    use_cutout: true,
    status: "active",
    ai_status: "analyzed",
    wear_count: 0,
    last_worn_at: null,
    created_at: "2026-12-25T00:00:00.000Z",
    updated_at: "2026-12-25T00:00:00.000Z",
  };
}

describe("computeLookbookSlots editorial flat-lay layout", () => {
  it("lays out 2-item outfit (top + bottom) vertically within bounds without overlap", () => {
    const slots = computeLookbookSlots([g("top1", "top"), g("bot1", "bottom")]);
    expect(slots).toHaveLength(2);
    const topSlot = slots.find((s) => s.garment.id === "top1")!;
    const botSlot = slots.find((s) => s.garment.id === "bot1")!;

    for (const s of slots) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.w).toBeGreaterThan(0.2);
      expect(s.h).toBeGreaterThan(0.2);
      expect(s.x + s.w).toBeLessThanOrEqual(1.001);
      expect(s.y + s.h).toBeLessThanOrEqual(1.001);
    }
    expect(topSlot.y + topSlot.h).toBeLessThanOrEqual(botSlot.y + 0.02);
  });

  it("lays out 4-item outfit (outerwear + inner + bottom + footwear) cleanly by zone", () => {
    const slots = computeLookbookSlots([
      g("out1", "outerwear"),
      g("in1", "inner"),
      g("bot1", "bottom"),
      g("shoe1", "footwear"),
    ]);
    expect(slots).toHaveLength(4);

    const outSlot = slots.find((s) => s.garment.id === "out1")!;
    const inSlot = slots.find((s) => s.garment.id === "in1")!;
    const botSlot = slots.find((s) => s.garment.id === "bot1")!;
    const shoeSlot = slots.find((s) => s.garment.id === "shoe1")!;

    expect(outSlot.y).toBeLessThan(botSlot.y);
    expect(inSlot.y).toBeLessThan(botSlot.y);
    expect(outSlot.x).not.toBe(inSlot.x);
    expect(shoeSlot.x).toBeGreaterThan(botSlot.x);
  });

  it("lays out 6-item outfit including accessory and multiple tops within [0, 1] bounds", () => {
    const slots = computeLookbookSlots([
      g("out1", "outerwear"),
      g("top1", "top"),
      g("in1", "inner"),
      g("bot1", "bottom"),
      g("shoe1", "footwear"),
      g("acc1", "accessory"),
    ]);
    expect(slots).toHaveLength(6);
    for (const s of slots) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.w).toBeGreaterThan(0.12);
      expect(s.h).toBeGreaterThan(0.12);
      expect(s.x + s.w).toBeLessThanOrEqual(1.001);
      expect(s.y + s.h).toBeLessThanOrEqual(1.001);
    }
  });
});
