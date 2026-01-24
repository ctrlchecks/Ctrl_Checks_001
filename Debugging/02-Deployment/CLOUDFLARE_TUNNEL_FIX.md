# 🔧 Cloudflare Tunnel Fix - Error 1033

## ❌ Error Message
```
Error 1033 Ray ID: 9bf3a5746f97ff82
Cloudflare Tunnel error
The host (coverage-francis-distributor-sauce.trycloudflare.com) is configured as an Cloudflare Tunnel, 
and Cloudflare is currently unable to resolve it.
```

## 🔍 What This Means

The Cloudflare Tunnel is **not running** on your machine. The tunnel needs to be active to connect `https://diego-ski-deutsche-choir.trycloudflare.com` to your local Ollama backend.

---

## ✅ Solution: Start the Cloudflare Tunnel

### Step 1: Check if Cloudflare Tunnel is Running

```powershell
# Check if cloudflared process is running
Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue

# If no output, the tunnel is NOT running
```

### Step 2: Verify Required Services Are Running

The Cloudflare Tunnel connects to `localhost:8000`, so the **Ollama Backend** must be running first.

**Check if Ollama Backend is running on port 8000:**
```powershell
# Test if Ollama Backend is accessible
Invoke-WebRequest -Uri "http://localhost:8000/health" -UseBasicParsing -ErrorAction SilentlyContinue

# If it fails, Ollama Backend is not running
```

### Step 3: Start Ollama Backend (If Not Running)

Open a **PowerShell window** and run:

```powershell
# Navigate to ollama backend
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os\AI_Agent\ollama_backend

# Activate virtual environment
& .\venv\Scripts\Activate.ps1

# Start Ollama Backend API
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

**Keep this window open!** The backend must stay running.

### Step 4: Start Cloudflare Tunnel

Open **another PowerShell window** and run:

```powershell
# Start the Cloudflare Tunnel
.\scripts\ps1\start\start-cloudflare-tunnel.ps1
```

**Or manually:**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
cloudflared tunnel --config cloudflare-tunnel-config.yml run ollama-api
```

**Expected Output:**
```
Starting Cloudflare Tunnel...
Config file: C:\Users\User\Desktop\ctrlchecks-ai-workflow-os\cloudflare-tunnel-config.yml
2026-01-XX XX:XX:XX INF Starting tunnel tunnelID=...
2026-01-XX XX:XX:XX INF Version 2025.11.1
2026-01-XX XX:XX:XX INF Starting metrics server on 127.0.0.1:20241/metrics
2026-01-XX XX:XX:XX INF Registered tunnel connection connIndex=0 connection=... event=0 ip=... location=... protocol=quic
2026-01-XX XX:XX:XX INF Registered tunnel connection connIndex=1 connection=... event=0 ip=... location=... protocol=quic
```

**Note:** You may see an error like:
```
2026-01-XX XX:XX:XX ERR Failed to initialize DNS local resolver error="lookup region1.v2.argotunnel.com: i/o timeout"
```

**This is non-critical!** The tunnel is still working. As long as you see "Registered tunnel connection" messages, the tunnel is active and ready to use.

**Keep this window open!** The tunnel must stay running.

---

## 🔄 Quick Start (Both Services)

### Option 1: Use Scripts

**Terminal 1 - Start Ollama Backend:**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os\AI_Agent\ollama_backend
& .\venv\Scripts\Activate.ps1
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 - Start Cloudflare Tunnel:**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
.\scripts\ps1\start\start-cloudflare-tunnel.ps1
```

### Option 2: Start All Services Script

**Note:** The `start-all-services.ps1` script does NOT start the Cloudflare Tunnel. You need to start it separately.

---

## ✅ Verify Everything is Working

Open **a third PowerShell window** and run:

```powershell
# Test remote API health
Invoke-RestMethod -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/health" -Method GET

