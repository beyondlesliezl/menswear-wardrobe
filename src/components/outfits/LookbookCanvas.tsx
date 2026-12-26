"use client";

import Link from "next/link";
import type { Garment } from "@/lib/domain/types";
import { garmentImageUrl } from "@/lib/ui-labels";
import { computeLookbookSlots } from "./lookbookLayout";

export function LookbookCanvas({
  garments,
  anchorGarmentId,
}: {
  garments: Garment[];
  anchorGarmentId?: string | null;
}) {
  const slots = computeLookbookSlots(garments);

  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border border-[#E5E0D8] bg-[#F7F5F0]">
      {/* Subtle editorial grid rule */}
      <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#E5E0D8]/60" />

      {slots.map((slot) => {
        const isAnchor = Boolean(anchorGarmentId && slot.garment.id === anchorGarmentId);
        return (
          <Link
            key={slot.garment.id}
            href={`/wardrobe/${slot.garment.id}`}
            title={`${slot.garment.name}（点击查看单品详情）`}
            style={{
              left: `${slot.x * 100}%`,
              top: `${slot.y * 100}%`,
              width: `${slot.w * 100}%`,
              height: `${slot.h * 100}%`,
              zIndex: slot.zIndex,
            }}
            className="group absolute flex flex-col items-center justify-center p-1.5"
          >
            <img
              src={garmentImageUrl(slot.garment)}
              alt={slot.garment.name}
              className={`max-h-[88%] max-w-full object-contain transition duration-300 group-hover:scale-[1.04] ${
                slot.garment.use_cutout && slot.garment.cutout_image_path
                  ? "cutout-shadow"
                  : "rounded-lg shadow-xs"
              }`}
            />
            <span
              className={`mt-1 max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium shadow-2xs ${
                isAnchor
                  ? "bg-[#8B5E3C] text-white"
                  : "bg-white/90 text-[#1C1B19]"
              }`}
            >
              {isAnchor ? `主角 · ${slot.garment.name}` : slot.garment.name}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
