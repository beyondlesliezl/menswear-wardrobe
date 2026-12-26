import { describe, expect, it } from "vitest";
import type { Garment, UserProfile, WearLog } from "@/lib/domain/types";
import { AIProviderError } from "@/lib/ai/provider";
import { buildOutfitPrompt } from "@/lib/ai/prompt-builder";
import { AgyCliProvider, type AgyExecResult, type AgyExecRunner } from "@/lib/ai/agy-cli-provider";

const SAMPLE_PROFILE: UserProfile = {
  id: 1,
  height_cm: 175,
  weight_kg: 68,
  body_shape: "倒三角偏直筒",
  proportion_notes: "五五分略偏四六分，希望拉长下身比例",
  flattering_goals: ["拉长腿部比例", "保持肩线利落"],
  skin_undertone: "warm",
  style_preferences: "《柴犬绅士》经典男装审美，偏 Smart Casual 与 Ivy 混搭",
  dislikes: "不喜欢紧身裤",
  city: "上海",
  reference_photo_paths: [],
  ai_body_assessment: "",
  updated_at: "2026-12-25T00:00:00.000Z",
};

const SAMPLE_WARDROBE: Garment[] = [
  {
    id: "g_shirt",
    name: "藏青牛津纺衬衫",
    category: "top",
    subcategory: "oxford_shirt",
    primary_color: "藏青",
    secondary_colors: [],
    pattern: "solid",
    material: "cotton",
    fit: "regular",
    thickness: "medium",
    seasons: ["spring", "autumn"],
    formality: 3,
    style_tags: ["Ivy"],
    user_notes: "领扣很挺",
    ai_summary: "经典美式学院衬衫",
    original_image_path: "originals/g_shirt.jpg",
    cutout_image_path: "cutouts/g_shirt.png",
    use_cutout: true,
    status: "active",
    ai_status: "analyzed",
    wear_count: 0,
    last_worn_at: null,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "g_chino",
    name: "卡其直筒斜纹裤",
    category: "bottom",
    subcategory: "chino",
    primary_color: "卡其",
    secondary_colors: [],
    pattern: "solid",
    material: "twill_cotton",
    fit: "relaxed",
    thickness: "medium",
    seasons: ["spring", "autumn", "winter"],
    formality: 3,
    style_tags: ["Smart Casual"],
    user_notes: "中高腰显腿长",
    ai_summary: "百搭卡其裤",
    original_image_path: "originals/g_chino.jpg",
    cutout_image_path: "cutouts/g_chino.png",
    use_cutout: true,
    status: "active",
    ai_status: "analyzed",
    wear_count: 1,
    last_worn_at: "2026-12-10",
    created_at: "2026-12-02T00:00:00.000Z",
    updated_at: "2026-12-02T00:00:00.000Z",
  },
  {
    id: "g_laundry",
    name: "在洗灰色针织衫",
    category: "top",
    subcategory: "knit",
    primary_color: "浅灰",
    secondary_colors: [],
    pattern: "solid",
    material: "wool",
    fit: "regular",
    thickness: "medium",
    seasons: ["autumn", "winter"],
    formality: 3,
    style_tags: [],
    user_notes: "",
    ai_summary: "",
    original_image_path: "originals/g_laundry.jpg",
    cutout_image_path: null,
    use_cutout: false,
    status: "in_laundry",
    ai_status: "analyzed",
    wear_count: 0,
    last_worn_at: null,
    created_at: "2026-12-03T00:00:00.000Z",
    updated_at: "2026-12-03T00:00:00.000Z",
  },
];

const SAMPLE_FEEDBACK: WearLog[] = [
  {
    id: "w_1",
    outfit_id: null,
    garment_ids: ["g_shirt", "g_chino"],
    worn_date: "2026-12-10",
    rating: "love",
    feedback_note: "衬衫全塞配中高腰卡其裤比例很棒，袖口卷两圈最利落",
    created_at: "2026-12-10T10:00:00.000Z",
  },
];

function envelope(structured: unknown): AgyExecResult {
  return {
    stdout: JSON.stringify({
      status: "SUCCESS",
      response: JSON.stringify(structured),
      structured_output: structured,
      duration_seconds: 3.2,
    }),
    stderr: "",
    exitCode: 0,
  };
}

