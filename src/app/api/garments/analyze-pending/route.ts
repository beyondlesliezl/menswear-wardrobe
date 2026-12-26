import { NextResponse, type NextRequest } from "next/server";
import { analyzeGarmentSingleFlight } from "@/lib/ai/analyze-coordinator";
import { AIProviderError } from "@/lib/ai/provider";
import { handleApiError } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { getStorage } from "@/lib/storage/index";

const MAX_BATCH_PER_REQUEST = 10;

export async function POST(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const body = (await req.json().catch(() => ({}))) as { modelOverride?: string };
    const { repo } = getStorage();
    const allPending = repo.listGarments({ aiStatus: "pending" });

    if (allPending.length === 0) {
      return NextResponse.json({ analyzed: [], failed: [], skipped: 0, total: 0, remainingCount: 0 });
    }

    const batch = allPending.slice(0, MAX_BATCH_PER_REQUEST);
    const analyzed = [];
    const failed: Array<{ id: string; error: string }> = [];
    let skipped = 0;

    for (const item of batch) {
      try {
        const res = await analyzeGarmentSingleFlight(item.id, {
          modelOverride: body.modelOverride,
          onlyIfPending: true,
        });
        if (res.skipped || res.deduped) {
          skipped++;
        } else if (res.garment) {
          analyzed.push(res.garment);
        }
      } catch (err) {
        if (
          err instanceof AIProviderError &&
          (err.code === "AGY_NOT_INSTALLED" || err.code === "AGY_NOT_AUTHENTICATED")
        ) {
          if (analyzed.length === 0) {
            throw err;
          }
          failed.push({ id: item.id, error: err.message });
          break;
        }
        failed.push({
          id: item.id,
          error: err instanceof Error ? err.message : "识别失败",
        });
      }
    }

    const remainingCount = repo.listGarments({ aiStatus: "pending" }).length;
    if (analyzed.length === 0 && skipped === 0 && failed.length > 0) {
      return NextResponse.json(
        {
          error: failed[0].error,
          analyzed,
          failed,
          skipped,
          total: batch.length,
          remainingCount,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      analyzed,
      failed,
      skipped,
      total: batch.length,
      remainingCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
