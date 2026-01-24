/**
 * Endpoint Audit and Diagnostics System
 * 
 * Comprehensive network debugging for all HTTP endpoints used by the project.
 * Focuses on Ollama connectivity and edge runtime reachability.
 */

export interface EndpointInfo {
  name: string;
  url: string;
  type: 'ollama' | 'supabase' | 'external_api' | 'internal';
  expectedHost: 'cloudflare' | 'supabase_edge' | 'localhost' | 'public_server';
  description: string;
}

export interface EndpointDiagnostic {
  endpoint: EndpointInfo;
  dnsResolved: boolean;
  connectionEstablished: boolean;
  responseReceived: boolean;
  statusCode?: number;
  responseTimeMs?: number;
  error?: string;
  errorType?: 'DNS_ERROR' | 'CONNECTION_REFUSED' | 'TIMEOUT' | 'HTTP_ERROR' | 'TLS_ERROR' | 'UNKNOWN';
  headers?: Record<string, string>;
  reachableFromEdge: boolean;
  recommendation?: string;
}

export interface AuditReport {
  timestamp: string;
  environment: 'supabase_edge' | 'local';
  endpoints: EndpointDiagnostic[];
  summary: {
    total: number;
    reachable: number;
    unreachable: number;
    criticalFailures: string[];
  };
}

/**
 * Get Ollama base URL from environment variable
 */
function getOllamaBaseUrl(): string {
  const baseUrl = Deno.env.get('OLLAMA_BASE_URL');
  if (!baseUrl) {
    console.warn('[ENDPOINT_AUDIT] OLLAMA_BASE_URL not set, skipping Ollama endpoints in audit');
    return '';
  }
  // Remove trailing slash if present
  return baseUrl.replace(/\/$/, '');
}

/**
 * Get Supabase URL from environment variable
 */
function getSupabaseUrl(): string {
  return Deno.env.get('SUPABASE_URL') || Deno.env.get('SUPABASE_PROJECT_URL') || 'https://nvrrqvlqnnvlihtlgmzn.supabase.co';
}

/**
 * All known endpoints in the system
 * Uses environment variables - no hardcoded URLs
 */
export function getKnownEndpoints(): EndpointInfo[] {
  const ollamaBaseUrl = getOllamaBaseUrl();
  const supabaseUrl = getSupabaseUrl();
  
  const endpoints: EndpointInfo[] = [];
  
  // Add Ollama endpoints only if OLLAMA_BASE_URL is configured
  if (ollamaBaseUrl) {
    endpoints.push(
      {
        name: 'Ollama API (Primary)',
        url: `${ollamaBaseUrl}/api/chat`,
        type: 'ollama',
        expectedHost: 'cloudflare',
        description: 'Primary Ollama endpoint via Cloudflare Tunnel → FastAPI proxy (port 8000) → Ollama (port 11434)'
      },
      {
        name: 'Ollama Health',
        url: `${ollamaBaseUrl}/models`,
        type: 'ollama',
        expectedHost: 'cloudflare',
        description: 'Ollama health check endpoint (FastAPI proxy)'
      },
      {
        name: 'Ollama Tags',
        url: `${ollamaBaseUrl}/api/tags`,
        type: 'ollama',
        expectedHost: 'cloudflare',
        description: 'Ollama model listing endpoint'
      }
    );
  }
  
  // Add Supabase endpoint
  endpoints.push({
    name: 'Supabase API',
    url: supabaseUrl,
    type: 'supabase',
    expectedHost: 'supabase_edge',
    description: 'Supabase project API endpoint'
  });
  
  // Add external API endpoints (these are public APIs, not configurable)
  endpoints.push(
    {
      name: 'Gemini API',
      url: 'https://generativelanguage.googleapis.com/v1/models',
      type: 'external_api',
      expectedHost: 'public_server',
      description: 'Google Gemini API (fallback provider)'
    },
    {
      name: 'Lovable AI Gateway',
      url: 'https://ai.gateway.lovable.dev/v1/chat/completions',
      type: 'external_api',
      expectedHost: 'public_server',
      description: 'Lovable AI gateway for chat completions'
    }
  );
  
  return endpoints;
}

/**
 * @deprecated Use getKnownEndpoints() instead - this uses hardcoded URLs
 * Kept for backward compatibility
 */
export const KNOWN_ENDPOINTS: EndpointInfo[] = getKnownEndpoints();

/**
 * Diagnostic a single endpoint
 */
