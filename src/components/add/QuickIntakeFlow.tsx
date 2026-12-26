"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, Layers, PlusCircle, Sparkles } from "lucide-react";
import { GarmentEditor } from "@/components/wardrobe/GarmentEditor";
import type { Garment } from "@/lib/domain/types";
import { garmentImageUrl } from "@/lib/ui-labels";

export function QuickIntakeFlow() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [userNotes, setUserNotes] = useState("");
  const [currentGarment, setCurrentGarment] = useState<Garment | null>(null);
  const [cutoutWarning, setCutoutWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const refreshPendingCount = async () => {
    const res = await fetch("/api/garments?aiStatus=pending");
    if (res.ok) {
      const data = await res.json();
      setPendingCount((data.garments ?? []).length);
    }
  };

  useEffect(() => {
    void refreshPendingCount();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);
    setCutoutWarning(null);
    setSavedNotice(null);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("userNotes", userNotes);
      fd.append("analyzeNow", "false");

      const res = await fetch("/api/garments", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "上传失败");
        return;
      }
      setCurrentGarment(data.garment);
      setCutoutWarning(data.cutoutWarning ?? null);
      await refreshPendingCount();
    } catch {
      setError("上传过程中网络中断，请检查家庭 Wi-Fi 连接。");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleAnalyzeNow = async () => {
    if (!currentGarment) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch(`/api/garments/${currentGarment.id}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "AI 识别失败，已保留为待识别单品，稍后可重试或用 App 批量识别。");
        return;
      }
      setCurrentGarment(data.garment);
      await refreshPendingCount();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleToggleCutout = async () => {
    if (!currentGarment || !currentGarment.cutout_image_path) return;
    const res = await fetch(`/api/garments/${currentGarment.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ use_cutout: !currentGarment.use_cutout }),
    });
    if (res.ok) {
      const data = await res.json();
      setCurrentGarment(data.garment);
    }
  };

  const handleSavePendingAndNext = async () => {
    if (currentGarment && userNotes.trim() !== currentGarment.user_notes) {
      await fetch(`/api/garments/${currentGarment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_notes: userNotes.trim() }),
      });
    }
    setSavedNotice("已存入待识别队列，可以继续拍下一件！");
    setCurrentGarment(null);
    setUserNotes("");
    setCutoutWarning(null);
    await refreshPendingCount();
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-editorial text-2xl font-semibold text-[#1C1B19]">15 秒快速录入</h2>
        <p className="mt-0.5 text-xs text-[#6E6961]">
          拍照或选图 → Mac 自动抠图 → 补一句照片看不出的感受 → AI 识别入库
        </p>
      </div>

      {pendingCount > 0 && !currentGarment && (
        <div className="flex items-center justify-between rounded-2xl border border-[#8B5E3C]/30 bg-[#8B5E3C]/8 px-4 py-3 text-xs">
          <span>
            队列中已有 <strong>{pendingCount}</strong> 件待识别单品
          </span>
          <Link
            href="/wardrobe"
            className="font-medium text-[#8B5E3C] underline underline-offset-2"
          >
            去衣橱批量 AI 识别 →
          </Link>
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl bg-[#2F4538]/10 px-3.5 py-2.5 text-xs text-[#2F4538]">
          <Check className="h-4 w-4" />
          {savedNotice}
        </div>
      )}

      {!currentGarment ? (
        <div className="rounded-2xl border border-[#E5E0D8] bg-white p-5">
          <div className="mb-4">
            <label className="mb-1.5 block text-xs font-medium text-[#6E6961]">
              先写一句体感备注（可选，也可拍完再填）
            </label>
            <input
              value={userNotes}
              onChange={(e) => setUserNotes(e.target.value)}
              placeholder="如：偏宽落肩、面料厚实硬挺、实际偏深卡其、有点透"
              className="w-full rounded-xl border border-[#E5E0D8] bg-[#F7F5F0]/50 px-3.5 py-2.5 text-sm focus:border-[#8B5E3C] focus:outline-none"
            />
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[#8B5E3C]/40 bg-[#F7F5F0] px-6 py-12 text-center transition hover:border-[#8B5E3C] active:scale-[0.99] disabled:opacity-60"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1C1B19] text-[#F7F5F0]">
              <Camera className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#1C1B19]">
                {uploading ? "正在上传并在 Mac 本地自动抠图…" : "拍照或从相册选一件衣服"}
              </p>
              <p className="mt-0.5 text-xs text-[#6E6961]">
                支持 iPhone 实拍（HEIC/JPG）与网购单品图 · 约 0.3 秒本地免费抠图
              </p>
            </div>
          </button>

          {error && <p className="mt-3 text-xs text-red-700">{error}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#E5E0D8] bg-white">
            <div className="relative flex aspect-[4/3] items-center justify-center bg-[#F7F5F0] p-6">
              <img
                src={garmentImageUrl(currentGarment)}
                alt={currentGarment.name}
                className={`max-h-full max-w-full object-contain ${
                  currentGarment.use_cutout && currentGarment.cutout_image_path
                    ? "cutout-shadow"
                    : "rounded-xl"
                }`}
              />
              {currentGarment.cutout_image_path && (
                <button
                  type="button"
                  onClick={handleToggleCutout}
                  className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium text-[#1C1B19] shadow-xs"
                >
                  <Layers className="h-3.5 w-3.5 text-[#8B5E3C]" />
                  {currentGarment.use_cutout ? "切回原图" : "显示抠图"}
                </button>
              )}
            </div>

            <div className="space-y-3 p-4">
              {cutoutWarning && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {cutoutWarning}
                </p>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E6961]">
                  补充照片看不出的感受（会一起交给 AI 分析）
                </label>
                <input
                  value={userNotes}
                  onChange={(e) => setUserNotes(e.target.value)}
                  placeholder="如：显肩宽、微宽松、实际偏深橄榄绿"
                  className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={handleAnalyzeNow}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1C1B19] px-4 py-2.5 text-sm font-medium text-[#F7F5F0] disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4 text-[#D8B48A]" />
                  {analyzing ? "AI 正在看图识别（约 5–15 秒）…" : "AI 识别并预览"}
                </button>

                <button
                  type="button"
                  disabled={analyzing}
                  onClick={handleSavePendingAndNext}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E0D8] bg-[#F7F5F0] px-4 py-2.5 text-sm font-medium text-[#1C1B19]"
                >
                  <PlusCircle className="h-4 w-4 text-[#8B5E3C]" />
                  先存为待识别，拍下一件
                </button>
              </div>

              {error && <p className="text-xs text-red-700">{error}</p>}
            </div>
          </div>

          {currentGarment.ai_status !== "pending" && (
            <div className="rounded-2xl border border-[#2F4538]/25 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#2F4538]">
                  AI 已识别完成 — 扫一眼确认即可
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentGarment(null);
                    setUserNotes("");
                    setSavedNotice("单品已入库，继续录下一件！");
                  }}
                  className="text-xs font-medium text-[#8B5E3C] underline"
                >
                  直接录下一件 →
                </button>
              </div>
              <GarmentEditor
                key={`${currentGarment.id}-${currentGarment.updated_at}`}
                garment={currentGarment}
                submitLabel="确认入库并继续拍下一件"
                onSaved={() => {
                  setCurrentGarment(null);
                  setUserNotes("");
                  setSavedNotice("单品已确认入库！");
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
