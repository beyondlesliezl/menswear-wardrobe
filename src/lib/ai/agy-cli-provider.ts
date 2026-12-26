import { spawn } from "node:child_process";
import path from "node:path";
import {
  BodyAssessmentResultSchema,
  GapSuggestionSchema,
  GarmentAnalysisResultSchema,
  OutfitRecommendationPayloadSchema,
  type BodyAssessmentResult,
  type GapSuggestion,
  type GarmentAnalysisResult,
  type GeneratedOutfitDraft,
} from "../domain/types.ts";
import { validateOutfitGarments } from "../domain/validator.ts";
import { resolveWardrobeHome } from "../storage/index.ts";
import { AGY_CLI_CONFIG, resolveAgyBinary } from "./agy-probe-config.ts";
import {
  buildBodyAssessmentPrompt,
  buildGapAnalysisPrompt,
  buildGarmentAnalysisPrompt,
  buildOutfitPrompt,
} from "./prompt-builder.ts";
import {
  AIProviderError,
  type AIHealthStatus,
  type AIProvider,
  type AnalyzeGapInput,
  type AnalyzeGarmentInput,
  type AssessBodyInput,
  type GenerateOutfitsInput,
} from "./provider.ts";

export interface AgyExecResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
}

export type AgyExecRunner = (
  binary: string,
  args: string[],
  options: { cwd: string; timeoutMs: number }
) => Promise<AgyExecResult>;

function defaultExecRunner(
  binary: string,
  args: string[],
  options: { cwd: string; timeoutMs: number }
): Promise<AgyExecResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      cwd: options.cwd,
      env: {
        ...process.env,
        PATH: `${path.dirname(binary)}:${process.env.PATH ?? ""}`,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2000).unref();
      const err = Object.assign(
        new Error(`agy CLI timed out after ${options.timeoutMs}ms`),
        { killed: true, signal: "SIGTERM" }
      );
      reject(err);
    }, options.timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code });
    });
  });
}

function parseAgyEnvelope(stdout: string): unknown {
  const trimmed = stdout.trim();
  if (!trimmed) {
    throw new AIProviderError("AGY_INVALID_OUTPUT", "agy CLI 返回了空输出。");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    // Handle cases where a stray line precedes the final JSON line
    const lines = trimmed.split(/\r?\n/).reverse();
    const jsonLine = lines.find((l) => l.trim().startsWith("{") && l.trim().endsWith("}"));
    if (!jsonLine) {
      throw new AIProviderError(
        "AGY_INVALID_OUTPUT",
        "无法解析 agy CLI 返回的 JSON。",
        trimmed.slice(0, 400)
      );
    }
    try {
      parsed = JSON.parse(jsonLine) as Record<string, unknown>;
    } catch {
      throw new AIProviderError(
        "AGY_INVALID_OUTPUT",
        "无法解析 agy CLI 返回的 JSON。",
        jsonLine.slice(0, 400)
      );
    }
  }

  if (parsed.status && parsed.status !== "SUCCESS") {
    const errText = String(parsed.error ?? parsed.status);
    if (/auth|login|credential/i.test(errText)) {
      throw new AIProviderError(
        "AGY_NOT_AUTHENTICATED",
        "agy CLI 尚未登录或登录态已失效，请在终端运行 agy login。",
        errText
      );
    }
    throw new AIProviderError("AGY_INVALID_OUTPUT", `agy CLI 执行失败：${errText}`, errText);
  }

  if (parsed.structured_output !== undefined) {
    return parsed.structured_output;
  }
  if (typeof parsed.response === "string") {
    try {
      return JSON.parse(parsed.response);
    } catch {
      throw new AIProviderError(
        "AGY_INVALID_OUTPUT",
        "agy CLI 未返回合法的 structured_output。",
        parsed.response.slice(0, 400)
      );
    }
  }
  throw new AIProviderError("AGY_INVALID_OUTPUT", "agy CLI 返回体缺少 structured_output。");
}

