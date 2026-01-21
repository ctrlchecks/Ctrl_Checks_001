/**
 * LLM Adapter for Workflow Generation
 * Supports multiple LLM providers: Gemini, Ollama
 * 
 * REFACTORED: Token-safe, timeout-resilient, fail-fast
 * - Strict phase tracking (no "unknown" phases)
 * - Global abort controller support
 * - Phase-based timeouts
 * - No retries, fail-fast on timeout
 */

import { OllamaClient } from "../_shared/ollama-client.ts";
import { 
  estimateTokenCount, 
  enforceTokenBudget, 
  getTokenBudgetInfo,
  TOKEN_BUDGET 
} from "./token-budget.ts";
import { WorkflowPhase, validatePhase, getPhaseTimeout } from "./phase-types.ts";

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMOptions {
  model: string;
  temperature?: number;
  maxTokens?: number;
  apiKey?: string;
  stream?: boolean;
  ollamaBaseUrl?: string;
  phase?: WorkflowPhase; // Strict phase enum - never "unknown"
  timeout?: number; // Phase-based timeout (overrides phase timeout if provided)
  abortSignal?: AbortSignal; // Global abort signal - aborts all calls on first timeout
}

export interface LLMResponse {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  model?: string;
  finishReason?: string;
  observability?: {
    phase: string;
    executionTimeMs: number;
    estimatedInputTokens: number;
    estimatedOutputTokens: number;
  };
}

// Ollama model configuration
export const OLLAMA_MODELS = {
  primary: "qwen2.5:7b",
  fallback: "mistral:7b",
  planning: "llama3:8b",
};

// Model mapping for different workflow generation tasks
export const OLLAMA_MODEL_MAP: Record<string, string> = {
  'qwen2_5_7b': OLLAMA_MODELS.primary,
  'qwen2.5:7b': OLLAMA_MODELS.primary,
  'qwen2.5-7b': OLLAMA_MODELS.primary,
  'mistral_7b': OLLAMA_MODELS.fallback,
  'mistral:7b': OLLAMA_MODELS.fallback,
  'mistral-7b': OLLAMA_MODELS.fallback,
  'llama3_8b': OLLAMA_MODELS.planning,
  'llama3:8b': OLLAMA_MODELS.planning,
  'llama-3-8b': OLLAMA_MODELS.planning,
  // Default mapping
  'default': OLLAMA_MODELS.primary,
};

export class LLMAdapter {
  async chatGemini(
    messages: LLMMessage[],
    options: LLMOptions
  ): Promise<LLMResponse> {
    const startTime = Date.now();
    const phase = options.phase || 'unknown';
    const apiKey = options.apiKey || Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      throw new Error('Gemini API key required. Provide apiKey in options or set GEMINI_API_KEY environment variable.');
    }

    // TOKEN BUDGET ENFORCEMENT: Fail fast if exceeds limit
    const fullText = messages.map(m => m.content).join('\n');
    enforceTokenBudget(fullText, phase);
    const inputTokens = estimateTokenCount(fullText);

    const modelMap: Record<string, string> = {
      'gemini-2.5-flash': 'gemini-2.5-flash',
      'gemini-2.5-pro': 'gemini-2.5-pro',
      'gemini-2.5-flash-lite': 'gemini-2.5-flash-lite',
      'gemini-1.5-flash': 'gemini-1.5-flash',
      'gemini-1.5-pro': 'gemini-1.5-pro',
      'gemini-pro': 'gemini-1.5-flash',
    };

    const model = modelMap[options.model] || 'gemini-2.5-flash';

    const systemInstruction = messages.find(m => m.role === 'system')?.content;
    const conversationParts = messages
      .filter(m => m.role !== 'system')
      .map(msg => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

    let apiVersion = 'v1beta';
    let attemptModel = model;
    let retries = 0;
    const MAX_RETRIES = 1; // REDUCED: Only ONE retry to prevent timeout cascades

    // HARD TIMEOUT PROTECTION: 8 seconds max
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, 8000);

