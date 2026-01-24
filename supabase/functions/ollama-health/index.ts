/**
 * Ollama Health Check Endpoint
 * 
 * Fast health check for Ollama connectivity.
 * Must return within 1s or fail fast.
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { diagnoseEndpoint, getKnownEndpoints } from "../_shared/endpoint-audit.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const startTime = Date.now();
  const timeoutMs = 1000; // 1 second max

  try {
    // Find Ollama endpoints (from environment variables)
    const ollamaEndpoints = getKnownEndpoints().filter(e => e.type === 'ollama');
    
    if (ollamaEndpoints.length === 0) {
      return new Response(
        JSON.stringify({
          status: 'error',
          message: 'No Ollama endpoints configured',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Test primary Ollama endpoint (health check)
    const healthEndpoint = ollamaEndpoints.find(e => e.name.includes('Health')) || ollamaEndpoints[0];
    
    const diagnostic = await diagnoseEndpoint(healthEndpoint, timeoutMs);
    const elapsed = Date.now() - startTime;

    if (diagnostic.reachableFromEdge && diagnostic.statusCode && diagnostic.statusCode < 500) {
      return new Response(
        JSON.stringify({
          status: 'healthy',
          endpoint: healthEndpoint.url,
          responseTimeMs: diagnostic.responseTimeMs,
          statusCode: diagnostic.statusCode,
          elapsedMs: elapsed,
          timestamp: new Date().toISOString(),
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    } else {
      return new Response(
        JSON.stringify({
          status: 'unhealthy',
          endpoint: healthEndpoint.url,
          error: diagnostic.error,
          errorType: diagnostic.errorType,
          dnsResolved: diagnostic.dnsResolved,
          connectionEstablished: diagnostic.connectionEstablished,
          elapsedMs: elapsed,
          timestamp: new Date().toISOString(),
          recommendation: diagnostic.recommendation,
        }),
        {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }
  } catch (error) {
    const elapsed = Date.now() - startTime;
    return new Response(
      JSON.stringify({
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
        elapsedMs: elapsed,
        timestamp: new Date().toISOString(),
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
