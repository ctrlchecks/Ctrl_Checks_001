# Architecture Refactor: Async Workflow Generation

## Problem

Supabase Edge functions have a hard execution limit (~25 seconds) that cannot be overridden. Even with 120s timeouts configured, fetch requests are aborted at ~25s, causing workflow generation to fail.

## Solution

Refactored to async architecture:
1. **Edge Function**: Creates job, returns `job_id` immediately (< 1 second)
2. **Worker Service**: FastAPI service on EC2 processes jobs asynchronously
3. **Ollama**: Called locally from worker (no Cloudflare tunnel needed)
4. **Database**: Stores job status and results
5. **Frontend**: Polls `/workflow-status/{job_id}` for results

## Architecture Diagram

```
┌─────────────┐
│  Frontend   │
└──────┬──────┘
       │ POST /generate-workflow
       │ { prompt, mode, ... }
       ▼
┌─────────────────────────────────────┐
│   Supabase Edge Function            │
│   (generate-workflow/index.ts)      │
│                                     │
│   1. Create job in DB               │
│   2. Trigger worker (optional)      │
│   3. Return job_id immediately      │
│      (< 1 second)                   │
└──────┬──────────────────────────────┘
       │
       │ job_id returned (202 Accepted)
       │
       ▼
┌─────────────┐
│  Frontend   │
│  (polls)    │
└──────┬──────┘
       │
       │ GET /workflow-status/{job_id}
       │ (every 2-5 seconds)
       ▼
┌─────────────────────────────────────┐
│   Supabase Edge Function            │
│   (workflow-status/index.ts)        │
│                                     │
│   Returns job status, progress,     │
│   and workflow when complete        │
└─────────────────────────────────────┘
       │
       │
       ▼
┌─────────────────────────────────────┐
│   Worker Service (EC2)               │
│   (FastAPI on port 8001)            │
│                                     │
│   Background worker loop:           │
│   1. Polls for pending jobs         │
│   2. Processes job:                 │
│      - Analyze (mistral:7b)        │
│      - Generate (qwen2.5:7b)        │
│      - Validate                     │
│   3. Stores result in DB            │
└──────┬──────────────────────────────┘
       │
       │ Calls Ollama locally
       ▼
┌─────────────────────────────────────┐
│   Ollama (localhost:11434)           │
│   - No Cloudflare tunnel            │
│   - Direct local connection         │
│   - No timeout issues               │
└─────────────────────────────────────┘
```

## Components

### 1. Database Schema

**Table**: `workflow_generation_jobs`

```sql
CREATE TABLE workflow_generation_jobs (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  status TEXT CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')),
  prompt TEXT NOT NULL,
  mode TEXT CHECK (mode IN ('create', 'edit')),
  current_workflow JSONB,
  execution_history JSONB,
  config JSONB,
  workflow_result JSONB,  -- Final workflow JSON
  error_message TEXT,
  progress_percentage INTEGER,
  current_phase TEXT,
  progress_logs JSONB,
  created_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  duration_ms INTEGER,
  worker_id TEXT,
  retry_count INTEGER,
  observability JSONB
);
```

**Migration**: `sql_migrations/13_workflow_generation_jobs.sql`

### 2. Edge Function: Generate Workflow

**File**: `supabase/functions/generate-workflow/index-async.ts`

**Flow**:
1. Receives request with `prompt`, `mode`, `currentWorkflow`, etc.
2. Creates job in database with status `pending`
3. Optionally triggers worker (non-blocking)
4. Returns `job_id` immediately (202 Accepted)

**Response**:
```json
{
  "job_id": "job_1234567890_abc123",
  "status": "pending",
  "message": "Workflow generation job created. Poll /workflow-status/{job_id} for results.",
  "estimated_completion_time": "30-120 seconds"
}
```

**Execution Time**: < 1 second (no blocking calls)

### 3. Edge Function: Job Status

**File**: `supabase/functions/workflow-status/index.ts`

**Flow**:
1. Receives `job_id` in URL path
2. Queries job from database
3. Returns status, progress, and workflow (if complete)

**Response** (pending):
```json
{
  "job_id": "job_1234567890_abc123",
  "status": "processing",
  "progress_percentage": 45,
  "current_phase": "workflow_generation",
  "created_at": "2024-01-01T00:00:00Z",
  "started_at": "2024-01-01T00:00:01Z"
}
```

**Response** (completed):
```json
{
  "job_id": "job_1234567890_abc123",
  "status": "completed",
  "progress_percentage": 100,
  "current_phase": "validation",
  "workflow": {
    "name": "Generated Workflow",
    "summary": "...",
    "nodes": [...],
    "edges": [...]
  },
  "finished_at": "2024-01-01T00:00:45Z",
  "duration_ms": 44000
}
```

### 4. Worker Service

**File**: `AI_Agent/workflow_worker/main.py`

