import { NextResponse, type NextRequest } from "next/server";
import { getAIProvider } from "@/lib/ai/index";
import { handleApiError, hydrateOutfit } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { getStorage } from "@/lib/storage/index";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { modelOverride?: string };
    const { repo } = getStorage();
    const outfit = repo.getOutfit(id);
    if (!outfit) {
      return NextResponse.json({ error: "搭配方案不存在" }, { status: 404 });
    }

    const wardrobe = repo.listGarments();
    const profile = repo.getProfile();
    const provider = getAIProvider();

    const effectiveModel =
      body.modelOverride?.trim() || repo.getSettings().style_model.trim() || undefined;
    const gapSuggestion = await provider.analyzeGap({
      outfit,
      profile,
      wardrobe,
      modelOverride: effectiveModel,
    });

    const updated = repo.updateOutfit(id, { gap_suggestion: gapSuggestion })!;
    const byId = new Map(wardrobe.map((g) => [g.id, g]));
    return NextResponse.json({ outfit: hydrateOutfit(updated, byId) });
  } catch (err) {
    return handleApiError(err);
  }
}
