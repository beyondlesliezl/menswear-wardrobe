import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

export type MediaBucket = "originals" | "cutouts" | "profile";

export interface MediaStore {
  saveBuffer(bucket: MediaBucket, filename: string, buf: Buffer): Promise<string>;
  resolveAbsolutePath(relativePath: string): string;
  deleteFile(relativePath: string): Promise<void>;
}

const VALID_BUCKETS = new Set<string>(["originals", "cutouts", "profile"]);

export class LocalMediaStore implements MediaStore {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  private ensureBucket(bucket: MediaBucket): string {
    if (!VALID_BUCKETS.has(bucket)) {
      throw new Error(`Invalid media bucket: ${bucket}`);
    }
    const dir = path.join(this.rootDir, bucket);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  async saveBuffer(bucket: MediaBucket, filename: string, buf: Buffer): Promise<string> {
    const safeName = path.basename(filename);
    if (!safeName || safeName === "." || safeName === "..") {
      throw new Error(`Invalid media filename: ${filename}`);
    }
    const bucketDir = this.ensureBucket(bucket);
    const absPath = path.join(bucketDir, safeName);
    await fsp.writeFile(absPath, buf);
    return `${bucket}/${safeName}`;
  }

  resolveAbsolutePath(relativePath: string): string {
    if (!relativePath || relativePath.includes("\0")) {
      throw new Error("Invalid media path");
    }
    const normalized = path.posix.normalize(relativePath.replaceAll("\\", "/"));
    if (
      normalized.startsWith("/") ||
      normalized.startsWith("..") ||
      normalized.includes("/../")
    ) {
      throw new Error(`Path traversal rejected: ${relativePath}`);
    }
    const parts = normalized.split("/");
    if (parts.length !== 2 || !VALID_BUCKETS.has(parts[0])) {
      throw new Error(`Disallowed media path: ${relativePath}`);
    }
    const abs = path.resolve(this.rootDir, parts[0], parts[1]);
    if (!abs.startsWith(this.rootDir + path.sep)) {
      throw new Error(`Resolved path outside media root: ${relativePath}`);
    }
    return abs;
  }

  async deleteFile(relativePath: string): Promise<void> {
    const abs = this.resolveAbsolutePath(relativePath);
    try {
      await fsp.unlink(abs);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err;
      }
    }
  }
}
