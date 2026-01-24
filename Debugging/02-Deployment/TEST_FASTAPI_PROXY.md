# 🧪 Testing FastAPI Proxy Endpoints

## 📋 Prerequisites

Before testing, ensure these services are running:

1. **Ollama Service** (localhost:11434)
2. **FastAPI Backend** (localhost:8000)  
3. **Cloudflare Tunnel** (exposes port 8000)

---

## 🚀 Step 1: Start All Services

### Terminal 1: Ollama Service

```powershell
ollama serve
```

**Verify Ollama is running:**
```powershell
curl http://localhost:11434/api/tags
# Should return your models list
```

### Terminal 2: Cloudflare Tunnel

```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
cloudflared tunnel --config cloudflare-tunnel-config.yml run ollama-api
```

**Look for:** `INF Registered tunnel connection` (tunnel is connected)

### Terminal 3: FastAPI Backend

```powershell
cd AI_Agent\ollama_backend
.\venv\Scripts\Activate.ps1
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

**Look for:** `INFO:     Application startup complete.`

---

## ✅ Step 2: Test Proxy Endpoints

### Test 1: GET /models (List Models)

**Local Test:**
```powershell
# Test via localhost (FastAPI directly)
curl http://localhost:8000/models

# Or with PowerShell
Invoke-WebRequest -Uri "http://localhost:8000/models" -UseBasicParsing
```

**Remote Test (via Cloudflare Tunnel):**
```powershell
# Test via remote URL (FastAPI via tunnel)
curl https://diego-ski-deutsche-choir.trycloudflare.com/models

