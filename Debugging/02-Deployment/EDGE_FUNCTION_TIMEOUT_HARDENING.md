# Edge Function Timeout Hardening - Implementation Summary

## Overview

This document describes the hardening changes made to the Supabase Edge Function that calls Ollama through Cloudflare Tunnel. The system now has strict timeouts, fail-fast network error handling, and prevents cascading retry loops.

---

## ✅ Implemented Fixes

### 1. Request-Level Timeouts with AbortController

**File: `supabase/functions/_shared/timeout-utils.ts`**

- ✅ Created `ANALYSIS_TIMEOUT_MS = 15000` (15 seconds for analysis phase)
- ✅ Created `GENERATION_TIMEOUT_MS = 30000` (30 seconds for generation phase)
- ✅ Created `MAX_TOTAL_TIMEOUT_MS = 40000` (40 seconds total - leaves buffer for Supabase overhead)
- ✅ Created `LLM_FETCH_TIMEOUT_MS = 25000` (25 seconds for individual LLM fetch calls)

**Functions:**
- `createTimeoutController()` - Creates AbortController with timeout
- `executeWithTimeout()` - Wraps promises with timeout and abort signal propagation
- `fetchWithTimeout()` - Wraps fetch with timeout and abort handling

---

### 2. Fail-Fast on Network/Tunnel Errors

**File: `supabase/functions/_shared/timeout-utils.ts`**

- ✅ `detectNetworkError()` function detects:
  - DNS lookup failures (includes "argotunnel", "region1.v2")
  - `context canceled` errors (Cloudflare tunnel specific)
  - `AbortError` / fetch aborted errors

**Network Error Types:**
- `NETWORK_ERROR` - DNS/TLS/connection issues
- `TIMEOUT_ERROR` - Request timeout
- `MODEL_ERROR` - LLM/model-specific errors
- `UNKNOWN` - Other errors

**Fail-Fast Behavior:**
- Network errors are immediately detected and NOT retried
- Returns structured error with `errorType` for debugging

---

### 3. Stopped Cascading Fallback Loops

**Files:**
- `supabase/functions/generate-workflow/autonomous-agent.ts`
- `supabase/functions/generate-workflow/index.ts`

**Changes:**
- ✅ If analysis times out → Return fallback response, do NOT retry
- ✅ If generation times out → Fail fast, do NOT call secondary models
- ✅ Network errors stop immediately → No fallback to other providers

**Before:** Analysis timeout → Retry → Try fallback → Try another model → **60s+ timeout**

**After:** Analysis timeout (15s) → Return minimal safe response → **Stop**

---

### 4. Cloudflare Tunnel-Aware Handling

**File: `supabase/functions/_shared/ollama-client.ts`**

**Changes:**
- ✅ Uses `fetchWithTimeout()` instead of raw `fetch()`
- ✅ Detects DNS errors (argotunnel, region1.v2) as network errors
- ✅ Detects `context canceled` as network error
- ✅ NO automatic retries for network errors (Cloudflare tunnel is unreliable)
- ✅ Logs network error type for debugging

**Key Detection:**
```typescript
// Detects Cloudflare tunnel DNS failures
errorMessage.includes('argotunnel') ||
errorMessage.includes('region1.v2') ||
errorMessage.includes('context canceled')
```

---

### 5. Edge Function Safety (40s Total Timeout)

**File: `supabase/functions/generate-workflow/index.ts`**

**Changes:**
- ✅ Analysis mode: Uses `ANALYSIS_TIMEOUT_MS` (15s) instead of 60s
- ✅ Generation mode: Uses `MAX_TOTAL_TIMEOUT_MS` (40s) instead of 120s
- ✅ All async calls propagate abort signals
- ✅ Timers cleaned up on abort

**Timeout Hierarchy:**
```
Edge Function Total: 40s (MAX_TOTAL_TIMEOUT_MS)
├─ Analysis Phase: 15s (ANALYSIS_TIMEOUT_MS)
└─ Generation Phase: 30s (GENERATION_TIMEOUT_MS)
   └─ Individual LLM Call: 25s (LLM_FETCH_TIMEOUT_MS)
```

---

## 🔧 Code Changes Summary

### New Files

1. **`supabase/functions/_shared/timeout-utils.ts`**
   - Timeout constants
   - Network error detection
   - AbortController utilities
   - Timeout-wrapped fetch and execute functions

