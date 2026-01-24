# 🔧 Fix Processor 530 Error - Automatic Fallback to Localhost

## ❌ Problem

Processors were failing with **Cloudflare Tunnel error (530)** when trying to connect to `https://diego-ski-deutsche-choir.trycloudflare.com`:

```
Ollama API error (530): <!doctype html>
<!--[if lt IE 7]> <html class="no-js ie6 oldie" lang="en-US"> <![endif]-->
...
Cloudflare Tunnel error
```

This happens when:
- The Cloudflare Tunnel is not running
- The remote endpoint is unavailable
- Network connectivity issues

## ✅ Solution

**Processors now automatically fallback to localhost** when the remote endpoint fails!

### What Changed

1. **Text Processor** (`AI_Agent/multimodal_backend/services/text_processor_ollama.py`)
   - Added automatic fallback to `http://localhost:11434` when remote endpoint fails
   - Detects 530 errors and connection failures
   - Automatically retries with localhost

2. **Image Processor** (`AI_Agent/multimodal_backend/services/image_processor_ollama.py`)
   - Same automatic fallback mechanism
   - Handles Cloudflare Tunnel errors gracefully

### How It Works

1. **First Attempt**: Tries the configured endpoint (default: `https://diego-ski-deutsche-choir.trycloudflare.com`)
2. **On Failure**: If it gets a 530 error or connection error, automatically switches to `http://localhost:11434`
3. **Retry**: Retries the request with localhost
4. **Logging**: Logs the fallback action for debugging

## 🚀 Quick Start

### Option 1: Use Localhost (Recommended for Local Development)

**Set environment variable before starting the backend:**

```powershell
# Windows PowerShell
$env:OLLAMA_BASE_URL="http://localhost:11434"
cd AI_Agent\multimodal_backend
python main.py
```

**Or create a `.env` file in `AI_Agent/multimodal_backend/`:**

```env
OLLAMA_BASE_URL=http://localhost:11434
```

### Option 2: Let Automatic Fallback Handle It

**Just start Ollama locally:**

```powershell
# Terminal 1: Start Ollama
ollama serve

# Terminal 2: Start backend (will auto-fallback to localhost if remote fails)
cd AI_Agent\multimodal_backend
python main.py
```

The processors will:
1. Try `https://diego-ski-deutsche-choir.trycloudflare.com` first
2. If it fails (530 error), automatically switch to `http://localhost:11434`
3. Continue working seamlessly!

## 🔍 Diagnostic Script

Run the diagnostic script to check your setup:

```powershell
.\scripts\ps1\fix-processor-ollama-connection.ps1
```

This script will:
- ✅ Check if Ollama service is running
- ✅ Test local Ollama connection
- ✅ Check if Cloudflare Tunnel is running
- ✅ Test remote endpoint
- ✅ Provide recommendations

## 📋 Requirements

### For Local Development (Automatic Fallback)

1. **Ollama Service** must be running:
   ```powershell
   ollama serve
   ```

2. **Ollama must be accessible** at `http://localhost:11434`:
   ```powershell
   curl http://localhost:11434/api/tags
   ```

### For Remote Access (No Fallback Needed)

1. **Ollama Service** running locally
2. **Cloudflare Tunnel** running:
   ```powershell
   .\scripts\ps1\start\start-cloudflare-tunnel.ps1
   ```

## 🎯 Usage Examples

### Example 1: Local Development (Auto-Fallback)

```powershell
# Terminal 1: Start Ollama
ollama serve

# Terminal 2: Start backend (no env var needed - will auto-fallback)
cd AI_Agent\multimodal_backend
python main.py
```

**What happens:**
- Backend tries `https://diego-ski-deutsche-choir.trycloudflare.com`
- Gets 530 error (tunnel not running)
- Automatically switches to `http://localhost:11434`
- Processors work! ✅

### Example 2: Explicit Localhost

```powershell
# Terminal 1: Start Ollama
ollama serve

# Terminal 2: Start backend with explicit localhost
cd AI_Agent\multimodal_backend
$env:OLLAMA_BASE_URL="http://localhost:11434"
python main.py
```

