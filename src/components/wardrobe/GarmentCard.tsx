"use client";

import Link from "next/link";
import type { Garment } from "@/lib/domain/types";
import { CATEGORY_LABELS, garmentImageUrl, STATUS_LABELS } from "@/lib/ui-labels";

export function GarmentCard({ garment }: { garment: Garment }) {
  const imgSrc = garmentImageUrl(garment);
  const isUnworn = garment.status === "active" && garment.wear_count === 0;

  return (
    <Link
      href={`/wardrobe/${garment.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#E5E0D8] bg-white transition hover:border-[#8B5E3C]/50 hover:shadow-sm"
    >
      <div className="relative flex aspect-[4/5] items-center justify-center bg-[#F7F5F0] p-3">
        <img
          src={imgSrc}
          alt={garment.name}
          className={`max-h-full max-w-full object-contain transition duration-300 group-hover:scale-[1.03] ${
            garment.use_cutout && garment.cutout_image_path ? "cutout-shadow" : "rounded-lg"
          }`}
        />

        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          {garment.ai_status === "pending" && (
            <span className="rounded-full bg-[#8B5E3C] px-2 py-0.5 text-[10px] font-medium text-white">
              待 AI 识别
            </span>
          )}
          {garment.status !== "active" && (
            <span className="rounded-full bg-[#1C1B19]/80 px-2 py-0.5 text-[10px] font-medium text-white">
              {STATUS_LABELS[garment.status]}
            </span>
          )}
          {isUnworn && garment.ai_status !== "pending" && (
            <span className="rounded-full border border-[#8B5E3C]/30 bg-[#8B5E3C]/10 px-2 py-0.5 text-[10px] font-medium text-[#8B5E3C]">
              未穿过
            </span>
          )}
        </div>

        {garment.wear_count > 0 && (
          <span className="absolute right-2 bottom-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#6E6961] shadow-xs">
            穿 {garment.wear_count} 次
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-3">
        <div>
          <p className="line-clamp-1 text-sm font-medium text-[#1C1B19]">{garment.name}</p>
          <p className="mt-0.5 text-xs text-[#6E6961]">
            {CATEGORY_LABELS[garment.category]}
            {garment.primary_color ? ` · ${garment.primary_color}` : ""}
            {garment.material ? ` · ${garment.material}` : ""}
          </p>
        </div>
        {garment.user_notes && (
          <p className="mt-1.5 line-clamp-1 text-[11px] text-[#8B5E3C]/90">
            “{garment.user_notes}”
          </p>
        )}
      </div>
    </Link>
  );
}
