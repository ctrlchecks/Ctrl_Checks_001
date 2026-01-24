# 🌐 Remote URL Setup Guide - Complete Project Configuration

This guide will help you set up the entire project to work with the remote Ollama endpoint: `https://diego-ski-deutsche-choir.trycloudflare.com`

---

## 📋 Overview

When configured for remote URL testing, all services will use the Cloudflare Tunnel to access Ollama, making it accessible from anywhere. This setup includes:

- ✅ Ollama Service (running locally on port 11434)
- ✅ Cloudflare Tunnel (exposing Ollama via HTTPS)
- ✅ Ollama Backend (port 8000)
- ✅ Multimodal Backend (port 8501)
- ✅ Frontend (port 5173)

---

## 🚀 Quick Setup (Automated)

### Option 1: One-Command Setup

```powershell
# Run the setup script
.\scripts\ps1\setup\setup-remote-url.ps1

# Then start all services
.\scripts\ps1\start\start-all-services-remote.ps1

# Test everything
.\scripts\ps1\test\test-remote-url.ps1
```

### Option 2: Step-by-Step Manual Setup

---

## 📝 Step-by-Step Manual Setup

### Step 1: Prerequisites Check

Make sure you have all required tools installed:

```powershell
# Check Ollama
ollama --version

# Check Cloudflared
cloudflared --version

# Check Python
python --version

# Check Node.js
node --version
```

**Install missing tools:**
- **Ollama**: https://ollama.com/download
- **Cloudflared**: https://github.com/cloudflare/cloudflared/releases
- **Python**: https://www.python.org/downloads/
- **Node.js**: https://nodejs.org/

---

### Step 2: Start Ollama Service

**Terminal 1 - Ollama Service:**

```powershell
ollama serve
```

**Verify Ollama is running:**
```powershell
# Should return your models list
curl http://localhost:11434/api/tags
```

**Pull required models (if not already installed):**
```powershell
ollama pull qwen2.5:7b
ollama pull mistral:7b
ollama pull llama3:8b
ollama pull llava  # For image processing
```

---

### Step 3: Start Cloudflare Tunnel

**Terminal 2 - Cloudflare Tunnel:**

```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
.\scripts\ps1\start\start-cloudflare-tunnel.ps1
```

**Or manually:**
```powershell
cloudflared tunnel --config cloudflare-tunnel-config.yml run ollama-api
```

**Expected output:**
```
2026-01-17T10:33:03Z INF Starting tunnel tunnelID=f8dffe0b-25b2-4101-8b3a-2e92733b0c58
2026-01-17T10:33:03Z INF Version 2025.11.1
2026-01-17T10:33:05Z INF Registered tunnel connection connIndex=0 connection=9b01c69c-0afd-412c-a259-cbfbed5e8965 event=0 ip=198.41.192.167 location=hyd02 protocol=quic
2026-01-17T10:33:05Z INF Registered tunnel connection connIndex=1 connection=045242e6-c8c5-4458-b7ad-5be817a1b687 event=0 ip=198.41.200.23 location=bom12 protocol=quic
...
```

**What to look for:**
- ✅ `INF Registered tunnel connection` - This means the tunnel is connected and working!
- ✅ Multiple connections (connIndex=0, 1, 2, 3) - This is normal and good for redundancy
- ⚠️ `ERR Failed to initialize DNS local resolver` - This is just a warning, doesn't affect functionality

**Note:** The tunnel is working if you see "Registered tunnel connection" messages. The old "Your quick Tunnel has been created!" message only appears when creating a NEW tunnel for the first time.

**Verify tunnel is working:**
```powershell
# Should return your models list
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

---

### Step 4: Configure Services for Remote URL

#### Option A: Using .env Files (Recommended)

**Create/Update `.env` file in `AI_Agent/multimodal_backend/`:**

```env
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
```

**Create/Update `.env` file in `AI_Agent/ollama_backend/` (optional):**

```env
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
```

#### Option B: Using Environment Variables

**For Multimodal Backend:**
```powershell
$env:OLLAMA_BASE_URL="https://diego-ski-deutsche-choir.trycloudflare.com"
cd AI_Agent\multimodal_backend
python main.py
```

**For Ollama Backend:**
```powershell
$env:OLLAMA_BASE_URL="https://diego-ski-deutsche-choir.trycloudflare.com"
cd AI_Agent\ollama_backend
.\venv\Scripts\Activate.ps1
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

---

### Step 5: Start Backend Services

**Terminal 3 - Ollama Backend (Port 8000):**

```powershell
cd AI_Agent\ollama_backend
.\venv\Scripts\Activate.ps1
$env:OLLAMA_BASE_URL="https://diego-ski-deutsche-choir.trycloudflare.com"
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 4 - Multimodal Backend (Port 8501):**

```powershell
cd AI_Agent\multimodal_backend
$env:OLLAMA_BASE_URL="https://diego-ski-deutsche-choir.trycloudflare.com"
python main.py
```

---

### Step 6: Start Frontend

**Terminal 5 - Frontend:**

```powershell
npm install  # Only first time
npm run dev
```

---

## ✅ Verification

### Test All Services

Run the comprehensive test script:

```powershell
.\scripts\ps1\test\test-remote-url.ps1
```

### Manual Testing

**1. Test Local Ollama:**
```powershell
curl http://localhost:11434/api/tags
```

**2. Test Remote Ollama (via Tunnel):**
```powershell
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

