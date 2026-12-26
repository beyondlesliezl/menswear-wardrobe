"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Plus, Sparkles, Square } from "lucide-react";
import { GarmentCard } from "@/components/wardrobe/GarmentCard";
import {
  GARMENT_CATEGORIES,
  SEASONS,
  type Garment,
  type GarmentCategory,
  type Season,
} from "@/lib/domain/types";
import { CATEGORY_LABELS, SEASON_LABELS } from "@/lib/ui-labels";

export default function WardrobePage() {
  const [garments, setGarments] = useState<Garment[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<GarmentCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "in_laundry" | "archived" | "pending"
  >("all");
  const [season, setSeason] = useState<Season | "all">("all");
  const [sortBy, setSortBy] = useState<"least_worn" | "newest" | "most_worn">("least_worn");

  const [batchLoading, setBatchLoading] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
    lastName?: string;
  } | null>(null);
  const [batchMessage, setBatchMessage] = useState<{
    text: string;
    tone: "success" | "warn" | "error";
  } | null>(null);
  const stopRequestedRef = useRef(false);

  const fetchGarments = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (category !== "all") qs.set("category", category);
      if (statusFilter === "pending") {
        qs.set("aiStatus", "pending");
      } else if (statusFilter !== "all") {
        qs.set("status", statusFilter);
      }
      if (season !== "all") qs.set("season", season);
      qs.set("sortBy", sortBy);

      const res = await fetch(`/api/garments?${qs.toString()}`);
      const data = await res.json();
      setGarments(data.garments ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchGarments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, statusFilter, season, sortBy]);

  const pendingCount = garments.filter((g) => g.ai_status === "pending").length;

  const handleBatchAnalyze = async () => {
    if (batchLoading) return;
    stopRequestedRef.current = false;
    setBatchLoading(true);
    setBatchMessage(null);

    try {
      const pendingRes = await fetch("/api/garments?aiStatus=pending");
      const pendingData = await pendingRes.json();
      const queue: Garment[] = pendingData.garments ?? [];
      if (queue.length === 0) {
        setBatchMessage({ text: "当前没有待识别单品。", tone: "success" });
        return;
      }

      let okCount = 0;
      let skippedCount = 0;
      let failCount = 0;
      let fatalError: string | null = null;

      setBatchProgress({ done: 0, total: queue.length });

      for (let i = 0; i < queue.length; i++) {
        if (stopRequestedRef.current) break;
        const item = queue[i];
        setBatchProgress((prev) => ({
          done: i,
          total: queue.length,
          lastName: prev?.lastName,
        }));

        try {
          const res = await fetch(`/api/garments/${item.id}/analyze`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ onlyIfPending: true }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (data.code === "AGY_NOT_INSTALLED" || data.code === "AGY_NOT_AUTHENTICATED") {
              fatalError = data.error ?? "agy CLI 未就绪";
              break;
            }
            failCount++;
            continue;
          }

          if (data.skipped || data.deduped) {
            skippedCount++;
          } else {
            okCount++;
          }

          const updated: Garment | undefined = data.garment;
          if (updated) {
            setGarments((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
            setBatchProgress({ done: i + 1, total: queue.length, lastName: updated.name });
          } else {
            setBatchProgress({ done: i + 1, total: queue.length });
          }
        } catch {
          failCount++;
        }
      }

      if (fatalError) {
        setBatchMessage({ text: fatalError, tone: "error" });
      } else {
        const parts = [`已完成 ${okCount} 件识别`];
        if (skippedCount > 0) parts.push(`跳过 ${skippedCount} 件已识别`);
        if (failCount > 0) parts.push(`${failCount} 件失败`);
        if (stopRequestedRef.current) parts.push("已手动停止");
        setBatchMessage({
          text: parts.join(" · "),
          tone: failCount > 0 ? "warn" : "success",
        });
      }
      await fetchGarments();
    } finally {
      setBatchLoading(false);
      setBatchProgress(null);
      stopRequestedRef.current = false;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#1C1B19]">数字衣橱</h2>
          <p className="mt-0.5 text-xs text-[#6E6961]">
            共展示 {garments.length} 件单品 · 点击任意单品可调整状态或围绕它出搭配
          </p>
        </div>
        <Link
          href="/add"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#1C1B19] px-3.5 py-2 text-xs font-medium text-[#F7F5F0]"
        >
          <Plus className="h-3.5 w-3.5" />
          录新衣
        </Link>
      </div>

      {(pendingCount > 0 || batchLoading) && (
        <div className="space-y-2 rounded-2xl border border-[#8B5E3C]/30 bg-[#8B5E3C]/8 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#1C1B19]">
              {batchLoading && batchProgress ? (
                <span>
                  正在逐件精看识别：<strong>{batchProgress.done + (batchProgress.done < batchProgress.total ? 1 : 0)} / {batchProgress.total}</strong>
                  {batchProgress.lastName ? `（刚入库：${batchProgress.lastName}）` : ""}
                </span>
              ) : (
                <span>
                  当前列表有 <strong>{pendingCount}</strong> 件待 AI 识别单品（单张精看、自动去重，不降精度）。
                </span>
              )}
            </div>
            {batchLoading ? (
              <button
                type="button"
                onClick={() => {
                  stopRequestedRef.current = true;
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#8B5E3C]/40 bg-white px-3 py-1.5 text-xs font-medium text-[#8B5E3C]"
              >
                <Square className="h-3 w-3 fill-current" />
                停止
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBatchAnalyze}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#8B5E3C] px-3.5 py-1.5 text-xs font-medium text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                批量 AI 识别
              </button>
            )}
          </div>

          {batchLoading && batchProgress && batchProgress.total > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#8B5E3C]/20">
              <div
                className="h-full rounded-full bg-[#8B5E3C] transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.round((batchProgress.done / batchProgress.total) * 100))}%`,
                }}
              />
            </div>
          )}
        </div>
      )}

      {batchMessage && (
        <p
          className={`rounded-xl px-3 py-2 text-xs ${
            batchMessage.tone === "error"
              ? "bg-red-50 text-red-800"
              : batchMessage.tone === "warn"
              ? "bg-amber-50 text-amber-800"
              : "bg-[#2F4538]/10 text-[#2F4538]"
          }`}
        >
          {batchMessage.text}
        </p>
      )}

      {/* Category pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
            category === "all"
              ? "bg-[#1C1B19] text-[#F7F5F0]"
              : "border border-[#E5E0D8] bg-white text-[#6E6961]"
          }`}
        >
          全部品类
        </button>
        {GARMENT_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              category === c
                ? "bg-[#1C1B19] text-[#F7F5F0]"
                : "border border-[#E5E0D8] bg-white text-[#6E6961]"
            }`}
          >
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      {/* Status + Season + Sort */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-xl border border-[#E5E0D8] bg-white px-2.5 py-1.5 text-xs text-[#1C1B19]"
        >
          <option value="all">全部状态</option>
          <option value="active">可用</option>
          <option value="in_laundry">在洗中</option>
          <option value="archived">换季收纳</option>
          <option value="pending">待 AI 识别</option>
        </select>

        <select
          value={season}
          onChange={(e) => setSeason(e.target.value as typeof season)}
          className="rounded-xl border border-[#E5E0D8] bg-white px-2.5 py-1.5 text-xs text-[#1C1B19]"
        >
          <option value="all">全部季节</option>
          {SEASONS.map((s) => (
            <option key={s} value={s}>
              {SEASON_LABELS[s]}季
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="ml-auto rounded-xl border border-[#E5E0D8] bg-white px-2.5 py-1.5 text-xs text-[#1C1B19]"
        >
          <option value="least_worn">最少穿优先（找闲置）</option>
          <option value="newest">最近录入</option>
          <option value="most_worn">最常穿</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-60 animate-pulse rounded-2xl bg-[#E5E0D8]/50" />
          ))}
        </div>
      ) : garments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5E0D8] bg-white/70 px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#1C1B19]">还没有符合条件的单品</p>
          <p className="mt-1 text-xs text-[#6E6961]">
            拿出手机对着衣柜拍几件衣服，15 秒即可建好你的数字衣橱。
          </p>
          <Link
            href="/add"
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#F7F5F0]"
          >
            <Plus className="h-3.5 w-3.5" />
            开始录入第一件衣服
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {garments.map((g) => (
            <GarmentCard key={g.id} garment={g} />
          ))}
        </div>
      )}
    </div>
  );
}
