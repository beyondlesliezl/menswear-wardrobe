import type {
  BodyAssessmentResult,
  GapSuggestion,
  Garment,
  GarmentAnalysisResult,
  GeneratedOutfitDraft,
  Outfit,
  OutfitMode,
  UserProfile,
  WearLog,
} from "../domain/types.ts";

export type AIProviderErrorCode =
  | "AGY_NOT_INSTALLED"
  | "AGY_NOT_AUTHENTICATED"
  | "AGY_TIMEOUT"
  | "AGY_INVALID_OUTPUT"
  | "HALLUCINATION_VALIDATION_FAILED";

export class AIProviderError extends Error {
  readonly code: AIProviderErrorCode;
  readonly details?: string;

  constructor(code: AIProviderErrorCode, message: string, details?: string) {
    super(message);
    this.name = "AIProviderError";
    this.code = code;
    this.details = details;
  }
}

export interface AIHealthStatus {
  available: boolean;
  authenticated: boolean;
  version?: string;
  accountInfo?: string;
  errorCode?: AIProviderErrorCode;
  message: string;
}

export interface AnalyzeGarmentInput {
  imageAbsolutePath: string;
  userNotes?: string;
  modelOverride?: string;
}

export interface GenerateOutfitsInput {
  mode: OutfitMode;
  profile: UserProfile;
  wardrobe: Garment[];
  recentFeedback: WearLog[];
  anchorGarment?: Garment;
  occasion?: string;
  temperatureC?: number | null;
  weatherDesc?: string | null;
  extraPrompt?: string;
  modelOverride?: string;
}

export interface AssessBodyInput {
  photoAbsolutePaths: string[];
  profile: UserProfile;
  modelOverride?: string;
}

export interface AnalyzeGapInput {
  outfit: Outfit;
  profile: UserProfile;
  wardrobe: Garment[];
  modelOverride?: string;
}

export interface AIProvider {
  checkHealth(): Promise<AIHealthStatus>;
  analyzeGarment(input: AnalyzeGarmentInput): Promise<GarmentAnalysisResult>;
  generateOutfits(input: GenerateOutfitsInput): Promise<GeneratedOutfitDraft[]>;
  assessBody(input: AssessBodyInput): Promise<BodyAssessmentResult>;
  analyzeGap(input: AnalyzeGapInput): Promise<GapSuggestion>;
}
