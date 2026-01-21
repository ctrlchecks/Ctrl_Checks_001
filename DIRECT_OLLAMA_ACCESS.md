# Direct Ollama Access - Bypass FastAPI Proxy

## Problem: FastAPI Proxy Adds Delay

Your current setup:
```
User Request → FastAPI (port 8000) → Ollama (port 11434) → Response
                ↑ Proxy overhead adds ~50-200ms delay
```

## Solution: Use Ollama Directly

### Option 1: Direct Ollama API (Fastest)

**Use Ollama's native API on port 11434:**

```bash
# Chat Completion (direct to Ollama)
curl http://localhost:11434/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "model": "qwen2.5:7b",
    "messages": [
      {"role": "user", "content": "Hello!"}
    ]
  }'
```

**Benefits:**
- ✅ No proxy overhead
- ✅ Direct access (~50-200ms faster)
- ✅ Less code path = fewer failure points

---

### Option 2: Keep FastAPI But Optimize It

If you need the FastAPI backend for authentication/rate limiting, optimize it:

**Edit `AI_Agent/ollama_backend/src/models/ollama_client.py`:**

```python
# Reduce timeout for faster failures
timeout: int = 60  # Instead of 300

# Disable retries for localhost (already fast)
max_retries: int = 1  # Instead of 3
```

---

### Option 3: Pre-warm Models (Keep FastAPI)

Warm up models on startup to avoid first-request loading delays:

```python
# In model_manager.py, after initialize_models()
async def warm_up_models(self):
    """Pre-load models into memory to avoid first-request delay"""
    for model_id in self.available_models:
        try:
            await self.get_chat_response(
                model_id=model_id,
                messages=[{"role": "user", "content": "warmup"}],
                max_tokens=1
            )
            logger.info(f"Warmed up model: {model_id}")
        except:
            pass  # Ignore warmup errors
```

---

## Current Delay Sources

1. **FastAPI Proxy Overhead:** ~50-200ms per request
2. **Model Loading:** ~2-5 seconds on first request (model loads into GPU/CPU memory)
3. **HTTP Request Chain:** Request → FastAPI → Ollama → Response (extra network hop)

## Recommendation

**For direct user prompts:** Use Ollama directly on port 11434

**For production/proxy features:** Keep FastAPI but:
- Pre-warm models on startup
- Reduce timeout/retries
- Use connection pooling
