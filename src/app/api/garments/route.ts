import crypto from "node:crypto";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getAIProvider } from "@/lib/ai/index";
import { handleApiError } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import {
  AI_STATUSES,
  GARMENT_CATEGORIES,
  GARMENT_STATUSES,
  SEASONS,
  type GarmentAiStatus,
  type GarmentCategory,
  type GarmentFilter,
  type GarmentStatus,
  type Season,
} from "@/lib/domain/types";
import { MAX_UPLOAD_BYTES, processUploadedImage } from "@/lib/media/cutout-service";
import { getStorage } from "@/lib/storage/index";

export async function GET(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const sp = req.nextUrl.searchParams;
  const filter: GarmentFilter = {};

  const category = sp.get("category");
  if (category && (GARMENT_CATEGORIES as readonly string[]).includes(category)) {
    filter.category = category as GarmentCategory;
  }
  const status = sp.get("status");
  if (status && (GARMENT_STATUSES as readonly string[]).includes(status)) {
    filter.status = status as GarmentStatus;
  }
  const aiStatus = sp.get("aiStatus");
  if (aiStatus && (AI_STATUSES as readonly string[]).includes(aiStatus)) {
    filter.aiStatus = aiStatus as GarmentAiStatus;
  }
  const season = sp.get("season");
  if (season && (SEASONS as readonly string[]).includes(season)) {
    filter.season = season as Season;
  }
  const sortBy = sp.get("sortBy");
  if (sortBy === "least_worn" || sortBy === "most_worn" || sortBy === "newest") {
    filter.sortBy = sortBy;
  }

  const { repo } = getStorage();
  const garments = repo.listGarments(filter);
  return NextResponse.json({ garments });
}

export async function POST(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ error: "请上传衣物照片（file 字段）" }, { status: 400 });
    }

    const userNotes = String(formData.get("userNotes") ?? "").trim();
    const analyzeNow = String(formData.get("analyzeNow") ?? "false") === "true";
    const modelOverride = String(formData.get("modelOverride") ?? "").trim() || undefined;

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "单张照片大小不能超过 25MB", code: "FILE_TOO_LARGE" },
        { status: 413 }
      );
    }

    const rawBuf = Buffer.from(await file.arrayBuffer());
    if (rawBuf.length === 0) {
      return NextResponse.json({ error: "上传文件为空" }, { status: 400 });
    }
    if (rawBuf.length > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "单张照片大小不能超过 25MB", code: "FILE_TOO_LARGE" },
        { status: 413 }
      );
    }

    const fileName = "name" in file && typeof file.name === "string" ? file.name : "upload.jpg";
    const ext = path.extname(fileName) || ".jpg";
    const garmentId = `g_${crypto.randomUUID().slice(0, 12)}`;

    const { repo, media } = getStorage();
    const processed = await processUploadedImage(rawBuf, ext, media, garmentId);

    let garment = repo.createGarment({
      id: garmentId,
      name: "待识别单品",
      user_notes: userNotes,
      original_image_path: processed.originalImagePath,
      cutout_image_path: processed.cutoutImagePath,
      use_cutout: processed.useCutout,
      status: "active",
      ai_status: "pending",
    });

    if (analyzeNow) {
      const provider = getAIProvider();
      const imageAbs = media.resolveAbsolutePath(garment.original_image_path);
      const effectiveModel = modelOverride || repo.getSettings().tag_model.trim() || undefined;
      const analysis = await provider.analyzeGarment({
        imageAbsolutePath: imageAbs,
        userNotes,
        modelOverride: effectiveModel,
      });
      garment =
        repo.updateGarment(garment.id, {
          ...analysis,
          ai_status: "analyzed",
        }) ?? garment;
    }

    return NextResponse.json(
      { garment, cutoutWarning: processed.warning ?? null },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
