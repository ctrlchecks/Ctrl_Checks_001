# 🚀 Quick Start - Remote URL Setup

## One-Command Setup (Recommended)

```powershell
# Step 1: Setup configuration
.\scripts\ps1\setup\setup-remote-url.ps1

# Step 2: Start all services
.\scripts\ps1\start\start-all-services-remote.ps1

# Step 3: Test everything
.\scripts\ps1\test\test-remote-url.ps1
```

---

## Manual Setup (5 Terminals)

### Terminal 1: Ollama Service
```powershell
ollama serve
```

### Terminal 2: Cloudflare Tunnel
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
.\scripts\ps1\start\start-cloudflare-tunnel.ps1
```

### Terminal 3: Ollama Backend
```powershell
cd AI_Agent\ollama_backend
.\venv\Scripts\Activate.ps1
$env:OLLAMA_BASE_URL="https://diego-ski-deutsche-choir.trycloudflare.com"
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

### Terminal 4: Multimodal Backend
```powershell
cd AI_Agent\multimodal_backend
$env:OLLAMA_BASE_URL="https://diego-ski-deutsche-choir.trycloudflare.com"
python main.py
```

### Terminal 5: Frontend
```powershell
npm run dev
```

---

## Verify Setup

### Test Remote Endpoint
```powershell
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

### Test Backends
```powershell
curl http://localhost:8000/health
curl http://localhost:8501/health
```

### Test Frontend
Open: http://localhost:5173

---

## Configuration Files Created

The setup script creates/updates:
- `AI_Agent/multimodal_backend/.env` → `OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com`
- `AI_Agent/ollama_backend/.env` → `OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com`

---

## Full Documentation

See `REMOTE_URL_SETUP_GUIDE.md` for complete documentation.