**3. Test Ollama Backend:**
```powershell
curl http://localhost:8000/health
```

**4. Test Multimodal Backend:**
```powershell
curl http://localhost:8501/health
```

**5. Test Processor Integration:**
```powershell
$body = @{
    task = "chat"
    input = "Hello, this is a test!"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:8501/process" -Method POST -ContentType "application/json" -Body $body
```

**6. Test Frontend:**
Open browser: http://localhost:5173

---

## 📊 Service Status Dashboard

| Service | Port | URL | Status Check |
|---------|------|-----|---------------|
| Ollama Service | 11434 | http://localhost:11434 | `curl http://localhost:11434/api/tags` |
| Cloudflare Tunnel | - | https://diego-ski-deutsche-choir.trycloudflare.com | `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags` |
| Ollama Backend | 8000 | http://localhost:8000 | `curl http://localhost:8000/health` |
| Multimodal Backend | 8501 | http://localhost:8501 | `curl http://localhost:8501/health` |
| Frontend | 5173 | http://localhost:5173 | Open in browser |

---

## 🔧 Configuration Files

### Cloudflare Tunnel Config

**File:** `cloudflare-tunnel-config.yml`

```yaml
tunnel: f8dffe0b-25b2-4101-8b3a-2e92733b0c58
credentials-file: C:\Users\User\.cloudflared\f8dffe0b-25b2-4101-8b3a-2e92733b0c58.json

ingress:
  - hostname: coverage-francis-distributor-sauce.trycloudflare.com
    service: http://localhost:11434
  - service: http_status:404
```

### Environment Variables

**Multimodal Backend:** `AI_Agent/multimodal_backend/.env`
```env
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
```

**Ollama Backend:** `AI_Agent/ollama_backend/.env` (optional)
```env
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
```

---

## 🐛 Troubleshooting

### Issue: Cloudflare Tunnel Error (530)

**Problem:** Remote endpoint returns 530 error.

**Solutions:**
1. Check if tunnel is running: `Get-Process -Name "cloudflared"`
2. Restart tunnel: `.\scripts\ps1\start\start-cloudflare-tunnel.ps1`
3. Verify Ollama is running: `curl http://localhost:11434/api/tags`
4. Check tunnel config: `cat cloudflare-tunnel-config.yml`

### Issue: Processors Fallback to Localhost

**Problem:** Processors automatically switch to localhost instead of using remote URL.

**Solutions:**
1. Verify tunnel is running and accessible
2. Test remote endpoint: `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags`
3. Check .env file has correct URL
4. Restart backend services after fixing tunnel

### Issue: Backend Services Not Starting

**Problem:** Backend services fail to start.

**Solutions:**
1. Check Python dependencies: `pip install -r requirements.txt`
2. Verify virtual environment is activated
3. Check port availability: `netstat -ano | findstr :8000`
4. Check logs for specific error messages

### Issue: Frontend Can't Connect to Backend

**Problem:** Frontend loads but can't communicate with backends.

**Solutions:**
1. Verify backend services are running
2. Check CORS configuration in backend
3. Check browser console for errors
4. Verify API endpoints in frontend code

---

## 🎯 Quick Reference Commands

### Start Everything

```powershell
# Automated
.\scripts\ps1\start\start-all-services-remote.ps1

# Or manually (5 terminals)
# Terminal 1: ollama serve
# Terminal 2: .\scripts\ps1\start\start-cloudflare-tunnel.ps1
# Terminal 3: cd AI_Agent\ollama_backend && uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000
# Terminal 4: cd AI_Agent\multimodal_backend && python main.py
# Terminal 5: npm run dev
```

### Stop Everything

```powershell
# Stop all processes
Get-Process -Name "ollama" | Stop-Process
Get-Process -Name "cloudflared" | Stop-Process
Get-Process -Name "python" | Where-Object {$_.Path -like "*multimodal_backend*"} | Stop-Process
Get-Process -Name "uvicorn" | Stop-Process
Get-Process -Name "node" | Where-Object {$_.Path -like "*vite*"} | Stop-Process
```

### Check Status

```powershell
# Run comprehensive test
.\scripts\ps1\test\test-remote-url.ps1

# Or check individual services
Get-Process -Name "ollama", "cloudflared", "python", "uvicorn", "node" | Select-Object Name, Id, StartTime
```

---

## 📚 Related Documentation

- **FIX_PROCESSOR_530_ERROR.md** - Automatic fallback mechanism
- **FIX_CLOUDFLARE_530_ERROR.md** - Tunnel troubleshooting
- **RUN_PROJECT.md** - General project setup
- **OLLAMA_REMOTE_CONFIGURATION.md** - Remote configuration details

---

## ✨ Success Indicators

You'll know everything is working when:

1. ✅ `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags` returns models
2. ✅ `curl http://localhost:8000/health` returns healthy status
3. ✅ `curl http://localhost:8501/health` returns healthy status
4. ✅ Frontend loads at http://localhost:5173
5. ✅ Processors can complete tasks without errors
6. ✅ All test scripts pass

---

## 🎉 You're All Set!

Your project is now fully configured for remote URL testing. All services are using the Cloudflare Tunnel to access Ollama, making it accessible from anywhere while keeping your local Ollama instance secure.

**Next Steps:**
1. Test the frontend: http://localhost:5173
2. Try different processor tasks
3. Monitor logs for any issues
4. Enjoy your fully configured remote setup! 🚀
