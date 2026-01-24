# 🔄 Reconnect Cloudflare Tunnel - Step by Step Guide

## Quick Reconnection Steps

### Step 1: Verify Prerequisites

**Check if cloudflared is installed:**
```powershell
cloudflared --version
```

**If not installed:**
```powershell
# Option 1: Use install script
.\scripts\ps1\setup\install-cloudflared.ps1

# Option 2: Download manually
# https://github.com/cloudflare/cloudflared/releases/latest
```

---

### Step 2: Check Existing Tunnel

**List your tunnels:**
```powershell
cloudflared tunnel list
```

**Expected output should show:**
```
ID                                    NAME       CREATED
f8dffe0b-25b2-4101-8b3a-2e92733b0c58 ollama-api 2024-...
```

If you see your tunnel, **skip to Step 4**. If not, continue to Step 3.

---

### Step 3: Re-authenticate (If Needed)

**If tunnel doesn't exist or credentials are invalid:**

```powershell
cloudflared tunnel login
```

**This will:**
1. Open your browser
2. Ask you to login to Cloudflare
3. Select domain: `ctrlchecks.ai`
4. Authorize the tunnel

---

### Step 4: Verify Credentials File

**Check if credentials file exists:**
```powershell
Test-Path "C:\Users\User\.cloudflared\f8dffe0b-25b2-4101-8b3a-2e92733b0c58.json"
```

**If file doesn't exist:**
- You may need to re-authenticate (Step 3)
- Or the tunnel ID has changed

---

### Step 5: Verify Config File

**Check your config file:**
```powershell
cat cloudflare-tunnel-config.yml
```

**Should show:**
```yaml
tunnel: f8dffe0b-25b2-4101-8b3a-2e92733b0c58
credentials-file: C:\Users\User\.cloudflared\f8dffe0b-25b2-4101-8b3a-2e92733b0c58.json

ingress:
  - hostname: coverage-francis-distributor-sauce.trycloudflare.com
    service: http://localhost:11434
  - service: http_status:404
```

---

### Step 6: Verify Ollama is Running

**Before starting tunnel, make sure Ollama is running:**
```powershell
# Check if Ollama process is running
Get-Process -Name "ollama" -ErrorAction SilentlyContinue

# Test local Ollama
curl http://localhost:11434/api/tags
```

**If Ollama is NOT running:**
```powershell
# Start Ollama in a new terminal
ollama serve
```

---

### Step 7: Start the Tunnel

**Option A: Using the script (Recommended)**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
.\scripts\ps1\start\start-cloudflare-tunnel.ps1
```

**Option B: Manual command**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
cloudflared tunnel --config cloudflare-tunnel-config.yml run ollama-api
```

**Expected output:**
```
+--------------------------------------------------------------------------------------------+
|  Your quick Tunnel has been created! Visit it at (it may take some time to be reachable): |
|  https://diego-ski-deutsche-choir.trycloudflare.com                                                         |
+--------------------------------------------------------------------------------------------+
```

**Keep this terminal open!** The tunnel must stay running.

---

### Step 8: Verify Connection

**Test the tunnel:**
```powershell
# Run the test script
.\scripts\ps1\test\test-cloudflare-tunnel.ps1
```

**Or test manually:**
```powershell
# Should return your models
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

---

## 🔧 Troubleshooting

### "Tunnel not found" Error

**Recreate the tunnel:**
```powershell
# Delete old tunnel (if exists)
cloudflared tunnel delete ollama-api

# Create new tunnel
cloudflared tunnel create ollama-api

# Update config file with new tunnel ID
# Then run setup again
.\scripts\ps1\setup\setup-cloudflare-tunnel.ps1
```

### "Credentials file not found" Error

**Re-authenticate:**
```powershell
cloudflared tunnel login
```

Then update the config file with the correct credentials path.

### "DNS resolution failed" Error

**Check DNS in Cloudflare Dashboard:**
1. Go to Cloudflare Dashboard → DNS → Records
2. Look for `ollama-api` CNAME record
3. Should point to: `f8dffe0b-25b2-4101-8b3a-2e92733b0c58.cfargotunnel.com`
4. Should be **Proxied** (orange cloud)

**If missing, create it:**
```powershell
cloudflared tunnel route dns ollama-api coverage-francis-distributor-sauce.trycloudflare.com
```

### "Connection refused" Error

**Check if Ollama is running:**
```powershell
# Ollama must be running on localhost:11434
curl http://localhost:11434/api/tags
```

If this fails, start Ollama first.

---

## 📋 Complete Reconnection Checklist

- [ ] cloudflared is installed (`cloudflared --version`)
- [ ] Logged in to Cloudflare (`cloudflared tunnel login`)
- [ ] Tunnel exists (`cloudflared tunnel list`)
- [ ] Credentials file exists (`C:\Users\User\.cloudflared\*.json`)
- [ ] Config file is correct (`cloudflare-tunnel-config.yml`)
- [ ] Ollama is running (`ollama serve`)
- [ ] DNS record exists (check Cloudflare Dashboard)
- [ ] Tunnel is started (`cloudflared tunnel run`)
- [ ] Test passes (`.\scripts\ps1\test\test-cloudflare-tunnel.ps1`)

---

## 🚀 Quick Reconnection Script

**Run this to reconnect everything:**

```powershell
# 1. Check cloudflared
if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
    Write-Host "Installing cloudflared..." -ForegroundColor Yellow
    .\scripts\ps1\setup\install-cloudflared.ps1
}

# 2. Verify login
Write-Host "Verifying Cloudflare login..." -ForegroundColor Yellow
cloudflared tunnel list

# 3. Check Ollama
Write-Host "Checking Ollama..." -ForegroundColor Yellow
$ollama = Get-Process -Name "ollama" -ErrorAction SilentlyContinue
if (-not $ollama) {
    Write-Host "Start Ollama first: ollama serve" -ForegroundColor Red
    exit 1
}

# 4. Start tunnel
Write-Host "Starting tunnel..." -ForegroundColor Yellow
.\scripts\ps1\start\start-cloudflare-tunnel.ps1
```

---

## ✅ Success Indicators

You'll know it's working when:

1. ✅ Tunnel process is running (`Get-Process cloudflared`)
2. ✅ `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags` returns models
3. ✅ Test script shows all [OK] statuses
4. ✅ Supabase Edge Functions can connect (no 530/403 errors)

---

## 📝 Next Steps After Reconnection

1. **Update Supabase Edge Functions:**
   - Go to Supabase Dashboard → Edge Functions → Secrets
   - Verify `OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com`

2. **Test Edge Function:**
   - Try generating a workflow
   - Should no longer get 530/403 errors

3. **Keep Tunnel Running:**
   - Tunnel must stay running for Edge Functions to work
   - Consider running as a Windows service for auto-start

---

## 🔗 Related Files

- Config: `cloudflare-tunnel-config.yml`
- Start Script: `scripts\ps1\start\start-cloudflare-tunnel.ps1`
- Setup Script: `scripts\ps1\setup\setup-cloudflare-tunnel.ps1`
- Test Script: `scripts\ps1\test\test-cloudflare-tunnel.ps1`
