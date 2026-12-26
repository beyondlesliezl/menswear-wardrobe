import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { WEAR_RATINGS } from "@/lib/domain/types";
import { getStorage } from "@/lib/storage/index";
import { formatLocalDate } from "@/lib/ui-labels";

const CreateWearLogSchema = z.object({
  outfit_id: z.string().nullable().optional(),
  garment_ids: z.array(z.string().trim().min(1)).min(1),
  worn_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  rating: z.enum(WEAR_RATINGS).default("love"),
  feedback_note: z.string().max(500).optional(),
});

export async function GET(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const limit = Math.min(100, Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? 20)));
  const { repo } = getStorage();
  return NextResponse.json({ wearLogs: repo.listWearLogs(limit) });
}

export async function POST(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const raw = await req.json();
    const parsed = CreateWearLogSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "穿着记录参数无效", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { repo } = getStorage();
    const uniqueIds = [...new Set(parsed.data.garment_ids)];
    const missingIds = uniqueIds.filter((id) => !repo.getGarment(id));
    if (missingIds.length > 0) {
      return NextResponse.json(
        {
          error: `穿着记录包含不存在的单品 ID：${missingIds.join("、")}`,
          code: "INVALID_GARMENT_IDS",
        },
        { status: 422 }
      );
    }

    const today = formatLocalDate();
    const wearLog = repo.createWearLog({
      outfit_id: parsed.data.outfit_id ?? null,
      garment_ids: uniqueIds,
      worn_date: parsed.data.worn_date ?? today,
      rating: parsed.data.rating,
      feedback_note: parsed.data.feedback_note ?? "",
    });
    return NextResponse.json({ wearLog }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