**Features**:
- FastAPI service running on EC2
- Background worker loop polls for pending jobs
- Calls Ollama locally at `http://localhost:11434`
- Retry with exponential backoff
- Streaming Ollama responses
- Phase-based model selection
- Complete JSON validation
- Progress tracking

**Endpoints**:
- `GET /health` - Health check
- `GET /jobs/{job_id}/status` - Get job status
- `POST /jobs/{job_id}/process` - Process specific job
- `POST /jobs/poll` - Poll for pending jobs

**Processing Flow**:
1. **Analyze Phase** (mistral:7b, 0-30% progress)
   - Analyzes user requirements
   - Generates JSON summary
   
2. **Generation Phase** (qwen2.5:7b, 30-90% progress)
   - Generates complete workflow JSON
   - Uses streaming for long responses
   
3. **Validation Phase** (90-100% progress)
   - Validates JSON structure
   - Ensures all required fields exist

## Deployment

### 1. Database Migration

```bash
# Run migration
psql -h your-db-host -U postgres -d postgres -f sql_migrations/13_workflow_generation_jobs.sql
```

### 2. Deploy Edge Functions

```bash
# Deploy generate-workflow (async version)
supabase functions deploy generate-workflow --no-verify-jwt

# Deploy workflow-status
supabase functions deploy workflow-status --no-verify-jwt
```

### 3. Deploy Worker Service

On EC2 instance:

```bash
# Clone repo
git clone <repo-url>
cd AI_Agent/workflow_worker

# Install dependencies
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Set environment variables
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
export OLLAMA_LOCAL_URL="http://localhost:11434"
export WORKER_ID="worker-ec2-1"

# Run worker
uvicorn main:app --host 0.0.0.0 --port 8001
```

### 4. Configure Edge Function

Set environment variable in Supabase Dashboard:

```
WORKER_API_URL=http://your-ec2-ip:8001
```

(Optional - worker will poll for jobs anyway)

## Frontend Integration

### 1. Create Job

```typescript
const response = await fetch('/functions/v1/generate-workflow', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({
    prompt: 'Create a workflow to read Google Sheets and send to Slack',
    mode: 'create',
    config: {}
  })
});

const { job_id } = await response.json();
```

### 2. Poll for Status

```typescript
async function pollJobStatus(jobId: string): Promise<any> {
  const maxAttempts = 60; // 5 minutes max (5s intervals)
  let attempts = 0;
  
  while (attempts < maxAttempts) {
    const response = await fetch(`/functions/v1/workflow-status/${jobId}`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    const job = await response.json();
    
    if (job.status === 'completed') {
      return job.workflow;
    }
    
    if (job.status === 'failed') {
      throw new Error(job.error || 'Workflow generation failed');
    }
    
    // Wait 5 seconds before next poll
    await new Promise(resolve => setTimeout(resolve, 5000));
    attempts++;
  }
  
  throw new Error('Job timeout');
}
```

## Benefits

1. **No Timeout Issues**: Edge function completes in < 1 second
2. **Scalable**: Multiple workers can process jobs in parallel
3. **Resilient**: Retry logic and error handling
4. **Observable**: Progress tracking and logging
5. **Efficient**: Direct Ollama connection (no Cloudflare tunnel)
6. **User-Friendly**: Real-time progress updates

## Monitoring

### Check Worker Health

```bash
curl http://your-ec2-ip:8001/health
```

### Check Job Status

```sql
SELECT id, status, progress_percentage, current_phase, created_at, finished_at
FROM workflow_generation_jobs
WHERE status = 'processing'
ORDER BY created_at DESC;
```

### Check Failed Jobs

```sql
SELECT id, status, error_message, created_at
FROM workflow_generation_jobs
WHERE status = 'failed'
ORDER BY created_at DESC
LIMIT 10;
```

## Troubleshooting

### Jobs stuck in "pending"

1. Check worker is running: `GET /health`
2. Check worker logs
3. Manually trigger: `POST /jobs/{job_id}/process`

### Worker not processing jobs

1. Check Supabase connection
2. Check Ollama is running: `curl http://localhost:11434/api/tags`
3. Check database permissions (service role key)

### Edge function timeout

- Should not happen (completes in < 1s)
- If it does, check database connection
- Check job creation is not blocked

## Migration from Old Architecture

1. Deploy new Edge functions
2. Deploy worker service
3. Run database migration
4. Update frontend to use polling
5. Monitor for issues
6. Remove old blocking code

## Performance

- **Edge Function**: < 1 second (job creation)
- **Worker Processing**: 30-120 seconds (depending on prompt complexity)
- **Polling Interval**: 2-5 seconds (frontend)
- **Total Time**: ~30-120 seconds (same as before, but no timeout issues)

## Security

- RLS policies ensure users can only see their own jobs
- Worker uses service role key (full DB access, but on private EC2)
- Worker should not be publicly accessible
- Use VPC security groups to restrict access
