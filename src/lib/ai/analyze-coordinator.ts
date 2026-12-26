import type { Garment } from "../domain/types.ts";
import { getStorage } from "../storage/index.ts";
import { getAIProvider } from "./index.ts";

export interface SingleFlightAnalyzeResult {
  garment: Garment | null;
  skipped: boolean;
  deduped: boolean;
}

const globalForAnalyze = globalThis as typeof globalThis & {
  __wardrobeInFlightGarments?: Map<string, Promise<SingleFlightAnalyzeResult>>;
};

function getInFlightMap(): Map<string, Promise<SingleFlightAnalyzeResult>> {
  if (!globalForAnalyze.__wardrobeInFlightGarments) {
    globalForAnalyze.__wardrobeInFlightGarments = new Map();
  }
  return globalForAnalyze.__wardrobeInFlightGarments;
}

export async function analyzeGarmentSingleFlight(
  garmentId: string,
  options: {
    userNotes?: string;
    modelOverride?: string;
    onlyIfPending?: boolean;
  } = {}
): Promise<SingleFlightAnalyzeResult> {
  const { homeDir, repo, media } = getStorage();
  const key = `${homeDir}::${garmentId}`;
  const inFlight = getInFlightMap();

  const existingPromise = inFlight.get(key);
  if (existingPromise) {
    const res = await existingPromise;
    return { ...res, deduped: true };
  }

  const run = (async (): Promise<SingleFlightAnalyzeResult> => {
    const current = repo.getGarment(garmentId);
    if (!current) {
      return { garment: null, skipped: true, deduped: false };
    }
    if (options.onlyIfPending && current.ai_status !== "pending") {
      return { garment: current, skipped: true, deduped: false };
    }

    const userNotes =
      options.userNotes !== undefined ? options.userNotes.trim() : current.user_notes;
    const settings = repo.getSettings();
    const effectiveModel =
      options.modelOverride?.trim() || settings.tag_model.trim() || undefined;

    const imageAbs = media.resolveAbsolutePath(current.original_image_path);
    const provider = getAIProvider();
    const analysis = await provider.analyzeGarment({
      imageAbsolutePath: imageAbs,
      userNotes,
      modelOverride: effectiveModel,
    });

    const updated = repo.updateGarment(garmentId, {
      ...analysis,
      user_notes: userNotes,
      ai_status: "analyzed",
    });
    return { garment: updated, skipped: false, deduped: false };
  })();

  inFlight.set(key, run);
  try {
    return await run;
  } finally {
    if (inFlight.get(key) === run) {
      inFlight.delete(key);
    }
  }
}
