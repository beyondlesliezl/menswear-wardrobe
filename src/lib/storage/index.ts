import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { openDatabase } from "./db.ts";
import { LocalMediaStore, type MediaStore } from "./media-store.ts";
import { SqliteStorageRepository, type StorageRepository } from "./repository.ts";

function findProjectRoot(startDir: string): string | null {
  let current = path.resolve(startDir);
  for (let i = 0; i < 8; i++) {
    if (
      fs.existsSync(path.join(current, "package.json")) &&
      fs.existsSync(path.join(current, "schemas"))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

function detectDefaultWardrobeHome(): string {
  try {
    const fromModule = findProjectRoot(path.dirname(fileURLToPath(import.meta.url)));
    if (fromModule) return fromModule;
  } catch {
    // Fallback to cwd detection when bundled without file URLs
  }
  return findProjectRoot(process.cwd()) ?? process.cwd();
}

export const DEFAULT_WARDROBE_HOME = detectDefaultWardrobeHome();

export function resolveWardrobeHome(): string {
  const fromEnv = process.env.WARDROBE_HOME?.trim();
  return fromEnv ? path.resolve(fromEnv) : DEFAULT_WARDROBE_HOME;
}

export interface StorageContext {
  homeDir: string;
  dbPath: string;
  imagesDir: string;
  db: DatabaseSync;
  repo: StorageRepository;
  media: MediaStore;
}

const globalForStorage = globalThis as typeof globalThis & {
  __wardrobeStorageCache?: Map<string, StorageContext>;
};

function getCache(): Map<string, StorageContext> {
  if (!globalForStorage.__wardrobeStorageCache) {
    globalForStorage.__wardrobeStorageCache = new Map<string, StorageContext>();
  }
  return globalForStorage.__wardrobeStorageCache;
}

export function getStorage(homeOverride?: string): StorageContext {
  const homeDir = homeOverride ? path.resolve(homeOverride) : resolveWardrobeHome();
  const cache = getCache();
  const existing = cache.get(homeDir);
  if (existing) {
    return existing;
  }

  const dbPath = process.env.WARDROBE_DB_PATH
    ? path.resolve(process.env.WARDROBE_DB_PATH)
    : path.join(homeDir, "data", "wardrobe.db");
  const imagesDir = path.join(homeDir, "data", "images");
  const db = openDatabase(dbPath);
  const repo = new SqliteStorageRepository(db);
  const media = new LocalMediaStore(imagesDir);

  const ctx: StorageContext = { homeDir, dbPath, imagesDir, db, repo, media };
  cache.set(homeDir, ctx);
  return ctx;
}

export function resetStorageCache(homeDir?: string): void {
  const cache = getCache();
  if (homeDir) {
    const resolved = path.resolve(homeDir);
    const ctx = cache.get(resolved);
    if (ctx) {
      try {
        ctx.db.close();
      } catch {
        // ignore
      }
      cache.delete(resolved);
    }
    return;
  }
  for (const ctx of cache.values()) {
    try {
      ctx.db.close();
    } catch {
      // ignore
    }
  }
  cache.clear();
}