### Modified Files

1. **`supabase/functions/_shared/ollama-client.ts`**
   - Uses `fetchWithTimeout()` for all HTTP requests
   - Detects network errors and fails fast (no retries)
   - Logs network error types

2. **`supabase/functions/generate-workflow/autonomous-agent.ts`**
   - `callLLMWithFallback()` accepts `timeoutMs` parameter
   - Analysis uses `ANALYSIS_TIMEOUT_MS` (15s)
   - Generation uses `GENERATION_TIMEOUT_MS` (30s)
   - Network error detection and logging

3. **`supabase/functions/generate-workflow/index.ts`**
   - Analysis mode: 15s timeout with network error detection
   - Generation mode: 40s total timeout with network error detection
   - Fail-fast on network errors (returns 504 instead of fallback)

---

## 🎯 How This Prevents Hangs and Timeouts

### Before (Problems)

1. **DNS Timeout Cascade:**
   ```
   DNS lookup fails (30s) → Retry (30s) → Fallback model (30s) → Total: 90s+ timeout
   ```

2. **Context Canceled Loop:**
   ```
   Cloudflare tunnel cancels (no timeout) → Retry → Cancel again → Infinite wait
   ```

3. **Edge Function Exceeds 60s:**
   ```
   Multiple LLM calls (15s each) → Retries (15s each) → Total: 120s → Edge Function timeout
   ```

### After (Fixed)

1. **DNS Timeout → Fail Fast:**
   ```
   DNS lookup fails → Detect network error → Fail immediately → Return 504 (10s max)
   ```

2. **Context Canceled → Fail Fast:**
   ```
   Context canceled detected → Network error → Fail immediately → Return 504
   ```

3. **Edge Function Stays Under 40s:**
   ```
   Analysis: 15s max
   Generation: 30s max
   Total: 40s (leaves 20s buffer for Supabase overhead)
   ```

---

## 📊 Error Response Format

### Network Error (504)
```json
{
  "error": "Network error during analysis",
  "message": "Analysis failed due to NETWORK_ERROR: DNS lookup failed for coverage-francis-distributor-sauce.trycloudflare.com",
  "errorType": "NETWORK_ERROR"
}
```

### Timeout Error (504)
```json
{
  "error": "Request timeout",
  "message": "Operation timed out after 40000ms",
  "errorType": "TIMEOUT_ERROR"
}
```

### Model Error (500)
```json
{
  "error": "Internal server error",
  "message": "LLM returned invalid response",
  "errorType": "MODEL_ERROR"
}
```

---

## 🔍 Monitoring & Debugging

### Log Patterns to Watch

1. **Network Error Detection:**
   ```
   [OLLAMA_CLIENT] Network error detected after Xms: { type: 'NETWORK_ERROR', isDNSError: true }
   ```

2. **Timeout Triggered:**
   ```
   [AGENT] Network error after 15000ms: { type: 'TIMEOUT_ERROR', isAbortError: true }
   ```

3. **Request Completion:**
   ```
   [OLLAMA_CLIENT] Request succeeded in Xms
   [OBSERVABILITY] modelUsed=qwen2.5:7b, executionTimeMs=12345
   ```

---

## ✅ Production Safety Guarantees

1. ✅ **No request exceeds 40 seconds** (leaves buffer for Supabase)
2. ✅ **Network errors fail fast** (no retries, immediate 504 response)
3. ✅ **No cascading fallbacks** (one-shot requests)
4. ✅ **DNS/Tunnel errors detected** (argotunnel, context canceled)
5. ✅ **All timers cleaned up** (no resource leaks)
6. ✅ **Abort signals propagated** (all async calls respect timeout)

---

## 🚀 Deployment

Deploy updated functions:

```bash
npx supabase functions deploy generate-workflow
```

**No environment variable changes required** - all timeouts are hardcoded for maximum safety.

---

## 📝 Summary

The system is now hardened against:
- ✅ DNS timeouts (Cloudflare tunnel lookup failures)
- ✅ Context canceled errors
- ✅ Edge Function timeouts (40s max)
- ✅ Cascading retry loops
- ✅ Network reliability issues

**Result:** Fast failure (10-15s max for network errors) instead of long hangs (60-120s).
