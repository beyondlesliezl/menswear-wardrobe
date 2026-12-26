import { NextResponse } from "next/server";
import { AIProviderError } from "@/lib/ai/provider";
import type { Garment, Outfit } from "@/lib/domain/types";

export interface HydratedOutfit extends Outfit {
  garments: Garment[];
}

export function hydrateOutfit(outfit: Outfit, wardrobeById: Map<string, Garment>): HydratedOutfit {
  const garments = outfit.garment_ids
    .map((id) => wardrobeById.get(id))
    .filter((g): g is Garment => Boolean(g));
  return { ...outfit, garments };
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof AIProviderError) {
    const statusMap: Record<AIProviderError["code"], number> = {
      AGY_NOT_INSTALLED: 503,
      AGY_NOT_AUTHENTICATED: 503,
      AGY_TIMEOUT: 504,
      AGY_INVALID_OUTPUT: 502,
      HALLUCINATION_VALIDATION_FAILED: 422,
    };
    return NextResponse.json(
      { error: err.message, code: err.code, details: err.details },
      { status: statusMap[err.code] ?? 500 }
    );
  }
  const message = err instanceof Error ? err.message : "服务器内部错误";
  return NextResponse.json({ error: message, code: "INTERNAL_ERROR" }, { status: 500 });
}
