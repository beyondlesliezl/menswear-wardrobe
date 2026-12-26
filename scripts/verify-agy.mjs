import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function resolveAgyBinary() {
  if (process.env.AGY_BIN?.trim()) return process.env.AGY_BIN.trim();
  const localBin = path.join(os.homedir(), ".local", "bin", "agy");
  return fs.existsSync(localBin) ? localBin : "agy";
}

const bin = resolveAgyBinary();
console.log(`Checking agy binary: ${bin}`);

const version = execFileSync(bin, ["--version"], { encoding: "utf8" }).trim();
console.log(`Version: ${version}`);

const loginStatus = execFileSync(bin, ["login", "--status"], { encoding: "utf8" }).trim();
console.log(`Auth: ${loginStatus}`);

const schema = JSON.stringify({
  type: "object",
  properties: {
    status: { type: "string" },
    tip: { type: "string" },
  },
  required: ["status", "tip"],
});

const raw = execFileSync(
  bin,
  [
    "-p",
    "Read-only check: return status='ok' and one 10-char Chinese menswear styling tip as JSON.",
    "--disable-slash-commands",
    "--output-format",
    "json",
    "--json-schema",
    schema,
    "--print-timeout",
    "45s",
  ],
  { encoding: "utf8" }
).trim();

const envelope = JSON.parse(raw);
if (envelope.status !== "SUCCESS" || envelope.structured_output?.status !== "ok") {
  console.error("Unexpected agy response:", raw);
  process.exit(1);
}

console.log(`Live structured roundtrip OK (${envelope.duration_seconds?.toFixed?.(1) ?? "?"}s):`, envelope.structured_output);
