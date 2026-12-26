import fsp from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { checkOptionalPasscode } from "@/lib/auth/optional-passcode";
import { getStorage } from "@/lib/storage/index";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const denied = checkOptionalPasscode(req);
  if (denied) return denied;

  const { path: segments } = await context.params;
  const relPath = segments.join("/");

  const { media } = getStorage();
  let absPath: string;
  try {
    absPath = media.resolveAbsolutePath(relPath);
  } catch {
    return NextResponse.json({ error: "非法图片路径" }, { status: 400 });
  }

  try {
    const buf = await fsp.readFile(absPath);
    const ext = path.extname(absPath).toLowerCase();
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": MIME_MAP[ext] ?? "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return NextResponse.json({ error: "图片不存在" }, { status: 404 });
    }
    return NextResponse.json({ error: "读取图片失败" }, { status: 500 });
  }
}
