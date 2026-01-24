# Ollama Production Setup Guide

## Overview

This guide ensures Ollama is configured as a **remote, production-safe service** with:
- DNS verification at startup
- Health checks before use
- HTTPS-only enforcement
- Fail-fast on DNS errors
- Ollama-only configuration (no fallbacks)

## Configuration

### Environment Variables (REQUIRED)

Set in Supabase Dashboard → Edge Functions → Secrets:

```bash
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
OLLAMA_API_KEY=your-api-key-here  # Optional, if FastAPI backend requires auth
```

### URL Requirements

✅ **ALLOWED:**
- `https://diego-ski-deutsche-choir.trycloudflare.com`
- `https://ollama.example.com`
- Any HTTPS endpoint

❌ **FORBIDDEN:**
- `http://localhost:11434`
- `http://127.0.0.1:11434`
- `http://host.docker.internal:8000`
- Any HTTP (non-HTTPS) URL

## Verification Steps

### 1. DNS Resolution

From your local machine or edge runtime:

```bash
# Check DNS resolution
dig coverage-francis-distributor-sauce.trycloudflare.com

# Expected: Returns IP addresses (Cloudflare IPs)
```

### 2. Health Check

```bash
# Test health endpoint
curl https://diego-ski-deutsche-choir.trycloudflare.com/health

# Expected: {"status":"healthy","service":"ollama-api"}
```

### 3. Models Endpoint

```bash
# Test models listing
curl -H "X-API-Key: your-key" https://diego-ski-deutsche-choir.trycloudflare.com/models

# Expected: Array of available models
```

### 4. Edge Function Test

Test from Supabase Edge Function:

```typescript
// In your edge function
const client = new OllamaClient(Deno.env.get('OLLAMA_BASE_URL')!);
await client.healthCheck(); // Should pass
const models = await client.listModels(); // Should return models
```

## Troubleshooting

### DNS Resolution Fails

**Error:** `DNS resolution failed for coverage-francis-distributor-sauce.trycloudflare.com`

**Fix:**
1. Verify Cloudflare Tunnel is running: `cloudflared tunnel run ollama-api`
2. Check DNS CNAME record: `dig coverage-francis-distributor-sauce.trycloudflare.com`
3. Wait for DNS propagation (up to 5 minutes)

### TLS/HTTPS Errors

**Error:** `TLS error during health check`

**Fix:**
1. Ensure Cloudflare Tunnel is using HTTPS
2. Check Cloudflare SSL/TLS settings (should be "Full" or "Full (strict)")
3. Verify certificate is valid: `openssl s_client -connect coverage-francis-distributor-sauce.trycloudflare.com:443`

### Health Check Fails

**Error:** `Health check failed: HTTP 404`

**Fix:**
1. Verify FastAPI backend is running on port 8000
2. Check `/health` endpoint exists
3. Test locally: `curl http://localhost:8000/health`

### Connection Refused

**Error:** `ECONNREFUSED` or `Failed to fetch`

**Fix:**
1. Start Cloudflare Tunnel: `.\start-cloudflare-tunnel.ps1`
2. Verify tunnel is connected: Check Cloudflare Dashboard
3. Check FastAPI backend is running


## Error Handling

When Ollama is unavailable (DNS/TLS/Health errors), the system will:

1. **Ollama fails** → Logs error with details
2. **Request fails** → Returns clear error message
3. **No fallback** → Ollama-only configuration ensures consistent behavior

**Troubleshooting:**
- Check DNS resolution: `nslookup coverage-francis-distributor-sauce.trycloudflare.com`
- Verify health endpoint: `curl https://diego-ski-deutsche-choir.trycloudflare.com/health`
- Ensure Cloudflare Tunnel is running

## Monitoring

### Logs to Watch

```
[OLLAMA] Verifying connection to https://diego-ski-deutsche-choir.trycloudflare.com...
[OLLAMA] Health check passed for https://diego-ski-deutsche-choir.trycloudflare.com
[OLLAMA] Attempting model: qwen2.5:7b at https://diego-ski-deutsche-choir.trycloudflare.com
[OLLAMA] Success with model: qwen2.5:7b
```

### Error Logs

```
[OLLAMA] Connection failed (DNS/TLS/Health): DNS resolution failed
[AGENT] Ollama unavailable - check service status
[OBSERVABILITY] provider=ollama, error=DNS resolution failed
```

## Production Checklist

- [ ] `OLLAMA_BASE_URL` set to HTTPS endpoint
- [ ] No localhost URLs in code
- [ ] Cloudflare Tunnel running and connected
- [ ] DNS CNAME record configured
- [ ] Health check passes: `curl https://diego-ski-deutsche-choir.trycloudflare.com/health`
- [ ] FastAPI backend running on port 8000
- [ ] API key authentication configured (if required)
- [ ] Recommended Ollama models pulled (see Model Recommendations below)

## Architecture

```
Edge Function (Deno)
    ↓
OllamaClient (DNS verification + Health check)
    ↓
Cloudflare Tunnel (HTTPS)
    ↓
FastAPI Backend (port 8000)
    ↓
Ollama Server (port 11434)
```

**Fail-fast points:**
1. URL validation (blocks localhost)
2. DNS verification (fails if DNS unresolved)
3. Health check (fails if service down)
4. Clear error messages (no silent failures)

## Model Recommendations

For best performance with Ollama, we recommend pulling these models:

### Recommended Models (in order of preference):

1. **llama3.1:8b** (Best overall)
   ```bash
   ollama pull llama3.1:8b
   ```
   - Excellent reasoning and instruction following
   - 8GB VRAM recommended
   - Fast inference speed

2. **qwen2.5:14b** (Best for complex tasks)
   ```bash
   ollama pull qwen2.5:14b
   ```
   - Superior performance on complex workflows
   - 16GB VRAM recommended
   - Great multilingual support

3. **qwen2.5:7b** (Good balance)
   ```bash
   ollama pull qwen2.5:7b
   ```
   - Good performance, lower resource usage
   - 8GB VRAM recommended
   - Fast and efficient

4. **mistral:7b-instruct** (Best for instructions)
   ```bash
   ollama pull mistral:7b-instruct
   ```
   - Optimized for instruction following
   - 8GB VRAM recommended
   - Great for structured outputs

### Default Model Configuration

Set your default model in the environment:
```bash
OLLAMA_DEFAULT_MODEL=llama3.1:8b
```

Or configure in your FastAPI backend's `config/models.yaml`:
```yaml
ollama:
  models:
    default: "llama3.1:8b"
```

## Why This Works

1. **DNS verification** catches misconfiguration early
2. **Health checks** ensure service is ready
3. **HTTPS enforcement** prevents security issues
4. **Fail-fast** prevents silent retries on DNS errors
5. **Ollama-only** ensures consistent, predictable behavior

This is a **permanent solution**, not a workaround.