function mapExecFailure(err: unknown): AIProviderError {
  if (err instanceof AIProviderError) return err;
  const e = err as { code?: string; killed?: boolean; signal?: string; message?: string };
  if (e?.code === "ENOENT") {
    return new AIProviderError(
      "AGY_NOT_INSTALLED",
      "未检测到官方 agy CLI。请在 Mac 终端运行安装命令并登录，或先使用 Antigravity App 对话模式。",
      e.message
    );
  }
  if (e?.killed || e?.signal === "SIGTERM" || /timed out/i.test(e?.message ?? "")) {
    return new AIProviderError(
      "AGY_TIMEOUT",
      "AI 响应超时，请稍后重试，或在档案设置中切换更快的模型档位。",
      e.message
    );
  }
  return new AIProviderError("AGY_INVALID_OUTPUT", e?.message ?? "agy CLI 调用失败。");
}

export class AgyCliProvider implements AIProvider {
  private readonly runner: AgyExecRunner;
  private readonly homeDir: string;
  private readonly timeoutMs: number;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    options: {
      runner?: AgyExecRunner;
      homeDir?: string;
      timeoutMs?: number;
    } = {}
  ) {
    this.runner = options.runner ?? defaultExecRunner;
    this.homeDir = options.homeDir ?? resolveWardrobeHome();
    this.timeoutMs = options.timeoutMs ?? AGY_CLI_CONFIG.defaultTimeoutMs;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private schemaPath(filename: string): string {
    return path.join(this.homeDir, "schemas", filename);
  }

  private async runStructuredPrompt(
    prompt: string,
    schemaFile: string,
    modelOverride?: string
  ): Promise<unknown> {
    return this.enqueue(async () => {
      const binary = resolveAgyBinary();
      const timeoutSec = Math.max(15, Math.ceil(this.timeoutMs / 1000));
      const args: string[] = [
        "-p",
        prompt,
        ...AGY_CLI_CONFIG.readOnlyArgs,
        ...AGY_CLI_CONFIG.jsonOutputArgs,
        "--json-schema",
        this.schemaPath(schemaFile),
        "--print-timeout",
        `${timeoutSec}s`,
      ];
      if (modelOverride && modelOverride.trim().length > 0) {
        args.push("--model", modelOverride.trim());
      }

      let result: AgyExecResult;
      try {
        result = await this.runner(binary, args, {
          cwd: this.homeDir,
          timeoutMs: this.timeoutMs,
        });
      } catch (err) {
        throw mapExecFailure(err);
      }

      if (result.exitCode !== 0) {
        const combined = `${result.stderr}\n${result.stdout}`.trim();
        if (/auth|login|sign in|credential/i.test(combined)) {
          throw new AIProviderError(
            "AGY_NOT_AUTHENTICATED",
            "agy CLI 尚未登录，请在终端执行 agy login 完成授权。",
            combined.slice(0, 400)
          );
        }
        throw new AIProviderError(
          "AGY_INVALID_OUTPUT",
          `agy CLI 异常退出（code ${result.exitCode}）。`,
          combined.slice(0, 400)
        );
      }

      return parseAgyEnvelope(result.stdout);
    });
  }

  async checkHealth(): Promise<AIHealthStatus> {
    const binary = resolveAgyBinary();
    try {
      const ver = await this.runner(binary, ["--version"], {
        cwd: this.homeDir,
        timeoutMs: 8_000,
      });
      if (ver.exitCode !== 0) {
        return {
          available: false,
          authenticated: false,
          errorCode: "AGY_NOT_INSTALLED",
          message: "agy CLI 无法运行，请检查安装。",
        };
      }
      const version = ver.stdout.trim().split(/\r?\n/)[0];
      const login = await this.runner(binary, ["login", "--status"], {
        cwd: this.homeDir,
        timeoutMs: 8_000,
      });
      if (login.exitCode !== 0) {
        return {
          available: true,
          authenticated: false,
          version,
          errorCode: "AGY_NOT_AUTHENTICATED",
          message: "agy CLI 已安装但尚未登录，请在终端运行 agy login。",
        };
      }
      const accountInfo = login.stdout.trim();
      return {
        available: true,
        authenticated: true,
        version,
        accountInfo,
        message: accountInfo || `agy ${version} 已就绪`,
      };
    } catch (err) {
      const mapped = mapExecFailure(err);
      return {
        available: false,
        authenticated: false,
        errorCode: mapped.code,
        message: mapped.message,
      };
    }
  }

  async analyzeGarment(input: AnalyzeGarmentInput): Promise<GarmentAnalysisResult> {
    const prompt = buildGarmentAnalysisPrompt(input);
    const raw = await this.runStructuredPrompt(
      prompt,
      "garment-analysis.schema.json",
      input.modelOverride
    );
    const parsed = GarmentAnalysisResultSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AIProviderError(
        "AGY_INVALID_OUTPUT",
        "衣物识别返回字段不符合规范。",
        parsed.error.message
      );
    }
    return parsed.data;
  }

  async generateOutfits(input: GenerateOutfitsInput): Promise<GeneratedOutfitDraft[]> {
    const validateAll = (drafts: GeneratedOutfitDraft[]): string[] => {
      const violations: string[] = [];
      drafts.forEach((draft, idx) => {
        const res = validateOutfitGarments(draft.garment_ids, input.wardrobe);
        if (!res.ok) {
          violations.push(`方案 ${idx + 1}（${draft.title}）：${res.violations.join("；")}`);
        }
        if (input.anchorGarment && !draft.garment_ids.includes(input.anchorGarment.id)) {
          violations.push(
            `方案 ${idx + 1}（${draft.title}）未包含指定主角单品 ${input.anchorGarment.id}`
          );
        }
      });
      return violations;
    };

    let correction: string | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const prompt = buildOutfitPrompt(input, correction);
      const raw = await this.runStructuredPrompt(
        prompt,
        "outfit-recommendation.schema.json",
        input.modelOverride
      );
      const parsed = OutfitRecommendationPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        if (attempt === 0) {
          correction = `JSON 结构校验未通过：${parsed.error.message}`;
          continue;
        }
        throw new AIProviderError(
          "AGY_INVALID_OUTPUT",
          "AI 返回的搭配结构不符合规范。",
          parsed.error.message
        );
      }

      const violations = validateAll(parsed.data.outfits);
      if (violations.length === 0) {
        return parsed.data.outfits.map((draft) => ({
          ...draft,
          garment_ids: draft.garment_ids.map((id) => id.trim()),
        }));
      }

      if (attempt === 0) {
        correction = violations.join("\n");
        continue;
      }

      throw new AIProviderError(
        "HALLUCINATION_VALIDATION_FAILED",
        "AI 两次返回中仍包含衣橱不存在或不可用的单品 ID，已拦截该结果。",
        violations.join("\n")
      );
    }

    throw new AIProviderError("HALLUCINATION_VALIDATION_FAILED", "搭配校验未通过。");
  }

  async assessBody(input: AssessBodyInput): Promise<BodyAssessmentResult> {
    const prompt = buildBodyAssessmentPrompt(input);
    const raw = await this.runStructuredPrompt(
      prompt,
      "body-assessment.schema.json",
      input.modelOverride
    );
    const parsed = BodyAssessmentResultSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AIProviderError(
        "AGY_INVALID_OUTPUT",
        "体型评估返回字段不符合规范。",
        parsed.error.message
      );
    }
    return parsed.data;
  }

  async analyzeGap(input: AnalyzeGapInput): Promise<GapSuggestion> {
    const prompt = buildGapAnalysisPrompt(input);
    const raw = await this.runStructuredPrompt(
      prompt,
      "gap-analysis.schema.json",
      input.modelOverride
    );
    const parsed = GapSuggestionSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AIProviderError(
        "AGY_INVALID_OUTPUT",
        "衣橱补缺分析返回字段不符合规范。",
        parsed.error.message
      );
    }
    return parsed.data;
  }
}
