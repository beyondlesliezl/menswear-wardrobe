"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Download,
  Heart,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { HydratedOutfit } from "@/lib/api-helpers";
import { TIER_LABELS } from "@/lib/ui-labels";
import { exportLookbookPng } from "./exportLookbookPng";
import { LookbookCanvas } from "./LookbookCanvas";
import { WearLogModal } from "./WearLogModal";

export function OutfitCard({
  outfit,
  onUpdated,
  onDeleted,
  onWearLogged,
}: {
  outfit: HydratedOutfit;
  onUpdated: (o: HydratedOutfit) => void;
  onDeleted: (id: string) => void;
  onWearLogged: () => void;
}) {
  const [showWearModal, setShowWearModal] = useState(false);
  const [gapLoading, setGapLoading] = useState(false);
  const [gapError, setGapError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [wornDone, setWornDone] = useState(false);

  const tier = TIER_LABELS[outfit.tier];

  const handleFavorite = async () => {
    const res = await fetch(`/api/outfits/${outfit.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_favorite: !outfit.is_favorite }),
    });
    if (res.ok) {
      const data = await res.json();
      onUpdated(data.outfit);
    }
  };

  const handleGap = async () => {
    setGapLoading(true);
    setGapError(null);
    try {
      const res = await fetch(`/api/outfits/${outfit.id}/gap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setGapError(data.error ?? "补缺分析失败");
      } else {
        onUpdated(data.outfit);
      }
    } finally {
      setGapLoading(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportLookbookPng(outfit);
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`删除搭配「${outfit.title}」？`)) return;
    const res = await fetch(`/api/outfits/${outfit.id}`, { method: "DELETE" });
    if (res.ok) onDeleted(outfit.id);
  };

  return (
    <article className="overflow-hidden rounded-3xl border border-[#E5E0D8] bg-white shadow-2xs">
      <div className="p-4 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tier.tone}`}>
                {tier.label}
              </span>
              {outfit.source === "app_chat" && (
                <span className="rounded-full border border-[#8B5E3C]/30 bg-[#8B5E3C]/10 px-2 py-0.5 text-[10px] font-medium text-[#8B5E3C]">
                  App 对话生成
                </span>
              )}
              {outfit.occasion && (
                <span className="text-[11px] text-[#6E6961]">{outfit.occasion}</span>
              )}
              {outfit.temperature_c !== null && (
                <span className="text-[11px] text-[#6E6961]">
                  · {outfit.temperature_c}℃{outfit.weather_desc ? ` ${outfit.weather_desc}` : ""}
                </span>
              )}
            </div>
            <h3 className="font-editorial mt-1.5 text-xl font-semibold text-[#1C1B19]">
              {outfit.title}
            </h3>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleFavorite}
              aria-label="收藏"
              className="rounded-full p-2 text-[#6E6961] hover:bg-[#F7F5F0]"
            >
              <Heart
                className={`h-4 w-4 ${
                  outfit.is_favorite ? "fill-[#8B5E3C] text-[#8B5E3C]" : ""
                }`}
              />
            </button>
            <button
              type="button"
              onClick={handleDelete}
              aria-label="删除"
              className="rounded-full p-2 text-[#6E6961] hover:bg-[#F7F5F0]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Real-photo flat-lay Lookbook canvas */}
      <div className="px-4">
        <LookbookCanvas
          garments={outfit.garments}
          anchorGarmentId={outfit.anchor_garment_id}
        />
      </div>

      {/* Structured Stylist Breakdown */}
      <div className="space-y-3 p-4">
        <p className="text-sm leading-relaxed text-[#1C1B19]">
          {outfit.stylist_rationale.overall_concept}
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-2xl bg-[#F7F5F0] p-3">
            <p className="text-[11px] font-semibold text-[#8B5E3C]">体型与比例修饰</p>
            <p className="mt-1 text-xs leading-relaxed text-[#1C1B19]">
              {outfit.stylist_rationale.body_shape_fit}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F7F5F0] p-3">
            <p className="text-[11px] font-semibold text-[#2F4538]">色彩与材质层次</p>
            <p className="mt-1 text-xs leading-relaxed text-[#1C1B19]">
              {outfit.stylist_rationale.color_and_texture}
            </p>
          </div>
        </div>

        {outfit.stylist_rationale.styling_tips.length > 0 && (
          <div className="rounded-2xl border border-[#E5E0D8] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#6E6961]">穿着细节提示</p>
            <ul className="mt-1 space-y-1 text-xs text-[#1C1B19]">
              {outfit.stylist_rationale.styling_tips.map((tip, i) => (
                <li key={i} className="flex gap-1.5">
                  <span className="text-[#8B5E3C]">•</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowWearModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#F7F5F0]"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#D8B48A]" />
            {wornDone ? "已打卡这套" : "穿了这套"}
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B19]"
          >
            <Download className="h-3.5 w-3.5 text-[#6E6961]" />
            {exporting ? "导出中…" : "保存拼图"}
          </button>

          {!outfit.gap_suggestion && (
            <button
              type="button"
              disabled={gapLoading}
              onClick={handleGap}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[#8B5E3C]/35 bg-[#8B5E3C]/8 px-3.5 py-2 text-xs font-medium text-[#8B5E3C] disabled:opacity-50"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              {gapLoading ? "分析缺口中…" : "缺什么能更好搭？"}
            </button>
          )}
        </div>

        {gapError && <p className="text-xs text-red-700">{gapError}</p>}

        {/* On-demand Wardrobe Gap Suggestion */}
        {outfit.gap_suggestion && (
          <div className="rounded-2xl border border-[#8B5E3C]/30 bg-[#8B5E3C]/6 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8B5E3C]">
              <Sparkles className="h-3.5 w-3.5" />
              按需补缺建议
            </div>
            <p className="mt-1 text-xs text-[#1C1B19]">{outfit.gap_suggestion.summary}</p>
            <div className="mt-2 space-y-2">
              {outfit.gap_suggestion.recommended_items.map((item, idx) => (
                <div key={idx} className="rounded-xl bg-white/90 p-2.5 text-xs">
                  <p className="font-semibold text-[#1C1B19]">{item.item_name}</p>
                  <p className="mt-0.5 text-[#6E6961]">体型适配：{item.why_it_fits_body}</p>
                  <p className="mt-0.5 text-[#2F4538]">
                    盘活现有衣橱：{item.unlocks_combinations}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showWearModal && (
        <WearLogModal
          outfit={outfit}
          onClose={() => setShowWearModal(false)}
          onLogged={() => {
            setWornDone(true);
            onWearLogged();
          }}
        />
      )}
    </article>
  );
}
