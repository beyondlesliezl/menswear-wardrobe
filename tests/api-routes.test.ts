import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAIProviderForTesting } from "@/lib/ai/index";
import type { AIProvider } from "@/lib/ai/provider";
import { resetStorageCache } from "@/lib/storage/index";
import { GET as listGarments, POST as createGarmentRoute } from "@/app/api/garments/route";
import { PATCH as patchGarment } from "@/app/api/garments/[id]/route";
import { POST as analyzeGarmentRoute } from "@/app/api/garments/[id]/analyze/route";
import { POST as generateOutfitsRoute } from "@/app/api/outfits/generate/route";
import { GET as listOutfitsRoute } from "@/app/api/outfits/route";
import { POST as gapRoute } from "@/app/api/outfits/[id]/gap/route";
import { POST as wearLogRoute } from "@/app/api/wear-logs/route";
import { GET as imageRoute } from "@/app/api/images/[...path]/route";
import { GET as weatherRoute } from "@/app/api/weather/route";
import { GET as statusRoute } from "@/app/api/system/status/route";

function tinyPng(): Buffer {
  const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  const idat = zlib.deflateSync(Buffer.from([0, 30, 50, 80, 255]));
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

describe("REST API integration routes", () => {
  let tmpDir: string;
  let mockAI: AIProvider;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wardrobe-api-test-"));
    process.env.WARDROBE_HOME = tmpDir;
    resetStorageCache();

    let analyzedCount = 0;
    mockAI = {
      checkHealth: async () => ({
        available: true,
        authenticated: true,
        version: "1.6.4",
        message: "Mock OK",
      }),
      analyzeGarment: async () => {
        analyzedCount++;
        return analyzedCount === 1
          ? {
              name: "藏青牛津纺衬衫",
              category: "top",
              subcategory: "oxford_shirt",
              primary_color: "藏青",
              secondary_colors: [],
              pattern: "solid",
              material: "牛津纺棉",
              fit: "regular",
              thickness: "medium",
              seasons: ["spring", "autumn", "winter"],
              formality: 3,
              style_tags: ["Ivy"],
              ai_summary: "百搭学院衬衫",
            }
          : {
              name: "卡其直筒斜纹裤",
              category: "bottom",
              subcategory: "chino",
              primary_color: "卡其",
              secondary_colors: [],
              pattern: "solid",
              material: "斜纹棉",
              fit: "relaxed",
              thickness: "medium",
              seasons: ["spring", "autumn", "winter"],
              formality: 3,
              style_tags: ["Smart Casual"],
              ai_summary: "中高腰显腿长",
            };
      },
      generateOutfits: async ({ wardrobe }) => {
        const activeIds = wardrobe
          .filter((g) => g.status === "active" && g.ai_status !== "pending")
          .slice(0, 2)
          .map((g) => g.id);
        return [
          {
            title: "柴犬绅士学院风",
            tier: "classic_safe",
            garment_ids: activeIds,
            stylist_rationale: {
              overall_concept: "藏青配卡其经典不出错",
              body_shape_fit: "中高腰拉长腿部比例",
              color_and_texture: "硬挺斜纹与牛津纺相得益彰",
              styling_tips: ["半塞衣角", "袖口卷两道"],
            },
          },
        ];
      },
      assessBody: async () => ({
        body_shape: "倒三角偏直筒",
        proportion_notes: "肩线平直",
        flattering_goals: ["拉长腿部比例"],
        skin_undertone: "warm",
        ai_body_assessment: "适合中高腰直筒裤与硬挺外套。",
      }),
      analyzeGap: async () => ({
        summary: "补一双深棕麂皮乐福鞋可瞬间提升整体质感",
        recommended_items: [
          {
            item_name: "深棕麂皮乐福鞋",
            why_it_fits_body: "低帮修长鞋型延伸腿部线条",
            unlocks_combinations: "可搭配卡其裤与深色衬衫",
          },
        ],
      }),
    };
    setAIProviderForTesting(mockAI);
  });

  afterEach(() => {
    setAIProviderForTesting(null);
    resetStorageCache();
    delete process.env.WARDROBE_HOME;
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("returns 422 WARDROBE_NOT_READY when wardrobe is incomplete", async () => {
    const req = new NextRequest("http://localhost:3000/api/outfits/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "daily", occasion: "通勤" }),
    });
    const res = await generateOutfitsRoute(req);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe("WARDROBE_NOT_READY");
    expect(body.error).toContain("可用衣物不足");
  });

  it("completes full upload -> analyze -> generate -> wear-log -> gap -> status lifecycle", async () => {
    // Upload 2 garments
    const upload = async (note: string) => {
      const fd = new FormData();
      fd.append("file", new File([new Uint8Array(tinyPng())], "item.png", { type: "image/png" }));
      fd.append("userNotes", note);
      const req = new NextRequest("http://localhost:3000/api/garments", {
        method: "POST",
        body: fd,
      });
      const res = await createGarmentRoute(req);
      expect(res.status).toBe(201);
      return (await res.json()).garment;
    };

    const g1 = await upload("领子很挺");
    const g2 = await upload("中高腰");
    expect(g1.ai_status).toBe("pending");

    // Analyze both
    const a1 = await analyzeGarmentRoute(
      new NextRequest(`http://localhost:3000/api/garments/${g1.id}/analyze`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: g1.id }) }
    );
    expect(a1.status).toBe(200);
    const a2 = await analyzeGarmentRoute(
      new NextRequest(`http://localhost:3000/api/garments/${g2.id}/analyze`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: g2.id }) }
    );
    expect(a2.status).toBe(200);

    // Patch note/status works
    const p1 = await patchGarment(
      new NextRequest(`http://localhost:3000/api/garments/${g1.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user_notes: "洗后不缩水" }),
      }),
      { params: Promise.resolve({ id: g1.id }) }
    );
    expect(p1.status).toBe(200);

    // Generate outfit
    const genRes = await generateOutfitsRoute(
      new NextRequest("http://localhost:3000/api/outfits/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: "activate_unworn",
          anchorGarmentId: g1.id,
          occasion: "通勤",
          temperatureC: 18,
          weatherDesc: "多云",
        }),
      })
    );
    expect(genRes.status).toBe(201);
    const genBody = await genRes.json();
    expect(genBody.outfits).toHaveLength(1);
    expect(genBody.outfits[0].garments).toHaveLength(2);
    const outfitId = genBody.outfits[0].id;

    // Log wear -> increments wear_count
    const wearRes = await wearLogRoute(
      new NextRequest("http://localhost:3000/api/wear-logs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          outfit_id: outfitId,
          garment_ids: [g1.id, g2.id],
          worn_date: "2026-12-25",
          rating: "love",
          feedback_note: "非常显比例",
        }),
      })
    );
    expect(wearRes.status).toBe(201);

    const listRes = await listGarments(new NextRequest("http://localhost:3000/api/garments"));
    const listBody = await listRes.json();
    expect(listBody.garments.every((g: { wear_count: number }) => g.wear_count === 1)).toBe(true);

    // On-demand gap suggestion
    const gapRes = await gapRoute(
      new NextRequest(`http://localhost:3000/api/outfits/${outfitId}/gap`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: outfitId }) }
    );
    expect(gapRes.status).toBe(200);
    const gapBody = await gapRes.json();
    expect(gapBody.outfit.gap_suggestion.recommended_items[0].item_name).toContain("乐福鞋");

    // Outfits list + System status
    const outfitsRes = await listOutfitsRoute(new NextRequest("http://localhost:3000/api/outfits"));
    expect(outfitsRes.status).toBe(200);
    const outfitsBody = await outfitsRes.json();
    expect(outfitsBody.outfits).toHaveLength(1);
    expect(outfitsBody.idleCandidates.length).toBeGreaterThanOrEqual(2);

    const statusRes = await statusRoute(new NextRequest("http://localhost:3000/api/system/status"));
    expect(statusRes.status).toBe(200);
    const statusBody = await statusRes.json();
    expect(statusBody.agy.authenticated).toBe(true);
    expect(statusBody.lan.qrDataUrl).toContain("data:image/png;base64");
    expect(statusBody.stats.totalGarments).toBe(2);
  });

  it("blocks path traversal on /api/images and degrades weather cleanly offline", async () => {
    const imgRes = await imageRoute(
      new NextRequest("http://localhost:3000/api/images/..%2F..%2Fwardrobe.db"),
      { params: Promise.resolve({ path: ["..", "..", "wardrobe.db"] }) }
    );
    expect(imgRes.status).toBe(400);

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("offline"));
    const wRes = await weatherRoute(
      new NextRequest("http://localhost:3000/api/weather?city=上海&day=tomorrow")
    );
    expect(wRes.status).toBe(200);
    const wBody = await wRes.json();
    expect(wBody.available).toBe(false);
  });
});