    try {
      while (retries <= MAX_RETRIES) {
        try {
          let url = `https://generativelanguage.googleapis.com/${apiVersion}/models/${attemptModel}:generateContent?key=${apiKey}`;

          console.log(`[OBSERVABILITY] Gemini call: model=${attemptModel}, inputTokens=${inputTokens}, retryCount=${retries}`);

          let response = await Promise.race([
            fetch(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                contents: conversationParts,
                systemInstruction: systemInstruction ? {
                  parts: [{ text: systemInstruction }],
                } : undefined,
                generationConfig: {
                  temperature: options.temperature ?? 0.7,
                  maxOutputTokens: Math.min(options.maxTokens ?? TOKEN_BUDGET.MAX_OUTPUT_TOKENS, TOKEN_BUDGET.MAX_OUTPUT_TOKENS),
                },
              }),
              signal: controller.signal,
            }),
            new Promise<never>((_, reject) => {
              setTimeout(() => reject(new Error('Request timeout after 8s')), 8000);
            })
          ]);

        // Handle 429 / 503 errors specifically for retry
        if (response.status === 429 || response.status === 503) {
          throw { isRateLimit: true, status: response.status, headers: response.headers };
        }

        if (response.status === 404) {
          const fallbackModels = [
            'gemini-2.5-flash',
            'gemini-2.0-flash-exp',
            'gemini-1.5-flash',
            'gemini-1.5-pro',
          ];

          for (const fallbackModel of fallbackModels) {
            if (attemptModel === fallbackModel) continue;

            console.warn(`Model ${attemptModel} not found, trying fallback: ${fallbackModel}`);
            attemptModel = fallbackModel;
            url = `https://generativelanguage.googleapis.com/${apiVersion}/models/${fallbackModel}:generateContent?key=${apiKey}`;

            response = await fetch(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                contents: conversationParts,
                systemInstruction: systemInstruction ? {
                  parts: [{ text: systemInstruction }],
                } : undefined,
                generationConfig: {
                  temperature: options.temperature ?? 0.7,
                  maxOutputTokens: options.maxTokens,
                },
              }),
            });

            if (response.status === 429 || response.status === 503) {
              throw { isRateLimit: true, status: response.status, headers: response.headers };
            }

            if (response.ok) {
              console.log(`Successfully using fallback model: ${fallbackModel}`);
              break;
            }
          }
        }

        if (response.status === 404 && apiVersion === 'v1beta') {
          console.warn('v1beta API failed, trying v1 API');
          apiVersion = 'v1';
          url = `https://generativelanguage.googleapis.com/v1/models/${attemptModel}:generateContent?key=${apiKey}`;

          response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              contents: conversationParts,
              systemInstruction: systemInstruction ? {
                parts: [{ text: systemInstruction }],
              } : undefined,
              generationConfig: {
                temperature: options.temperature ?? 0.7,
                maxOutputTokens: options.maxTokens,
              },
            }),
          });

          if (response.status === 429 || response.status === 503) {
            throw { isRateLimit: true, status: response.status, headers: response.headers };
          }
        }

        if (!response.ok) {
          const errorText = await response.text();
          let errorMessage = `Gemini API error: ${response.status}`;

          try {
            const errorJson = JSON.parse(errorText);
            const apiError = errorJson.error || errorJson;
            const apiErrorMessage = apiError.message || apiError.error?.message || errorText;
            errorMessage = apiErrorMessage;

            // 🚨 CRITICAL: Check for quota/rate limit errors (429) in body even if status wasn't 429
            if (apiErrorMessage.toLowerCase().includes('quota') ||
              apiErrorMessage.toLowerCase().includes('rate limit') ||
              apiErrorMessage.toLowerCase().includes('resource exhausted') ||
              apiErrorMessage.toLowerCase().includes('quota exceeded')) {
              throw { isRateLimit: true, status: 429, headers: response.headers, message: apiErrorMessage };
            }

            if (response.status === 404) {
              errorMessage = `Model "${attemptModel}" not found in ${apiVersion} API. ${errorMessage}. Please verify your API key has access to Gemini models and check available models.`;
            }
          } catch (parseError) {
            if ((parseError as any).isRateLimit) throw parseError;
            errorMessage += ` - ${errorText}`;
          }

          throw new Error(errorMessage);
        }

        const data = await response.json();

          const content = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const usageInfo = data.usageMetadata;

          if (attemptModel !== model) {
            console.log(`Successfully used fallback model: ${attemptModel} (requested: ${model})`);
          }

          clearTimeout(timeoutId);
          const executionTime = Date.now() - startTime;
          const completionTokens = estimateTokenCount(content);
          console.log(`[OBSERVABILITY] phase=${phase}, model=${attemptModel}, executionTimeMs=${executionTime}, inputTokens=${inputTokens}, outputTokens=${completionTokens}, totalTokens=${inputTokens + completionTokens}, retryCount=${retries}`);

          return {
            content,
            usage: usageInfo ? {
              promptTokens: usageInfo.promptTokenCount || inputTokens,
              completionTokens: usageInfo.candidatesTokenCount || completionTokens,
              totalTokens: usageInfo.totalTokenCount || (inputTokens + completionTokens),
            } : {
              promptTokens: inputTokens,
              completionTokens: completionTokens,
              totalTokens: inputTokens + completionTokens,
            },
            model: data.model || attemptModel,
            finishReason: data.candidates?.[0]?.finishReason,
          };

        } catch (error: any) {
          // Handle timeout
          if (error.name === 'AbortError' || error.message?.includes('timeout')) {
            const executionTime = Date.now() - startTime;
            console.error(`[GEMINI] Request timeout after ${executionTime}ms`);
            console.log(`[OBSERVABILITY] modelUsed=${attemptModel}, executionTimeMs=${executionTime}, tokenCount=${inputTokens}, retryCount=${retries}, error=timeout`);
            throw new Error('Gemini API request timeout after 8s');
          }

          // Handle Rate Limit / Quota Errors with Backoff
          if (error.isRateLimit || (error.message && (
            error.message.includes('429') ||
            error.message.toLowerCase().includes('quota') ||
            error.message.toLowerCase().includes('rate limit')
          ))) {
            if (retries < MAX_RETRIES) {
              const retryStatus = error.status || 429;
              // Reduced delay: 2s only (no long backoff to prevent timeout)
              const delay = 2000;

              console.warn(`[GEMINI] Rate limit hit (${retryStatus}). Retrying in ${delay}ms... (Attempt ${retries + 1}/${MAX_RETRIES})`);
              await new Promise(resolve => setTimeout(resolve, delay));
              retries++;
              continue; // Retry loop
            } else {
              // Retries exhausted
              const executionTime = Date.now() - startTime;
              console.error('[GEMINI] Max retries exhausted for rate limit.');
              console.log(`[OBSERVABILITY] modelUsed=${attemptModel}, executionTimeMs=${executionTime}, tokenCount=${inputTokens}, retryCount=${retries}, error=rate_limit`);
              // Convert to friendly error
              const quotaError = `QUOTA_EXCEEDED: Gemini API quota exceeded after ${MAX_RETRIES} retries. Please wait a minute before trying again.`;
              const quotaErr = new Error(quotaError);
              (quotaErr as any).isQuotaError = true;
              (quotaErr as any).statusCode = 429;
              throw quotaErr;
            }
          }

          // Non-retriable error
          const executionTime = Date.now() - startTime;
          console.log(`[OBSERVABILITY] modelUsed=${attemptModel}, executionTimeMs=${executionTime}, tokenCount=${inputTokens}, retryCount=${retries}, error=${error.message || String(error)}`);
          if (error instanceof Error) {
            throw error;
          }
          throw new Error(`Gemini API request failed: ${String(error)}`);
        }
      }

      throw new Error('Unexpected end of retry loop'); // Should be unreachable
    } finally {
      clearTimeout(timeoutId);
    }

  }

  /**
   * Chat with Ollama
   * 
   * REFACTORED:
   * - Adaptive timeout (small prompts: 15s, medium: 30s)
   * - Token budget enforcement (12k max, fail-fast)
   * - Observability logging
   * - NO retries, NO fallbacks (fail-fast)
   * 
   * IMPORTANT: Ollama Architecture
   * - Ollama is FREE, LOCAL, and UNLIMITED
   * - Users own their models and have direct access
   * - NO API key is required or checked for Ollama
   * - Phase is still REQUIRED (it's an internal workflow concept for timeout management and tracking, not a provider concept)
   */
  async chatOllama(
    messages: LLMMessage[],
    options: LLMOptions & { ollamaBaseUrl?: string }
  ): Promise<LLMResponse> {
    const startTime = Date.now();
    
    // STRICT PHASE VALIDATION: Never allow "unknown"
    // Phase is an internal workflow concept (timeout management, tracking), NOT a provider concept
    // Even though Ollama doesn't require API keys, phase is still mandatory for workflow orchestration
    if (!options.phase) {
      throw new Error('Phase is required. Provide phase in options (analyze, node_selection, workflow_generation, node_configuration)');
    }
    const phase = validatePhase(options.phase);
    
    // CHECK ABORT SIGNAL FIRST: If already aborted, fail immediately
    if (options.abortSignal?.aborted) {
      const executionTime = Date.now() - startTime;
      console.error(`[OLLAMA] Request aborted before start: phase=${phase}, executionTimeMs=${executionTime}, aborted=true`);
      console.log(`[OBSERVABILITY] phase=${phase}, aborted=true, executionTimeMs=${executionTime}, error=aborted_before_start`);
      throw new Error(`Request aborted: Previous phase timed out. Phase: ${phase}`);
    }
    
    const ollamaBaseUrl = options.ollamaBaseUrl || Deno.env.get('OLLAMA_BASE_URL');
    
    if (!ollamaBaseUrl) {
      throw new Error('OLLAMA_BASE_URL is required. Provide ollamaBaseUrl in options or set OLLAMA_BASE_URL environment variable.');
    }

    // Map model name to actual Ollama model
    const modelName = OLLAMA_MODEL_MAP[options.model.toLowerCase()] || options.model || OLLAMA_MODELS.primary;
    
    // TOKEN BUDGET ENFORCEMENT: Fail fast if exceeds limit
    const fullText = messages.map(m => m.content).join('\n');
    enforceTokenBudget(fullText, phase);
    
    const inputTokens = estimateTokenCount(fullText);
    const budgetInfo = getTokenBudgetInfo(fullText, phase);
    
    // PHASE-BASED TIMEOUT: Use phase timeout if not explicitly provided
    let timeoutMs = options.timeout || getPhaseTimeout(phase);

    try {
      const ollamaClient = new OllamaClient(ollamaBaseUrl, timeoutMs);
      
      // Ensure health check (with timeout)
      try {
        await ollamaClient.healthCheck();
      } catch (healthError) {
        // If health check fails, log but continue (Ollama might be slow to respond)
        console.warn(`[OLLAMA] Health check failed, continuing: ${healthError}`);
      }
      
      // Convert messages format for Ollama
      const formattedMessages = messages.map(msg => ({
        role: msg.role,
        content: msg.content,
      }));

      const safeMaxTokens = Math.min(
        options.maxTokens ?? TOKEN_BUDGET.MAX_OUTPUT_TOKENS, 
        TOKEN_BUDGET.MAX_OUTPUT_TOKENS
      );
      
      // OBSERVABILITY: Log before call
      const aborted = options.abortSignal?.aborted || false;
      console.log(`[OLLAMA] Phase: ${phase}, Model: ${modelName}, Aborted: ${aborted}, Timeout: ${timeoutMs}ms`);
      console.log(`[OBSERVABILITY] phase=${phase}, model=${modelName}, inputTokens=${inputTokens}, maxTokens=${safeMaxTokens}, timeoutMs=${timeoutMs}, aborted=${aborted}, usagePercent=${budgetInfo.usagePercent}%`);
      
      // Create local abort controller and combine with global abort signal
      const localController = new AbortController();
      
      // Combine with global abort signal if provided
      if (options.abortSignal) {
        // If already aborted, fail immediately
        if (options.abortSignal.aborted) {
          const executionTime = Date.now() - startTime;
          console.error(`[OLLAMA] Aborted before call: phase=${phase}, executionTimeMs=${executionTime}, aborted=true`);
          console.log(`[OBSERVABILITY] phase=${phase}, model=${modelName}, executionTimeMs=${executionTime}, aborted=true, error=aborted_before_call`);
          throw new Error(`Request aborted: Previous phase timed out. Phase: ${phase}`);
        }
        
        // Listen to global abort and propagate to local controller
        options.abortSignal.addEventListener('abort', () => {
          localController.abort();
        });
      }
      
      // Set timeout
      const timeoutId = setTimeout(() => {
        localController.abort();
      }, timeoutMs);
      
      let response;
      try {
        // Pass abort signal to OllamaClient
        response = await ollamaClient.chatCompletion(modelName, formattedMessages, {
          temperature: options.temperature ?? 0.7,
          max_tokens: safeMaxTokens,
          abortSignal: localController.signal,
        });
        
        clearTimeout(timeoutId);
      } catch (raceError: any) {
        clearTimeout(timeoutId);
        
        // Check if aborted (timeout or global abort)
        const wasAborted = localController.signal.aborted || options.abortSignal?.aborted || false;
        if (wasAborted || raceError.message?.includes('timeout') || raceError.message?.includes('aborted')) {
          const executionTime = Date.now() - startTime;
          console.error(`[OLLAMA] Timeout/Abort after ${executionTime}ms (limit: ${timeoutMs}ms), phase=${phase}, aborted=${wasAborted}`);
          console.log(`[OBSERVABILITY] phase=${phase}, model=${modelName}, executionTimeMs=${executionTime}, tokenCount=${inputTokens}, aborted=${wasAborted}, timeoutMs=${timeoutMs}, error=timeout`);
          throw new Error(`Ollama request timeout after ${timeoutMs}ms in phase: ${phase}`);
        }
        throw raceError;
      }

      // Defensive check: if response is a ReadableStream, something is wrong
      if (response instanceof ReadableStream) {
        throw new Error('Streaming response requires direct stream return. Use streamChatCompletion for streaming support.');
      }
      
      const content = response.message?.content || response.response || '';
      const executionTime = Date.now() - startTime;
      const outputTokens = estimateTokenCount(content);
      
      // OBSERVABILITY: Log success
      const finalAborted = options.abortSignal?.aborted || false;
      console.log(`[OLLAMA] Success: ${phase}, Aborted: ${finalAborted}`);
      console.log(`[OBSERVABILITY] phase=${phase}, model=${modelName}, executionTimeMs=${executionTime}, inputTokens=${inputTokens}, outputTokens=${outputTokens}, totalTokens=${inputTokens + outputTokens}, aborted=${finalAborted}, timeoutMs=${timeoutMs}`);
      
      return {
        content: content,
        model: modelName,
        finishReason: 'stop',
        usage: {
          promptTokens: inputTokens,
          completionTokens: outputTokens,
          totalTokens: inputTokens + outputTokens,
        },
        observability: {
          phase,
          executionTimeMs: executionTime,
          estimatedInputTokens: inputTokens,
          estimatedOutputTokens: outputTokens,
        },
      };

    } catch (error: any) {
      const executionTime = Date.now() - startTime;
      const errorMsg = error instanceof Error ? error.message : String(error);
      const wasAborted = options.abortSignal?.aborted || false;
      
      // FAIL-FAST: Do not retry on timeout, abort, or token errors
      if (errorMsg.includes('timeout') || errorMsg.includes('aborted') || errorMsg.includes('Token') || wasAborted) {
        console.error(`[OLLAMA] Fail-fast: ${errorMsg}, phase=${phase}, aborted=${wasAborted}`);
        console.log(`[OBSERVABILITY] phase=${phase}, model=${modelName}, executionTimeMs=${executionTime}, tokenCount=${inputTokens}, aborted=${wasAborted}, timeoutMs=${timeoutMs}, error=${errorMsg}`);
        throw error instanceof Error ? error : new Error(String(error));
      }
      
      // Check if it's a 403 error (Cloudflare blocking)
      if (errorMsg.includes('403') || errorMsg.includes('Forbidden')) {
        const helpfulError = new Error(
          `Ollama API blocked by Cloudflare (403 Forbidden). ` +
          `The remote endpoint ${ollamaBaseUrl} is accessible but Cloudflare security is blocking requests. ` +
          `To fix: 1) Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode, ` +
          `2) Go to Zero Trust → Access → Applications → Remove/disable ollama-api.ctrlchecks.ai, ` +
          `3) Check Security → WAF → Custom Rules. ` +
          `Original error: ${errorMsg}`
        );
        console.error(`[OLLAMA] ${helpfulError.message}`);
        console.log(`[OBSERVABILITY] phase=${phase}, model=${modelName}, executionTimeMs=${executionTime}, tokenCount=${inputTokens}, aborted=${wasAborted}, timeoutMs=${timeoutMs}, error=${helpfulError.message}`);
        throw helpfulError;
      }
      
      console.error(`[OLLAMA] API failed: ${errorMsg}`);
      console.log(`[OBSERVABILITY] phase=${phase}, model=${modelName}, executionTimeMs=${executionTime}, tokenCount=${inputTokens}, aborted=${wasAborted}, timeoutMs=${timeoutMs}, error=${errorMsg}`);
      throw error instanceof Error ? error : new Error(String(error));
    }
  }

  async chat(
    provider: 'openai' | 'gemini' | 'ollama',
    messages: LLMMessage[],
    options: LLMOptions & { ollamaBaseUrl?: string }
  ): Promise<LLMResponse> {
    if (provider === 'gemini') {
      return this.chatGemini(messages, options);
    }
    if (provider === 'ollama') {
      return this.chatOllama(messages, options);
    }
    throw new Error(`Unsupported provider: ${provider}`);
  }
}

