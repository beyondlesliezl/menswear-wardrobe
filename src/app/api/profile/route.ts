import crypto from "node:crypto";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAIProvider } from "@/lib/ai/index";
import { handleApiError } from "@/lib/api-helpers";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { SKIN_UNDERTONES } from "@/lib/domain/types";
import { MAX_UPLOAD_BYTES, processUploadedImage } from "@/lib/media/cutout-service";
import { getStorage } from "@/lib/storage/index";

const UpdateProfileSchema = z.object({
  height_cm: z.number().min(100).max(240).nullable().optional(),
  weight_kg: z.number().min(30).max(200).nullable().optional(),
  body_shape: z.string().optional(),
  proportion_notes: z.string().optional(),
  flattering_goals: z.array(z.string()).optional(),
  skin_undertone: z.enum(SKIN_UNDERTONES).optional(),
  style_preferences: z.string().optional(),
  dislikes: z.string().optional(),
  city: z.string().optional(),
  reference_photo_paths: z.array(z.string()).optional(),
  ai_body_assessment: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { repo } = getStorage();
  return NextResponse.json({ profile: repo.getProfile() });
}

export async function PATCH(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const raw = await req.json();
    const parsed = UpdateProfileSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "档案参数格式有误", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const { repo } = getStorage();
    const profile = repo.updateProfile(parsed.data);
    return NextResponse.json({ profile });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  try {
    const contentType = req.headers.get("content-type") ?? "";
    const { repo, media } = getStorage();

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      const file = fd.get("file");
      if (!file || !(file instanceof Blob)) {
        return NextResponse.json({ error: "请上传参考全身照" }, { status: 400 });
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "参考照片大小不能超过 25MB", code: "FILE_TOO_LARGE" },
          { status: 413 }
        );
      }
      const buf = Buffer.from(await file.arrayBuffer());
      if (buf.length === 0) {
        return NextResponse.json({ error: "上传文件为空" }, { status: 400 });
      }
      if (buf.length > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "参考照片大小不能超过 25MB", code: "FILE_TOO_LARGE" },
          { status: 413 }
        );
      }
      const name = "name" in file && typeof file.name === "string" ? file.name : "body.jpg";
      const ext = path.extname(name) || ".jpg";
      const refId = `ref_${crypto.randomUUID().slice(0, 10)}`;
      const processed = await processUploadedImage(buf, ext, media, refId, {
        bucket: "profile",
        skipCutout: true,
      });
      const rel = processed.originalImagePath;
      const current = repo.getProfile();
      const combined = [...current.reference_photo_paths, rel];
      const evicted = combined.length > 3 ? combined.slice(0, combined.length - 3) : [];
      const nextPaths = combined.slice(-3);
      const profile = repo.updateProfile({ reference_photo_paths: nextPaths });
      for (const oldPath of evicted) {
        await media.deleteFile(oldPath).catch(() => undefined);
      }
      return NextResponse.json({ profile, uploadedPath: rel }, { status: 201 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      modelOverride?: string;
    };
    if (body.action === "assess") {
      const current = repo.getProfile();
      if (current.reference_photo_paths.length === 0) {
        return NextResponse.json(
          { error: "请先上传 1~2 张自然光全身参考照再进行 AI 体型评估。" },
          { status: 400 }
        );
      }
      const absPaths = current.reference_photo_paths.map((p) => media.resolveAbsolutePath(p));
      const provider = getAIProvider();
      const effectiveModel =
        body.modelOverride?.trim() || repo.getSettings().style_model.trim() || undefined;
      const assessment = await provider.assessBody({
        photoAbsolutePaths: absPaths,
        profile: current,
        modelOverride: effectiveModel,
      });

      const profile = repo.updateProfile({
        body_shape: assessment.body_shape,
        proportion_notes: assessment.proportion_notes,
        flattering_goals:
          current.flattering_goals.length > 0
            ? current.flattering_goals
            : assessment.flattering_goals,
        skin_undertone: assessment.skin_undertone,
        ai_body_assessment: assessment.ai_body_assessment,
      });
      return NextResponse.json({ profile, assessment });
    }

    return NextResponse.json({ error: "不支持的操作" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
