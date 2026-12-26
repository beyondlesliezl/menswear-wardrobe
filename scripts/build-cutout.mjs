import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const srcPath = path.join(projectRoot, "native", "cutout.swift");
const binDir = path.join(projectRoot, "bin");
const outPath = path.join(binDir, "cutout");

if (process.platform !== "darwin" || !fs.existsSync("/usr/bin/swiftc")) {
  console.log(
    "Skipping native Apple Vision cutout build (requires macOS with Swift). The app will automatically use original photos."
  );
  process.exit(0);
}

fs.mkdirSync(binDir, { recursive: true });

console.log(`Compiling ${srcPath} -> ${outPath} ...`);
execFileSync(
  "/usr/bin/swiftc",
  [
    "-O",
    srcPath,
    "-o",
    outPath,
    "-framework",
    "Vision",
    "-framework",
    "CoreImage",
    "-framework",
    "ImageIO",
    "-framework",
    "UniformTypeIdentifiers",
    "-framework",
    "Foundation",
  ],
  { stdio: "inherit" }
);
console.log("Built native Apple Vision cutout helper successfully.");
