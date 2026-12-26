import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface AgyCliConfig {
  binary: string;
  readOnlyArgs: string[];
  jsonOutputArgs: string[];
  defaultTimeoutMs: number;
  knownModels: Array<{ id: string; label: string }>;
}

export function resolveAgyBinary(): string {
  if (process.env.AGY_BIN && process.env.AGY_BIN.trim().length > 0) {
    return process.env.AGY_BIN.trim();
  }
  const localBin = path.join(os.homedir(), ".local", "bin", "agy");
  if (fs.existsSync(localBin)) {
    return localBin;
  }
  return "agy";
}

/**
 * Verified during Milestone 0 live probe on macOS arm64 (agy CLI 1.6.4):
 * - `agy -p ... --disable-slash-commands --output-format json --json-schema <path> --print-timeout <sec>s`
 * - Default headless permission mode (`request-review`) allows workspace `read_file`
 *   (including PNG/JPEG/WEBP images) without prompting, while blocking unapproved write/command calls.
 * - `--mode plan` is omitted because `agy` warns it has no effect when `--disable-slash-commands` is set.
 * - Output JSON envelope contains `{ status: "SUCCESS", structured_output, response, duration_seconds }`.
 */
export const AGY_CLI_CONFIG: AgyCliConfig = {
  binary: resolveAgyBinary(),
  readOnlyArgs: ["--disable-slash-commands"],
  jsonOutputArgs: ["--output-format", "json"],
  defaultTimeoutMs: 90_000,
  knownModels: [
    { id: "", label: "跟随 agy 默认模型" },
    { id: "gemini-helium-low", label: "Gemini Helium (Low · 氦极速省额)" },
    { id: "gemini-helium-medium", label: "Gemini Helium (Medium · 氦看图首选)" },
    { id: "gemini-helium-high", label: "Gemini Helium (High · 氦高精度)" },
    { id: "gemini-4-hydrogen-low", label: "Gemini Hydrogen (Low · 氢极速)" },
    { id: "gemini-4-hydrogen-medium", label: "Gemini Hydrogen (Medium · 氢均衡)" },
    { id: "gemini-4-hydrogen-high", label: "Gemini Hydrogen (High · 氢高思考)" },
    { id: "gemini-4-carbon-medium", label: "Gemini Carbon (Medium · 搭配均衡)" },
    { id: "gemini-4-neon-medium", label: "Gemini Neon (Medium · 深度创意)" },
    { id: "gemini-4-neon-high", label: "Gemini Neon (High · 高阶推理)" },
  ],
};
