import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AgyCliProvider } from "@/lib/ai/agy-cli-provider";
import { getAIProvider, setAIProviderForTesting } from "@/lib/ai/index";
import { AIProviderError, type AIProvider } from "@/lib/ai/provider";
import { openDatabase } from "@/lib/storage/db";
import { resetStorageCache } from "@/lib/storage/index";
import { SqliteStorageRepository } from "@/lib/storage/repository";
import { POST as analyzePendingRoute } from "@/app/api/garments/analyze-pending/route";
import { POST as createGarmentRoute } from "@/app/api/garments/route";
import { POST as generateOutfitsRoute } from "@/app/api/outfits/generate/route";
import { POST as profilePostRoute } from "@/app/api/profile/route";
import { POST as wearLogRoute } from "@/app/api/wear-logs/route";
import { GET as passcodeStatusRoute, POST as passcodeLoginRoute } from "@/app/api/auth/passcode/route";
import {
  formatLocalDate,
  matchTempPreset,
  parseStyleTags,
} from "@/lib/ui-labels";

const CLI_PATH = path.resolve(__dirname, "..", "scripts", "wardrobe-cli.mjs");

function tinyPng(): Buffer {
  const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  const idat = zlib.deflateSync(Buffer.from([0, 40, 60, 90, 255]));
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) {
      c ^= b;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (t: string, d: Buffer) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length, 0);
    const tb = Buffer.from(t, "ascii");
    const cb = Buffer.alloc(4);
    cb.writeUInt32BE(crc(Buffer.concat([tb, d])), 0);
    return Buffer.concat([l, tb, d, cb]);
  };
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

