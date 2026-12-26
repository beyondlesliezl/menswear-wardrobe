import fs from "node:fs";
import path from "node:path";
import type { Garment, Outfit, UserProfile, WearLog } from "../domain/types.ts";
import { resolveWardrobeHome } from "../storage/index.ts";
import type {
  AnalyzeGapInput,
  AnalyzeGarmentInput,
  AssessBodyInput,
  GenerateOutfitsInput,
} from "./provider.ts";

let cachedSystemPrompt: string | null = null;

export function loadStylistSystemPrompt(homeDir?: string): string {
  const promptPath = path.join(
    homeDir ?? resolveWardrobeHome(),
    "prompts",
    "stylist-system.md"
  );
  if (fs.existsSync(promptPath)) {
    const content = fs.readFileSync(promptPath, "utf8");
    cachedSystemPrompt = content;
    return content;
  }
  return (
    cachedSystemPrompt ??
    "你是一位精通《柴犬绅士》经典男装审美与体型修饰的专属造型师。严格只选用提供衣橱清单中的真实单品 ID。"
  );
}

function summarizeGarmentForPrompt(g: Garment) {
  return {
    id: g.id,
    name: g.name,
    category: g.category,
    subcategory: g.subcategory,
    color: g.secondary_colors.length
      ? `${g.primary_color}（辅色：${g.secondary_colors.join("/")}）`
      : g.primary_color,
    pattern: g.pattern,
    material: g.material,
    fit: g.fit,
    thickness: g.thickness,
    seasons: g.seasons,
    formality: g.formality,
    style_tags: g.style_tags,
    user_notes: g.user_notes,
    ai_summary: g.ai_summary,
    wear_count: g.wear_count,
    last_worn_at: g.last_worn_at,
  };
}

function summarizeProfile(p: UserProfile) {
  return {
    height_cm: p.height_cm,
    weight_kg: p.weight_kg,
    body_shape: p.body_shape,
    proportion_notes: p.proportion_notes,
    flattering_goals: p.flattering_goals,
    skin_undertone: p.skin_undertone,
    style_preferences: p.style_preferences,
    dislikes: p.dislikes,
    ai_body_assessment: p.ai_body_assessment,
  };
}

function summarizeFeedback(logs: WearLog[], wardrobeById: Map<string, Garment>) {
  return logs.slice(0, 10).map((log) => ({
    date: log.worn_date,
    rating: log.rating,
    garments: log.garment_ids.map((id) => wardrobeById.get(id)?.name ?? id),
    note: log.feedback_note,
  }));
}

export function buildGarmentAnalysisPrompt(input: AnalyzeGarmentInput): string {
  return [
    "【只读任务】请使用你的文件读取工具查看下方路径的衣服实拍图，结合用户的体感补充描述，提取男装结构化档案。",
    "严禁修改任何文件或运行任何命令，只输出符合 JSON Schema 的结构化结果。",
    "",
    `图片绝对路径：${input.imageAbsolutePath}`,
    `用户补充备注（照片可能看不出的版型/体感/真实色差）：${input.userNotes?.trim() || "无"}`,
    "",
    "请仔细判断品类（outerwear外套/top上衣衬衫针织/inner内搭T恤背心/bottom下装/footwear鞋履/accessory配饰）、主辅颜色、材质、版型松紧、厚薄、适用季节、正式度（1-5）和男装风格标签，并用 1-2 句中文总结它的搭配潜力。",
  ].join("\n");
}

