import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import {
  AI_STATUSES,
  GARMENT_CATEGORIES,
  GARMENT_FITS,
  GARMENT_STATUSES,
  GARMENT_THICKNESSES,
  SEASONS,
} from "@/lib/domain/types";
import { getStorage } from "@/lib/storage/index";

const PatchGarmentSchema = z.object({
  name: z.string().min(1).optional(),
  category: z.enum(GARMENT_CATEGORIES).optional(),
  subcategory: z.string().optional(),
  primary_color: z.string().optional(),
  secondary_colors: z.array(z.string()).optional(),
  pattern: z.string().optional(),
  material: z.string().optional(),
  fit: z.enum(GARMENT_FITS).optional(),
  thickness: z.enum(GARMENT_THICKNESSES).optional(),
  seasons: z.array(z.enum(SEASONS)).min(1).optional(),
  formality: z.number().int().min(1).max(5).optional(),
  style_tags: z.array(z.string()).optional(),
  user_notes: z.string().optional(),
  ai_summary: z.string().optional(),
  use_cutout: z.boolean().optional(),
  status: z.enum(GARMENT_STATUSES).optional(),
  ai_status: z.enum(AI_STATUSES).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { id } = await context.params;
  const { repo } = getStorage();
  const garment = repo.getGarment(id);
  if (!garment) {
    return NextResponse.json({ error: "单品不存在" }, { status: 404 });
  }
  const relatedOutfits = repo
    .listOutfits(100)
    .filter((o) => o.garment_ids.includes(id));

  return NextResponse.json({ garment, relatedOutfits });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const raw = await req.json();
    const parsed = PatchGarmentSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "更新字段校验失败", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { repo } = getStorage();
    const updated = repo.updateGarment(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "单品不存在" }, { status: 404 });
    }
    return NextResponse.json({ garment: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { id } = await context.params;
  const { repo, media } = getStorage();
  const existing = repo.getGarment(id);
  if (!existing) {
    return NextResponse.json({ error: "单品不存在" }, { status: 404 });
  }
  repo.deleteGarment(id);
  await media.deleteFile(existing.original_image_path).catch(() => undefined);
  if (existing.cutout_image_path) {
    await media.deleteFile(existing.cutout_image_path).catch(() => undefined);
  }
  return NextResponse.json({ deleted: true });
}
