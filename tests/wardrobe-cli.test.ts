import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "@/lib/storage/db";
import { SqliteStorageRepository } from "@/lib/storage/repository";

const CLI_PATH = path.resolve(__dirname, "..", "scripts", "wardrobe-cli.mjs");

function runCli(args: string[], wardrobeHome: string) {
  return execFileSync(process.execPath, [CLI_PATH, ...args], {
    cwd: os.tmpdir(), // Deliberately unrelated cwd (Review Focus #5)
    env: { ...process.env, WARDROBE_HOME: wardrobeHome },
    encoding: "utf8",
  });
}

describe("Unified wardrobe-cli.mjs (Antigravity App Skill backend)", () => {
  let tmpDir: string;
  let dbPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wardrobe-cli-test-"));
    dbPath = path.join(tmpDir, "data", "wardrobe.db");
    const db = openDatabase(dbPath);
    const repo = new SqliteStorageRepository(db);
    repo.createGarment({
      id: "g_pending_1",
      name: "待识别单品",
      category: "top",
      original_image_path: "originals/p1.jpg",
      status: "active",
      ai_status: "pending",
    });
    repo.createGarment({
      id: "g_bottom_1",
      name: "卡其直筒裤",
      category: "bottom",
      primary_color: "卡其",
      seasons: ["spring", "autumn", "winter"],
      original_image_path: "originals/b1.jpg",
      status: "active",
      ai_status: "analyzed",
    });
    repo.createGarment({
      id: "g_laundry_1",
      name: "在洗衬衫",
      category: "top",
      original_image_path: "originals/l1.jpg",
      status: "in_laundry",
      ai_status: "analyzed",
    });
    db.close();
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("works from unrelated cwd (/tmp) to list pending, update garment, save app_chat outfit, and log wear", () => {
    const pendingOut = JSON.parse(runCli(["list-pending"], tmpDir));
    expect(pendingOut.pending).toHaveLength(1);
    expect(pendingOut.pending[0].id).toBe("g_pending_1");
    expect(pendingOut.pending[0].image_absolute_path).toContain(tmpDir);

    const updatedOut = JSON.parse(
      runCli(
        [
          "update-garment",
          "g_pending_1",
          "--json",
          JSON.stringify({
            name: "橄榄绿猎装夹克",
            category: "outerwear",
            primary_color: "橄榄绿",
            material: "重磅斜纹棉",
            fit: "relaxed",
            thickness: "medium",
            seasons: ["spring", "autumn", "winter"],
            formality: 3,
            style_tags: ["美式复古", "Smart Casual"],
            ai_summary: "结构硬挺，非常适合与卡其裤做大地色层次搭配",
            ai_status: "analyzed",
          }),
        ],
        tmpDir
      )
    );
    expect(updatedOut.garment.name).toBe("橄榄绿猎装夹克");
    expect(updatedOut.garment.ai_status).toBe("analyzed");

    const savedOut = JSON.parse(
      runCli(
        [
          "save-outfit",
          "--json",
          JSON.stringify({
            title: "大地色柴犬绅士混搭",
            mode: "chat_custom",
            tier: "creative_mix",
            anchor_garment_id: "g_pending_1",
            occasion: "周末休闲",
            temperature_c: 16,
            weather_desc: "多云",
            garment_ids: ["g_pending_1", "g_bottom_1"],
            stylist_rationale: {
              overall_concept: "橄榄绿配卡其经典军工装与学院过渡",
              body_shape_fit: "宽松外套配直筒裤自然修饰比例",
              color_and_texture: "同属大地色系，斜纹棉质感呼应",
              styling_tips: ["袖口微卷", "内搭露出一截白边"],
            },
          }),
        ],
        tmpDir
      )
    );
    expect(savedOut.outfit.source).toBe("app_chat");
    expect(savedOut.outfit.garment_ids).toEqual(["g_pending_1", "g_bottom_1"]);

    const logOut = JSON.parse(
      runCli(
        [
          "log-wear",
          "--json",
          JSON.stringify({
            outfit_id: savedOut.outfit.id,
            garment_ids: ["g_pending_1", "g_bottom_1"],
            worn_date: "2026-12-25",
            rating: "love",
            feedback_note: "颜色特别协调",
          }),
        ],
        tmpDir
      )
    );
    expect(logOut.wearLog.rating).toBe("love");

    const wardrobeOut = JSON.parse(runCli(["list-wardrobe", "--active-only"], tmpDir));
    const jacket = wardrobeOut.garments.find((g: { id: string }) => g.id === "g_pending_1");
    expect(jacket.wear_count).toBe(1);
    expect(jacket.last_worn_at).toBe("2026-12-25");
  });

  it("rejects save-outfit with non-zero exit when any garment_id is hallucinated or in_laundry", () => {
    let failed = false;
    try {
      runCli(
        [
          "save-outfit",
          "--json",
          JSON.stringify({
            title: "非法幻觉组合",
            mode: "chat_custom",
            tier: "classic_safe",
            garment_ids: ["g_bottom_1", "g_laundry_1"],
            stylist_rationale: {
              overall_concept: "x",
              body_shape_fit: "y",
              color_and_texture: "z",
              styling_tips: ["t"],
            },
          }),
        ],
        tmpDir
      );
    } catch (err) {
      failed = true;
      const e = err as { status?: number; stderr?: string };
      expect(e.status).not.toBe(0);
      expect(String(e.stderr ?? "")).toContain("in_laundry");
    }
    expect(failed).toBe(true);

    // Ensure no outfit was written
    const db = openDatabase(dbPath);
    const repo = new SqliteStorageRepository(db);
    expect(repo.listOutfits()).toHaveLength(0);
    db.close();
  });
});
