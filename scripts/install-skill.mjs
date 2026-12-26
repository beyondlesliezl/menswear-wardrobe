import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const templatePath = path.join(projectRoot, ".gemini", "skills", "wardrobe-stylist", "SKILL.md");
const targetDir = path.join(os.homedir(), ".gemini", "config", "skills", "wardrobe-stylist");
const targetFile = path.join(targetDir, "SKILL.md");

if (!fs.existsSync(templatePath)) {
  console.error(`Skill template not found: ${templatePath}`);
  process.exit(1);
}

const template = fs.readFileSync(templatePath, "utf8");
const rendered = template.replaceAll("<PROJECT_DIR>", projectRoot);

// Replace any legacy symlink cleanly before writing the rendered local skill
if (fs.existsSync(targetDir)) {
  const stat = fs.lstatSync(targetDir);
  if (stat.isSymbolicLink()) {
    fs.unlinkSync(targetDir);
  }
}

fs.mkdirSync(targetDir, { recursive: true });
fs.writeFileSync(targetFile, rendered, "utf8");

console.log(`Installed global Antigravity skill -> ${targetFile}`);
console.log(`Bound project root -> ${projectRoot}`);
console.log("You can now chat about outfits in ANY Antigravity conversation without switching workspaces.");
