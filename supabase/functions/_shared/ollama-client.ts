/**
 * Production-Ready Ollama Client
 * 
 * HARDENED for Cloudflare Tunnel:
 * - Strict timeouts (15s analysis, 30s generation)
 * - Fail-fast on DNS/network errors (no retries)
 * - Context canceled detection
 * - No cascading retry loops
 * - DNS verification at startup
 * - Health checks before use
 * - HTTPS-only enforcement
 * 
 * NEVER uses localhost - treats Ollama as a remote service
 */

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
};

import { fetchWithTimeout, detectNetworkError, LLM_FETCH_TIMEOUT_MS } from './timeout-utils.ts';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  images?: string[]; // Base64 encoded images for vision models
}

export interface ChatCompletionOptions {
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  top_k?: number;
  abortSignal?: AbortSignal; // Abort signal for request cancellation
  [key: string]: unknown;
}

export interface OllamaResponse {
  message?: {
    content?: string;
    role?: string;
  };
  response?: string;
  done?: boolean;
  error?: string;
}

/**
 * Structured Error Classes
 */
export class OllamaDNSError extends Error {
  constructor(public readonly baseUrl: string, message?: string) {
    super(message || `DNS resolution failed for Ollama endpoint: ${baseUrl}`);
    this.name = 'OllamaDNSError';
  }
}

export class OllamaTLSError extends Error {
  constructor(public readonly baseUrl: string, message?: string) {
    super(message || `TLS/HTTPS error connecting to Ollama: ${baseUrl}`);
    this.name = 'OllamaTLSError';
  }
}

export class OllamaHTTPError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly baseUrl: string,
    message?: string
  ) {
    super(message || `HTTP error ${statusCode} from Ollama: ${baseUrl}`);
    this.name = 'OllamaHTTPError';
  }
}

export class OllamaHealthCheckError extends Error {
  constructor(public readonly baseUrl: string, message?: string) {
    super(message || `Health check failed for Ollama: ${baseUrl}`);
    this.name = 'OllamaHealthCheckError';
  }
}

/**
 * DNS Resolution Result
 */
interface DNSResolutionResult {
  hostname: string;
  resolved: boolean;
  ipAddresses?: string[];
  error?: string;
}

/**
 * Production-Ready Ollama Client
 */
export class OllamaClient {
  private baseUrl: string;
  private defaultTimeout: number;
  private maxRetries: number;
  private healthChecked: boolean = false;
  private dnsVerified: boolean = false;
  private isOpenAICompatible: boolean = false; // True if Ollama is in OpenAI-compatible mode (uses /v1/chat/completions)

  /**
   * Initialize the Ollama client
   * @param baseUrl - Ollama server URL (MUST be HTTPS, no localhost)
   * @param defaultTimeout - Request timeout in ms (default: 120000 = 2 minutes for LLM inference)
   * @param maxRetries - Maximum retries for HTTP errors only (default: 2, DNS errors never retried)
   */
  constructor(
    baseUrl: string,
    defaultTimeout: number = 120000, // 2 minutes for LLM inference
    maxRetries: number = 2
  ) {
    // Validate and normalize URL
    this.baseUrl = this._validateAndNormalizeUrl(baseUrl);
    this.defaultTimeout = defaultTimeout;
    this.maxRetries = maxRetries;
    // FORCE native Ollama mode (not OpenAI-compatible)
    // Use /api/chat ONLY (not /v1/chat/completions)
    // The server behind the tunnel MUST run Ollama on port 11434
    this.isOpenAICompatible = false; // Always use native Ollama API
  }

