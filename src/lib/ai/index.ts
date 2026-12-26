import { AgyCliProvider } from "./agy-cli-provider.ts";
import type { AIProvider } from "./provider.ts";

const globalForAI = globalThis as typeof globalThis & {
  __wardrobeAIProvider?: AIProvider | null;
};

export function getAIProvider(): AIProvider {
  if (!globalForAI.__wardrobeAIProvider) {
    globalForAI.__wardrobeAIProvider = new AgyCliProvider();
  }
  return globalForAI.__wardrobeAIProvider;
}

export function setAIProviderForTesting(provider: AIProvider | null): void {
  globalForAI.__wardrobeAIProvider = provider;
}
