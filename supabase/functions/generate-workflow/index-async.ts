/**
 * AI Workflow Generation Agent - Async Architecture
 * 
 * REFACTORED: Non-blocking architecture
 * - Edge function creates job and returns job_id immediately
 * - Worker service (FastAPI on EC2) processes jobs asynchronously
 * - Frontend polls /workflow/status/{job_id} for results
 * - No long blocking calls in Edge function
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

// CORS headers
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Access-Control-Allow-Credentials': 'true',
};

// Configuration
const WORKER_API_URL = Deno.env.get('WORKER_API_URL') || 'http://localhost:8001';
const MAX_EDGE_EXECUTION_TIME_MS = 20000; // 20 seconds max for Edge function

/**
 * Generate a unique job ID
 */
function generateJobId(): string {
  return `job_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Create workflow generation job in database
 */
async function createJob(
  supabase: any,
  userId: string | null,
  prompt: string,
  mode: string,
  currentWorkflow: any,
  executionHistory: any[],
  config: Record<string, any>
): Promise<string> {
  const jobId = generateJobId();
  
  const { data, error } = await supabase
    .from('workflow_generation_jobs')
    .insert({
      id: jobId,
      user_id: userId,
      prompt: prompt,
      mode: mode,
      current_workflow: currentWorkflow || null,
      execution_history: executionHistory || [],
      config: config || {},
      status: 'pending',
      progress_percentage: 0,
    })
    .select()
    .single();
  
  if (error) {
    console.error('[CREATE_JOB] Failed to create job:', error);
    throw new Error(`Failed to create job: ${error.message}`);
  }
  
  console.log(`[CREATE_JOB] Created job ${jobId} for user ${userId}`);
  return jobId;
}

/**
 * Trigger worker to process job (optional - worker can also poll)
 */
async function triggerWorker(jobId: string): Promise<void> {
  try {
    const response = await fetch(`${WORKER_API_URL}/jobs/${jobId}/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(5000), // 5s timeout for trigger
    });
    
    if (!response.ok) {
      console.warn(`[TRIGGER_WORKER] Failed to trigger worker for job ${jobId}: ${response.status}`);
      // Don't throw - worker will poll for jobs anyway
    } else {
      console.log(`[TRIGGER_WORKER] Successfully triggered worker for job ${jobId}`);
    }
  } catch (error) {
    console.warn(`[TRIGGER_WORKER] Error triggering worker (will poll instead): ${error}`);
    // Don't throw - worker will poll for jobs anyway
  }
}

// Main handler
serve(async (req) => {
  const requestStartTime = Date.now();
  console.log('[EDGE_FUNCTION] Request started', { method: req.method, url: req.url });

  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    // Parse request body
    let requestBody;
    try {
      requestBody = await req.json();
    } catch (error) {
      return new Response(
        JSON.stringify({
          error: 'Invalid JSON in request body',
          details: error instanceof Error ? error.message : String(error)
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Extract request parameters
    const prompt = requestBody.prompt || requestBody.description;
    const mode = requestBody.mode || 'create';
    const currentWorkflow = requestBody.currentWorkflow;
    const executionHistory = Array.isArray(requestBody.executionHistory) ? requestBody.executionHistory : [];
    const config = requestBody.config || {};

    // Validate prompt
    if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
      return new Response(
        JSON.stringify({
          error: 'Prompt is required and must be a non-empty string'
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check runtime - if already exceeded, return error
    const runtimeSoFar = Date.now() - requestStartTime;
    if (runtimeSoFar > MAX_EDGE_EXECUTION_TIME_MS) {
      return new Response(
        JSON.stringify({
          error: 'Request processing timeout',
          message: 'Edge function execution limit exceeded. Please try again.',
        }),
        { status: 504, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Initialize Supabase client
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Get user from auth token (optional)
    const authHeader = req.headers.get('Authorization') || req.headers.get('authorization');
    let userId: string | null = null;

    if (authHeader) {
      try {
        const token = authHeader.replace('Bearer ', '').replace('bearer ', '');
        const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token);
        if (!authError && user) {
          userId = user.id;
        }
      } catch (authErr) {
        console.warn('Auth verification failed:', authErr);
        // Continue without auth
      }
    }

    // Create job in database
    const jobId = await createJob(
      supabaseClient,
      userId,
      prompt,
      mode,
      currentWorkflow,
      executionHistory,
      config
    );

    // Trigger worker (non-blocking, don't wait for response)
    triggerWorker(jobId).catch(err => {
      console.warn(`[TRIGGER_WORKER] Background trigger failed: ${err}`);
      // Worker will poll for jobs anyway
    });

    // Return job_id immediately
    const totalRuntime = Date.now() - requestStartTime;
    console.log(`[EDGE_FUNCTION] Job created in ${totalRuntime}ms, returning job_id: ${jobId}`);

    return new Response(
      JSON.stringify({
        job_id: jobId,
        status: 'pending',
        message: 'Workflow generation job created. Poll /workflow/status/{job_id} for results.',
        estimated_completion_time: '30-120 seconds',
      }),
      {
        status: 202, // Accepted
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[EDGE_FUNCTION] Error:', errorMessage);
    
    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        message: errorMessage,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
