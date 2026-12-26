"use client";

import { useRef, useState } from "react";
import { Camera, Sparkles } from "lucide-react";
import { SKIN_UNDERTONES, type SkinUndertone, type UserProfile } from "@/lib/domain/types";
import { UNDERTONE_LABELS } from "@/lib/ui-labels";

const GOAL_PRESETS = [
  "拉长腿部比例",
  "强化肩部线条",
  "修饰圆肩/溜肩",
  "弱化小腹",
  "显高显利落",
  "修饰假胯宽/大腿",
];

export function ProfileForm({
  initialProfile,
  onUpdated,
}: {
  initialProfile: UserProfile;
  onUpdated: (p: UserProfile) => void;
}) {
  const [heightCm, setHeightCm] = useState(
    initialProfile.height_cm ? String(initialProfile.height_cm) : ""
  );
  const [weightKg, setWeightKg] = useState(
    initialProfile.weight_kg ? String(initialProfile.weight_kg) : ""
  );
  const [bodyShape, setBodyShape] = useState(initialProfile.body_shape);
  const [proportionNotes, setProportionNotes] = useState(initialProfile.proportion_notes);
  const [flatteringGoals, setFlatteringGoals] = useState<string[]>(
    initialProfile.flattering_goals
  );
  const [customGoal, setCustomGoal] = useState("");
  const [undertone, setUndertone] = useState<SkinUndertone>(initialProfile.skin_undertone);
  const [stylePreferences, setStylePreferences] = useState(initialProfile.style_preferences);
  const [dislikes, setDislikes] = useState(initialProfile.dislikes);
  const [city, setCity] = useState(initialProfile.city);
  const [aiAssessment, setAiAssessment] = useState(initialProfile.ai_body_assessment);
  const [refPhotos, setRefPhotos] = useState<string[]>(initialProfile.reference_photo_paths);

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [assessing, setAssessing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const toggleGoal = (goal: string) => {
    setFlatteringGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const addCustomGoal = () => {
    const trimmed = customGoal.trim();
    if (!trimmed) return;
    if (!flatteringGoals.includes(trimmed)) {
      setFlatteringGoals((prev) => [...prev, trimmed]);
    }
    setCustomGoal("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          height_cm: heightCm ? Number(heightCm) : null,
          weight_kg: weightKg ? Number(weightKg) : null,
          body_shape: bodyShape.trim(),
          proportion_notes: proportionNotes.trim(),
          flattering_goals: flatteringGoals,
          skin_undertone: undertone,
          style_preferences: stylePreferences.trim(),
          dislikes: dislikes.trim(),
          city: city.trim(),
          ai_body_assessment: aiAssessment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "保存失败");
      } else {
        setNotice("体型与审美档案已保存，下次搭配将自动生效");
        onUpdated(data.profile);
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/profile", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "上传失败");
      } else {
        setRefPhotos(data.profile.reference_photo_paths ?? []);
        onUpdated(data.profile);
      }
    } finally {
      setUploadingPhoto(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleAssessBody = async () => {
    setAssessing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assess",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "AI 体型评估失败");
      } else {
        const p: UserProfile = data.profile;
        setBodyShape(p.body_shape);
        setProportionNotes(p.proportion_notes);
        setFlatteringGoals(p.flattering_goals);
        setUndertone(p.skin_undertone);
        setAiAssessment(p.ai_body_assessment);
        setNotice("AI 体型与肤色初判完成，你可以随时手动微调");
        onUpdated(p);
      }
    } finally {
      setAssessing(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[#E5E0D8] bg-white p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-editorial text-lg font-semibold text-[#1C1B19]">体型与男装审美档案</h3>
        <span className="text-[11px] text-[#6E6961]">每次出搭配自动注入</span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="mb-1 block text-xs text-[#6E6961]">身高 (cm)</label>
          <input
            type="number"
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            placeholder="176"
            className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[#6E6961]">体重 (kg)</label>
          <input
            type="number"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            placeholder="68"
            className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[#6E6961]">所在城市</label>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="上海 / 北京"
            className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs text-[#6E6961]">身形特征</label>
          <input
            value={bodyShape}
            onChange={(e) => setBodyShape(e.target.value)}
            placeholder="如：标准直筒 H 型、微倒三角、偏瘦窄肩"
            className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[#6E6961]">肤色冷暖</label>
          <select
            value={undertone}
            onChange={(e) => setUndertone(e.target.value as SkinUndertone)}
            className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-sm"
          >
            {SKIN_UNDERTONES.map((u) => (
              <option key={u} value={u}>
                {UNDERTONE_LABELS[u]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-[#6E6961]">肩宽与上下身比例感受</label>
        <input
          value={proportionNotes}
          onChange={(e) => setProportionNotes(e.target.value)}
          placeholder="如：肩宽适中，五五分略想把腰线提一点，大腿微壮"
          className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs text-[#6E6961]">最在意的体型修饰目标</label>
        <div className="flex flex-wrap gap-1.5">
          {[...new Set([...GOAL_PRESETS, ...flatteringGoals])].map((goal) => {
            const active = flatteringGoals.includes(goal);
            return (
              <button
                key={goal}
                type="button"
                onClick={() => toggleGoal(goal)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-[#1C1B19] text-[#F7F5F0]"
                    : "border border-[#E5E0D8] bg-[#F7F5F0]/50 text-[#6E6961]"
                }`}
              >
                {goal}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            value={customGoal}
            onChange={(e) => setCustomGoal(e.target.value)}
            placeholder="添加自定义修饰目标…"
            className="flex-1 rounded-xl border border-[#E5E0D8] px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={addCustomGoal}
            className="rounded-xl border border-[#E5E0D8] px-3 py-1.5 text-xs font-medium text-[#1C1B19]"
          >
            添加
          </button>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-[#6E6961]">审美基调（默认《柴犬绅士》男装逻辑）</label>
        <textarea
          rows={3}
          value={stylePreferences}
          onChange={(e) => setStylePreferences(e.target.value)}
          className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs text-[#6E6961]">雷区 / 明确不喜欢</label>
        <input
          value={dislikes}
          onChange={(e) => setDislikes(e.target.value)}
          placeholder="如：不喜欢紧身铅笔裤、讨厌大 Logo、不想露脚踝"
          className="w-full rounded-xl border border-[#E5E0D8] px-3 py-2 text-sm"
        />
      </div>

      {/* Optional Full-Body Photo AI Assessment */}
      <div className="rounded-xl bg-[#F7F5F0] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#1C1B19]">可选：上传自然光全身参考照让 AI 初判体型</p>
            <p className="text-[11px] text-[#6E6961]">照片仅留在你本机 data/images/profile 目录</p>
          </div>
          <div className="flex gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D8] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1B19]"
            >
              <Camera className="h-3.5 w-3.5" />
              {uploadingPhoto ? "上传中…" : "上传全身照"}
            </button>
            {refPhotos.length > 0 && (
              <button
                type="button"
                disabled={assessing}
                onClick={handleAssessBody}
                className="inline-flex items-center gap-1 rounded-full bg-[#8B5E3C] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {assessing ? "评估中…" : "AI 评估体型"}
              </button>
            )}
          </div>
        </div>

        {refPhotos.length > 0 && (
          <div className="mt-3 flex gap-2">
            {refPhotos.map((p) => (
              <img
                key={p}
                src={`/api/images/${p}`}
                alt="全身参考照"
                className="h-20 w-16 rounded-lg border border-[#E5E0D8] object-cover"
              />
            ))}
          </div>
        )}

        {aiAssessment && (
          <p className="mt-2.5 rounded-lg bg-white/90 p-2.5 text-xs leading-relaxed text-[#1C1B19]">
            {aiAssessment}
          </p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#1C1B19] px-5 py-2.5 text-sm font-medium text-[#F7F5F0] disabled:opacity-50"
        >
          {saving ? "保存中…" : "保存档案"}
        </button>
        {notice && <span className="text-xs text-[#2F4538]">{notice}</span>}
        {error && <span className="text-xs text-red-700">{error}</span>}
      </div>
    </form>
  );
}
