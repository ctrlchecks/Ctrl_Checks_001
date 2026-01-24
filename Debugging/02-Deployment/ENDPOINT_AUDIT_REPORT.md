# Endpoint Audit Report

## Executive Summary

This report documents all HTTP endpoints used by the project, their connectivity status, and recommendations for fixing any issues.

## Architecture Overview

### Ollama Endpoint Routing

```
Supabase Edge Function
    ↓ (HTTPS)
https://diego-ski-deutsche-choir.trycloudflare.com
    ↓ (Cloudflare Tunnel)
Cloudflare Edge Network
    ↓ (HTTP)
localhost:8000 (FastAPI Proxy)
    ↓ (HTTP)
localhost:11434 (Ollama Server)
```

**Critical Path**: Supabase Edge Functions → Cloudflare Tunnel → FastAPI Proxy → Ollama

## Endpoints Enumerated

### 1. Ollama Endpoints (Primary)

| Endpoint | URL | Type | Expected Host | Status |
|----------|-----|------|---------------|--------|
| Ollama Chat API | `https://diego-ski-deutsche-choir.trycloudflare.com/api/chat` | ollama | cloudflare | ⚠️ Requires verification |
| Ollama Health | `https://diego-ski-deutsche-choir.trycloudflare.com/models` | ollama | cloudflare | ⚠️ Requires verification |
| Ollama Tags | `https://diego-ski-deutsche-choir.trycloudflare.com/api/tags` | ollama | cloudflare | ⚠️ Requires verification |

**Routing Details**:
- **Cloudflare Tunnel**: `coverage-francis-distributor-sauce.trycloudflare.com` → `http://localhost:8000`
- **FastAPI Proxy**: Port 8000 forwards to Ollama on port 11434
- **Ollama Server**: Native Ollama API on port 11434

**Reachability from Supabase Edge**:
- ✅ DNS resolution: Cloudflare DNS should resolve
- ⚠️ Connection: Depends on Cloudflare Tunnel being active
- ⚠️ Service availability: Requires FastAPI proxy and Ollama running locally

### 2. Supabase Endpoints (Internal)

| Endpoint | URL | Type | Expected Host | Status |
|----------|-----|------|---------------|--------|
| Supabase API | `https://nvrrqvlqnnvlihtlgmzn.supabase.co` | supabase | supabase_edge | ✅ Always reachable |

**Note**: Supabase Edge Functions can always reach Supabase API (same infrastructure).

### 3. External API Endpoints (Fallback)

| Endpoint | URL | Type | Expected Host | Status |
|----------|-----|------|---------------|--------|
| Gemini API | `https://generativelanguage.googleapis.com/v1/models` | external_api | public_server | ✅ Public endpoint |
| Lovable AI Gateway | `https://ai.gateway.lovable.dev/v1/chat/completions` | external_api | public_server | ✅ Public endpoint |

## Diagnostic Capabilities

### Runtime Diagnostics Added

1. **DNS Resolution Logging**
   - Logs DNS lookup attempts
   - Tracks DNS resolution time
   - Identifies DNS failures vs connection failures

2. **Connection Timing**
   - Logs connection start time
   - Tracks time to establish connection
   - Distinguishes DNS time vs connection time

3. **Response Headers**
   - Logs all response headers
   - Identifies Cloudflare-specific headers
   - Detects proxy/middleware presence

4. **Error Classification**
   - DNS errors: `DNS_ERROR`
   - Connection refused: `CONNECTION_REFUSED`
   - Timeout: `TIMEOUT`
   - HTTP errors: `HTTP_ERROR` (with status code)
   - TLS errors: `TLS_ERROR`

### Health Check Endpoint

**New Endpoint**: `/api/ollama/health`

- **Location**: `supabase/functions/ollama-health/index.ts`
- **Timeout**: 1 second (fail fast)
- **Returns**:
  ```json
  {
    "status": "healthy" | "unhealthy",
    "endpoint": "https://diego-ski-deutsche-choir.trycloudflare.com/models",
    "responseTimeMs": 250,
    "statusCode": 200,
    "dnsResolved": true,
    "connectionEstablished": true
  }
  ```

### Startup Self-Test

**Location**: `supabase/functions/generate-workflow/index.ts`

