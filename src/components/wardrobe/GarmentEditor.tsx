"use client";

import { useState } from "react";
import {
  GARMENT_CATEGORIES,
  GARMENT_FITS,
  GARMENT_THICKNESSES,
  SEASONS,
  type Garment,
  type GarmentCategory,
  type GarmentFit,
  type GarmentThickness,
  type Season,
} from "@/lib/domain/types";
import {
  CATEGORY_LABELS,
  FIT_LABELS,
  parseStyleTags,
  SEASON_LABELS,
  THICKNESS_LABELS,
} from "@/lib/ui-labels";

interface GarmentEditorProps {
  garment: Garment;
  onSaved: (updated: Garment) => void;
  submitLabel?: string;
}

export function GarmentEditor({
  garment,
  onSaved,
  submitLabel = "保存修改",
}: GarmentEditorProps) {
  const [name, setName] = useState(garment.name);
  const [category, setCategory] = useState<GarmentCategory>(garment.category);
  const [subcategory, setSubcategory] = useState(garment.subcategory);
  const [primaryColor, setPrimaryColor] = useState(garment.primary_color);
  const [material, setMaterial] = useState(garment.material);
  const [fit, setFit] = useState<GarmentFit>(garment.fit);
  const [thickness, setThickness] = useState<GarmentThickness>(garment.thickness);
  const [seasons, setSeasons] = useState<Season[]>(garment.seasons);
  const [formality, setFormality] = useState(garment.formality);
  const [styleTagsText, setStyleTagsText] = useState(garment.style_tags.join("，"));
  const [userNotes, setUserNotes] = useState(garment.user_notes);
  const [aiSummary, setAiSummary] = useState(garment.ai_summary);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const toggleSeason = (s: Season) => {
    setSeasons((prev) =>
      prev.includes(s)
        ? prev.length > 1
          ? prev.filter((x) => x !== s)
          : prev
        : [...prev, s]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const style_tags = parseStyleTags(styleTagsText);

      const res = await fetch(`/api/garments/${garment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || garment.name,
          category,
          subcategory: subcategory.trim(),
          primary_color: primaryColor.trim(),
          material: material.trim(),
          fit,
          thickness,
          seasons,
          formality,
          style_tags,
          user_notes: userNotes.trim(),
          ai_summary: aiSummary.trim(),
          ai_status: garment.ai_status === "pending" ? "manual" : garment.ai_status,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error ?? "保存失败");
      } else {
        setMessage("已保存");
        onSaved(data.garment);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-medium text-[#6E6961]">单品名称</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm text-[#1C1B19] focus:border-[#8B5E3C] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#6E6961]">品类</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as GarmentCategory)}
            className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
          >
            {GARMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[#6E6961]">主色</label>
          <input
            value={primaryColor}
            onChange={(e) => setPrimaryColor(e.target.value)}
            placeholder="如：藏青、卡其"
            className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#6E6961]">材质</label>
          <input
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            placeholder="如：牛津纺、丹宁、羊毛"
            className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[#6E6961]">细分款式</label>
          <input
            value={subcategory}
            onChange={(e) => setSubcategory(e.target.value)}
            placeholder="如：oxford_shirt、chino"
            className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#6E6961]">版型</label>
          <select
            value={fit}
            onChange={(e) => setFit(e.target.value as GarmentFit)}
            className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
          >
            {GARMENT_FITS.map((f) => (
              <option key={f} value={f}>
                {FIT_LABELS[f]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[#6E6961]">厚薄</label>
          <select
            value={thickness}
            onChange={(e) => setThickness(e.target.value as GarmentThickness)}
            className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
          >
            {GARMENT_THICKNESSES.map((t) => (
              <option key={t} value={t}>
                {THICKNESS_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[#6E6961]">适用季节</label>
        <div className="flex gap-2">
          {SEASONS.map((s) => {
            const active = seasons.includes(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => toggleSeason(s)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-[#1C1B19] text-[#F7F5F0]"
                    : "border border-[#E5E0D8] bg-white text-[#6E6961]"
                }`}
              >
                {SEASON_LABELS[s]}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-[#6E6961]">
          正式度：{formality} / 5（1 运动休闲 → 5 正装）
        </label>
        <input
          type="range"
          min={1}
          max={5}
          value={formality}
          onChange={(e) => setFormality(Number(e.target.value))}
          className="w-full accent-[#8B5E3C]"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-[#6E6961]">风格标签</label>
        <input
          value={styleTagsText}
          onChange={(e) => setStyleTagsText(e.target.value)}
          placeholder="如：Ivy，美式复古，Smart Casual"
          className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-[#6E6961]">
          你的体感备注（照片看不出的细节）
        </label>
        <textarea
          rows={2}
          value={userNotes}
          onChange={(e) => setUserNotes(e.target.value)}
          placeholder="如：偏宽落肩、洗后略缩、实际比照片更偏暖灰"
          className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-[#6E6961]">AI 造型定位摘要</label>
        <textarea
          rows={2}
          value={aiSummary}
          onChange={(e) => setAiSummary(e.target.value)}
          className="w-full rounded-xl border border-[#E5E0D8] bg-[#F7F5F0]/60 px-3 py-2 text-sm focus:border-[#8B5E3C] focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#1C1B19] px-5 py-2.5 text-sm font-medium text-[#F7F5F0] transition hover:bg-[#33312E] disabled:opacity-50"
        >
          {saving ? "保存中…" : submitLabel}
        </button>
        {message && <span className="text-xs text-[#2F4538]">{message}</span>}
      </div>
    </form>
  );
}
