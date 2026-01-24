/**
 * Workflow Generation Job Status Endpoint
 * 
 * Polling endpoint for frontend to check job status
 * Returns job status, progress, and workflow result when complete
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

serve(async (req) => {
  console.log('[WORKFLOW_STATUS] Request started', { method: req.method, url: req.url });

  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    // Extract job_id from URL path
    const url = new URL(req.url);
    const pathParts = url.pathname.split('/');
    const jobId = pathParts[pathParts.length - 1];

    if (!jobId || jobId === 'status' || jobId === 'workflow-status') {
      return new Response(
        JSON.stringify({
          error: 'Job ID is required',
          message: 'Provide job_id in URL path: /workflow-status/{job_id}'
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Initialize Supabase client
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Get user from auth token (optional, for RLS)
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
      }
    }

    // Query job from database
    const { data: job, error } = await supabaseClient
      .from('workflow_generation_jobs')
      .select('*')
      .eq('id', jobId)
      .single();

    if (error || !job) {
      return new Response(
        JSON.stringify({
          error: 'Job not found',
          message: `Job with ID ${jobId} not found`
        }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check RLS: user can only see their own jobs (unless service role)
    if (userId && job.user_id && job.user_id !== userId) {
      return new Response(
        JSON.stringify({
          error: 'Forbidden',
          message: 'You do not have access to this job'
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Return job status
    const response: any = {
      job_id: job.id,
      status: job.status,
      progress_percentage: job.progress_percentage || 0,
      current_phase: job.current_phase,
      created_at: job.created_at,
      started_at: job.started_at,
      finished_at: job.finished_at,
      duration_ms: job.duration_ms,
    };

    // Include workflow result if completed
    if (job.status === 'completed' && job.workflow_result) {
      response.workflow = job.workflow_result;
    }

    // Include error if failed
    if (job.status === 'failed' && job.error_message) {
      response.error = job.error_message;
      response.error_details = job.error_details;
    }

    // Include progress logs if available
    if (job.progress_logs && Array.isArray(job.progress_logs) && job.progress_logs.length > 0) {
      response.progress_logs = job.progress_logs;
    }

    // Include observability metrics if available
    if (job.observability) {
      response.observability = job.observability;
    }

    return new Response(
      JSON.stringify(response),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[WORKFLOW_STATUS] Error:', errorMessage);
    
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