# Or with PowerShell
Invoke-WebRequest -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/models" -UseBasicParsing
```

**Expected Response:**
```json
{
  "models": [
    {
      "name": "mistral:7b",
      "model": "mistral:7b",
      "modified_at": "2026-01-17T...",
      "size": 4112920444,
      ...
    }
  ]
}
```

---

### Test 2: POST /chat (Chat Completion)

**Local Test:**
```powershell
$body = @{
    model = "mistral:7b"
    messages = @(
        @{ role = "user"; content = "Hello! Say hi back in one sentence." }
    )
    stream = $false
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:8000/chat" `
    -Method POST `
    -ContentType "application/json" `
    -Body $body `
    -UseBasicParsing
```

**Remote Test:**
```powershell
$body = @{
    model = "mistral:7b"
    messages = @(
        @{ role = "user"; content = "Hello! Say hi back in one sentence." }
    )
    stream = $false
} | ConvertTo-Json

Invoke-WebRequest -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/chat" `
    -Method POST `
    -ContentType "application/json" `
    -Body $body `
    -UseBasicParsing
```

**Expected Response:**
```json
{
  "model": "mistral:7b",
  "created_at": "2026-01-17T...",
  "message": {
    "role": "assistant",
    "content": "Hello! How can I help you today?"
  },
  "done": true
}
```

---

### Test 3: POST /api/chat (Alternative Endpoint)

Same as `/chat`, just use `/api/chat`:

```powershell
Invoke-WebRequest -Uri "http://localhost:8000/api/chat" `
    -Method POST `
    -ContentType "application/json" `
    -Body $body `
    -UseBasicParsing
```

---

### Test 4: POST /api/generate (Text Generation)

**Local Test:**
```powershell
$body = @{
    model = "mistral:7b"
    prompt = "Write a haiku about programming"
    stream = $false
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:8000/api/generate" `
    -Method POST `
    -ContentType "application/json" `
    -Body $body `
    -UseBasicParsing
```

**Expected Response:**
```json
{
  "model": "mistral:7b",
  "created_at": "2026-01-17T...",
  "response": "Code flows like water,\nLogic dances in the mind,\nBugs hide in shadows.",
  "done": true
}
```

---

### Test 5: Streaming Chat

**Local Test:**
```powershell
$body = @{
    model = "mistral:7b"
    messages = @(
        @{ role = "user"; content = "Count to 5 slowly" }
    )
    stream = $true
} | ConvertTo-Json

# Streaming response
$response = Invoke-WebRequest -Uri "http://localhost:8000/chat" `
    -Method POST `
    -ContentType "application/json" `
    -Body $body `
    -UseBasicParsing

# View streaming chunks
$response.Content
```

---

## 🛡️ Step 3: Verify Ollama is NOT Exposed

**This should return 403 Forbidden (expected!):**

```powershell
# Direct Ollama endpoint via Cloudflare
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
# Expected: 403 Forbidden ✅

Invoke-WebRequest -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/api/tags" -UseBasicParsing
# Expected: 403 Forbidden ✅
```

**Why 403 is correct:**
- Ollama (port 11434) is NOT in Cloudflare tunnel config
- Only FastAPI (port 8000) is exposed
- 403 means Ollama is properly secured! ✅

---

## 🔍 Step 4: Check Logs

### FastAPI Backend Logs

Look for proxy logging messages:

```
INFO: Proxying GET /models → Ollama /api/tags
INFO: Ollama /api/tags responded: 200 in 0.45s

INFO: Proxying POST /chat → Ollama /api/chat (stream=False)
INFO: Ollama /api/chat responded: 200 in 2.34s
```

### Ollama Logs

Check Ollama terminal for incoming requests from FastAPI.

---

## 📊 Quick Test Checklist

- [ ] Ollama service running (`http://localhost:11434/api/tags` works)
- [ ] FastAPI backend running (`http://localhost:8000/health` works)
- [ ] Cloudflare tunnel running (see "Registered tunnel connection")
- [ ] GET `/models` works (local)
- [ ] GET `/models` works (remote via tunnel)
- [ ] POST `/chat` works (local)
- [ ] POST `/chat` works (remote via tunnel)
- [ ] POST `/api/generate` works
- [ ] Direct Ollama returns 403 (expected!)

---

## 🧪 Automated Test Script

Run the comprehensive test script:

```powershell
.\scripts\ps1\test\test-fastapi-proxy.ps1
```

---

## 🐛 Troubleshooting

### "Connection refused" on localhost:8000

**Problem:** FastAPI backend not running

**Fix:**
```powershell
cd AI_Agent\ollama_backend
.\venv\Scripts\Activate.ps1
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

### "Ollama service unavailable" error

**Problem:** Ollama not running or not accessible

**Fix:**
```powershell
# Start Ollama
ollama serve

# Verify it's accessible
curl http://localhost:11434/api/tags
```

### 403 on remote endpoints

**Problem:** Cloudflare Access blocking (not tunnel issue)

**Fix:** See `FIX_CLOUDFLARE_403_QUICK.md`

### Timeout errors

**Problem:** Request taking too long

**Check:**
- Ollama models loaded?
- FastAPI timeout settings (5 minutes default)
- Network connectivity

---

## ✅ Success Indicators

You'll know it's working when:

1. ✅ `GET /models` returns model list
2. ✅ `POST /chat` returns chat response
3. ✅ FastAPI logs show "Proxying ... → Ollama ..."
4. ✅ FastAPI logs show "Ollama ... responded: 200 in Xs"
5. ✅ Direct Ollama endpoint returns 403 (expected!)

---

## 📝 Test Commands Summary

**Quick test (local):**
```powershell
# Health check
curl http://localhost:8000/health

# List models
curl http://localhost:8000/models

# Chat
Invoke-WebRequest -Uri "http://localhost:8000/chat" -Method POST -ContentType "application/json" -Body '{"model":"mistral:7b","messages":[{"role":"user","content":"Hello!"}],"stream":false}'
```

**Quick test (remote via tunnel):**
```powershell
# Health check
curl https://diego-ski-deutsche-choir.trycloudflare.com/health

# List models
curl https://diego-ski-deutsche-choir.trycloudflare.com/models

# Chat
Invoke-WebRequest -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/chat" -Method POST -ContentType "application/json" -Body '{"model":"mistral:7b","messages":[{"role":"user","content":"Hello!"}],"stream":false}'
```

---

## 🎉 You're Done!

If all tests pass, your FastAPI proxy is working correctly! 🚀