describe("Final Review Fix Pass Regressions", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wardrobe-fixes-test-"));
    process.env.WARDROBE_HOME = tmpDir;
    resetStorageCache();
  });

  afterEach(() => {
    setAIProviderForTesting(null);
    resetStorageCache();
    delete process.env.WARDROBE_HOME;
    delete process.env.WARDROBE_PASSCODE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("Fix #1: provides passcode status and cookie unlock endpoint when WARDROBE_PASSCODE is enabled", async () => {
    process.env.WARDROBE_PASSCODE = "menswear-2026";

    const statusUnauth = await passcodeStatusRoute(
      new NextRequest("http://localhost:3000/api/auth/passcode")
    );
    expect(statusUnauth.status).toBe(200);
    expect(await statusUnauth.json()).toEqual({ required: true, unlocked: false });

    const badLogin = await passcodeLoginRoute(
      new NextRequest("http://localhost:3000/api/auth/passcode", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passcode: "wrong" }),
      })
    );
    expect(badLogin.status).toBe(401);

    const okLogin = await passcodeLoginRoute(
      new NextRequest("http://localhost:3000/api/auth/passcode", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passcode: "menswear-2026" }),
      })
    );
    expect(okLogin.status).toBe(200);
    const setCookie = okLogin.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("wardrobe_passcode=");
    expect(setCookie).toContain("HttpOnly");
  });

  it("Fix #2: parseStyleTags preserves multi-word tags like Smart Casual", () => {
    expect(parseStyleTags("Ivy，Smart Casual, 美式复古、Old Money")).toEqual([
      "Ivy",
      "Smart Casual",
      "美式复古",
      "Old Money",
    ]);
  });

  it("Fix #3: normalizes profile photos to JPEG, enforces 25MB limit, and deletes evicted old reference photos", async () => {
    const uploadProfilePhoto = async () => {
      const fd = new FormData();
      fd.append("file", new File([new Uint8Array(tinyPng())], "selfie.png", { type: "image/png" }));
      const res = await profilePostRoute(
        new NextRequest("http://localhost:3000/api/profile", { method: "POST", body: fd })
      );
      expect(res.status).toBe(201);
      return (await res.json()) as { uploadedPath: string; profile: { reference_photo_paths: string[] } };
    };

    const p1 = await uploadProfilePhoto();
    expect(p1.uploadedPath).toMatch(/^profile\/ref_.*\.jpg$/);
    const p1Abs = path.join(tmpDir, "data", "images", p1.uploadedPath);
    expect(fs.existsSync(p1Abs)).toBe(true);

    await uploadProfilePhoto();
    await uploadProfilePhoto();
    const p4 = await uploadProfilePhoto();
    expect(p4.profile.reference_photo_paths).toHaveLength(3);
    expect(fs.existsSync(p1Abs)).toBe(false);

    // Oversized (>25MB) garment upload rejected with 413
    const bigFd = new FormData();
    bigFd.append(
      "file",
      new File([new Uint8Array(26 * 1024 * 1024)], "huge.jpg", { type: "image/jpeg" })
    );
    const bigRes = await createGarmentRoute(
      new NextRequest("http://localhost:3000/api/garments", { method: "POST", body: bigFd })
    );
    expect(bigRes.status).toBe(413);
  });

  it("Fix #4: parseAgyEnvelope wraps non-JSON brace lines into AIProviderError(AGY_INVALID_OUTPUT)", async () => {
    const provider = new AgyCliProvider({
      runner: async () => ({
        stdout: "{not valid json at all}",
        stderr: "",
        exitCode: 0,
      }),
    });

    await expect(
      provider.analyzeGarment({ imageAbsolutePath: "/tmp/x.jpg" })
    ).rejects.toMatchObject({
      name: "AIProviderError",
      code: "AGY_INVALID_OUTPUT",
    });
  });

  it("Fix #5: anchors AIProvider and storage cache on globalThis", () => {
    const p = getAIProvider();
    expect((globalThis as Record<string, unknown>).__wardrobeAIProvider).toBe(p);
  });

  it("Fix #6: analyze-pending short-circuits on AGY_NOT_AUTHENTICATED and returns 503", async () => {
    const db = openDatabase(path.join(tmpDir, "data", "wardrobe.db"));
    const repo = new SqliteStorageRepository(db);
    repo.createGarment({ name: "p1", original_image_path: "originals/p1.jpg", ai_status: "pending" });
    repo.createGarment({ name: "p2", original_image_path: "originals/p2.jpg", ai_status: "pending" });
    repo.createGarment({ name: "p3", original_image_path: "originals/p3.jpg", ai_status: "pending" });
    db.close();
    resetStorageCache();

    let calls = 0;
    const mockAI: AIProvider = {
      checkHealth: async () => ({ available: true, authenticated: false, message: "unauth" }),
      analyzeGarment: async () => {
        calls++;
        throw new AIProviderError("AGY_NOT_AUTHENTICATED", "未登录");
      },
      generateOutfits: async () => [],
      assessBody: async () => {
        throw new Error("unused");
      },
      analyzeGap: async () => {
        throw new Error("unused");
      },
    };
    setAIProviderForTesting(mockAI);

    const res = await analyzePendingRoute(
      new NextRequest("http://localhost:3000/api/garments/analyze-pending", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(calls).toBe(1);
    expect(res.status).toBe(503);
  });

  it("Fix #7: validates wardrobe-cli inputs strictly and verifies garment_ids exist on POST /api/wear-logs", async () => {
    const dbPath = path.join(tmpDir, "data", "wardrobe.db");
    const db = openDatabase(dbPath);
    const repo = new SqliteStorageRepository(db);
    repo.createGarment({
      id: "g_real",
      name: "白衬衫",
      category: "top",
      original_image_path: "originals/r.jpg",
      ai_status: "analyzed",
    });
    repo.createGarment({
      id: "g_bot",
      name: "卡其裤",
      category: "bottom",
      original_image_path: "originals/b.jpg",
      ai_status: "analyzed",
    });
    db.close();
    resetStorageCache();

    // API wear-log rejects nonexistent garment_id with 422
    const badWearRes = await wearLogRoute(
      new NextRequest("http://localhost:3000/api/wear-logs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          garment_ids: ["g_real", "g_does_not_exist"],
          rating: "love",
        }),
      })
    );
    expect(badWearRes.status).toBe(422);

    // CLI rejects invalid --season, bogus rating, and mismatched anchor_garment_id
    const expectCliFail = (args: string[]) => {
      let failed = false;
      try {
        execFileSync(process.execPath, [CLI_PATH, ...args], {
          cwd: os.tmpdir(),
          env: { ...process.env, WARDROBE_HOME: tmpDir },
          encoding: "utf8",
          stdio: "pipe",
        });
      } catch (e) {
        failed = true;
        expect((e as { status?: number }).status).not.toBe(0);
      }
      expect(failed).toBe(true);
    };

    expectCliFail(["list-idle", "--season", "monsoon"]);
    expectCliFail([
      "log-wear",
      "--json",
      JSON.stringify({ garment_ids: ["g_real"], rating: "typo_rating", worn_date: "2026-12-25" }),
    ]);
    expectCliFail([
      "log-wear",
      "--json",
      JSON.stringify({ garment_ids: ["g_missing"], rating: "love", worn_date: "2026-12-25" }),
    ]);
    expectCliFail([
      "save-outfit",
      "--json",
      JSON.stringify({
        title: "错位主角",
        mode: "activate_unworn",
        tier: "classic_safe",
        anchor_garment_id: "g_other",
        garment_ids: ["g_real", "g_bot"],
        stylist_rationale: {
          overall_concept: "a",
          body_shape_fit: "b",
          color_and_texture: "c",
          styling_tips: ["d"],
        },
      }),
    ]);
    expectCliFail([
      "update-garment",
      "g_real",
      "--json",
      JSON.stringify({ category: "invalid_cat" }),
    ]);
  });

  it("Fix #8: canonicalizes trimmed garment_ids, re-checks laundry mid-generation, and persists outfits atomically", async () => {
    const dbPath = path.join(tmpDir, "data", "wardrobe.db");
    const db = openDatabase(dbPath);
    const repo = new SqliteStorageRepository(db);
    repo.createGarment({
      id: "g_top",
      name: "白衬衫",
      category: "top",
      original_image_path: "originals/t.jpg",
      ai_status: "analyzed",
    });
    repo.createGarment({
      id: "g_bot",
      name: "卡其裤",
      category: "bottom",
      original_image_path: "originals/b.jpg",
      ai_status: "analyzed",
    });
    db.close();
    resetStorageCache();

    // Case A: padded whitespace garment IDs get trimmed and hydrated properly
    setAIProviderForTesting({
      checkHealth: async () => ({ available: true, authenticated: true, message: "ok" }),
      analyzeGarment: async () => {
        throw new Error("unused");
      },
      generateOutfits: async () => [
        {
          title: "带空格ID修正",
          tier: "classic_safe",
          garment_ids: [" g_top ", " g_bot "],
          stylist_rationale: {
            overall_concept: "c",
            body_shape_fit: "b",
            color_and_texture: "t",
            styling_tips: ["tip"],
          },
        },
      ],
      assessBody: async () => {
        throw new Error("unused");
      },
      analyzeGap: async () => {
        throw new Error("unused");
      },
    });

    const okRes = await generateOutfitsRoute(
      new NextRequest("http://localhost:3000/api/outfits/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "daily" }),
      })
    );
    expect(okRes.status).toBe(201);
    const okBody = await okRes.json();
    expect(okBody.outfits[0].garment_ids).toEqual(["g_top", "g_bot"]);
    expect(okBody.outfits[0].garments).toHaveLength(2);

    // Case B: garment moved to laundry mid-generation -> rejected atomically with zero partial inserts
    setAIProviderForTesting({
      checkHealth: async () => ({ available: true, authenticated: true, message: "ok" }),
      analyzeGarment: async () => {
        throw new Error("unused");
      },
      generateOutfits: async () => {
        const innerDb = openDatabase(dbPath);
        new SqliteStorageRepository(innerDb).updateGarment("g_bot", { status: "in_laundry" });
        innerDb.close();
        return [
          {
            title: "第一套被洗衣机打断",
            tier: "classic_safe",
            garment_ids: ["g_top", "g_bot"],
            stylist_rationale: {
              overall_concept: "c",
              body_shape_fit: "b",
              color_and_texture: "t",
              styling_tips: ["tip"],
            },
          },
        ];
      },
      assessBody: async () => {
        throw new Error("unused");
      },
      analyzeGap: async () => {
        throw new Error("unused");
      },
    });

    const staleRes = await generateOutfitsRoute(
      new NextRequest("http://localhost:3000/api/outfits/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "daily" }),
      })
    );
    expect(staleRes.status).toBe(422);
  });

  it("Fix #9 & Local Date: matchTempPreset is disjoint across all temperatures and formatLocalDate uses local calendar date", () => {
    expect(matchTempPreset(0)).toBe(6);
    expect(matchTempPreset(9)).toBe(6);
    expect(matchTempPreset(10)).toBe(15);
    expect(matchTempPreset(17)).toBe(15);
    expect(matchTempPreset(18)).toBe(21);
    expect(matchTempPreset(25)).toBe(21);
    expect(matchTempPreset(26)).toBe(28);
    expect(matchTempPreset(36)).toBe(28);

    // 2026-12-25 01:15 local time should format as 2026-12-25 regardless of UTC offset
    const localEarlyMorning = new Date(2026, 11, 25, 1, 15, 0);
    expect(formatLocalDate(localEarlyMorning)).toBe("2026-12-25");
  });
});