export function buildOutfitPrompt(
  input: GenerateOutfitsInput,
  correctionFeedback?: string
): string {
  const systemCanon = loadStylistSystemPrompt();
  const activeWardrobe = input.wardrobe.filter(
    (g) => g.status === "active" && g.ai_status !== "pending"
  );
  const byId = new Map(input.wardrobe.map((g) => [g.id, g]));

  const modeInstructions: Record<string, string> = {
    activate_unworn: input.anchorGarment
      ? `【盘活闲置模式】主角单品为 ${input.anchorGarment.id}（${input.anchorGarment.name}）。每一套方案都必须包含 ${input.anchorGarment.id}，请围绕它产出 2~3 套梯度明显不同的方案（稳妥经典 / 进阶层次 / 创意混搭），帮用户把这件长期没穿的单品穿出新意。`
      : "【盘活闲置模式】请优先挑选衣橱里 wear_count 最低或最久没穿的应季单品作为核心，产出 2~3 套梯度明显不同的创意方案。",
    anchor_item: input.anchorGarment
      ? `【指定单品搭配模式】每一套方案都必须包含 ${input.anchorGarment.id}（${input.anchorGarment.name}），请产出 2~3 套不同风格与正式度梯度的组合。`
      : "请基于现有衣橱产出 2~3 套不同梯度的男装搭配。",
    daily:
      "【日常场景穿搭模式】请结合下方温度、天气与场合，产出 2~3 套适合当天穿着、且层次与创意拉开梯度的完整男装搭配。",
    chat_custom: "请结合用户补充要求，基于现有衣橱产出 2~3 套男装搭配。",
  };

  const parts = [
    systemCanon,
    "",
    "=== 本次任务（只读，不要修改文件或运行命令，仅输出 JSON） ===",
    modeInstructions[input.mode] ?? modeInstructions.daily,
    input.occasion ? `目标场合：${input.occasion}` : "目标场合：日常城市通勤 / Smart Casual",
    input.temperatureC !== null && input.temperatureC !== undefined
      ? `目标温度：${input.temperatureC}℃${input.weatherDesc ? `（${input.weatherDesc}）` : ""}`
      : input.weatherDesc
      ? `天气描述：${input.weatherDesc}`
      : "目标温度：春秋常规室温（约 18℃）",
    input.extraPrompt?.trim() ? `用户额外想法：${input.extraPrompt.trim()}` : "",
    "",
    "=== 用户体型与审美档案 ===",
    JSON.stringify(summarizeProfile(input.profile), null, 2),
    "",
    "=== 近期穿着打卡与真实体感反馈（请吸收用户偏好，避开踩雷点） ===",
    JSON.stringify(summarizeFeedback(input.recentFeedback, byId), null, 2),
    "",
    "=== 可用衣橱清单（严格只能从下方 id 中挑选，禁止编造任何库外单品） ===",
    JSON.stringify(activeWardrobe.map(summarizeGarmentForPrompt), null, 2),
  ];

  if (correctionFeedback) {
    parts.push(
      "",
      "=== 上一次输出的校验错误（请务必修正） ===",
      correctionFeedback,
      "请重新生成，确保所有 garment_ids 全部严格命中上方「可用衣橱清单」中的 id，且同一套内无重复 ID。"
    );
  }

  return parts.filter(Boolean).join("\n");
}

export function buildBodyAssessmentPrompt(input: AssessBodyInput): string {
  return [
    "【只读任务】请使用文件读取工具查看用户的自然光全身参考照，结合现有身高体重信息，以专业男装造型顾问的视角做一次客观、友善、实用的体型与肤色冷暖评估。",
    "严禁修改文件或运行命令，仅输出符合 JSON Schema 的结构化结果。",
    "",
    `参考照片绝对路径列表：\n${input.photoAbsolutePaths.map((p) => `- ${p}`).join("\n")}`,
    `当前档案信息：${JSON.stringify(summarizeProfile(input.profile))}`,
    "",
    "请重点从男装选款与比例修饰角度出发（肩线、腰线、裤型长度、冷暖肤色配色建议），避免身材焦虑表述，强调如何通过版型与搭配扬长避短。",
  ].join("\n");
}

export function buildGapAnalysisPrompt(input: AnalyzeGapInput): string {
  const systemCanon = loadStylistSystemPrompt();
  const activeWardrobe = input.wardrobe.filter((g) => g.status === "active");
  const byId = new Map(input.wardrobe.map((g) => [g.id, g]));
  const outfitItems = input.outfit.garment_ids.map((id) => {
    const g = byId.get(id);
    return g ? `${g.id}: ${g.name}（${g.primary_color}/${g.material}/${g.fit}）` : id;
  });

  return [
    systemCanon,
    "",
    "=== 按需衣橱补缺分析（只读，仅输出 JSON） ===",
    "用户主动询问：围绕当前这套搭配与现有整个衣橱，如果只精简添置 1~2 件高复用度单品，最缺什么？",
    `当前参考搭配「${input.outfit.title}」包含单品：${outfitItems.join(" + ")}`,
    `用户体型与偏好：${JSON.stringify(summarizeProfile(input.profile))}`,
    `现有衣橱清单（避免推荐已经重复拥有的款式）：${JSON.stringify(activeWardrobe.map(summarizeGarmentForPrompt))}`,
    "",
    "请给出 1~2 条具体、克制、高性价比的补缺建议，明确说明为什么适合用户体型，以及能和现有衣橱里哪些真实单品形成多套新搭法。",
  ].join("\n");
}