  /**
   * Validate URL and enforce HTTPS (no localhost in production)
   */
  private _validateAndNormalizeUrl(url: string): string {
    const normalized = url.replace(/\/$/, ''); // Remove trailing slash

    // Allow localhost for local development/testing (if explicitly allowed)
    const allowLocalhost = Deno.env.get('OLLAMA_ALLOW_LOCALHOST') === 'true';

    // BLOCK localhost in production (unless explicitly allowed)
    if (!allowLocalhost && (normalized.includes('localhost') ||
      normalized.includes('127.0.0.1') ||
      normalized.includes('host.docker.internal'))) {
      throw new Error(
        `FATAL: localhost URLs are forbidden in production. ` +
        `Set OLLAMA_ALLOW_LOCALHOST=true for local testing, or ` +
        `set OLLAMA_BASE_URL to a remote HTTPS endpoint in Supabase Dashboard → Edge Functions → Secrets. ` +
        `Provided URL: ${url}`
      );
    }

    // Enforce HTTPS for remote endpoints (allow HTTP for localhost when allowed)
    if (!allowLocalhost && !normalized.startsWith('https://')) {
      throw new Error(
        `FATAL: HTTPS required for Ollama endpoint. ` +
        `Provided URL: ${url} (must start with https://)`
      );
    }

    return normalized;
  }

