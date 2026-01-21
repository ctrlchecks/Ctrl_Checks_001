/**
 * Token Budget Utility
 * Enforces strict token limits BEFORE calling Ollama
 * Hard stop at 12,000 tokens (leaving 4k buffer for responses)
 */

/**
 * Estimate token count (rough approximation: 1 token ≈ 4 characters for English text)
 * For Ollama models, this is a conservative estimate
 */
export function estimateTokenCount(text: string): number {
  if (!text || text.length === 0) return 0;
  // Conservative estimate: 1 token ≈ 3.5 characters for mixed content
  return Math.ceil(text.length / 3.5);
}

/**
 * Token budget constants
 */
export const TOKEN_BUDGET = {
  // Ollama qwen2.5:7b context window: 16k tokens
  // We enforce 12k max input tokens, leaving 4k for response
  MAX_INPUT_TOKENS: 12000,
  // Buffer to ensure we never exceed
  SAFE_BUFFER: 500,
  // Hard stop - never exceed this
  HARD_LIMIT: 12500,
  // Max tokens for response generation
  MAX_OUTPUT_TOKENS: 2048,
} as const;

export interface TokenBudgetResult {
  isValid: boolean;
  estimatedTokens: number;
  maxTokens: number;
  exceeded: boolean;
  error?: string;
}

/**
 * Check if content fits within token budget
 * Returns validation result without throwing
 */
export function checkTokenBudget(
  content: string,
  phase?: string
): TokenBudgetResult {
  const estimated = estimateTokenCount(content);
  const exceeded = estimated > TOKEN_BUDGET.MAX_INPUT_TOKENS;
  
  const result: TokenBudgetResult = {
    isValid: !exceeded,
    estimatedTokens: estimated,
    maxTokens: TOKEN_BUDGET.MAX_INPUT_TOKENS,
    exceeded,
  };

  if (exceeded) {
    result.error = `Token limit exceeded: ${estimated} tokens (max: ${TOKEN_BUDGET.MAX_INPUT_TOKENS})${
      phase ? ` in phase: ${phase}` : ''
    }`;
  }

  if (phase) {
    console.log(`[TOKEN_BUDGET] ${phase}: ${estimated}/${TOKEN_BUDGET.MAX_INPUT_TOKENS} tokens`);
  }

  return result;
}

/**
 * Enforce token budget - THROWS if exceeded
 * Use this before making LLM calls
 */
export function enforceTokenBudget(
  content: string,
  phase?: string
): void {
  const check = checkTokenBudget(content, phase);
  if (!check.isValid) {
    throw new Error(check.error || 'Token budget exceeded');
  }
}

/**
 * Summarize or truncate content to fit token budget
 */
export function fitToTokenBudget(
  content: string,
  maxTokens: number = TOKEN_BUDGET.MAX_INPUT_TOKENS
): string {
  const estimated = estimateTokenCount(content);
  
  if (estimated <= maxTokens) {
    return content;
  }

  // Calculate max characters for target tokens
  const maxChars = maxTokens * 3.5;
  
  // Truncate and add indicator
  if (content.length > maxChars) {
    const truncated = content.substring(0, Math.floor(maxChars - 50));
    return truncated + '\n\n[Content truncated to fit token budget]';
  }

  return content;
}

/**
 * Estimate tokens for messages array
 */
export function estimateMessagesTokens(messages: Array<{ content: string }>): number {
  const fullText = messages.map(m => m.content).join('\n');
  return estimateTokenCount(fullText);
}

/**
 * Get token budget info for observability
 */
export function getTokenBudgetInfo(
  content: string,
  phase?: string
): {
  phase: string;
  estimatedTokens: number;
  maxTokens: number;
  usagePercent: number;
  hasBuffer: boolean;
} {
  const estimated = estimateTokenCount(content);
  const usagePercent = (estimated / TOKEN_BUDGET.MAX_INPUT_TOKENS) * 100;
  
  return {
    phase: phase || 'unknown',
    estimatedTokens: estimated,
    maxTokens: TOKEN_BUDGET.MAX_INPUT_TOKENS,
    usagePercent: Math.round(usagePercent * 10) / 10,
    hasBuffer: estimated < TOKEN_BUDGET.MAX_INPUT_TOKENS - TOKEN_BUDGET.SAFE_BUFFER,
  };
}
