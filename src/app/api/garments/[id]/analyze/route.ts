import { NextResponse, type NextRequest } from "next/server";
import { analyzeGarmentSingleFlight } from "@/lib/ai/analyze-coordinator";
import { handleApiError } from "@/lib/api-helpers";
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
    const body = (await req.json().catch(() => ({}))) as {
      userNotes?: string;
      modelOverride?: string;
      onlyIfPending?: boolean;
    };

    const { repo } = getStorage();
    if (!repo.getGarment(id)) {
      return NextResponse.json({ error: "单品不存在" }, { status: 404 });
    }

    const result = await analyzeGarmentSingleFlight(id, {
      userNotes: body.userNotes,
      modelOverride: body.modelOverride,
      onlyIfPending: Boolean(body.onlyIfPending),
    });

    if (!result.garment) {
      return NextResponse.json({ error: "单品不存在" }, { status: 404 });
    }

    return NextResponse.json({
      garment: result.garment,
      skipped: result.skipped,
      deduped: result.deduped,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
