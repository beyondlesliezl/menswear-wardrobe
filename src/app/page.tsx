"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CloudSun, Plus, RefreshCw, Shirt, Sparkles } from "lucide-react";
import { OutfitCard } from "@/components/outfits/OutfitCard";
import type { HydratedOutfit } from "@/lib/api-helpers";
import type { Garment } from "@/lib/domain/types";
import { garmentImageUrl, matchTempPreset } from "@/lib/ui-labels";
import type { WeatherForecast } from "@/lib/weather/open-meteo";

const OCCASIONS = ["城市通勤", "约会晚餐", "朋友聚会", "周末休闲", "出差见客"];
const TEMP_PRESETS = [
  { label: "< 10℃ 偏冷", temp: 6 },
  { label: "10–18℃ 微凉", temp: 15 },
  { label: "18–25℃ 舒适", temp: 21 },
  { label: "> 25℃ 偏热", temp: 28 },
];
const WEATHER_PRESETS = ["晴", "多云", "阴", "小雨"];

function OutfitStudioInner() {
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "anchor" ? "activate_unworn" : "activate_unworn";
  const paramGarmentId = searchParams.get("garmentId") ?? "";

  const [tab, setTab] = useState<"activate_unworn" | "daily">(initialMode);
  const [outfits, setOutfits] = useState<HydratedOutfit[]>([]);
  const [idleCandidates, setIdleCandidates] = useState<Garment[]>([]);
  const [allActive, setAllActive] = useState<Garment[]>([]);
  const [selectedAnchorId, setSelectedAnchorId] = useState<string>(paramGarmentId);

  const [day, setDay] = useState<"today" | "tomorrow">("tomorrow");
  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [tempC, setTempC] = useState<number>(18);
  const [weatherDesc, setWeatherDesc] = useState<string>("多云");
  const [occasion, setOccasion] = useState<string>("城市通勤");
  const [extraPrompt, setExtraPrompt] = useState<string>("");

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [oRes, gRes] = await Promise.all([
        fetch(`/api/outfits?tempC=${tempC}`),
        fetch("/api/garments?status=active"),
      ]);
      if (!oRes.ok || !gRes.ok) {
        setError("加载衣橱与搭配数据失败，请点击右上角刷新重试。");
        return;
      }
      const oData = await oRes.json();
      setOutfits(oData.outfits ?? []);
      setIdleCandidates(oData.idleCandidates ?? []);
      if (!selectedAnchorId && oData.idleCandidates?.[0]?.id) {
        setSelectedAnchorId(oData.idleCandidates[0].id);
      }
      const gData = await gRes.json();
      const analyzed = (gData.garments ?? []).filter(
        (g: Garment) => g.ai_status !== "pending"
      );
      setAllActive(analyzed);
    } catch {
      setError("无法连接本地服务，请确认 Mac 上的服务正在运行。");
    } finally {
      setLoading(false);
    }
  };

  const loadWeather = async (targetDay: "today" | "tomorrow") => {
    const res = await fetch(`/api/weather?day=${targetDay}`);
    if (res.ok) {
      const data: WeatherForecast = await res.json();
      setWeather(data);
      if (data.available && data.tempAvgC !== undefined) {
        setTempC(data.tempAvgC);
        if (data.weatherDesc) setWeatherDesc(data.weatherDesc);
      }
    }
  };

  useEffect(() => {
    if (paramGarmentId) {
      setTab("activate_unworn");
      setSelectedAnchorId(paramGarmentId);
    }
  }, [paramGarmentId]);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadWeather(day);
  }, [day]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const isAnchorMode = Boolean(selectedAnchorId && paramGarmentId === selectedAnchorId);
      const payload =
        tab === "activate_unworn"
          ? {
              mode: isAnchorMode ? "anchor_item" : "activate_unworn",
              anchorGarmentId: selectedAnchorId || undefined,
              occasion,
              temperatureC: tempC,
              weatherDesc,
              extraPrompt,
            }
          : {
              mode: "daily",
              occasion,
              temperatureC: tempC,
              weatherDesc,
              extraPrompt,
            };

      const res = await fetch("/api/outfits/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "搭配生成失败");
        return;
      }
      setOutfits((prev) => [...(data.outfits ?? []), ...prev]);
      setExtraPrompt("");
    } catch {
      setError("请求中断，请检查 Mac 本地服务是否正在运行。");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Control Card */}
      <section className="rounded-3xl border border-[#E5E0D8] bg-white p-4 shadow-2xs sm:p-5">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F7F5F0] p-1">
          <button
            type="button"
            onClick={() => setTab("activate_unworn")}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              tab === "activate_unworn"
                ? "bg-[#1C1B19] text-[#F7F5F0] shadow-xs"
                : "text-[#6E6961]"
            }`}
          >
            盘活闲置单品
          </button>
          <button
            type="button"
            onClick={() => setTab("daily")}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              tab === "daily"
                ? "bg-[#1C1B19] text-[#F7F5F0] shadow-xs"
                : "text-[#6E6961]"
            }`}
          >
            今日 / 明日穿搭
          </button>
        </div>

        {/* Mode 1: Activate Unworn */}
        {tab === "activate_unworn" && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#1C1B19]">选一件想盘活的主角单品</p>
              {allActive.length > 0 && (
                <select
                  value={selectedAnchorId}
                  onChange={(e) => setSelectedAnchorId(e.target.value)}
                  className="max-w-[55%] rounded-lg border border-[#E5E0D8] bg-[#F7F5F0] px-2 py-1 text-[11px] text-[#1C1B19]"
                >
                  <option value="">让 AI 自动挑最久没穿的</option>
                  {allActive.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}（穿 {g.wear_count} 次）
                    </option>
                  ))}
                </select>
              )}
            </div>

            {idleCandidates.length > 0 ? (
              <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
                {idleCandidates.map((g) => {
                  const selected = selectedAnchorId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedAnchorId(selected ? "" : g.id)}
                      className={`w-24 shrink-0 rounded-2xl border p-2 text-center transition ${
                        selected
                          ? "border-[#8B5E3C] bg-[#8B5E3C]/10 ring-1 ring-[#8B5E3C]"
                          : "border-[#E5E0D8] bg-[#F7F5F0]"
                      }`}
                    >
                      <img
                        src={garmentImageUrl(g)}
                        alt={g.name}
                        className="mx-auto h-16 w-16 object-contain cutout-shadow"
                      />
                      <p className="mt-1 line-clamp-1 text-[11px] font-medium text-[#1C1B19]">
                        {g.name}
                      </p>
                      <p className="text-[10px] text-[#8B5E3C]">
                        {g.wear_count === 0 ? "从未穿过" : `仅穿 ${g.wear_count} 次`}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-2xl bg-[#F7F5F0] px-4 py-3 text-xs text-[#6E6961]">
                <span>衣橱里还没有已识别的可用单品</span>
                <Link href="/add" className="font-medium text-[#8B5E3C] underline">
                  去录入 →
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Weather & Day Toggle (both modes benefit, primary in Daily) */}
        <div className="mt-4 space-y-2.5 rounded-2xl bg-[#F7F5F0] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1C1B19]">
              <CloudSun className="h-4 w-4 text-[#8B5E3C]" />
              <span>{day === "tomorrow" ? "明天" : "今天"}气温与天气</span>
              {weather?.available && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-[#2F4538]">
                  {weather.city} {weather.tempMinC}~{weather.tempMaxC}℃ {weather.weatherDesc}
                </span>
              )}
            </div>
            <div className="inline-flex rounded-full border border-[#E5E0D8] bg-white p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setDay("today")}
                className={`rounded-full px-2.5 py-0.5 ${
                  day === "today" ? "bg-[#1C1B19] text-white" : "text-[#6E6961]"
                }`}
              >
                今天
              </button>
              <button
                type="button"
                onClick={() => setDay("tomorrow")}
                className={`rounded-full px-2.5 py-0.5 ${
                  day === "tomorrow" ? "bg-[#1C1B19] text-white" : "text-[#6E6961]"
                }`}
              >
                明天
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {TEMP_PRESETS.map((p) => (
              <button
                key={p.temp}
                type="button"
                onClick={() => setTempC(p.temp)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  matchTempPreset(tempC) === p.temp
                    ? "bg-[#1C1B19] text-[#F7F5F0]"
                    : "bg-white text-[#6E6961]"
                }`}
              >
                {p.label}
              </button>
            ))}
            {WEATHER_PRESETS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWeatherDesc(w)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  weatherDesc === w
                    ? "bg-[#8B5E3C] text-white"
                    : "bg-white text-[#6E6961]"
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {/* Occasion + Extra note */}
        <div className="mt-3 space-y-2.5">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {OCCASIONS.map((occ) => (
              <button
                key={occ}
                type="button"
                onClick={() => setOccasion(occ)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                  occasion === occ
                    ? "bg-[#2F4538] text-white"
                    : "border border-[#E5E0D8] bg-white text-[#6E6961]"
                }`}
              >
                {occ}
              </button>
            ))}
          </div>

          <input
            value={extraPrompt}
            onChange={(e) => setExtraPrompt(e.target.value)}
            placeholder="补充一句临时想法（可选）：如“明天想稍微正式一点”“想试试大胆配色”"
            className="w-full rounded-xl border border-[#E5E0D8] bg-[#F7F5F0]/50 px-3.5 py-2 text-xs text-[#1C1B19] focus:border-[#8B5E3C] focus:outline-none"
          />

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1C1B19] px-5 py-3 text-sm font-medium text-[#F7F5F0] transition hover:bg-[#312F2C] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4 text-[#D8B48A]" />
            {generating
              ? "AI 造型师正在翻看你的衣橱并构思搭配（约 5–15 秒）…"
              : tab === "activate_unworn"
              ? "100% 现有衣橱 · 生成创意盘活方案"
              : `生成${day === "tomorrow" ? "明日" : "今日"} Lookbook 方案`}
          </button>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}
        </div>
      </section>

      {/* Lookbook Feed */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#1C1B19]">Lookbook 方案库</h2>
            <p className="text-[11px] text-[#6E6961]">
              网页一键生成与 Antigravity App 对话生成的搭配会实时汇集在这里
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D8] bg-white px-3 py-1.5 text-xs text-[#6E6961]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            刷新
          </button>
        </div>

        {loading ? (
          <div className="h-96 animate-pulse rounded-3xl bg-[#E5E0D8]/50" />
        ) : outfits.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#E5E0D8] bg-white/75 px-6 py-12 text-center">
            <Shirt className="mx-auto h-8 w-8 text-[#8B5E3C]/70" />
            <p className="mt-3 text-sm font-medium text-[#1C1B19]">还没有生成的 Lookbook 方案</p>
            <p className="mt-1 text-xs text-[#6E6961]">
              先录入至少 1 件上装和 1 件下装，点击上方按钮，AI 会 100% 用你真实的衣服拼出创意搭配。
            </p>
            <Link
              href="/add"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#F7F5F0]"
            >
              <Plus className="h-3.5 w-3.5" />
              去录入衣服
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {outfits.map((o) => (
              <OutfitCard
                key={o.id}
                outfit={o}
                onUpdated={(updated) =>
                  setOutfits((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
                }
                onDeleted={(id) => setOutfits((prev) => prev.filter((x) => x.id !== id))}
                onWearLogged={() => void loadData()}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="h-80 animate-pulse rounded-3xl bg-[#E5E0D8]/50" />}>
      <OutfitStudioInner />
    </Suspense>
  );
}
