import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_APP_SETTINGS, DEFAULT_STYLE_PREFERENCES } from "../domain/types.ts";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS garments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT NOT NULL DEFAULT '',
  primary_color TEXT NOT NULL DEFAULT '',
  secondary_colors TEXT NOT NULL DEFAULT '[]',
  pattern TEXT NOT NULL DEFAULT 'solid',
  material TEXT NOT NULL DEFAULT '',
  fit TEXT NOT NULL DEFAULT 'regular',
  thickness TEXT NOT NULL DEFAULT 'medium',
  seasons TEXT NOT NULL DEFAULT '["spring","autumn"]',
  formality INTEGER NOT NULL DEFAULT 3,
  style_tags TEXT NOT NULL DEFAULT '[]',
  user_notes TEXT NOT NULL DEFAULT '',
  ai_summary TEXT NOT NULL DEFAULT '',
  original_image_path TEXT NOT NULL,
  cutout_image_path TEXT,
  use_cutout INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  ai_status TEXT NOT NULL DEFAULT 'pending',
  wear_count INTEGER NOT NULL DEFAULT 0,
  last_worn_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  height_cm REAL,
  weight_kg REAL,
  body_shape TEXT NOT NULL DEFAULT '',
  proportion_notes TEXT NOT NULL DEFAULT '',
  flattering_goals TEXT NOT NULL DEFAULT '[]',
  skin_undertone TEXT NOT NULL DEFAULT 'unknown',
  style_preferences TEXT NOT NULL DEFAULT '',
  dislikes TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  reference_photo_paths TEXT NOT NULL DEFAULT '[]',
  ai_body_assessment TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outfits (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  mode TEXT NOT NULL,
  tier TEXT NOT NULL,
  anchor_garment_id TEXT,
  occasion TEXT NOT NULL DEFAULT '',
  temperature_c REAL,
  weather_desc TEXT,
  garment_ids TEXT NOT NULL,
  stylist_rationale TEXT NOT NULL,
  gap_suggestion TEXT,
  source TEXT NOT NULL DEFAULT 'web_agy',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wear_logs (
  id TEXT PRIMARY KEY,
  outfit_id TEXT,
  garment_ids TEXT NOT NULL,
  worn_date TEXT NOT NULL,
  rating TEXT NOT NULL,
  feedback_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_garments_status ON garments(status);
CREATE INDEX IF NOT EXISTS idx_garments_category ON garments(category);
CREATE INDEX IF NOT EXISTS idx_garments_wear_count ON garments(wear_count);
CREATE INDEX IF NOT EXISTS idx_outfits_created_at ON outfits(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wear_logs_created_at ON wear_logs(created_at DESC);
`;

export function openDatabase(dbPath: string): DatabaseSync {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA_SQL);

  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO user_profile (
      id, height_cm, weight_kg, body_shape, proportion_notes,
      flattering_goals, skin_undertone, style_preferences, dislikes,
      city, reference_photo_paths, ai_body_assessment, updated_at
    ) VALUES (1, NULL, NULL, '', '', '[]', 'unknown', ?, '', '', '[]', '', ?)`
  ).run(DEFAULT_STYLE_PREFERENCES, now);

  db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)`
  ).run("tag_model", DEFAULT_APP_SETTINGS.tag_model, now);
  db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)`
  ).run("style_model", DEFAULT_APP_SETTINGS.style_model, now);

  return db;
}
