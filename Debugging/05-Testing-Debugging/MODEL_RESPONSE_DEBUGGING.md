# Model Response Debugging Guide

## Problem
Models were not returning output to the project. The API was responding, but the content wasn't being extracted or returned properly.

## Root Cause Analysis

After testing the API endpoints directly, we confirmed:
1. ✅ The Ollama API is working correctly
2. ✅ Responses are being returned in the correct format
3. ✅ The response structure matches expectations: `choices[0].message.content`

The issue was likely in the response extraction and error handling chain.

## Debugging Improvements Added

### 1. Enhanced Logging in `ollama-client.ts`

**Location:** `supabase/functions/_shared/ollama-client.ts`

**Changes:**
- Added detailed logging of raw response text before parsing
- Log response structure (keys, types) after parsing
- Log FastAPI vs direct Ollama format detection
- Log content extraction process with previews

**What to look for in logs:**
```
[OLLAMA_CLIENT] Raw response text length: 1234
[OLLAMA_CLIENT] Raw response preview: {"model":"qwen2_5_7b","choices":[...]}
[OLLAMA_CLIENT] Parsed response type: object, keys: model, choices, usage
[OLLAMA_CLIENT] isFastAPI: true, has choices: yes
[OLLAMA_CLIENT] FastAPI response detected, choices count: 1
[OLLAMA_CLIENT] Extracted content length: 500
[OLLAMA_CLIENT] Content preview: {"workflow": {...}}
```

### 2. Enhanced Logging in `llm-adapter.ts`

**Location:** `supabase/functions/generate-workflow/llm-adapter.ts`

**Changes:**
- Log full response structure before content extraction
- Check for empty content and throw descriptive error
- Log content length and preview after extraction

**What to look for in logs:**
```
[OLLAMA] Response structure: { hasMessage: true, hasResponse: false, messageContent: "...", ... }
[OLLAMA] Success with model: qwen2_5_7b, content length: 500
```

**Error if content is empty:**
```
[OLLAMA] ERROR: Empty content extracted! Full response: {...}
```

### 3. Enhanced Logging in `autonomous-agent.ts`

**Location:** `supabase/functions/generate-workflow/autonomous-agent.ts`

**Changes:**
- Log LLM response structure after receiving it
- Validate content is not empty before JSON extraction
- Log JSON extraction process
- Better error messages if JSON parsing fails

**What to look for in logs:**
```
[SINGLE-SHOT] LLM response received: { hasContent: true, contentLength: 500, ... }
[SINGLE-SHOT] Extracting JSON from response, length: 500
[SINGLE-SHOT] Extracted JSON length: 450
```

**Error if content is empty:**
```
[SINGLE-SHOT] CRITICAL: Empty content received from LLM!
[SINGLE-SHOT] Full response object: {...}
```

### 4. Enhanced Logging in `index.ts` (Edit Mode)

**Location:** `supabase/functions/generate-workflow/index.ts`

**Changes:**
- Log response structure after LLM call
- Validate content is not empty before parsing
- Better error messages

**What to look for in logs:**
```
Ollama API response structure: { hasContent: true, contentType: "string", ... }
```

## Testing the Fix

### 1. Run the Test Script

```powershell
.\test-model-responses.ps1
```

This will:
- Test health endpoint
- Test models endpoint
- Test chat completion with full response logging
- Test workflow-like prompt

### 2. Check Edge Function Logs

When you make a workflow generation request, look for these log patterns:

**Success pattern:**
```
[OLLAMA_CLIENT] Raw response text length: 1234
[OLLAMA_CLIENT] Extracted content length: 500
[OLLAMA] Success with model: qwen2_5_7b, content length: 500
[SINGLE-SHOT] LLM response received: { hasContent: true, ... }
[SINGLE-SHOT] Extracted JSON length: 450
[AGENT] Workflow generated successfully with 5 nodes
```

**Failure pattern (empty content):**
```
[OLLAMA_CLIENT] Extracted content length: 0
[OLLAMA] ERROR: Empty content extracted!
[SINGLE-SHOT] CRITICAL: Empty content received from LLM!
```

**Failure pattern (JSON parsing):**
```
[SINGLE-SHOT] CRITICAL: No JSON found in response!
[SINGLE-SHOT] Response text: ...
```

## Common Issues and Solutions

### Issue 1: Empty Content from API

**Symptoms:**
- `[OLLAMA] ERROR: Empty content extracted!`
- Response structure shows `contentLength: 0`

**Possible causes:**
1. Model returned empty response
2. Response format mismatch
3. Content extraction logic failed

**Solution:**
- Check the raw response in logs: `[OLLAMA_CLIENT] Raw response preview`
- Verify response format matches FastAPI structure
- Check if `choices[0].message.content` exists

### Issue 2: JSON Parsing Fails

**Symptoms:**
- `[SINGLE-SHOT] CRITICAL: No JSON found in response!`
- JSON.parse() throws error

**Possible causes:**
1. Model returned non-JSON response
2. JSON wrapped in markdown code blocks
3. Response truncated

**Solution:**
- Check `extractFirstJSONObject()` function
- Verify response contains valid JSON
- Check for markdown code block wrapping

### Issue 3: Response Not Returned to Client

**Symptoms:**
- Logs show successful generation
- But client doesn't receive response

**Possible causes:**
1. Response serialization error
2. CORS issue
3. Edge Function timeout

**Solution:**
- Check for `return new Response(...)` in logs
- Verify CORS headers are set
- Check Edge Function execution time

## Next Steps

1. **Deploy the changes:**
   ```bash
   npx supabase functions deploy generate-workflow
   ```

2. **Monitor logs:**
   - Watch for the new debug log patterns
   - Identify where the response chain breaks

3. **Test with real requests:**
   - Make a workflow generation request
   - Check logs for the full response chain
   - Verify content is extracted at each step

## Files Modified

1. `supabase/functions/_shared/ollama-client.ts` - Added response logging
2. `supabase/functions/generate-workflow/llm-adapter.ts` - Added content validation
3. `supabase/functions/generate-workflow/autonomous-agent.ts` - Added JSON extraction logging
4. `supabase/functions/generate-workflow/index.ts` - Added edit mode validation
5. `test-model-responses.ps1` - Created test script

## Expected Behavior

After these changes, you should see:
1. Detailed logs at each step of the response chain
2. Clear error messages if content is empty
3. Validation errors if JSON parsing fails
4. Successful workflow generation with full logging

If models still don't return output, the logs will now clearly show where in the chain the response is being lost.