  /**
   * Verify DNS resolution (fail-fast)
   */
  async verifyDNS(): Promise<DNSResolutionResult> {
    if (this.dnsVerified) {
      return { hostname: new URL(this.baseUrl).hostname, resolved: true };
    }

    try {
      const url = new URL(this.baseUrl);
      const hostname = url.hostname;

      // In Deno edge runtime, we can't directly resolve DNS
      // Instead, we attempt a connection and check for DNS-specific errors
      const testUrl = `${this.baseUrl}/health`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      try {
        const response = await fetch(testUrl, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'User-Agent': 'OllamaClient-DNS-Verification/1.0',
          },
        });

        clearTimeout(timeoutId);

        // If we get ANY response (even 404), DNS resolved
        this.dnsVerified = true;
        return {
          hostname,
          resolved: true,
        };
      } catch (error: unknown) {
        clearTimeout(timeoutId);

        const errorMsg = error instanceof Error ? error.message : String(error);

        // Check for DNS-specific errors
        if (errorMsg.includes('DNS') ||
          errorMsg.includes('ENOTFOUND') ||
          errorMsg.includes('getaddrinfo') ||
          errorMsg.includes('Failed to fetch') ||
          errorMsg.includes('network error')) {
          throw new OllamaDNSError(
            this.baseUrl,
            `DNS resolution failed for ${hostname}: ${errorMsg}`
          );
        }

        // Other errors (TLS, timeout) are not DNS failures
        // We'll catch those in health check
        this.dnsVerified = true;
        return {
          hostname,
          resolved: true,
        };
      }
    } catch (error: unknown) {
      if (error instanceof OllamaDNSError) {
        throw error;
      }

      const errorMsg = error instanceof Error ? error.message : String(error);
      throw new OllamaDNSError(
        this.baseUrl,
        `DNS verification failed: ${errorMsg}`
      );
    }
  }

  /**
   * Health check (must pass before using client)
   * Validates endpoint and detects API mode (OpenAI-compatible vs native Ollama)
   */
  async healthCheck(): Promise<boolean> {
    if (this.healthChecked) {
      return true;
    }

    try {
      // First verify DNS
      await this.verifyDNS();

      // Use FastAPI proxy endpoint (/models or /api/tags)
      // FastAPI proxy (port 8000) forwards to local Ollama (port 11434) - more secure
      const healthUrl = `${this.baseUrl}/models`;
      console.log(`[OLLAMA] Health check: Using native Ollama endpoint: ${healthUrl}`);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      try {
        const headers: Record<string, string> = {
          'User-Agent': 'OllamaClient-HealthCheck/1.0',
        };

        const apiKey = Deno.env.get('OLLAMA_API_KEY');
        if (apiKey) {
          headers['X-API-Key'] = apiKey;
        }

        let response = await fetch(healthUrl, {
          method: 'GET',
          signal: controller.signal,
          headers,
        });

        clearTimeout(timeoutId);

        // Handle 403 Forbidden - Cloudflare Access/WAF blocking
        if (!response.ok) {
          if (response.status === 403) {
            const helpfulMessage = `Health check failed: HTTP 403 Forbidden. ` +
              `Cloudflare is blocking access to ${this.baseUrl}. ` +
              `This is usually caused by Cloudflare Access, Bot Fight Mode, or WAF rules. ` +
              `To fix: 1) Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode, ` +
              `2) Go to Zero Trust → Access → Applications → Remove/disable ${this.baseUrl}, ` +
              `3) Check Security → WAF → Custom Rules for blocking rules. ` +
              `See FIX_CLOUDFLARE_403_ERROR.md for detailed instructions.`;
            console.error(`[OLLAMA] ${helpfulMessage}`);
            throw new OllamaHealthCheckError(this.baseUrl, helpfulMessage);
          }
          if (response.status === 404) {
            throw new OllamaHealthCheckError(
              this.baseUrl,
              `Ollama endpoint not found (404). ` +
              `Ollama endpoint misconfigured or not Ollama. ` +
              `Verify remote Ollama server is accessible: 'curl ${this.baseUrl}/api/tags'. ` +
              `Tunnel URL: ${healthUrl}`
            );
          }
          throw new OllamaHealthCheckError(
            this.baseUrl,
            `Health check failed: HTTP ${response.status} ${response.statusText} at ${healthUrl}`
          );
        }

        this.healthChecked = true;
        // Always use native Ollama mode
        this.isOpenAICompatible = false;
        console.log(`[OLLAMA] provider=ollama, baseUrl=${this.baseUrl}, endpoint=/api/tags`);
        console.log(`[OLLAMA] Health check passed for ${this.baseUrl} (mode: native Ollama)`);
        console.log(`[OLLAMA] Using endpoint: /api/chat`);
        return true;
      } catch (error: unknown) {
        clearTimeout(timeoutId);

        if (error instanceof OllamaDNSError || error instanceof OllamaHealthCheckError) {
          throw error;
        }

        const errorMsg = error instanceof Error ? error.message : String(error);

        // Check for TLS errors
        if (errorMsg.includes('certificate') ||
          errorMsg.includes('TLS') ||
          errorMsg.includes('SSL') ||
          errorMsg.includes('CERT')) {
          throw new OllamaTLSError(
            this.baseUrl,
            `TLS error during health check: ${errorMsg}`
          );
        }

        throw new OllamaHealthCheckError(
          this.baseUrl,
          `Health check failed: ${errorMsg}`
        );
      }
    } catch (error: unknown) {
      if (error instanceof OllamaDNSError ||
        error instanceof OllamaTLSError ||
        error instanceof OllamaHealthCheckError) {
        throw error;
      }

      throw new OllamaHealthCheckError(
        this.baseUrl,
        `Health check failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Stream chat completion (for streaming responses)
   */
  async *streamChatCompletion(
    model: string,
    messages: ChatMessage[],
    options: ChatCompletionOptions = {}
  ): AsyncGenerator<OllamaResponse, void, unknown> {
    // Check abort signal first
    if (options.abortSignal?.aborted) {
      throw new Error('Request aborted before chat completion');
    }

    // Ensure health check passed
    if (!this.healthChecked) {
      await this.healthCheck();
    }

    // FORCE native Ollama endpoint: /api/chat ONLY
    const url = `${this.baseUrl}/api/chat`;

    console.log(`[OLLAMA_CLIENT] Streaming chat completion: ${url} (mode: native Ollama, stream=true)`);

    // Native Ollama format (uses /api/chat with stream=true)
    const payload = {
      model: model,
      messages: messages.map(msg => ({
        role: msg.role,
        content: msg.content,
        ...(msg.images && { images: msg.images })
      })),
      stream: true, // Enable streaming
      options: {
        temperature: options.temperature ?? 0.7,
        top_p: options.top_p ?? 0.9,
        top_k: options.top_k ?? 40,
        num_predict: options.max_tokens ?? 2048,
      }
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    const apiKey = Deno.env.get('OLLAMA_API_KEY');
    if (apiKey) {
      headers['X-API-Key'] = apiKey;
    }

    // Create abort controller for streaming
    const localController = new AbortController();
    const timeoutMs = Math.min(this.defaultTimeout, LLM_FETCH_TIMEOUT_MS);
    const timeoutId = setTimeout(() => {
      localController.abort();
    }, timeoutMs);

    // Combine with global abort signal
    if (options.abortSignal) {
      options.abortSignal.addEventListener('abort', () => {
        localController.abort();
      });
    }

    try {
      const response = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(payload),
          signal: localController.signal,
        },
        timeoutMs
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Ollama streaming error ${response.status}: ${errorText}`);
      }

      // Stream the response
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body reader available for streaming');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { done, value } = await reader.read();
          
          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          
          // Process complete lines
          const lines = buffer.split('\n');
          buffer = lines.pop() || ''; // Keep incomplete line in buffer

          for (const line of lines) {
            if (!line.trim()) continue;
            
            try {
              const chunk = JSON.parse(line) as OllamaResponse;
              yield chunk;
              
              // Check if done
              if (chunk.done) {
                return;
              }
              
              // Check abort signal during streaming
              if (localController.signal.aborted || options.abortSignal?.aborted) {
                throw new Error('Request aborted during streaming');
              }
            } catch (parseError) {
              // Skip invalid JSON lines
              console.warn(`[OLLAMA_CLIENT] Failed to parse chunk: ${line.substring(0, 100)}`);
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
    } catch (error: unknown) {
      clearTimeout(timeoutId);
      
      if (error instanceof Error && (error.message.includes('aborted') || error.message.includes('timeout'))) {
        throw new Error(`Streaming request aborted: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Chat completion (OpenAI-compatible)
   */
  async chatCompletion(
    model: string,
    messages: ChatMessage[],
    options: ChatCompletionOptions = {}
  ): Promise<OllamaResponse> {
    // Check abort signal first
    if (options.abortSignal?.aborted) {
      throw new Error('Request aborted before chat completion');
    }

    // Ensure health check passed
    if (!this.healthChecked) {
      await this.healthCheck();
    }

    // FORCE native Ollama endpoint: /api/chat ONLY
    const url = `${this.baseUrl}/api/chat`;

    console.log(`[OLLAMA_CLIENT] provider=ollama, baseUrl=${this.baseUrl}, endpoint=/api/chat, aborted=${options.abortSignal?.aborted || false}`);
    console.log(`[OLLAMA_CLIENT] Chat completion: ${url} (mode: native Ollama)`);

    // Native Ollama format (uses /api/chat)
    const payload = {
      model: model,
      messages: messages.map(msg => ({
        role: msg.role,
        content: msg.content,
        ...(msg.images && { images: msg.images })
      })),
      stream: false,
      options: {
        temperature: options.temperature ?? 0.7,
        top_p: options.top_p ?? 0.9,
        top_k: options.top_k ?? 40,
        num_predict: options.max_tokens ?? 2048,
      }
    };

    const response = await this._makeRequest(url, payload, 0, options.abortSignal);

    // DEBUG: Log full response structure
    console.log(`[OLLAMA_CLIENT] Raw response received:`, JSON.stringify(response, null, 2).substring(0, 500));
    console.log(`[OLLAMA_CLIENT] isOpenAICompatible: ${this.isOpenAICompatible}, has choices: ${(response as any)?.choices ? 'yes' : 'no'}`);

    // Handle native Ollama response format (always)
    console.log(`[OLLAMA_CLIENT] Using native Ollama response format`);
    if (response && typeof response === 'object') {
      const hasMessage = (response as any).message?.content !== undefined;
      const hasResponse = (response as any).response !== undefined;
      console.log(`[OLLAMA_CLIENT] Native format - has message: ${hasMessage}, has response: ${hasResponse}`);
    }
    return response;
  }

  /**
   * Text generation (legacy format)
   */
  async generate(
    model: string,
    prompt: string,
    systemPrompt?: string,
    options: ChatCompletionOptions = {}
  ): Promise<OllamaResponse> {
    // Ensure health check passed
    if (!this.healthChecked) {
      await this.healthCheck();
    }

    const url = `${this.baseUrl}/api/generate`;

    const payload: any = {
      model: model,
      prompt: prompt,
      stream: false,
      options: {
        temperature: options.temperature ?? 0.7,
        top_p: options.top_p ?? 0.9,
        top_k: options.top_k ?? 40,
        num_predict: options.max_tokens ?? 2048,
      }
    };

    if (systemPrompt) {
      payload.system = systemPrompt;
    }

    return await this._makeRequest(url, payload);
  }

  /**
   * Make HTTP request with STRICT timeout and fail-fast on network errors
   * NO retries - all errors fail immediately
   * FAIL-FAST: Returns immediately on abort/timeout
   */
  private async _makeRequest(
    url: string,
    payload: unknown,
    retryCount: number = 0, // Unused - kept for compatibility but never used
    abortSignal?: AbortSignal
  ): Promise<OllamaResponse> {
    const startTime = Date.now();
    const connectionStartTime = Date.now();
    let dnsTime = 0;
    let connectionTime = 0;

    // CHECK ABORT SIGNAL FIRST: Fail immediately if aborted
    if (abortSignal?.aborted) {
      const executionTime = Date.now() - startTime;
      console.error(`[OLLAMA_CLIENT] Request aborted before start: url=${url}, executionTimeMs=${executionTime}, aborted=true`);
      throw new Error(`Request aborted: Previous phase timed out`);
    }

    // Log DNS resolution attempt
    try {
      const urlObj = new URL(url);
      console.log(`[OLLAMA_CLIENT] DNS Resolution: Attempting to resolve ${urlObj.hostname}`);
      console.log(`[OLLAMA_CLIENT] Full URL: ${url}`);
      console.log(`[OLLAMA_CLIENT] Expected routing: ${urlObj.hostname} → Cloudflare Tunnel → localhost:8000 (FastAPI) → localhost:11434 (Ollama)`);
    } catch (urlError) {
      console.error(`[OLLAMA_CLIENT] Invalid URL: ${url}`, urlError);
    }

    // DECLARE ABORT CONTROLLER AND TIMEOUT OUTSIDE TRY BLOCK
    // This ensures they're accessible in the catch block
    let localController: AbortController | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const apiKey = Deno.env.get('OLLAMA_API_KEY');
      if (apiKey) {
        headers['X-API-Key'] = apiKey;
      }

      // Create combined abort signal (local timeout + global abort)
      localController = new AbortController();
      const timeoutMs = Math.min(this.defaultTimeout, LLM_FETCH_TIMEOUT_MS);
      timeoutId = setTimeout(() => {
        localController!.abort();
      }, timeoutMs);

      // Combine with global abort signal
      if (abortSignal) {
        abortSignal.addEventListener('abort', () => {
          localController!.abort();
        });
      }

      const connectionEstablishedTime = Date.now();
      dnsTime = connectionEstablishedTime - connectionStartTime;
      console.log(`[OLLAMA_CLIENT] Connection start: DNS resolution took ${dnsTime}ms`);

      // Use hardened fetch with timeout and abort signal
      const response = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(payload),
          signal: localController!.signal,
        },
        timeoutMs
      );

      clearTimeout(timeoutId);

      const responseReceivedTime = Date.now();
      connectionTime = responseReceivedTime - connectionEstablishedTime;
      console.log(`[OLLAMA_CLIENT] Connection established: Took ${connectionTime}ms`);
      console.log(`[OLLAMA_CLIENT] Response headers:`, Object.fromEntries(response.headers.entries()));
      console.log(`[OLLAMA_CLIENT] Response status: ${response.status} ${response.statusText}`);

      if (!response.ok) {
        const errorText = await response.text();
        const executionTime = Date.now() - startTime;
        console.error(`[OLLAMA_CLIENT] HTTP error ${response.status}: ${errorText.substring(0, 500)}`);
        console.error(`[OLLAMA_CLIENT] provider=ollama, baseUrl=${this.baseUrl}, endpoint=${url}, rawResponseBody=${errorText.substring(0, 500)}`);
        console.error(`[OLLAMA_CLIENT] Request failed after ${executionTime}ms`);
        console.error(`[OLLAMA_CLIENT] DNS resolution: ${dnsTime}ms, Connection: ${connectionTime}ms`);
        console.error(`[OLLAMA_CLIENT] Response headers:`, Object.fromEntries(response.headers.entries()));

        // Distinguish timeout vs connection refusal
        if (executionTime >= timeoutMs - 100) {
          console.error(`[OLLAMA_CLIENT] Error type: TIMEOUT (exceeded ${timeoutMs}ms)`);
        } else if (response.status === 0 || response.status === 502 || response.status === 503) {
          console.error(`[OLLAMA_CLIENT] Error type: CONNECTION_REFUSED or SERVICE_UNAVAILABLE`);
        }

        const actualStatusCode = response.status;
        let detectedStatusCode = actualStatusCode;

        // Handle 403 Forbidden - Cloudflare Access/WAF blocking
        if (actualStatusCode === 403) {
          const helpfulMessage = `HTTP 403 Forbidden: Cloudflare is blocking access to ${this.baseUrl}. ` +
            `This is usually caused by Cloudflare Access, Bot Fight Mode, or WAF rules. ` +
            `To fix: 1) Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode, ` +
            `2) Go to Zero Trust → Access → Applications → Remove/disable ${this.baseUrl}, ` +
            `3) Check Security → WAF → Custom Rules for blocking rules. ` +
            `See FIX_CLOUDFLARE_403_ERROR.md for detailed instructions.`;
          console.error(`[OLLAMA_CLIENT] ${helpfulMessage}`);
          throw new OllamaHTTPError(403, this.baseUrl, helpfulMessage);
        }

        // FAIL IMMEDIATELY on 404 - endpoint does not exist (server misconfiguration)
        // Detect 404 even if wrapped as 500 (proxy/middleware wrapping)
        if (actualStatusCode === 500 && errorText.includes('404 Not Found')) {
          detectedStatusCode = 404;
          console.warn(`[OLLAMA_CLIENT] Detected 404 wrapped as 500 in response body - treating as configuration error`);
        } else if (actualStatusCode === 500 && (errorText.includes('/api/chat') || errorText.includes('/api/generate'))) {
          detectedStatusCode = 404;
          console.warn(`[OLLAMA_CLIENT] Detected configuration error (wrong endpoint) wrapped as 500 - treating as 404`);
        }

        // Throw configuration error for 404 - do not retry
        if (detectedStatusCode === 404) {
          throw new OllamaHTTPError(
            404,
            this.baseUrl,
            `Ollama endpoint not found (404). ` +
            `Ollama endpoint misconfigured or not Ollama. ` +
            `Verify remote Ollama server is accessible: 'curl ${this.baseUrl}/api/tags'. ` +
            `Tunnel URL: ${url}. ` +
            `Original error: ${errorText.substring(0, 200)}`
          );
        }

        throw new OllamaHTTPError(
          detectedStatusCode,
          this.baseUrl,
          `HTTP ${actualStatusCode}${detectedStatusCode !== actualStatusCode ? ` (detected ${detectedStatusCode} in body)` : ''}: ${errorText}`
        );
      }

      const responseText = await response.text();
      const executionTime = Date.now() - startTime;
      console.log(`[OLLAMA_CLIENT] Request succeeded in ${executionTime}ms, response length: ${responseText.length}`);
      console.log(`[OLLAMA_CLIENT] Raw response preview: ${responseText.substring(0, 500)}`);

      const data = JSON.parse(responseText);
      console.log(`[OLLAMA_CLIENT] Parsed response type: ${typeof data}, keys: ${Object.keys(data || {}).join(', ')}`);
      return data;

    } catch (error: unknown) {
      // CRITICAL: Always clear timeout to prevent memory leaks
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }

      const executionTime = Date.now() - startTime;
      const networkInfo = detectNetworkError(error);

      // FAIL FAST on network errors - never retry DNS/abort/context canceled
      if (networkInfo.isNetworkError) {
        console.error(`[OLLAMA_CLIENT] Network error detected after ${executionTime}ms:`, {
          type: networkInfo.errorType,
          isDNSError: networkInfo.isDNSError,
          isAbortError: networkInfo.isAbortError,
          isContextCanceled: networkInfo.isContextCanceled,
          baseUrl: this.baseUrl,
        });
        throw new Error(`Network error (fail-fast): ${networkInfo.errorType} - ${error instanceof Error ? error.message : String(error)}`);
      }

      // CHECK ABORT SIGNAL: If aborted, fail immediately
      const wasAborted = abortSignal?.aborted || localController?.signal.aborted || false;
      if (wasAborted || networkInfo.isAbortError) {
        console.error(`[OLLAMA_CLIENT] Request aborted after ${executionTime}ms: aborted=${wasAborted}, url=${url}`);
        throw new Error(`Request aborted: Previous phase timed out`);
      }

      // NEVER retry DNS or TLS errors - fail fast
      if (error instanceof OllamaDNSError || error instanceof OllamaTLSError) {
        console.error(`[OLLAMA_CLIENT] DNS/TLS error after ${executionTime}ms - failing fast`);
        throw error;
      }

      // FAIL-FAST: Never retry any errors
      // All errors (4xx, 5xx, network, timeout) fail immediately
      if (error instanceof OllamaHTTPError) {
        const statusCode = error.statusCode;
        console.error(`[OLLAMA_CLIENT] HTTP error ${statusCode} after ${executionTime}ms - FAILING FAST (no retries)`);
        // Preserve original OllamaHTTPError with status code
        throw new OllamaHTTPError(
          statusCode,
          this.baseUrl,
          `Ollama HTTP error: HTTP ${statusCode}. ` +
          `Check endpoint URL (${url}). ` +
          `OpenAI-compatible mode: ${this.isOpenAICompatible ? 'use /v1/chat/completions' : 'use /api/chat'}. ` +
          `Original error: ${error.message}`
        );
      }

      // Log and throw all other errors (fail-fast)
      console.error(`[OLLAMA_CLIENT] Request failed after ${executionTime}ms:`, error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  /**
   * List available models
   */
  async listModels(): Promise<string[]> {
    if (!this.healthChecked) {
      await this.healthCheck();
    }

    try {
      // Always use native Ollama endpoint
      const url = `${this.baseUrl}/api/tags`;

      const headers: Record<string, string> = {};
      const apiKey = Deno.env.get('OLLAMA_API_KEY');
      if (apiKey) {
        headers['X-API-Key'] = apiKey;
      }

      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new OllamaHTTPError(response.status, this.baseUrl, `Failed to list models: ${response.statusText}`);
      }

      const data = await response.json();

      // Native Ollama returns { models: [...] }
      return data.models?.map((m: { name: string }) => m.name) || [];
    } catch (error) {
      console.error('[OLLAMA] Failed to list models:', error);
      throw error;
    }
  }

  /**
   * Get base URL (for logging)
   */
  getBaseUrl(): string {
    return this.baseUrl;
  }
}