describe("Prompt builder & AgyCliProvider", () => {
  it("injects profile, compact active wardrobe IDs, and recent wear feedback into outfit prompt", () => {
    const prompt = buildOutfitPrompt({
      mode: "activate_unworn",
      profile: SAMPLE_PROFILE,
      wardrobe: SAMPLE_WARDROBE,
      recentFeedback: SAMPLE_FEEDBACK,
      anchorGarment: SAMPLE_WARDROBE[0],
      occasion: "通勤",
      temperatureC: 16,
      weatherDesc: "阴",
    });

    expect(prompt).toContain("柴犬绅士");
    expect(prompt).toContain("g_shirt");
    expect(prompt).toContain("g_chino");
    expect(prompt).not.toContain("g_laundry");
    expect(prompt).toContain("袖口卷两圈最利落");
    expect(prompt).toContain("拉长腿部比例");
  });

  it("parses structured_output from agy JSON envelope for garment analysis", async () => {
    let capturedArgs: string[] = [];
    const runner: AgyExecRunner = async (_bin, args) => {
      capturedArgs = args;
      return envelope({
        name: "藏青牛津纺衬衫",
        category: "top",
        subcategory: "oxford_shirt",
        primary_color: "藏青",
        secondary_colors: [],
        pattern: "solid",
        material: "牛津纺棉",
        fit: "regular",
        thickness: "medium",
        seasons: ["spring", "autumn"],
        formality: 3,
        style_tags: ["Ivy", "Smart Casual"],
        ai_summary: "领型硬挺的美式经典衬衫，可单穿也可做内搭。",
      });
    };

    const provider = new AgyCliProvider({ runner });
    const res = await provider.analyzeGarment({
      imageAbsolutePath: "/tmp/shirt.jpg",
      userNotes: "领子很挺，偏宽松",
    });

    expect(res.name).toBe("藏青牛津纺衬衫");
    expect(res.category).toBe("top");
    expect(capturedArgs).toContain("--output-format");
    expect(capturedArgs).toContain("json");
    expect(capturedArgs).toContain("--json-schema");
  });

  it("retries once with explicit violation feedback on hallucinated or in_laundry garment_id, and throws if retry still fails", async () => {
    let calls = 0;
    const promptsSeen: string[] = [];

    const recoveringRunner: AgyExecRunner = async (_bin, args) => {
      calls++;
      const pIdx = args.indexOf("-p");
      promptsSeen.push(args[pIdx + 1] ?? "");

      if (calls === 1) {
        return envelope({
          outfits: [
            {
              title: "含幻觉单品的搭配",
              tier: "classic_safe",
              garment_ids: ["g_shirt", "g_fake_999"],
              stylist_rationale: {
                overall_concept: "x",
                body_shape_fit: "y",
                color_and_texture: "z",
                styling_tips: ["tip"],
              },
            },
          ],
        });
      }
      return envelope({
        outfits: [
          {
            title: "修正后的真实衣橱搭配",
            tier: "classic_safe",
            garment_ids: ["g_shirt", "g_chino"],
            stylist_rationale: {
              overall_concept: "深浅经典牛津纺配卡其",
              body_shape_fit: "中高腰显腿长",
              color_and_texture: "棉质与斜纹棉硬挺呼应",
              styling_tips: ["半塞衣角"],
            },
          },
        ],
      });
    };

    const provider = new AgyCliProvider({ runner: recoveringRunner });
    const outfits = await provider.generateOutfits({
      mode: "daily",
      profile: SAMPLE_PROFILE,
      wardrobe: SAMPLE_WARDROBE,
      recentFeedback: SAMPLE_FEEDBACK,
      occasion: "通勤",
    });

    expect(calls).toBe(2);
    expect(promptsSeen[1]).toContain("g_fake_999");
    expect(outfits[0].garment_ids).toEqual(["g_shirt", "g_chino"]);

    const alwaysHallucinatingRunner: AgyExecRunner = async () =>
      envelope({
        outfits: [
          {
            title: "永远幻觉",
            tier: "creative_mix",
            garment_ids: ["g_shirt", "g_laundry"],
            stylist_rationale: {
              overall_concept: "x",
              body_shape_fit: "y",
              color_and_texture: "z",
              styling_tips: [],
            },
          },
        ],
      });

    const failingProvider = new AgyCliProvider({ runner: alwaysHallucinatingRunner });
    await expect(
      failingProvider.generateOutfits({
        mode: "daily",
        profile: SAMPLE_PROFILE,
        wardrobe: SAMPLE_WARDROBE,
        recentFeedback: [],
      })
    ).rejects.toMatchObject({
      name: "AIProviderError",
      code: "HALLUCINATION_VALIDATION_FAILED",
    });
  });

  it("serializes concurrent calls and maps missing binary, unauthenticated, and timeout errors", async () => {
    let inFlight = 0;
    let maxInFlight = 0;

    const slowRunner: AgyExecRunner = async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 30));
      inFlight--;
      return envelope({
        name: "单品",
        category: "top",
        subcategory: "",
        primary_color: "灰",
        secondary_colors: [],
        pattern: "solid",
        material: "棉",
        fit: "regular",
        thickness: "medium",
        seasons: ["spring"],
        formality: 3,
        style_tags: [],
        ai_summary: "摘要",
      });
    };

    const queuedProvider = new AgyCliProvider({ runner: slowRunner });
    await Promise.all([
      queuedProvider.analyzeGarment({ imageAbsolutePath: "/tmp/a.jpg" }),
      queuedProvider.analyzeGarment({ imageAbsolutePath: "/tmp/b.jpg" }),
    ]);
    expect(maxInFlight).toBe(1);

    const notInstalled = new AgyCliProvider({
      runner: async () => {
        const e = Object.assign(new Error("spawn agy ENOENT"), { code: "ENOENT" });
        throw e;
      },
    });
    await expect(
      notInstalled.analyzeGarment({ imageAbsolutePath: "/tmp/a.jpg" })
    ).rejects.toThrow(AIProviderError);
    await expect(
      notInstalled.analyzeGarment({ imageAbsolutePath: "/tmp/a.jpg" })
    ).rejects.toMatchObject({ code: "AGY_NOT_INSTALLED" });

    const unauth = new AgyCliProvider({
      runner: async () => ({
        stdout: "",
        stderr: "Error: authentication required. Run agy login.",
        exitCode: 1,
      }),
    });
    await expect(
      unauth.analyzeGarment({ imageAbsolutePath: "/tmp/a.jpg" })
    ).rejects.toMatchObject({ code: "AGY_NOT_AUTHENTICATED" });

    const timedOut = new AgyCliProvider({
      runner: async () => {
        const e = Object.assign(new Error("timed out"), { killed: true, signal: "SIGTERM" });
        throw e;
      },
    });
    await expect(
      timedOut.analyzeGarment({ imageAbsolutePath: "/tmp/a.jpg" })
    ).rejects.toMatchObject({ code: "AGY_TIMEOUT" });
  });
});
