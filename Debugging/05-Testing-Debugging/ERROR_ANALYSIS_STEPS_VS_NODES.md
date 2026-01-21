# Error Analysis: Model Returning Wrong Format

## The Problem

From the test output (lines 102-115), the model is returning:

```json
{
  "workflow": {
    "name": "Simple Social Media Automation",
    "steps": [
      {
        "step": 1,
        "action": "Login to Social Media Platform",
        "description": "Automatica..."
      }
    ]
  }
}
```

**But the code expects:**
```json
{
  "name": "Workflow name",
  "nodes": [
    {"id": "id", "type": "type", "position": {"x": 250, "y": 100}, "config": {}}
  ],
  "edges": [
    {"id": "e1", "source": "id1", "target": "id2"}
  ]
}
```

## Root Cause

1. **Model not following prompt**: The prompt clearly specifies `nodes` and `edges`, but the model is returning `steps`
2. **No validation**: The code didn't catch this format mismatch early
3. **Silent failure**: The `normalizeWorkflow()` function throws an error, but it's not clear why

## The Fix

### 1. Enhanced Prompt (More Explicit)

**Before:**
```
Return ONLY valid JSON (no explanations):
{
  "name": "Workflow name",
  "nodes": [...],
  "edges": [...]
}
```

**After:**
```
CRITICAL: Return ONLY this exact JSON format (NO "steps", NO "workflow" wrapper):
{
  "name": "Workflow name",
  "nodes": [...],
  "edges": [...]
}

DO NOT return:
- ❌ { "workflow": { "steps": [...] } }
- ❌ { "steps": [...] }

MUST return:
- ✅ { "name": "...", "nodes": [...], "edges": [...] }
```

### 2. Enhanced Error Detection

Added detection for `steps` format with clear error messages:

```typescript
// Check if model returned "steps" instead of "nodes"
const hasSteps = Array.isArray(parsed.steps) || 
                 (parsed.workflow && Array.isArray(parsed.workflow.steps));

if (hasSteps) {
  throw new Error(
    'Model returned incorrect format: "steps" instead of "nodes" and "edges". ' +
    'The model must return: { "name": "...", "nodes": [...], "edges": [...] }'
  );
}
```

### 3. Enhanced Logging

Added detailed logging to show what format was received:

```typescript
console.log(`[SINGLE-SHOT] Parsed JSON structure:`, {
  hasNodes: Array.isArray(parsed.nodes),
  hasEdges: Array.isArray(parsed.edges),
  hasWorkflow: !!parsed.workflow,
  workflowHasNodes: Array.isArray(parsed.workflow?.nodes),
  workflowHasSteps: Array.isArray(parsed.workflow?.steps),  // ← Detects the error
  hasSteps: Array.isArray(parsed.steps),
  topLevelKeys: Object.keys(parsed || {})
});
```

### 4. Better Error Messages in `normalizeWorkflow()`

Now throws descriptive errors when `steps` format is detected:

```typescript
if (obj.workflow && Array.isArray(obj.workflow.steps)) {
  console.error('[NORMALIZE] WARNING: Model returned "steps" instead of "nodes" and "edges"!');
  throw new Error(
    'Model returned incorrect format: "steps" instead of "nodes" and "edges". ' +
    'The model must return { "name": "...", "nodes": [...], "edges": [...] } format.'
  );
}
```

## What Happens Now

1. **Early Detection**: The code now detects `steps` format immediately after parsing
2. **Clear Error**: Error message explains exactly what's wrong and what's expected
3. **Better Logging**: Logs show the exact structure received for debugging
4. **Improved Prompt**: More explicit prompt should reduce this error

## Testing

After deploying, when you make a request:

**If model returns correct format:**
```
[SINGLE-SHOT] Parsed JSON structure: { hasNodes: true, hasEdges: true, ... }
[AGENT] Workflow generated successfully with 5 nodes
```

**If model returns wrong format:**
```
[SINGLE-SHOT] Parsed JSON structure: { hasNodes: false, workflowHasSteps: true, ... }
[SINGLE-SHOT] ERROR: Model returned "steps" format instead of "nodes" and "edges"!
Error: Model returned incorrect format: "steps" instead of "nodes" and "edges"...
```

## Next Steps

1. **Deploy the fix:**
   ```bash
   npx supabase functions deploy generate-workflow
   ```

2. **Monitor logs** for the new error messages

3. **If the error persists**, the model may need:
   - Better training examples
   - More explicit prompt instructions
   - Different model or temperature settings

## Files Modified

- `supabase/functions/generate-workflow/autonomous-agent.ts`
  - Enhanced prompt with explicit format requirements
  - Added `steps` format detection
  - Enhanced error messages
  - Added detailed logging