**What happens:**
- Backend uses `http://localhost:11434` directly
- No remote endpoint attempted
- Faster startup! ✅

### Example 3: Remote Access (Tunnel Running)

```powershell
# Terminal 1: Start Ollama
ollama serve

# Terminal 2: Start Cloudflare Tunnel
.\scripts\ps1\start\start-cloudflare-tunnel.ps1

# Terminal 3: Start backend (uses remote endpoint)
cd AI_Agent\multimodal_backend
python main.py
```

**What happens:**
- Backend uses `https://diego-ski-deutsche-choir.trycloudflare.com`
- Tunnel forwards to local Ollama
- Works for both local and remote clients! ✅

## 📝 Log Messages

### Successful Remote Connection

```
[INFO] TextProcessor initialized with Ollama at https://diego-ski-deutsche-choir.trycloudflare.com
[INFO] Calling Ollama API at: https://diego-ski-deutsche-choir.trycloudflare.com/api/chat
[INFO] ✅ Successfully called Ollama API at: https://diego-ski-deutsche-choir.trycloudflare.com/api/chat (Response: 200)
```

### Automatic Fallback to Localhost

```
[INFO] TextProcessor initialized with Ollama at https://diego-ski-deutsche-choir.trycloudflare.com
[INFO] Calling Ollama API at: https://diego-ski-deutsche-choir.trycloudflare.com/api/chat
[WARNING] ⚠️ Remote Ollama endpoint failed (https://diego-ski-deutsche-choir.trycloudflare.com/api/chat): Cloudflare Tunnel error (530)
[INFO] 🔄 Attempting fallback to localhost: http://localhost:11434
[INFO] Calling Ollama API at: http://localhost:11434/api/chat
[INFO] ✅ Successfully called Ollama API at: http://localhost:11434/api/chat (Response: 200)
```

## ✅ Verification

### Test Local Ollama

```powershell
# Should return your models list
curl http://localhost:11434/api/tags
```

### Test Backend Health

```powershell
# Should return health status
curl http://localhost:8501/health
```

### Test Processor Endpoint

```powershell
# Test text processing
Invoke-WebRequest -Uri "http://localhost:8501/process" -Method POST -ContentType "application/json" -Body '{"task":"chat","input":"Hello!"}'
```

## 🐛 Troubleshooting

### "Ollama API unavailable. Tried ... and fallback failed"

**Problem:** Both remote and localhost endpoints failed.

**Solution:**
1. Make sure Ollama is running: `ollama serve`
2. Test local connection: `curl http://localhost:11434/api/tags`
3. Check if port 11434 is available: `netstat -ano | findstr :11434`

### "Connection refused" on localhost

**Problem:** Ollama service is not running or not accessible.

**Solution:**
```powershell
# Start Ollama
ollama serve

# Verify it's running
Get-Process -Name "ollama"
```

### Still Getting 530 Errors

**Problem:** Fallback not working or Ollama not running locally.

**Solution:**
1. Run diagnostic script: `.\scripts\ps1\fix-processor-ollama-connection.ps1`
2. Check Ollama is running: `Get-Process -Name "ollama"`
3. Test local connection: `curl http://localhost:11434/api/tags`
4. Restart backend after starting Ollama

## 📚 Related Files

- **Text Processor**: `AI_Agent/multimodal_backend/services/text_processor_ollama.py`
- **Image Processor**: `AI_Agent/multimodal_backend/services/image_processor_ollama.py`
- **Diagnostic Script**: `scripts/ps1/fix-processor-ollama-connection.ps1`
- **Tunnel Config**: `cloudflare-tunnel-config.yml`
- **Tunnel Start Script**: `scripts/ps1/start/start-cloudflare-tunnel.ps1`

## 🎉 Summary

✅ **Processors now automatically fallback to localhost** when remote endpoint fails  
✅ **No configuration needed** - works out of the box  
✅ **Seamless experience** - users don't notice the fallback  
✅ **Better error handling** - clear logging and diagnostics  

Just make sure **Ollama is running locally** and the processors will work! 🚀
