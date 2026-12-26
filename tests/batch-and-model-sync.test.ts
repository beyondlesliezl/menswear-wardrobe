import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setAIProviderForTesting } from "@/lib/ai/index";
import type { AIProvider } from "@/lib/ai/provider";
import { openDatabase } from "@/lib/storage/db";
import { resetStorageCache } from "@/lib/storage/index";
import { SqliteStorageRepository } from "@/lib/storage/repository";
import { POST as analyzeOneRoute } from "@/app/api/garments/[id]/analyze/route";
import { POST as analyzePendingRoute } from "@/app/api/garments/analyze-pending/route";
import { GET as statusRoute } from "@/app/api/system/status/route";
import { GET as getSettingsRoute, PATCH as patchSettingsRoute } from "@/app/api/system/settings/route";

describe("Cross-device model settings & single-flight dedup for garment analysis", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wardrobe-dedup-test-"));
    process.env.WARDROBE_HOME = tmpDir;
    resetStorageCache();
  });

  afterEach(() => {
    setAIProviderForTesting(null);
    resetStorageCache();
    delete process.env.WARDROBE_HOME;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("persists tag_model & style_model in SQLite (defaulting tag_model to gemini-helium-medium) and uses them when client sends no modelOverride", async () => {
    // Default settings from server
    const getRes = await getSettingsRoute(new NextRequest("http://localhost:3000/api/system/settings"));
    expect(getRes.status).toBe(200);
    const defaults = await getRes.json();
    expect(defaults.settings.tag_model).toBe("gemini-helium-medium");
    expect(defaults.settings.style_model).toBe("");

    // Update on Mac -> persists for phone
    const patchRes = await patchSettingsRoute(
      new NextRequest("http://localhost:3000/api/system/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tag_model: "gemini-4-hydrogen-low",
          style_model: "gemini-4-neon-medium",
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json();
    expect(patched.settings.tag_model).toBe("gemini-4-hydrogen-low");
    expect(patched.settings.style_model).toBe("gemini-4-neon-medium");

    // Seed a pending garment
    const db = openDatabase(path.join(tmpDir, "data", "wardrobe.db"));
    const repo = new SqliteStorageRepository(db);
    const g = repo.createGarment({
      id: "g_phone_1",
      name: "待识别单品",
      original_image_path: "originals/p1.jpg",
      ai_status: "pending",
    });
    db.close();
    resetStorageCache();

    // Phone calls analyze with empty body (no localStorage override) -> must receive server's tag_model!
    let receivedModel: string | undefined;
    const mockAI: AIProvider = {
      checkHealth: async () => ({ available: true, authenticated: true, message: "ok" }),
      analyzeGarment: async ({ modelOverride }) => {
        receivedModel = modelOverride;
        return {
          name: "藏青牛津纺衬衫",
          category: "top",
          subcategory: "oxford_shirt",
          primary_color: "藏青",
          secondary_colors: [],
          pattern: "solid",
          material: "棉",
          fit: "regular",
          thickness: "medium",
          seasons: ["spring", "autumn"],
          formality: 3,
          style_tags: ["Ivy"],
          ai_summary: "经典百搭",
        };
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

    const analyzeRes = await analyzeOneRoute(
      new NextRequest(`http://localhost:3000/api/garments/${g.id}/analyze`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: g.id }) }
    );
    expect(analyzeRes.status).toBe(200);
    expect(receivedModel).toBe("gemini-4-hydrogen-low");

    // /api/system/status also exposes persisted model settings & Helium + Hydrogen High options
    const stRes = await statusRoute(new NextRequest("http://localhost:3000/api/system/status"));
    const st = await stRes.json();
    expect(st.settings.tag_model).toBe("gemini-4-hydrogen-low");
    const ids = st.knownModels.map((m: { id: string }) => m.id);
    expect(ids).toContain("gemini-helium-medium");
    expect(ids).toContain("gemini-helium-high");
    expect(ids).toContain("gemini-4-hydrogen-high");
    expect(ids).toContain("gemini-4-hydrogen-low");
  });

  it("prevents overlapping analyze-pending requests from re-analyzing the same garments twice", async () => {
    const db = openDatabase(path.join(tmpDir, "data", "wardrobe.db"));
    const repo = new SqliteStorageRepository(db);
    repo.createGarment({ id: "g_dup_1", name: "待识别单品", original_image_path: "originals/1.jpg", ai_status: "pending" });
    repo.createGarment({ id: "g_dup_2", name: "待识别单品", original_image_path: "originals/2.jpg", ai_status: "pending" });
    db.close();
    resetStorageCache();

    const analyzedPaths: string[] = [];
    const mockAI: AIProvider = {
      checkHealth: async () => ({ available: true, authenticated: true, message: "ok" }),
      analyzeGarment: async ({ imageAbsolutePath }) => {
        analyzedPaths.push(path.basename(imageAbsolutePath));
        await new Promise((r) => setTimeout(r, 40));
        return {
          name: `已识别-${path.basename(imageAbsolutePath)}`,
          category: "top",
          subcategory: "shirt",
          primary_color: "藏青",
          secondary_colors: [],
          pattern: "solid",
          material: "棉",
          fit: "regular",
          thickness: "medium",
          seasons: ["spring", "autumn"],
          formality: 3,
          style_tags: ["Smart Casual"],
          ai_summary: "测试摘要",
        };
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

    // Fire 3 concurrent analyze-pending requests at the exact same moment!
    const reqFactory = () =>
      new NextRequest("http://localhost:3000/api/garments/analyze-pending", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });

    const [r1, r2, r3] = await Promise.all([
      analyzePendingRoute(reqFactory()),
      analyzePendingRoute(reqFactory()),
      analyzePendingRoute(reqFactory()),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);

    // CRITICAL: each garment MUST have been sent to AI at most ONCE (2 total, NOT 6!)
    expect(analyzedPaths).toHaveLength(2);
    expect(analyzedPaths.sort()).toEqual(["1.jpg", "2.jpg"]);
  });

  it("deduplicates concurrent single-garment analyze clicks on the same garment ID", async () => {
    const db = openDatabase(path.join(tmpDir, "data", "wardrobe.db"));
    const repo = new SqliteStorageRepository(db);
    repo.createGarment({ id: "g_same", name: "待识别单品", original_image_path: "originals/same.jpg", ai_status: "pending" });
    db.close();
    resetStorageCache();

    let aiCalls = 0;
    setAIProviderForTesting({
      checkHealth: async () => ({ available: true, authenticated: true, message: "ok" }),
      analyzeGarment: async () => {
        aiCalls++;
        await new Promise((r) => setTimeout(r, 40));
        return {
          name: "卡其工装夹克",
          category: "outerwear",
          subcategory: "chore_jacket",
          primary_color: "卡其",
          secondary_colors: [],
          pattern: "solid",
          material: "帆布",
          fit: "relaxed",
          thickness: "medium",
          seasons: ["autumn", "winter"],
          formality: 2,
          style_tags: ["美式复古"],
          ai_summary: "硬挺百搭",
        };
      },
      generateOutfits: async () => [],
      assessBody: async () => {
        throw new Error("unused");
      },
      analyzeGap: async () => {
        throw new Error("unused");
      },
    });

    const callOnce = () =>
      analyzeOneRoute(
        new NextRequest("http://localhost:3000/api/garments/g_same/analyze", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ id: "g_same" }) }
      );

    const [a, b] = await Promise.all([callOnce(), callOnce()]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(aiCalls).toBe(1);
  });
});