export async function diagnoseEndpoint(
  endpoint: EndpointInfo,
  timeoutMs: number = 5000
): Promise<EndpointDiagnostic> {
  const startTime = Date.now();
  const diagnostic: EndpointDiagnostic = {
    endpoint,
    dnsResolved: false,
    connectionEstablished: false,
    responseReceived: false,
    reachableFromEdge: false,
  };

  try {
    console.log(`[ENDPOINT_AUDIT] Testing ${endpoint.name}: ${endpoint.url}`);

    // Step 1: DNS Resolution Test
    try {
      const url = new URL(endpoint.url);
      const testUrl = `${url.protocol}//${url.hostname}/`;

      const dnsController = new AbortController();
      const dnsTimeout = setTimeout(() => dnsController.abort(), 2000);

      try {
        const dnsTest = await fetch(testUrl, {
          method: 'HEAD',
          signal: dnsController.signal,
        });
        clearTimeout(dnsTimeout);
        diagnostic.dnsResolved = true;
        console.log(`[ENDPOINT_AUDIT] ✅ DNS resolved for ${endpoint.name}`);
      } catch (dnsError: unknown) {
        clearTimeout(dnsTimeout);
        const errorMsg = dnsError instanceof Error ? dnsError.message : String(dnsError);

        if (errorMsg.includes('DNS') ||
          errorMsg.includes('ENOTFOUND') ||
          errorMsg.includes('getaddrinfo') ||
          errorMsg.includes('Failed to fetch')) {
          diagnostic.error = `DNS resolution failed: ${errorMsg}`;
          diagnostic.errorType = 'DNS_ERROR';
          diagnostic.recommendation = `DNS cannot resolve ${url.hostname}. Check Cloudflare Tunnel is running and DNS CNAME record exists.`;
          return diagnostic;
        }
        // Other errors (connection refused, timeout) mean DNS worked
        diagnostic.dnsResolved = true;
      }
    } catch (urlError) {
      diagnostic.error = `Invalid URL: ${urlError instanceof Error ? urlError.message : String(urlError)}`;
      diagnostic.errorType = 'UNKNOWN';
      return diagnostic;
    }

    // Step 2: Connection Test
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        'User-Agent': 'EndpointAudit/1.0',
      };

      // Add API key if needed
      if (endpoint.type === 'ollama') {
        const apiKey = Deno.env.get('OLLAMA_API_KEY');
        if (apiKey) {
          headers['X-API-Key'] = apiKey;
        }
      }

      const response = await fetch(endpoint.url, {
        method: 'GET',
        signal: controller.signal,
        headers,
      });

      clearTimeout(timeoutId);
      const responseTime = Date.now() - startTime;

      diagnostic.connectionEstablished = true;
      diagnostic.responseReceived = true;
      diagnostic.statusCode = response.status;
      diagnostic.responseTimeMs = responseTime;

      // Extract response headers
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });
      diagnostic.headers = responseHeaders;

      // Determine reachability
      if (response.status >= 200 && response.status < 500) {
        diagnostic.reachableFromEdge = true;
        console.log(`[ENDPOINT_AUDIT] ✅ ${endpoint.name} is reachable (${response.status}, ${responseTime}ms)`);
      } else if (response.status === 403) {
        diagnostic.reachableFromEdge = false;
        diagnostic.error = `HTTP 403 Forbidden - Cloudflare blocking access`;
        diagnostic.errorType = 'HTTP_ERROR';
        diagnostic.recommendation = `Cloudflare Access/WAF is blocking. Disable Bot Fight Mode and Cloudflare Access for ${endpoint.url}`;
      } else if (response.status === 404) {
        diagnostic.reachableFromEdge = false;
        diagnostic.error = `HTTP 404 Not Found - Endpoint does not exist`;
        diagnostic.errorType = 'HTTP_ERROR';
        diagnostic.recommendation = `Verify endpoint path is correct. For Ollama, check FastAPI proxy is running on port 8000.`;
      } else {
        diagnostic.reachableFromEdge = false;
        diagnostic.error = `HTTP ${response.status} ${response.statusText}`;
        diagnostic.errorType = 'HTTP_ERROR';
      }

    } catch (fetchError: unknown) {
      clearTimeout(timeoutId);
      const responseTime = Date.now() - startTime;
      diagnostic.responseTimeMs = responseTime;

      const errorMsg = fetchError instanceof Error ? fetchError.message : String(fetchError);
      const errorName = fetchError instanceof Error ? fetchError.name : '';

      // Classify error
      if (errorName === 'AbortError' || errorMsg.includes('timeout')) {
        diagnostic.error = `Connection timeout after ${timeoutMs}ms`;
        diagnostic.errorType = 'TIMEOUT';
        diagnostic.recommendation = `Endpoint did not respond within ${timeoutMs}ms. Check if service is running and accessible from edge runtime.`;
      } else if (errorMsg.includes('connection refused') || errorMsg.includes('ECONNREFUSED')) {
        diagnostic.error = `Connection refused - service not running or not accessible`;
        diagnostic.errorType = 'CONNECTION_REFUSED';
        diagnostic.recommendation = `Service is not running or not accessible from edge runtime. For localhost services, use Cloudflare Tunnel.`;
      } else if (errorMsg.includes('TLS') || errorMsg.includes('certificate') || errorMsg.includes('SSL')) {
        diagnostic.error = `TLS/SSL error: ${errorMsg}`;
        diagnostic.errorType = 'TLS_ERROR';
        diagnostic.recommendation = `TLS certificate issue. Verify certificate is valid for ${endpoint.url}`;
      } else {
        diagnostic.error = errorMsg;
        diagnostic.errorType = 'UNKNOWN';
      }

      diagnostic.connectionEstablished = false;
      diagnostic.reachableFromEdge = false;
      console.log(`[ENDPOINT_AUDIT] ❌ ${endpoint.name} failed: ${diagnostic.error}`);
    }

  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    diagnostic.error = `Unexpected error: ${errorMsg}`;
    diagnostic.errorType = 'UNKNOWN';
    diagnostic.reachableFromEdge = false;
  }

  return diagnostic;
}

