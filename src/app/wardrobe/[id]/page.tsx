"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Layers,
  Sparkles,
  Trash2,
  WashingMachine,
} from "lucide-react";
import { GarmentEditor } from "@/components/wardrobe/GarmentEditor";
import type { Garment, GarmentStatus, Outfit } from "@/lib/domain/types";
import { garmentImageUrl, STATUS_LABELS } from "@/lib/ui-labels";

export default function GarmentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [garment, setGarment] = useState<Garment | null>(null);
  const [relatedOutfits, setRelatedOutfits] = useState<Outfit[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/garments/${params.id}`);
      if (!res.ok) {
        setError("找不到这件单品");
        return;
      }
      const data = await res.json();
      setGarment(data.garment);
      setRelatedOutfits(data.relatedOutfits ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  const patchField = async (patch: Partial<Garment>) => {
    if (!garment) return;
    const res = await fetch(`/api/garments/${garment.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setGarment(data.garment);
    }
  };

  const handleAnalyze = async () => {
    if (!garment) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch(`/api/garments/${garment.id}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userNotes: garment.user_notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "AI 识别失败");
      } else {
        setGarment(data.garment);
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async () => {
    if (!garment) return;
    if (!window.confirm(`确定要从衣橱删除「${garment.name}」吗？`)) return;
    const res = await fetch(`/api/garments/${garment.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/wardrobe");
    }
  };

  if (loading) {
    return <div className="h-72 animate-pulse rounded-2xl bg-[#E5E0D8]/50" />;
  }

  if (!garment) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center">
        <p className="text-sm text-[#6E6961]">{error ?? "单品不存在"}</p>
        <Link href="/wardrobe" className="mt-3 inline-block text-xs text-[#8B5E3C] underline">
          返回衣橱
        </Link>
      </div>
    );
  }

  const statuses: Array<{ value: GarmentStatus; label: string; icon: typeof CheckCircle2 }> = [
    { value: "active", label: "可用", icon: CheckCircle2 },
    { value: "in_laundry", label: "在洗中", icon: WashingMachine },
    { value: "archived", label: "换季收纳", icon: Archive },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href="/wardrobe"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#6E6961] hover:text-[#1C1B19]"
        >
          <ArrowLeft className="h-4 w-4" />
          返回衣橱
        </Link>
        <button
          type="button"
          onClick={handleDelete}
          className="inline-flex items-center gap-1 text-xs text-red-700/80 hover:text-red-800"
        >
          <Trash2 className="h-3.5 w-3.5" />
          删除
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#E5E0D8] bg-white">
        <div className="relative flex aspect-[4/3] items-center justify-center bg-[#F7F5F0] p-6">
          <img
            src={garmentImageUrl(garment)}
            alt={garment.name}
            className={`max-h-full max-w-full object-contain ${
              garment.use_cutout && garment.cutout_image_path ? "cutout-shadow" : "rounded-xl"
            }`}
          />
          {garment.cutout_image_path && (
            <button
              type="button"
              onClick={() => patchField({ use_cutout: !garment.use_cutout })}
              className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium text-[#1C1B19] shadow-xs"
            >
              <Layers className="h-3.5 w-3.5 text-[#8B5E3C]" />
              {garment.use_cutout ? "切回原图" : "使用透明抠图"}
            </button>
          )}
        </div>

        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#1C1B19]">
                {garment.name}
              </h2>
              <p className="text-xs text-[#6E6961]">
                当前状态：{STATUS_LABELS[garment.status]} · 累计穿 {garment.wear_count} 次
                {garment.last_worn_at ? ` · 上次穿着 ${garment.last_worn_at}` : " · 尚未穿过"}
              </p>
            </div>
            <Link
              href={`/?mode=anchor&garmentId=${garment.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#F7F5F0]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#D8B48A]" />
              围绕这件搭一套
            </Link>
          </div>

          {/* Quick Status Toggles */}
          <div className="grid grid-cols-3 gap-2">
            {statuses.map(({ value, label, icon: Icon }) => {
              const active = garment.status === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => patchField({ status: value })}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition ${
                    active
                      ? "border-[#1C1B19] bg-[#1C1B19] text-[#F7F5F0]"
                      : "border-[#E5E0D8] bg-[#F7F5F0]/60 text-[#6E6961]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Re-run AI Analysis */}
          <div className="flex items-center justify-between rounded-xl bg-[#F7F5F0] px-3.5 py-2.5">
            <span className="text-xs text-[#6E6961]">
              {garment.ai_status === "pending"
                ? "这件衣服尚未经过 AI 看图识别"
                : "修改备注后可重新让 AI 看图分析"}
            </span>
            <button
              type="button"
              disabled={analyzing}
              onClick={handleAnalyze}
              className="inline-flex items-center gap-1 rounded-full bg-[#8B5E3C] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {analyzing ? "AI 分析中…" : "AI 识别标签"}
            </button>
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}
        </div>
      </div>

      <div className="rounded-2xl border border-[#E5E0D8] bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold text-[#1C1B19]">单品结构化档案</h3>
        <GarmentEditor
          key={`${garment.id}-${garment.updated_at}`}
          garment={garment}
          onSaved={(updated) => setGarment(updated)}
        />
      </div>

      {relatedOutfits.length > 0 && (
        <div className="rounded-2xl border border-[#E5E0D8] bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-[#1C1B19]">
            包含这件单品的搭配（{relatedOutfits.length} 套）
          </h3>
          <ul className="space-y-2">
            {relatedOutfits.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between rounded-xl bg-[#F7F5F0] px-3 py-2 text-xs"
              >
                <span className="font-medium text-[#1C1B19]">{o.title}</span>
                <span className="text-[#6E6961]">{o.created_at.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
