import type { Garment } from "@/lib/domain/types";

export interface LookbookSlot {
  garment: Garment;
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
  w: number; // normalized [0..1]
  h: number; // normalized [0..1]
  zIndex: number;
  zone: "upper" | "bottom" | "footwear" | "accessory";
}

/**
 * Deterministic editorial flat-lay slot calculator on a normalized 1x1 canvas
 * (rendered at 4:5 aspect ratio). Arranges 2–8 menswear pieces cleanly by zone:
 * - Upper row: outerwear / top / inner distributed horizontally with generous margin
 * - Lower-left/center: bottom garment(s)
 * - Lower-right: footwear + accessory stack
 */
export function computeLookbookSlots(garments: Garment[]): LookbookSlot[] {
  if (garments.length === 0) return [];

  const upper = [
    ...garments.filter((g) => g.category === "outerwear"),
    ...garments.filter((g) => g.category === "top"),
    ...garments.filter((g) => g.category === "inner"),
  ];
  const bottoms = garments.filter((g) => g.category === "bottom");
  const footwear = garments.filter((g) => g.category === "footwear");
  const accessories = garments.filter((g) => g.category === "accessory");

  const slots: LookbookSlot[] = [];
  const padX = 0.05;
  const padY = 0.05;
  const hasLower = bottoms.length > 0 || footwear.length > 0 || accessories.length > 0;
  const hasUpper = upper.length > 0;

  // Upper zone
  if (hasUpper) {
    const upperTop = padY;
    const upperHeight = hasLower ? 0.42 : 0.88;
    const count = upper.length;
    const gap = count > 2 ? 0.025 : 0.04;
    const availW = 1 - padX * 2 - gap * (count - 1);
    const slotW = count === 1 ? Math.min(0.64, availW) : availW / count;
    const startX = count === 1 ? (1 - slotW) / 2 : padX;

    upper.forEach((g, idx) => {
      slots.push({
        garment: g,
        x: startX + idx * (slotW + gap),
        y: upperTop,
        w: slotW,
        h: upperHeight,
        zIndex: 10 + idx,
        zone: "upper",
      });
    });
  }

  // Lower zone
  if (hasLower) {
    const lowerTop = hasUpper ? 0.50 : padY;
    const lowerHeight = hasUpper ? 0.45 : 0.88;
    const hasSideCol = footwear.length > 0 || accessories.length > 0;

    if (bottoms.length > 0) {
      const bottomX = hasSideCol ? padX : 0.18;
      const bottomW = hasSideCol ? 0.50 : 0.64;
      const eachW = bottomW / bottoms.length;
      bottoms.forEach((g, idx) => {
        slots.push({
          garment: g,
          x: bottomX + idx * eachW,
          y: lowerTop,
          w: eachW,
          h: lowerHeight,
          zIndex: 20 + idx,
          zone: "bottom",
        });
      });
    }

    if (hasSideCol) {
      const sideX = bottoms.length > 0 ? 0.58 : 0.18;
      const sideW = bottoms.length > 0 ? 0.37 : 0.64;
      const rightItems: Array<{ garment: Garment; zone: "footwear" | "accessory" }> = [
        ...accessories.map((garment) => ({ garment, zone: "accessory" as const })),
        ...footwear.map((garment) => ({ garment, zone: "footwear" as const })),
      ];

      const n = rightItems.length;
      const vGap = 0.03;
      const itemH = (lowerHeight - vGap * (n - 1)) / n;

      rightItems.forEach((entry, idx) => {
        slots.push({
          garment: entry.garment,
          x: sideX,
          y: lowerTop + idx * (itemH + vGap),
          w: sideW,
          h: itemH,
          zIndex: 30 + idx,
          zone: entry.zone,
        });
      });
    }
  }

  return slots;
}