/**
 * Audit all endpoints
 */
export async function auditAllEndpoints(
  timeoutMs: number = 5000
): Promise<AuditReport> {
  const timestamp = new Date().toISOString();
  const environment = Deno.env.get('ENVIRONMENT') === 'development' ? 'local' : 'supabase_edge';

  // Get endpoints (already uses env vars)
  const endpoints = getKnownEndpoints();

  console.log(`[ENDPOINT_AUDIT] Starting comprehensive endpoint audit...`);
  console.log(`[ENDPOINT_AUDIT] Environment: ${environment}`);
  console.log(`[ENDPOINT_AUDIT] Testing ${endpoints.length} endpoints`);

  const diagnostics: EndpointDiagnostic[] = [];
  const criticalFailures: string[] = [];

  // Test all endpoints in parallel (with concurrency limit)
  const concurrency = 3;
  for (let i = 0; i < endpoints.length; i += concurrency) {
    const batch = endpoints.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map(endpoint => diagnoseEndpoint(endpoint, timeoutMs))
    );
    diagnostics.push(...batchResults);
  }

  // Analyze results
  const reachable = diagnostics.filter(d => d.reachableFromEdge).length;
  const unreachable = diagnostics.filter(d => !d.reachableFromEdge).length;

  // Identify critical failures (Ollama endpoints)
  diagnostics.forEach(diag => {
    if (diag.endpoint.type === 'ollama' && !diag.reachableFromEdge) {
      criticalFailures.push(`${diag.endpoint.name}: ${diag.error || 'Unknown error'}`);
    }
  });

  const report: AuditReport = {
    timestamp,
    environment,
    endpoints: diagnostics,
    summary: {
      total: diagnostics.length,
      reachable,
      unreachable,
      criticalFailures,
    },
  };

  console.log(`[ENDPOINT_AUDIT] Audit complete:`);
  console.log(`[ENDPOINT_AUDIT]   Total: ${report.summary.total}`);
  console.log(`[ENDPOINT_AUDIT]   Reachable: ${report.summary.reachable}`);
  console.log(`[ENDPOINT_AUDIT]   Unreachable: ${report.summary.unreachable}`);
  if (criticalFailures.length > 0) {
    console.log(`[ENDPOINT_AUDIT]   ⚠️  Critical failures: ${criticalFailures.length}`);
  }

  return report;
}

/**
 * Generate human-readable report
 */
