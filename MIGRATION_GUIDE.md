# Migration Guide: Async Workflow Generation

## Quick Start

### 1. Run Database Migration

```bash
psql -h your-db-host -U postgres -d postgres -f sql_migrations/13_workflow_generation_jobs.sql
```

### 2. Deploy Edge Functions

```bash
# Deploy async generate-workflow
supabase functions deploy generate-workflow --no-verify-jwt

# Deploy workflow-status endpoint
supabase functions deploy workflow-status --no-verify-jwt
```

### 3. Deploy Worker Service

On EC2 instance:

```bash
cd AI_Agent/workflow_worker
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

### 4. Update Frontend

Replace synchronous workflow generation with polling:

```typescript
// OLD (synchronous - will timeout)
const response = await fetch('/functions/v1/generate-workflow', {
  method: 'POST',
  body: JSON.stringify({ prompt: '...' })
});
const workflow = await response.json(); // ❌ Times out at 25s

// NEW (async with polling)
const response = await fetch('/functions/v1/generate-workflow', {
  method: 'POST',
  body: JSON.stringify({ prompt: '...' })
});
const { job_id } = await response.json(); // ✅ Returns immediately

// Poll for results
let workflow = null;
while (!workflow) {
  const statusResponse = await fetch(`/functions/v1/workflow-status/${job_id}`);
  const job = await statusResponse.json();
  
  if (job.status === 'completed') {
    workflow = job.workflow;
    break;
  }
  
  if (job.status === 'failed') {
    throw new Error(job.error);
  }
  
  // Wait 5 seconds before next poll
  await new Promise(resolve => setTimeout(resolve, 5000));
}
```

## Key Changes

### Edge Function (`generate-workflow/index-async.ts`)

**Before**: Called Ollama directly, waited for response (timed out at 25s)

**After**: 
- Creates job in database
- Returns `job_id` immediately (< 1 second)
- Worker processes job asynchronously

### New Endpoint (`workflow-status/index.ts`)

- Polling endpoint for job status
- Returns progress, phase, and workflow when complete
- Frontend polls every 2-5 seconds

### Worker Service (`AI_Agent/workflow_worker/main.py`)

- FastAPI service on EC2
- Polls for pending jobs
- Calls Ollama locally (no Cloudflare tunnel)
- Processes jobs with retry/backoff
- Stores results in database

## File Structure

```
sql_migrations/
  └── 13_workflow_generation_jobs.sql    # Database schema

supabase/functions/
  ├── generate-workflow/
  │   ├── index.ts                       # OLD (blocking)
  │   └── index-async.ts                 # NEW (non-blocking)
  └── workflow-status/
      └── index.ts                       # NEW (polling endpoint)

AI_Agent/workflow_worker/
  ├── main.py                            # Worker service
  ├── requirements.txt                   # Python dependencies
  └── README.md                          # Worker documentation
```

## Testing

### 1. Test Job Creation

```bash
curl -X POST https://your-project.supabase.co/functions/v1/generate-workflow \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "prompt": "Create a workflow to read Google Sheets and send to Slack",
    "mode": "create"
  }'
```

Expected response:
```json
{
  "job_id": "job_1234567890_abc123",
  "status": "pending",
  "message": "Workflow generation job created...",
  "estimated_completion_time": "30-120 seconds"
}
```

### 2. Test Job Status

```bash
curl https://your-project.supabase.co/functions/v1/workflow-status/job_1234567890_abc123 \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### 3. Test Worker Health

```bash
curl http://your-ec2-ip:8001/health
```

## Monitoring

### Check Pending Jobs

```sql
SELECT id, status, progress_percentage, current_phase, created_at
FROM workflow_generation_jobs
WHERE status = 'pending'
ORDER BY created_at DESC;
```

### Check Processing Jobs

```sql
SELECT id, status, progress_percentage, current_phase, worker_id, started_at
FROM workflow_generation_jobs
WHERE status = 'processing'
ORDER BY started_at DESC;
```

### Check Failed Jobs

```sql
SELECT id, status, error_message, created_at, finished_at
FROM workflow_generation_jobs
WHERE status = 'failed'
ORDER BY finished_at DESC
LIMIT 10;
```

## Rollback Plan

If issues occur:

1. **Keep old Edge function**: Don't delete `index.ts` immediately
2. **Switch back**: Update function to use old code
3. **Fix worker**: Debug worker issues separately
4. **Re-deploy**: Once fixed, switch back to async version

## Performance Comparison

| Metric | Old (Blocking) | New (Async) |
|--------|---------------|-------------|
| Edge Function Time | 25s+ (timeout) | < 1s ✅ |
| Total Processing Time | 30-120s (fails) | 30-120s (succeeds) ✅ |
| User Experience | Timeout error | Progress updates ✅ |
| Scalability | Single request | Multiple workers ✅ |
| Resilience | No retry | Retry with backoff ✅ |

## Next Steps

1. ✅ Run database migration
2. ✅ Deploy Edge functions
3. ✅ Deploy worker service
4. ✅ Update frontend to use polling
5. ✅ Monitor for issues
6. ✅ Remove old blocking code after validation

## Support

- **Worker logs**: `sudo journalctl -u workflow-worker -f`
- **Edge function logs**: Supabase Dashboard → Edge Functions → Logs
- **Database queries**: Supabase Dashboard → SQL Editor
