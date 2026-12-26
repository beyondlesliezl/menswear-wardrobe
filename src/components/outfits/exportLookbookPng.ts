import type { HydratedOutfit } from "@/lib/api-helpers";
import { garmentImageUrl, TIER_LABELS } from "@/lib/ui-labels";
import { computeLookbookSlots } from "./lookbookLayout";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let current = "";
  for (const ch of text) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportLookbookPng(outfit: HydratedOutfit): Promise<void> {
  const width = 960;
  const collageHeight = 1120;
  const footerHeight = 280;
  const height = collageHeight + footerHeight;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Warm studio paper backdrop
  ctx.fillStyle = "#F7F5F0";
  ctx.fillRect(0, 0, width, height);

  // Subtle editorial border
  ctx.strokeStyle = "#E5E0D8";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Header brand stamp
  ctx.fillStyle = "#8B5E3C";
  ctx.font = "600 18px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("PERSONAL MENSWEAR LOOKBOOK", 54, 68);

  const tierInfo = TIER_LABELS[outfit.tier];
  ctx.fillStyle = "#1C1B19";
  ctx.font = "600 20px -apple-system, BlinkMacSystemFont, sans-serif";
  const badgeText = tierInfo.label;
  const badgeW = ctx.measureText(badgeText).width + 32;
  ctx.fillRect(width - 54 - badgeW, 44, badgeW, 34);
  ctx.fillStyle = "#F7F5F0";
  ctx.fillText(badgeText, width - 54 - badgeW + 16, 68);

  // Flat-lay collage area
  const collageTop = 96;
  const collageInnerH = collageHeight - collageTop - 24;
  const collageInnerW = width - 96;
  const collageLeft = 48;

  const slots = computeLookbookSlots(outfit.garments);
  for (const slot of slots) {
    try {
      const img = await loadImage(garmentImageUrl(slot.garment));
      const boxX = collageLeft + slot.x * collageInnerW;
      const boxY = collageTop + slot.y * collageInnerH;
      const boxW = slot.w * collageInnerW;
      const boxH = slot.h * collageInnerH - 28;

      const scale = Math.min(boxW / img.width, boxH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const drawX = boxX + (boxW - drawW) / 2;
      const drawY = boxY + (boxH - drawH) / 2;

      ctx.save();
      ctx.shadowColor = "rgba(28, 27, 25, 0.16)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();

      ctx.fillStyle = "#6E6961";
      ctx.font = "500 18px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
      const label = slot.garment.name.slice(0, 14);
      const tw = ctx.measureText(label).width;
      ctx.fillText(label, boxX + (boxW - tw) / 2, boxY + boxH + 22);
    } catch {
      // Skip image if unavailable
    }
  }

  // Divider
  ctx.strokeStyle = "#E5E0D8";
  ctx.beginPath();
  ctx.moveTo(54, collageHeight);
  ctx.lineTo(width - 54, collageHeight);
  ctx.stroke();

  // Footer text
  ctx.fillStyle = "#1C1B19";
  ctx.font = "700 34px Songti SC, Georgia, serif";
  ctx.fillText(outfit.title, 54, collageHeight + 56);

  ctx.fillStyle = "#4A4640";
  ctx.font = "400 22px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
  const conceptLines = wrapText(
    ctx,
    outfit.stylist_rationale.overall_concept,
    width - 108
  ).slice(0, 2);
  conceptLines.forEach((line, i) => {
    ctx.fillText(line, 54, collageHeight + 104 + i * 32);
  });

  const tip = outfit.stylist_rationale.styling_tips[0];
  if (tip) {
    ctx.fillStyle = "#8B5E3C";
    ctx.font = "500 20px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
    const tipLines = wrapText(ctx, `穿着细节：${tip}`, width - 108).slice(0, 2);
    tipLines.forEach((line, i) => {
      ctx.fillText(line, 54, collageHeight + 184 + i * 28);
    });
  }

  const dataUrl = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `lookbook-${outfit.title.replace(/\s+/g, "-")}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
