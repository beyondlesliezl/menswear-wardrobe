import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { getStorage } from "@/lib/storage/index";

const PatchSettingsSchema = z.object({
  tag_model: z.string().max(120).optional(),
  style_model: z.string().max(120).optional(),
});

export async function GET(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { repo } = getStorage();
  return NextResponse.json({ settings: repo.getSettings() });
}

export async function PATCH(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const raw = await req.json();
    const parsed = PatchSettingsSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "模型设置参数无效", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const { repo } = getStorage();
    const settings = repo.updateSettings(parsed.data);
    return NextResponse.json({ settings });
  } catch (err) {
    return handleApiError(err);
  }
}
