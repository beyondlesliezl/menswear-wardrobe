import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "@/lib/storage/db";
import { LocalMediaStore } from "@/lib/storage/media-store";
import { SqliteStorageRepository } from "@/lib/storage/repository";
import { resolveWardrobeHome } from "@/lib/storage/index";

describe("SQLite StorageRepository & LocalMediaStore", () => {
  let tmpDir: string;
  let dbPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wardrobe-storage-test-"));
    dbPath = path.join(tmpDir, "wardrobe.db");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.WARDROBE_HOME;
  });

  it("initializes schema idempotently and seeds default 柴犬绅士 menswear profile", () => {
    const db1 = openDatabase(dbPath);
    db1.close();

    const db2 = openDatabase(dbPath);
    const repo = new SqliteStorageRepository(db2);
    const profile = repo.getProfile();

    expect(profile.id).toBe(1);
    expect(profile.style_preferences).toContain("柴犬绅士");
    expect(profile.skin_undertone).toBe("unknown");
    expect(Array.isArray(profile.flattering_goals)).toBe(true);

    const updated = repo.updateProfile({
      height_cm: 176,
      weight_kg: 68,
      body_shape: "倒三角偏直筒",
      flattering_goals: ["拉长腿部比例", "保持肩线利落"],
      city: "上海",
    });
    expect(updated.height_cm).toBe(176);
    expect(updated.flattering_goals).toEqual(["拉长腿部比例", "保持肩线利落"]);
    expect(updated.city).toBe("上海");

    db2.close();
  });

  it("supports garment CRUD, filtering by category/status/season, and sorting by least_worn", () => {
    const db = openDatabase(dbPath);
    const repo = new SqliteStorageRepository(db);

    const g1 = repo.createGarment({
      name: "藏青牛津纺衬衫",
      category: "top",
      subcategory: "oxford_shirt",
      primary_color: "藏青",
      secondary_colors: [],
      pattern: "solid",
      material: "cotton",
      fit: "regular",
      thickness: "medium",
      seasons: ["spring", "autumn"],
      formality: 3,
      style_tags: ["Ivy", "Smart Casual"],
      user_notes: "领型很挺",
      original_image_path: "originals/g1.jpg",
      cutout_image_path: "cutouts/g1.png",
      use_cutout: true,
      status: "active",
      ai_status: "analyzed",
    });

    const g2 = repo.createGarment({
      name: "卡其直筒斜纹裤",
      category: "bottom",
      subcategory: "chino",
      primary_color: "卡其",
      seasons: ["spring", "autumn", "winter"],
      original_image_path: "originals/g2.jpg",
      status: "in_laundry",
      ai_status: "analyzed",
    });

    const g3 = repo.createGarment({
      name: "橄榄绿工装夹克",
      category: "outerwear",
      primary_color: "橄榄绿",
      seasons: ["autumn", "winter"],
      original_image_path: "originals/g3.jpg",
      status: "active",
      ai_status: "pending",
    });

    expect(repo.getGarment(g1.id)?.name).toBe("藏青牛津纺衬衫");
    expect(repo.listGarments({ status: "in_laundry" }).map((g) => g.id)).toEqual([g2.id]);
    expect(repo.listGarments({ category: "top" }).map((g) => g.id)).toEqual([g1.id]);
    expect(repo.listGarments({ season: "winter" }).map((g) => g.id).sort()).toEqual(
      [g2.id, g3.id].sort()
    );
    expect(repo.listGarments({ aiStatus: "pending" }).map((g) => g.id)).toEqual([g3.id]);

    const patched = repo.updateGarment(g3.id, {
      ai_status: "analyzed",
      ai_summary: "硬挺棉质猎装感外套，适合叠穿衬衫与针织。",
      wear_count: 5,
    });
    expect(patched?.ai_status).toBe("analyzed");
    expect(patched?.wear_count).toBe(5);

    const sortedLeastWorn = repo.listGarments({ status: "active", sortBy: "least_worn" });
    expect(sortedLeastWorn[0].id).toBe(g1.id);
    expect(sortedLeastWorn[1].id).toBe(g3.id);

    expect(repo.deleteGarment(g2.id)).toBe(true);
    expect(repo.getGarment(g2.id)).toBeNull();

    db.close();
  });

  it("atomically increments wear_count and updates last_worn_at when logging a wear", () => {
    const db = openDatabase(dbPath);
    const repo = new SqliteStorageRepository(db);

    const top = repo.createGarment({
      name: "白色重磅T恤",
      category: "inner",
      original_image_path: "originals/t.jpg",
      ai_status: "analyzed",
    });
    const bottom = repo.createGarment({
      name: "深灰羊毛西裤",
      category: "bottom",
      original_image_path: "originals/b.jpg",
      ai_status: "analyzed",
    });

    const outfit = repo.createOutfit({
      title: "极简利落 Smart Casual",
      mode: "daily",
      tier: "classic_safe",
      occasion: "通勤",
      temperature_c: 20,
      weather_desc: "多云",
      garment_ids: [top.id, bottom.id],
      stylist_rationale: {
        overall_concept: "重磅白T平衡西裤的正式感",
        body_shape_fit: "微扎衣角拉高腰线",
        color_and_texture: "纯白与深灰羊毛形成软硬质感对比",
        styling_tips: ["裤脚略微露踝", "可配深棕乐福鞋"],
      },
      source: "web_agy",
    });

    expect(repo.getOutfit(outfit.id)?.title).toBe("极简利落 Smart Casual");

    const log = repo.createWearLog({
      outfit_id: outfit.id,
      garment_ids: [top.id, bottom.id],
      worn_date: "2026-12-25",
      rating: "love",
      feedback_note: "今天穿非常显腿长，腰线比例很舒服",
    });

    expect(log.rating).toBe("love");
    expect(repo.getGarment(top.id)?.wear_count).toBe(1);
    expect(repo.getGarment(top.id)?.last_worn_at).toBe("2026-12-25");
    expect(repo.getGarment(bottom.id)?.wear_count).toBe(1);
    expect(repo.getGarment(bottom.id)?.last_worn_at).toBe("2026-12-25");

    const logs = repo.listWearLogs(10);
    expect(logs).toHaveLength(1);
    expect(logs[0].feedback_note).toContain("显腿长");

    const favUpdated = repo.updateOutfit(outfit.id, {
      is_favorite: true,
      gap_suggestion: {
        summary: "加一件深棕麂皮乐福鞋可进一步提升质感",
        recommended_items: [
          {
            item_name: "深棕麂皮乐福鞋",
            why_it_fits_body: "收窄脚面视觉更显修长",
            unlocks_combinations: "可同时搭配现有卡其裤与深灰西裤",
          },
        ],
      },
    });
    expect(favUpdated?.is_favorite).toBe(true);
    expect(favUpdated?.gap_suggestion?.recommended_items).toHaveLength(1);

    db.close();
  });

  it("enables WAL + busy_timeout across concurrent connections, resolves WARDROBE_HOME, and guards media path traversal", async () => {
    const db1 = openDatabase(dbPath);
    const db2 = openDatabase(dbPath);

    const modeRow = db1.prepare("PRAGMA journal_mode").get() as { journal_mode: string };
    expect(modeRow.journal_mode.toLowerCase()).toBe("wal");

    const repo1 = new SqliteStorageRepository(db1);
    const repo2 = new SqliteStorageRepository(db2);

    const created = repo1.createGarment({
      name: "并发写入测试衬衫",
      category: "top",
      original_image_path: "originals/concurrent.jpg",
    });
    expect(repo2.getGarment(created.id)?.name).toBe("并发写入测试衬衫");

    process.env.WARDROBE_HOME = tmpDir;
    expect(resolveWardrobeHome()).toBe(tmpDir);

    const media = new LocalMediaStore(path.join(tmpDir, "images"));
    const rel = await media.saveBuffer("originals", "test.jpg", Buffer.from([0xff, 0xd8, 0xff]));
    expect(rel).toBe("originals/test.jpg");
    expect(fs.existsSync(media.resolveAbsolutePath(rel))).toBe(true);
    expect(() => media.resolveAbsolutePath("../wardrobe.db")).toThrow();
    expect(() => media.resolveAbsolutePath("originals/../../etc/passwd")).toThrow();

    await media.deleteFile(rel);
    expect(fs.existsSync(media.resolveAbsolutePath(rel))).toBe(false);

    db1.close();
    db2.close();
  });
});
