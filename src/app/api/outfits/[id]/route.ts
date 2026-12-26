import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { hydrateOutfit } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { getStorage } from "@/lib/storage/index";

const PatchOutfitSchema = z.object({
  is_favorite: z.boolean().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { id } = await context.params;
  const { repo } = getStorage();
  const outfit = repo.getOutfit(id);
  if (!outfit) {
    return NextResponse.json({ error: "搭配方案不存在" }, { status: 404 });
  }
  const byId = new Map(repo.listGarments().map((g) => [g.id, g]));
  return NextResponse.json({ outfit: hydrateOutfit(outfit, byId) });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { id } = await context.params;
  const raw = await req.json().catch(() => ({}));
  const parsed = PatchOutfitSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "参数错误" }, { status: 400 });
  }
  const { repo } = getStorage();
  const updated = repo.updateOutfit(id, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: "搭配方案不存在" }, { status: 404 });
  }
  const byId = new Map(repo.listGarments().map((g) => [g.id, g]));
  return NextResponse.json({ outfit: hydrateOutfit(updated, byId) });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { id } = await context.params;
  const { repo } = getStorage();
  const ok = repo.deleteOutfit(id);
  if (!ok) {
    return NextResponse.json({ error: "搭配方案不存在" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