# List models via remote API
Invoke-RestMethod -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/models" -Method GET
```

**Expected Output - Health Check:**
```json
{
  "status": "healthy",
  "service": "ollama-api"
}
```

**Expected Output - Models:**
```json
{
  "models": [
    {
      "name": "mistral:7b",
      "size": 4100000000,
      "digest": "..."
    },
    {
      "name": "qwen2.5:7b",
      "size": 4400000000,
      "digest": "..."
    }
  ]
}
```

**✅ If these commands work, your tunnel is functioning correctly!**

**Note:** If you see `Failed to initialize DNS local resolver` error in the Cloudflare Tunnel logs, this is **non-critical**. The tunnel is still working as long as:
- You see "Registered tunnel connection" messages (connIndex=0, 1, 2, 3, etc.)
- The API endpoints respond correctly

---

## 🐛 Troubleshooting

### Issue: "cloudflared not found"

**Solution:** Install Cloudflare Tunnel

```powershell
# Run the install script
.\scripts\ps1\setup\install-cloudflared.ps1

# Or download manually from:
# https://github.com/cloudflare/cloudflared/releases/latest
```

### Issue: "Config file not found"

**Solution:** Run the setup script

```powershell
.\scripts\ps1\setup\setup-cloudflare-tunnel.ps1
```

### Issue: "Tunnel connects but shows 404"

**Solution:** Verify Ollama Backend is running

```powershell
# Check if port 8000 is in use
netstat -ano | findstr :8000

# If no output, Ollama Backend is not running
# Start it first (see Step 3 above)
```

### Issue: "Connection refused"

**Solution:** Check firewall or Ollama Backend is not running

```powershell
# Test local connection
Invoke-WebRequest -Uri "http://localhost:8000/health" -UseBasicParsing

# If this fails, Ollama Backend is not running or not accessible
```

### Issue: "DNS local resolver error" (Non-Critical)

**Error Message:**
```
ERR Failed to initialize DNS local resolver error="lookup region1.v2.argotunnel.com: i/o timeout"
```

**Solution:** This error is **non-critical** and can be ignored. The tunnel is still working as long as:

1. You see "Registered tunnel connection" messages
2. The remote API endpoints respond correctly:
   ```powershell
   Invoke-RestMethod -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/health" -Method GET
   ```

If the API works, the tunnel is functioning correctly despite this warning.

### Issue: "Tunnel disconnects frequently"

**Solution:** Keep both windows open and check for errors

- **Terminal 1:** Ollama Backend must stay running
- **Terminal 2:** Cloudflare Tunnel must stay running

Both services need to run continuously.

**Verify tunnel is connected:** Look for multiple "Registered tunnel connection" messages in the Cloudflare Tunnel window.

---

## 📊 Service Checklist

Before accessing `https://diego-ski-deutsche-choir.trycloudflare.com`, verify:

- [ ] ✅ Ollama Backend is running on `http://localhost:8000`
- [ ] ✅ Cloudflare Tunnel is running and connected
- [ ] ✅ Config file exists: `cloudflare-tunnel-config.yml`
- [ ] ✅ Tunnel name matches config: `ollama-api`
- [ ] ✅ DNS is configured correctly (CNAME record)

---

## 🎯 Summary

**To fix Error 1033, you need TWO services running:**

1. **Ollama Backend** (Port 8000) - Serves the API
2. **Cloudflare Tunnel** - Connects local:8000 → https://diego-ski-deutsche-choir.trycloudflare.com

**Both must run simultaneously!**

---

## 💡 Quick Command Reference

```powershell
# Check if services are running
Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
Get-Process -Name "python" | Where-Object { $_.CommandLine -like "*uvicorn*" }

# Start Ollama Backend
cd AI_Agent\ollama_backend
& .\venv\Scripts\Activate.ps1
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload

# Start Cloudflare Tunnel
.\scripts\ps1\start\start-cloudflare-tunnel.ps1

# Test remote API health
Invoke-RestMethod -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/health" -Method GET

# List models via remote API
Invoke-RestMethod -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/models" -Method GET
```
