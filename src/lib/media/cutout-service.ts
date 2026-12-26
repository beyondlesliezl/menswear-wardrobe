import { execFile } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { MediaBucket, MediaStore } from "../storage/media-store.ts";
import { DEFAULT_WARDROBE_HOME, resolveWardrobeHome } from "../storage/index.ts";

const execFileAsync = promisify(execFile);

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export interface ProcessedImageResult {
  originalImagePath: string;
  cutoutImagePath: string | null;
  useCutout: boolean;
  warning?: string;
}

interface CutoutHelperJson {
  originalWidth: number;
  originalHeight: number;
  cutoutSuccess: boolean;
  cutoutWidth?: number | null;
  cutoutHeight?: number | null;
  reason?: string | null;
}

function sanitizeExt(ext: string): string {
  const lower = ext.trim().toLowerCase();
  return /^\.[a-z0-9]{1,5}$/.test(lower) ? lower : ".jpg";
}

function resolveCutoutBinary(explicitPath?: string): string {
  if (explicitPath) return explicitPath;
  const fromHome = path.join(resolveWardrobeHome(), "bin", "cutout");
  if (fs.existsSync(fromHome)) return fromHome;
  return path.join(DEFAULT_WARDROBE_HOME, "bin", "cutout");
}

export async function processUploadedImage(
  rawBuffer: Buffer,
  originalExt: string,
  media: MediaStore,
  garmentId: string,
  opts: {
    binaryPath?: string;
    timeoutMs?: number;
    bucket?: Extract<MediaBucket, "originals" | "profile">;
    skipCutout?: boolean;
  } = {}
): Promise<ProcessedImageResult> {
  const binaryPath = resolveCutoutBinary(opts.binaryPath);
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const bucket = opts.bucket ?? "originals";
  const skipCutout = opts.skipCutout ?? false;
  const safeExt = sanitizeExt(originalExt);

  if (!fs.existsSync(binaryPath)) {
    const saved = await media.saveBuffer(bucket, `${garmentId}${safeExt}`, rawBuffer);
    return {
      originalImagePath: saved,
      cutoutImagePath: null,
      useCutout: false,
      warning: "本地抠图工具未编译（可运行 npm run build:cutout），已保存原图。",
    };
  }

  const workDir = await fsp.mkdtemp(path.join(os.tmpdir(), "wardrobe-cutout-"));
  const inputPath = path.join(workDir, `input${safeExt}`);
  const normPath = path.join(workDir, `${garmentId}.jpg`);
  const cutoutPath = path.join(workDir, `${garmentId}.png`);

  try {
    await fsp.writeFile(inputPath, rawBuffer);
    const { stdout } = await execFileAsync(binaryPath, [inputPath, normPath, cutoutPath], {
      timeout: timeoutMs,
      maxBuffer: 2 * 1024 * 1024,
    });

    let parsed: CutoutHelperJson | null = null;
    try {
      parsed = JSON.parse(stdout.trim()) as CutoutHelperJson;
    } catch {
      parsed = null;
    }

    if (fs.existsSync(normPath)) {
      const normBuf = await fsp.readFile(normPath);
      const originalImagePath = await media.saveBuffer(bucket, `${garmentId}.jpg`, normBuf);

      if (!skipCutout && parsed?.cutoutSuccess && fs.existsSync(cutoutPath)) {
        const cutoutBuf = await fsp.readFile(cutoutPath);
        const cutoutImagePath = await media.saveBuffer("cutouts", `${garmentId}.png`, cutoutBuf);
        return {
          originalImagePath,
          cutoutImagePath,
          useCutout: true,
        };
      }

      return {
        originalImagePath,
        cutoutImagePath: null,
        useCutout: false,
        warning: skipCutout
          ? undefined
          : parsed?.reason ?? "未检测到明确主体，已保留规范化原图。",
      };
    }

    const fallbackSaved = await media.saveBuffer(bucket, `${garmentId}${safeExt}`, rawBuffer);
    return {
      originalImagePath: fallbackSaved,
      cutoutImagePath: null,
      useCutout: false,
      warning: "图片规范化未生成输出，已保留原始文件。",
    };
  } catch (err) {
    const fallbackSaved = await media.saveBuffer(bucket, `${garmentId}${safeExt}`, rawBuffer);
    return {
      originalImagePath: fallbackSaved,
      cutoutImagePath: null,
      useCutout: false,
      warning: `本地抠图降级为原图：${(err as Error).message}`,
    };
  } finally {
    await fsp.rm(workDir, { recursive: true, force: true });
  }
}