export function generateReport(report: AuditReport): string {
  let output = `\n${'='.repeat(80)}\n`;
  output += `ENDPOINT AUDIT REPORT\n`;
  output += `${'='.repeat(80)}\n`;
  output += `Timestamp: ${report.timestamp}\n`;
  output += `Environment: ${report.environment}\n`;
  output += `\nSummary:\n`;
  output += `  Total Endpoints: ${report.summary.total}\n`;
  output += `  ✅ Reachable: ${report.summary.reachable}\n`;
  output += `  ❌ Unreachable: ${report.summary.unreachable}\n`;

  if (report.summary.criticalFailures.length > 0) {
    output += `\n⚠️  CRITICAL FAILURES (Ollama endpoints):\n`;
    report.summary.criticalFailures.forEach(failure => {
      output += `  - ${failure}\n`;
    });
  }

  output += `\n${'='.repeat(80)}\n`;
  output += `DETAILED RESULTS\n`;
  output += `${'='.repeat(80)}\n\n`;

  report.endpoints.forEach((diag, index) => {
    output += `${index + 1}. ${diag.endpoint.name}\n`;
    output += `   URL: ${diag.endpoint.url}\n`;
    output += `   Type: ${diag.endpoint.type}\n`;
    output += `   Expected Host: ${diag.endpoint.expectedHost}\n`;
    output += `   Status: ${diag.reachableFromEdge ? '✅ REACHABLE' : '❌ UNREACHABLE'}\n`;

    if (diag.dnsResolved) {
      output += `   DNS: ✅ Resolved\n`;
    } else {
      output += `   DNS: ❌ Failed\n`;
    }

    if (diag.connectionEstablished) {
      output += `   Connection: ✅ Established\n`;
    } else {
      output += `   Connection: ❌ Failed\n`;
    }

    if (diag.statusCode) {
      output += `   HTTP Status: ${diag.statusCode}\n`;
    }

    if (diag.responseTimeMs) {
      output += `   Response Time: ${diag.responseTimeMs}ms\n`;
    }

    if (diag.error) {
      output += `   Error: ${diag.error}\n`;
      output += `   Error Type: ${diag.errorType}\n`;
    }

    if (diag.recommendation) {
      output += `   💡 Recommendation: ${diag.recommendation}\n`;
    }

    if (diag.headers) {
      output += `   Response Headers:\n`;
      Object.entries(diag.headers).slice(0, 5).forEach(([key, value]) => {
        output += `     ${key}: ${value}\n`;
      });
    }

    output += `\n`;
  });

  output += `${'='.repeat(80)}\n`;
  output += `RECOMMENDATIONS\n`;
  output += `${'='.repeat(80)}\n\n`;

  // Generate recommendations based on failures
  const ollamaFailures = report.endpoints.filter(
    d => d.endpoint.type === 'ollama' && !d.reachableFromEdge
  );

  if (ollamaFailures.length > 0) {
    output += `Ollama Connectivity Issues Detected:\n\n`;

    const dnsFailures = ollamaFailures.filter(d => d.errorType === 'DNS_ERROR');
    const connectionFailures = ollamaFailures.filter(d => d.errorType === 'CONNECTION_REFUSED');
    const http403Failures = ollamaFailures.filter(d => d.statusCode === 403);
    const timeoutFailures = ollamaFailures.filter(d => d.errorType === 'TIMEOUT');

    if (dnsFailures.length > 0) {
      const ollamaUrl = Deno.env.get('OLLAMA_BASE_URL') || 'your-ollama-url';
      output += `1. DNS Resolution Failures:\n`;
      output += `   - Verify Cloudflare Tunnel is running: cloudflared tunnel run ollama-api\n`;
      output += `   - Check DNS CNAME record for: ${ollamaUrl}\n`;
      output += `   - Wait for DNS propagation (up to 5 minutes)\n\n`;
    }

    if (http403Failures.length > 0) {
      const ollamaUrl = Deno.env.get('OLLAMA_BASE_URL') || 'your-ollama-url';
      output += `2. Cloudflare Access/WAF Blocking (HTTP 403):\n`;
      output += `   - Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode\n`;
      output += `   - Go to Zero Trust → Access → Applications → Remove ${ollamaUrl}\n`;
      output += `   - Check Security → WAF → Custom Rules for blocking rules\n\n`;
    }

    if (connectionFailures.length > 0) {
      output += `3. Connection Refused:\n`;
      output += `   - Verify FastAPI proxy is running on localhost:8000\n`;
      output += `   - Verify Ollama is running on localhost:11434\n`;
      output += `   - Check Cloudflare Tunnel config points to http://localhost:8000\n\n`;
    }

    if (timeoutFailures.length > 0) {
      output += `4. Timeout Errors:\n`;
      output += `   - Service may be overloaded or unreachable from edge runtime\n`;
      output += `   - Consider using a public Ollama server instead of localhost tunnel\n`;
      output += `   - Verify network connectivity from Supabase Edge Functions\n\n`;
    }

    output += `Alternative Solutions:\n`;
    output += `- Option 1: Use a public Ollama server (not behind Cloudflare Tunnel)\n`;
    output += `- Option 2: Deploy Ollama on a VPS with public IP\n`;
    output += `- Option 3: Use client-side direct calls (browser → Ollama)\n`;
    output += `- Option 4: Use cloud LLM providers (Gemini, OpenAI) as fallback\n\n`;
  } else {
    output += `✅ All endpoints are reachable. No action needed.\n\n`;
  }

  return output;
}
