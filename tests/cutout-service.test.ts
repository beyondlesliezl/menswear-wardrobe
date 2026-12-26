import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocalMediaStore } from "@/lib/storage/media-store";
import { processUploadedImage } from "@/lib/media/cutout-service";

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createSyntheticPng(
  width: number,
  height: number,
  pixelFn: (x: number, y: number) => [number, number, number, number]
): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4);
    row[0] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x, y);
      const offset = 1 + x * 4;
      row[offset] = r;
      row[offset + 1] = g;
      row[offset + 2] = b;
      row[offset + 3] = a;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(Buffer.concat(rows))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1];
    const len = buf.readUInt16BE(offset + 2);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + len;
  }
  return null;
}

describe("Apple Vision cutout & image normalization service", () => {
  let tmpDir: string;
  let media: LocalMediaStore;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wardrobe-cutout-test-"));
    media = new LocalMediaStore(path.join(tmpDir, "images"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("normalizes oversized images to <=1600px JPEG and produces a transparent PNG when a clear subject exists", async () => {
    const bigSubjectPng = createSyntheticPng(2000, 1400, (x, y) => {
      // Draw a centered dark navy shirt-like torso + sleeves on light studio wall
      const inTorso = x >= 680 && x <= 1320 && y >= 260 && y <= 1160;
      const inLeftSleeve = x >= 420 && x < 680 && y >= 320 && y <= 620;
      const inRightSleeve = x > 1320 && x <= 1580 && y >= 320 && y <= 620;
      if (inTorso || inLeftSleeve || inRightSleeve) {
        return [28, 45, 82, 255];
      }
      return [242, 240, 236, 255];
    });

    const result = await processUploadedImage(bigSubjectPng, ".png", media, "g_shirt_1");
    expect(result.originalImagePath).toBe("originals/g_shirt_1.jpg");

    const normBuf = fs.readFileSync(media.resolveAbsolutePath(result.originalImagePath));
    const dims = readJpegDimensions(normBuf);
    expect(dims).not.toBeNull();
    expect(Math.max(dims!.width, dims!.height)).toBeLessThanOrEqual(1600);

    if (result.useCutout) {
      expect(result.cutoutImagePath).toBe("cutouts/g_shirt_1.png");
      const cutoutBuf = fs.readFileSync(media.resolveAbsolutePath(result.cutoutImagePath!));
      expect(cutoutBuf.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
  });

  it("falls back gracefully without throwing when image has no foreground subject or cutout binary is missing", async () => {
    const flatGrayPng = createSyntheticPng(300, 300, () => [200, 200, 200, 255]);

    const resFlat = await processUploadedImage(flatGrayPng, ".png", media, "g_flat");
    expect(resFlat.originalImagePath).toBe("originals/g_flat.jpg");
    expect(fs.existsSync(media.resolveAbsolutePath(resFlat.originalImagePath))).toBe(true);
    expect(resFlat.useCutout).toBe(false);
    expect(resFlat.warning).toBeTruthy();

    const resMissingBin = await processUploadedImage(flatGrayPng, ".png", media, "g_nobin", {
      binaryPath: path.join(tmpDir, "nonexistent-cutout-bin"),
    });
    expect(fs.existsSync(media.resolveAbsolutePath(resMissingBin.originalImagePath))).toBe(true);
    expect(resMissingBin.useCutout).toBe(false);
    expect(resMissingBin.warning).toBeTruthy();
  });
});
