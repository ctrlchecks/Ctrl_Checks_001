# 🔧 Fix Cloudflare 530 Error - Ollama API Not Accessible

## ❌ Error Message

```
HTTP 530 at https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
OllamaHealthCheckError: Health check failed
```

## 🔍 What This Means

The **Cloudflare Tunnel is not running**. The tunnel connects `https://diego-ski-deutsche-choir.trycloudflare.com` to your local Ollama service.

---

## ✅ Step-by-Step Fix

### Step 1: Check if Ollama Service is Running

The tunnel needs Ollama to be running on `localhost:11434` first.

**Check:**
```powershell
# Check if Ollama is running
Get-Process -Name "ollama" -ErrorAction SilentlyContinue

# Test if Ollama is accessible
Invoke-WebRequest -Uri "http://localhost:11434/api/tags" -UseBasicParsing
```

**If Ollama is NOT running:**
```powershell
# Start Ollama in a new terminal
ollama serve

# Keep this terminal open!
```

**Verify Ollama is working:**
```powershell
# Should return your models list
curl http://localhost:11434/api/tags
```

---

### Step 2: Check if Cloudflare Tunnel is Running

```powershell
# Check if cloudflared process is running
Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
```

**If no output, the tunnel is NOT running.**

---

### Step 3: Start Cloudflare Tunnel

Open a **new PowerShell terminal** and run:

```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os

# Start the tunnel
.\scripts\ps1\start\start-cloudflare-tunnel.ps1
```

**Or manually:**
```powershell
cloudflared tunnel --config cloudflare-tunnel-config.yml run ollama-api
```

**Expected Output:**
```
Starting Cloudflare Tunnel...
+--------------------------------------------------------------------------------------------+
|  Your quick Tunnel has been created! Visit it at (it may take some time to be reachable): |
|  https://diego-ski-deutsche-choir.trycloudflare.com                                                         |
+--------------------------------------------------------------------------------------------+
```

**Keep this terminal open!** The tunnel must stay running.

---

### Step 4: Verify Tunnel is Working

**Test the tunnel endpoint:**
```powershell
# Test from your local machine
Invoke-WebRequest -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/api/tags" -UseBasicParsing

# Or with curl
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

**Expected:** Should return your Ollama models list.

---

## 🔍 Verify Everything is Running

**Quick Check Script:**
```powershell
# Check Ollama
$ollama = Get-Process -Name "ollama" -ErrorAction SilentlyContinue
if ($ollama) { Write-Host "✅ Ollama: Running" -ForegroundColor Green } else { Write-Host "❌ Ollama: Not running" -ForegroundColor Red }

# Check Cloudflare Tunnel
$tunnel = Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
if ($tunnel) { Write-Host "✅ Cloudflare Tunnel: Running" -ForegroundColor Green } else { Write-Host "❌ Cloudflare Tunnel: Not running" -ForegroundColor Red }

# Check Ollama Backend (port 8000)
$backend = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
if ($backend) { Write-Host "✅ Ollama Backend (port 8000): Running" -ForegroundColor Green } else { Write-Host "❌ Ollama Backend: Not running" -ForegroundColor Yellow }
```

---

## 📋 Required Services for Supabase Edge Functions

For Supabase Edge Functions to work, you need **ALL** of these running:

| Service | Port | Required For | Status |
|---------|------|--------------|--------|
| **Ollama Service** | 11434 | Local Ollama | ✅ Must be running |
| **Cloudflare Tunnel** | - | Remote access | ✅ Must be running |
| **Ollama Backend** | 8000 | Optional (local dev) | ⚠️ Optional |

---

## 🚀 Quick Start All Services

**Terminal 1 - Ollama Service:**
```powershell
ollama serve
```

**Terminal 2 - Cloudflare Tunnel:**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
.\scripts\ps1\start\start-cloudflare-tunnel.ps1
```

**Terminal 3 - Ollama Backend (Optional, for local dev):**
```powershell
cd AI_Agent\ollama_backend
.\venv\Scripts\Activate.ps1
$env:OLLAMA_BASE_URL="http://localhost:11434"
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

---

## 🛠️ Troubleshooting

### "cloudflared: command not found"

**Install Cloudflare Tunnel:**
```powershell
# Use the install script
.\scripts\ps1\setup\install-cloudflared.ps1

# Or download from:
# https://github.com/cloudflare/cloudflared/releases/latest
```

### "Tunnel authentication failed"

**Re-authenticate:**
```powershell
cloudflared tunnel login
```

Then select your domain (`ctrlchecks.ai`) when prompted.

### "DNS resolution failed"

**Check DNS:**
```powershell
nslookup coverage-francis-distributor-sauce.trycloudflare.com
```

**Should return:** Cloudflare IP addresses.

If not, the DNS CNAME record may not be configured. Check Cloudflare Dashboard → DNS → Records.

### Tunnel Starts but Still Getting 530

1. **Verify Ollama is accessible locally:**
   ```powershell
   curl http://localhost:11434/api/tags
   ```

2. **Check tunnel config:**
   ```powershell
   cat cloudflare-tunnel-config.yml
   ```
   
   Should show:
   ```yaml
   - hostname: coverage-francis-distributor-sauce.trycloudflare.com
     service: http://localhost:11434
   ```

3. **Restart tunnel** after verifying Ollama is running.

---

## ✅ Success Indicators

You'll know it's working when:

1. ✅ `curl http://localhost:11434/api/tags` returns models (Ollama working)
2. ✅ `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags` returns models (Tunnel working)
3. ✅ Supabase Edge Functions can connect (no more 530 errors)

---

## 📝 Important Notes

- **Keep tunnel running:** The Cloudflare tunnel must stay running for Supabase Edge Functions to work
- **Ollama must be running:** The tunnel forwards to `localhost:11434`, so Ollama must be running
- **Tunnel is for remote access:** The tunnel is only needed for Supabase Edge Functions (cloud). Local backend doesn't need it.

---

## 🔗 Related Files

- Tunnel Config: `cloudflare-tunnel-config.yml`
- Start Script: `scripts\ps1\start\start-cloudflare-tunnel.ps1`
- Setup Guide: `Debugging\02-Deployment\CLOUDFLARE_TUNNEL_FIX.md`
