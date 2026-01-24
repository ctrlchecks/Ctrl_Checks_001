# Workflow Generation Timeout Fix - Implementation Summary

## Overview
Fixed the `generate-workflow` Supabase Edge Function to have deterministic timeouts, strict phase tracking, and fail-fast behavior. The function now either succeeds once or fails once - never loops, never retries, never times out silently.

## ✅ Implemented Fixes

### 1. **Strict Phase Enum** (`phase-types.ts`)
- Created strict enum: `"analyze" | "node_selection" | "workflow_generation" | "node_configuration"`
- **NEVER** allows "unknown" as a phase
- Phase-based timeout configuration:
  - `analyze`: 10s
  - `node_selection`: 10s
  - `workflow_generation`: 20s
  - `node_configuration`: 10s

### 2. **Global Abort Controller** (`index.ts`)
- **ONE** `AbortController` per request (created at request start)
- On first timeout:
  - Abort controller immediately
  - Prevent ALL future LLM calls
- Propagated to all LLM calls via `abortSignal` parameter

### 3. **Fail-Fast Logic** (All Files)
- **REMOVED** all retry logic:
  - No retries in `llm-adapter.ts`
  - No retries in `ollama-client.ts`
  - No fallback chains
- On ANY Ollama timeout:
  - Return 504 immediately
  - Do NOT retry
  - Do NOT fallback
  - Do NOT call another phase

### 4. **Fixed loadNodeReference Bug** (`index.ts`)
- Added missing import: `import { loadNodeReference } from "./node-reference-loader.ts"`
- Function is now properly imported and called

### 5. **Phase Propagation** (All LLM Calls)
- Every LLM call now requires explicit `phase` parameter
- Phase passed to:
  - `LLMAdapter.chatOllama()`
  - `OllamaClient.chatCompletion()`
  - Timeout handlers
- Phase validation ensures no "unknown" phases

### 6. **Timeout Strategy** (Enforced at Fetch Level)
- Phase-based timeouts enforced at fetch level (not post-processing)
- `fetchWithTimeout()` utility respects abort signals
- Timeout errors propagate immediately (no silent failures)

### 7. **Observability Guarantees** (All Logs)
- Every log line includes:
  - `phase` (strict enum, never "unknown")
  - `aborted` (true/false)
  - `timeoutMs` (phase-specific timeout)
- If `aborted === true`, execution is blocked

## File Changes

### New Files
- `supabase/functions/generate-workflow/phase-types.ts` - Phase enum and timeout configuration

### Modified Files
1. **`index.ts`**
   - Added global `AbortController` per request
   - Fixed `loadNodeReference` import
   - Added fail-fast timeout handling (returns 504 immediately)
   - Removed retry/fallback logic

2. **`llm-adapter.ts`**
   - Updated to use `WorkflowPhase` enum (no "unknown")
   - Added `abortSignal` parameter to all LLM calls
   - Removed retry logic
   - Added phase validation

3. **`multi-phase-generator.ts`**
   - Updated all phases to use strict enum
   - Added abort controller support
   - On timeout, aborts all future calls
   - Phase-based timeouts

4. **`ollama-client.ts`**
   - Added `abortSignal` support to `chatCompletion()`
   - Removed retry logic (fail-fast)
   - Abort signal propagated to fetch calls

## Behavior Changes

### Before
- ❌ Phase could be "unknown"
- ❌ Multiple retries on timeout
- ❌ Fallback chains continued after timeout
- ❌ Silent timeouts
- ❌ No global abort control

### After
- ✅ Phase is always one of: analyze, node_selection, workflow_generation, node_configuration
- ✅ Zero retries - fail immediately on timeout
- ✅ No fallbacks - return 504 on timeout
- ✅ All timeouts logged with phase, aborted, timeoutMs
- ✅ Global abort controller prevents cascading failures

## Cloudflare Tunnel Configuration

Verified `cloudflare-tunnel-config.yml`:
- ✅ Endpoint: `coverage-francis-distributor-sauce.trycloudflare.com` → `http://localhost:8000`
- ✅ FastAPI proxy on port 8000 forwards to Ollama on port 11434
- ✅ Configuration is correct

## Testing Checklist

- [ ] Small prompt (< 2k tokens) completes within 10s (analyze phase)
- [ ] Medium prompt (2k-6k tokens) completes within 20s (workflow_generation phase)
- [ ] Timeout returns 504 immediately (no retries)
- [ ] All logs include phase, aborted, timeoutMs
- [ ] No "unknown" phases in logs
- [ ] Abort controller prevents future calls after timeout

## Error Handling

### Timeout Flow
1. Phase timeout occurs (e.g., 10s for analyze)
2. Abort controller aborted
3. Error thrown with phase information
4. All future LLM calls check abort signal and fail immediately
5. Function returns 504 with error details

### No Retries
- DNS errors: Fail immediately
- TLS errors: Fail immediately
- Timeout errors: Fail immediately
- HTTP 4xx errors: Fail immediately
- HTTP 5xx errors: Fail immediately (no retries)

## Observability

All logs now include:
```
[OBSERVABILITY] phase=<phase>, model=<model>, executionTimeMs=<ms>, inputTokens=<n>, outputTokens=<n>, aborted=<true|false>, timeoutMs=<ms>
```

Example:
```
[OBSERVABILITY] phase=analyze, model=qwen2.5:7b, executionTimeMs=8500, inputTokens=1200, outputTokens=300, aborted=false, timeoutMs=10000
```

## Summary

The workflow generator now has:
- ✅ Deterministic timeouts (phase-based)
- ✅ Strict phase tracking (no "unknown")
- ✅ Fail-fast behavior (no retries)
- ✅ Global abort control (one controller per request)
- ✅ Complete observability (phase, aborted, timeoutMs in all logs)

**Result**: A workflow generator that either succeeds once or fails once - never loops, never retries, never times out silently.