- Runs on first request (cold start)
- Tests all critical endpoints
- Logs comprehensive report
- Non-blocking (doesn't delay requests)

## Common Issues and Solutions

### Issue 1: DNS Resolution Failure

**Symptoms**:
- Error: `DNS resolution failed for coverage-francis-distributor-sauce.trycloudflare.com`
- Error Type: `DNS_ERROR`

**Causes**:
- Cloudflare Tunnel not running
- DNS CNAME record missing or incorrect
- DNS propagation delay

**Solutions**:
1. Verify Cloudflare Tunnel is running:
   ```bash
   cloudflared tunnel run ollama-api
   ```
2. Check DNS CNAME record:
   ```bash
   dig coverage-francis-distributor-sauce.trycloudflare.com
   nslookup coverage-francis-distributor-sauce.trycloudflare.com
   ```
3. Wait for DNS propagation (up to 5 minutes)

### Issue 2: Connection Refused

**Symptoms**:
- Error: `Connection refused - service not running`
- Error Type: `CONNECTION_REFUSED`

**Causes**:
- FastAPI proxy not running on port 8000
- Ollama not running on port 11434
- Cloudflare Tunnel not forwarding correctly

**Solutions**:
1. Verify FastAPI proxy:
   ```bash
   curl http://localhost:8000/health
   ```
2. Verify Ollama:
   ```bash
   curl http://localhost:11434/api/tags
   ```
3. Check Cloudflare Tunnel config:
   ```yaml
   ingress:
     - hostname: coverage-francis-distributor-sauce.trycloudflare.com
       service: http://localhost:8000
   ```

### Issue 3: HTTP 403 Forbidden

**Symptoms**:
- Error: `HTTP 403 Forbidden - Cloudflare blocking access`
- Error Type: `HTTP_ERROR`
- Status Code: 403

**Causes**:
- Cloudflare Access enabled
- Bot Fight Mode blocking requests
- WAF rules blocking edge functions

**Solutions**:
1. Disable Bot Fight Mode:
   - Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode
2. Remove Cloudflare Access:
   - Zero Trust → Access → Applications → Remove `coverage-francis-distributor-sauce.trycloudflare.com`
3. Check WAF Rules:
   - Security → WAF → Custom Rules → Review blocking rules

### Issue 4: HTTP 404 Not Found

**Symptoms**:
- Error: `Ollama endpoint not found (404)`
- Error Type: `HTTP_ERROR`
- Status Code: 404

**Causes**:
- FastAPI proxy endpoint misconfigured
- Ollama endpoint path incorrect
- Service not running

**Solutions**:
1. Verify FastAPI proxy endpoints:
   ```bash
   curl https://diego-ski-deutsche-choir.trycloudflare.com/models
   curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
   ```
2. Check FastAPI proxy configuration
3. Verify Ollama is accessible from FastAPI proxy

### Issue 5: Timeout Errors

**Symptoms**:
- Error: `Connection timeout after 5000ms`
- Error Type: `TIMEOUT`

**Causes**:
- Service overloaded
- Network latency
- Edge runtime cannot reach service

**Solutions**:
1. Check service health:
   ```bash
   curl http://localhost:8000/health
   ```
2. Verify network connectivity from edge runtime
3. Consider using public Ollama server instead of tunnel

## Recommendations

### For Local Development

✅ **Current Setup (Recommended)**:
- Use Cloudflare Tunnel for local Ollama
- FastAPI proxy on port 8000
- Ollama on port 11434

### For Production

**Option 1: Public Ollama Server** (Recommended)
- Deploy Ollama on VPS with public IP
- Use HTTPS with valid certificate
- No tunnel required
- Better reliability

**Option 2: Cloudflare Tunnel** (Current)
- Requires tunnel to be always running
- More complex setup
- Potential DNS/connection issues

**Option 3: Client-Side Direct Calls**
- Browser → Ollama (bypass edge functions)
- Requires CORS configuration
- User's network must reach Ollama

**Option 4: Cloud LLM Fallback**
- Use Gemini/OpenAI as primary
- Ollama as optional fallback
- Better reliability

## Testing

### Manual Testing

1. **Test Health Endpoint**:
   ```bash
   curl https://your-project.supabase.co/functions/v1/ollama-health
   ```

2. **Test Ollama Directly**:
   ```bash
   curl https://diego-ski-deutsche-choir.trycloudflare.com/models
   curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
   ```

3. **Test from Edge Function**:
   - Deploy `generate-workflow` function
   - Check logs for startup audit
   - Review endpoint diagnostics

### Automated Testing

The startup audit runs automatically on first request:
- Tests all endpoints
- Logs comprehensive report
- Identifies failures immediately

## Next Steps

1. ✅ Deploy `ollama-health` endpoint
2. ✅ Deploy updated `generate-workflow` with startup audit
3. ⏳ Monitor logs for endpoint failures
4. ⏳ Fix any identified issues
5. ⏳ Document specific failures in this report

## Files Modified

1. `supabase/functions/_shared/endpoint-audit.ts` - Comprehensive audit system
2. `supabase/functions/ollama-health/index.ts` - Health check endpoint
3. `supabase/functions/generate-workflow/index.ts` - Startup self-test
4. `supabase/functions/_shared/ollama-client.ts` - Enhanced diagnostics

## Conclusion

The endpoint audit system is now in place. All endpoints are instrumented with detailed diagnostics. The health check endpoint provides fast verification of Ollama connectivity. The startup self-test ensures issues are identified immediately.

**Action Required**: Deploy the new functions and monitor logs for any endpoint failures.
