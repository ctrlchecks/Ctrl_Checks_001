# CtrlChecks AI Workflow OS

**Domain**: `ctrlchecks.ai` | **Global API**: `https://diego-ski-deutsche-choir.trycloudflare.com`

---

## 🚀 Quick Start

### Check What's Running
```powershell
# Quick status check
$ollama = Get-Process -Name "ollama" -ErrorAction SilentlyContinue
$backend = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
if ($ollama) { Write-Host "✅ Ollama: Running" } else { Write-Host "❌ Ollama: Not running" }
if ($backend) { Write-Host "✅ FastAPI Backend: Running" } else { Write-Host "❌ FastAPI Backend: Not running" }
```

### Start Services (Only if NOT Running)

**Ollama Server:**
```powershell
ollama serve
```
*Skip if already running!*

**FastAPI Backend:**
```powershell
cd AI_Agent\ollama_backend
.\venv\Scripts\Activate.ps1
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000
```
*Skip if port 8000 is in use!*

**Cloudflare Tunnel (For Global Access):**
```powershell
.\start-cloudflare-tunnel.ps1
```
*Keep this running!*

**Frontend (Optional):**
```powershell
npm run dev
```
**Open**: http://localhost:5173

### Configure Edge Functions

**Set in Supabase Dashboard → Edge Functions → Secrets:**

```bash
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
OLLAMA_API_KEY=your-api-key-here  # Optional, if FastAPI backend requires auth
```

**⚠️ IMPORTANT:** 
- Must use HTTPS (no HTTP)
- No localhost URLs allowed
- DNS verification and health checks run automatically

---

## 🌐 Make It Global (Cloudflare Tunnel)

### One-Time Setup

**1. Install cloudflared:**
```powershell
# Easy method (no admin needed):
.\install-cloudflared.ps1

# Or manually download from:
# https://github.com/cloudflare/cloudflared/releases/latest
```

**2. Run setup:**
```powershell
.\setup-cloudflare-tunnel.ps1
```
*When prompted:*
- Login: Type `n` (first time) → Select **FREE** plan
- Domain: `ctrlchecks.ai`

**Important**: You DON'T need to change nameservers! The script will create a CNAME record instead.

**3. Start tunnel:**
```powershell
.\start-cloudflare-tunnel.ps1
```
*Keep this running!*

**Your Ollama API**: `https://diego-ski-deutsche-choir.trycloudflare.com`

**4. Test it:**
```powershell
curl https://diego-ski-deutsche-choir.trycloudflare.com/health
```

### Update Supabase Edge Function

Go to Supabase Dashboard → Edge Functions → Secrets:

```
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
```

---

## ✅ What Uses Ollama

- ✅ **Text Processing**: Chat, Generate, Q&A, Summarize, Translate, Extract, Sentiment
- ✅ **Workflow Generation**: All AI operations
- ✅ **Image Processing**: Captioning, Story, Prompt generation

**Production Features:**
- ✅ DNS verification at startup
- ✅ Health checks before use
- ✅ HTTPS-only enforcement
- ✅ Fail-fast on DNS errors (no retries)
- ✅ Ollama-only configuration (no fallbacks)

See `supabase/functions/OLLAMA_PRODUCTION_SETUP.md` for details.

---

## 🧪 Test Everything

```powershell
.\test-ollama-integration.ps1
```

---

## 🔒 Security (Optional)

Set `OLLAMA_API_KEY` in:
- FastAPI Backend (environment variable)
- Supabase Edge Function (secrets)

---

## 🚨 Troubleshooting

**"Connection refused"**: 
- Make sure Ollama is running: `ollama serve`
- Make sure FastAPI backend is running on port 8000

**"Tunnel not working"**: 
- Check: `cloudflared tunnel info ollama-api`
- Test: `curl https://diego-ski-deutsche-choir.trycloudflare.com/health`

**"Model not found"**: 
```powershell
ollama pull qwen2.5:7b
ollama pull mistral:7b
ollama pull llama3:8b
ollama pull llava  # For images
```

---

## 📊 Service Ports

| Service | Port | URL |
|---------|------|-----|
| Ollama Backend | 8000 | http://localhost:8000 |
| Ollama Server | 11434 | http://localhost:11434 |
| Frontend | 5173 | http://localhost:5173 |
| **Global API** | - | **https://diego-ski-deutsche-choir.trycloudflare.com** |

---

## 🎯 Common Commands

```powershell
# Check service status
Get-Process -Name "ollama","python","node" -ErrorAction SilentlyContinue

# Start all services
.\start-all-services.ps1

# Test Ollama
.\test-ollama-integration.ps1

# Start Cloudflare Tunnel
.\start-cloudflare-tunnel.ps1
```

---

**That's it!** Everything is configured for `ctrlchecks.ai` 🎉
