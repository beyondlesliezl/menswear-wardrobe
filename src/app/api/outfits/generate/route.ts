import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAIProvider } from "@/lib/ai/index";
import { handleApiError, hydrateOutfit } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { OUTFIT_MODES } from "@/lib/domain/types";
import { checkWardrobeReadiness, validateOutfitGarments } from "@/lib/domain/validator";
import { getStorage } from "@/lib/storage/index";

const GenerateRequestSchema = z.object({
  mode: z.enum(OUTFIT_MODES).default("daily"),
  anchorGarmentId: z.string().optional(),
  occasion: z.string().optional(),
  temperatureC: z.number().nullable().optional(),
  weatherDesc: z.string().nullable().optional(),
  extraPrompt: z.string().optional(),
  modelOverride: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const raw = await req.json().catch(() => ({}));
    const parsed = GenerateRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "搭配请求参数格式错误", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const { repo } = getStorage();
    const wardrobe = repo.listGarments();
    const readiness = checkWardrobeReadiness(wardrobe, input.anchorGarmentId);
    if (!readiness.ready) {
      return NextResponse.json(
        {
          error: readiness.reason,
          code: "WARDROBE_NOT_READY",
          missingCategories: readiness.missingCategories,
        },
        { status: 422 }
      );
    }

    const profile = repo.getProfile();
    const recentFeedback = repo.listWearLogs(10);
    const anchorGarment = input.anchorGarmentId
      ? wardrobe.find((g) => g.id === input.anchorGarmentId)
      : undefined;

    const effectiveModel =
      input.modelOverride?.trim() || repo.getSettings().style_model.trim() || undefined;
    const provider = getAIProvider();
    const drafts = await provider.generateOutfits({
      mode: input.mode,
      profile,
      wardrobe,
      recentFeedback,
      anchorGarment,
      occasion: input.occasion,
      temperatureC: input.temperatureC ?? null,
      weatherDesc: input.weatherDesc ?? null,
      extraPrompt: input.extraPrompt,
      modelOverride: effectiveModel,
    });

    // Re-fetch fresh wardrobe after async AI call so concurrent laundry/status changes are respected
    const freshWardrobe = repo.listGarments();
    const byId = new Map(freshWardrobe.map((g) => [g.id, g]));

    // Validate ALL drafts and canonicalize trimmed garment_ids before persisting anything
    const validatedPayloads: Array<{
      draft: (typeof drafts)[number];
      canonicalIds: string[];
    }> = [];
    for (const draft of drafts) {
      const check = validateOutfitGarments(draft.garment_ids, freshWardrobe);
      if (!check.ok) {
        return NextResponse.json(
          {
            error: `拦截到无效单品组合：${check.violations.join("；")}`,
            code: "HALLUCINATION_VALIDATION_FAILED",
          },
          { status: 422 }
        );
      }
      const canonicalIds = check.resolvedGarments.map((g) => g.id);
      if (anchorGarment && !canonicalIds.includes(anchorGarment.id)) {
        return NextResponse.json(
          {
            error: `拦截到未包含主角单品（${anchorGarment.name}）的搭配`,
            code: "HALLUCINATION_VALIDATION_FAILED",
          },
          { status: 422 }
        );
      }
      validatedPayloads.push({ draft, canonicalIds });
    }

    const saved = validatedPayloads.map(({ draft, canonicalIds }) => {
      const created = repo.createOutfit({
        title: draft.title,
        mode: input.mode,
        tier: draft.tier,
        anchor_garment_id: anchorGarment?.id ?? null,
        occasion: input.occasion ?? "",
        temperature_c: input.temperatureC ?? null,
        weather_desc: input.weatherDesc ?? null,
        garment_ids: canonicalIds,
        stylist_rationale: draft.stylist_rationale,
        source: "web_agy",
      });
      return hydrateOutfit(created, byId);
    });

    return NextResponse.json({ outfits: saved }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
