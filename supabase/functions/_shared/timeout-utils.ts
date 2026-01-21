/**
 * Timeout and Network Error Utilities
 * 
 * Hardens Edge Functions against:
 * - DNS timeouts (Cloudflare tunnel lookup failures)
 * - context canceled errors
 * - fetch aborted errors
 * - Cascading retry loops
 */

// ============================================
// TIMEOUT CONSTANTS
// ============================================

/** Maximum time for analysis phase (15 seconds) */
export const ANALYSIS_TIMEOUT_MS = 15000;

/** Maximum time for generation phase (30 seconds) */
export const GENERATION_TIMEOUT_MS = 30000;

/** Maximum total Edge Function execution time (40 seconds - leave buffer for Supabase overhead) */
export const MAX_TOTAL_TIMEOUT_MS = 40000;

/** HTTP fetch timeout for LLM calls */
export const LLM_FETCH_TIMEOUT_MS = 25000; // Slightly less than GENERATION_TIMEOUT_MS

// ============================================
// NETWORK ERROR DETECTION
// ============================================

export interface NetworkErrorInfo {
  isNetworkError: boolean;
  isDNSError: boolean;
  isAbortError: boolean;
  isContextCanceled: boolean;
  errorType: 'NETWORK_ERROR' | 'MODEL_ERROR' | 'TIMEOUT_ERROR' | 'UNKNOWN';
  originalError: unknown;
}

/**
 * Detect network/tunnel errors that should fail fast (no retries)
 */
export function detectNetworkError(error: unknown): NetworkErrorInfo {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorName = error instanceof Error ? error.name : '';
  
  // Check for DNS lookup failures
  const isDNSError = 
    errorMessage.includes('DNS') ||
    errorMessage.includes('lookup') ||
    errorMessage.includes('ENOTFOUND') ||
    errorMessage.includes('getaddrinfo') ||
    errorMessage.includes('argotunnel') ||
    errorMessage.includes('region1.v2') ||
    errorName === 'OllamaDNSError';
  
  // Check for abort/cancel errors
  const isAbortError = 
    errorName === 'AbortError' ||
    errorMessage.includes('aborted') ||
    errorMessage.includes('signal') ||
    errorMessage.includes('abort');
  
  // Check for context canceled (Cloudflare tunnel specific)
  const isContextCanceled =
    errorMessage.includes('context canceled') ||
    errorMessage.includes('context cancelled') ||
    errorMessage.includes('context_canceled');
  
  const isNetworkError = isDNSError || isAbortError || isContextCanceled;
  
  let errorType: 'NETWORK_ERROR' | 'MODEL_ERROR' | 'TIMEOUT_ERROR' | 'UNKNOWN';
  if (isNetworkError || isAbortError) {
    errorType = isAbortError ? 'TIMEOUT_ERROR' : 'NETWORK_ERROR';
  } else if (errorMessage.includes('timeout') || errorMessage.includes('Timeout')) {
    errorType = 'TIMEOUT_ERROR';
  } else {
    errorType = 'MODEL_ERROR';
  }
  
  return {
    isNetworkError,
    isDNSError,
    isAbortError,
    isContextCanceled,
    errorType,
    originalError: error,
  };
}

/**
 * Create an AbortController with timeout
 */
export function createTimeoutController(timeoutMs: number): {
  controller: AbortController;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  
  return {
    controller,
    cleanup: () => clearTimeout(timeoutId),
  };
}

/**
 * Execute promise with timeout and abort signal propagation
 */
export async function executeWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  abortSignal?: AbortSignal
): Promise<T> {
  const { controller, cleanup } = createTimeoutController(timeoutMs);
  
  // Combine with external abort signal if provided
  if (abortSignal) {
    abortSignal.addEventListener('abort', () => controller.abort());
  }
  
  try {
    const result = await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () => {
          reject(new Error(`Operation timed out after ${timeoutMs}ms`));
        });
      }),
    ]);
    cleanup();
    return result;
  } catch (error) {
    cleanup();
    throw error;
  }
}

/**
 * Wrap fetch with timeout and abort handling
 */
export async function fetchWithTimeout(
  url: string | URL,
  init?: RequestInit,
  timeoutMs: number = LLM_FETCH_TIMEOUT_MS
): Promise<Response> {
  const { controller, cleanup } = createTimeoutController(timeoutMs);
  
  // Combine with existing signal if provided
  if (init?.signal) {
    init.signal.addEventListener('abort', () => controller.abort());
  }
  
  const mergedInit: RequestInit = {
    ...init,
    signal: controller.signal,
  };
  
  try {
    const response = await fetch(url, mergedInit);
    cleanup();
    return response;
  } catch (error) {
    cleanup();
    
    // Convert abort errors to timeout errors with context
    if (error instanceof Error && error.name === 'AbortError') {
      const networkInfo = detectNetworkError(error);
      if (networkInfo.isDNSError || networkInfo.isContextCanceled) {
        throw new Error(`Network error: DNS lookup failed or connection canceled for ${url}`);
      }
      throw new Error(`Request timed out after ${timeoutMs}ms for ${url}`);
    }
    
    throw error;
  }
}
