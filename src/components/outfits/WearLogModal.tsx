"use client";

import { useState } from "react";
import type { HydratedOutfit } from "@/lib/api-helpers";
import type { WearRating } from "@/lib/domain/types";
import { formatLocalDate } from "@/lib/ui-labels";

const RATINGS: Array<{ value: WearRating; label: string; hint: string }> = [
  { value: "love", label: "很满意", hint: "显比例/质感好" },
  { value: "ok", label: "还行", hint: "中规中矩" },
  { value: "miss", label: "有点踩雷", hint: "记下来以后避开" },
];

export function WearLogModal({
  outfit,
  onClose,
  onLogged,
}: {
  outfit: HydratedOutfit;
  onClose: () => void;
  onLogged: () => void;
}) {
  const [rating, setRating] = useState<WearRating>("love");
  const [note, setNote] = useState("");
  const [wornDate, setWornDate] = useState(() => formatLocalDate());
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/wear-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outfit_id: outfit.id,
          garment_ids: outfit.garment_ids,
          worn_date: wornDate,
          rating,
          feedback_note: note.trim(),
        }),
      });
      if (res.ok) {
        onLogged();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl border border-[#E5E0D8] bg-white p-5 shadow-xl">
        <h3 className="font-editorial text-lg font-semibold text-[#1C1B19]">
          记录穿着：「{outfit.title}」
        </h3>
        <p className="mt-1 text-xs text-[#6E6961]">
          打卡会自动累加这 {outfit.garment_ids.length} 件单品的穿着次数，并把你的真实体感喂给后续 AI 推荐。
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {RATINGS.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setRating(r.value)}
                className={`rounded-xl border px-2 py-2.5 text-center transition ${
                  rating === r.value
                    ? "border-[#1C1B19] bg-[#1C1B19] text-[#F7F5F0]"
                    : "border-[#E5E0D8] bg-[#F7F5F0]/50 text-[#1C1B19]"
                }`}
              >
                <p className="text-xs font-semibold">{r.label}</p>
                <p
                  className={`mt-0.5 text-[10px] ${
                    rating === r.value ? "text-[#F7F5F0]/75" : "text-[#6E6961]"
                  }`}
                >
                  {r.hint}
                </p>
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#6E6961]">穿着日期</label>
            <input
              type="date"
              value={wornDate}
              onChange={(e) => setWornDate(e.target.value)}
              className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#6E6961]">一句话真实体感（可选）</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="如：裤脚卷两道刚好 / 下午稍微偏热 / 配色很受好评"
              className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E5E0D8] px-4 py-2 text-xs font-medium text-[#6E6961]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#1C1B19] px-5 py-2 text-xs font-medium text-[#F7F5F0] disabled:opacity-50"
            >
              {saving ? "保存中…" : "确认打卡"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
