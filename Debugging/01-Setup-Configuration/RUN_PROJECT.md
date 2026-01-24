# 🚀 How to Run the Project Manually

Simple step-by-step guide to run the project manually.

---

## 📋 Prerequisites

1. **Node.js** (v18 or higher) - [Download](https://nodejs.org/)
2. **Python** (v3.9 or higher) - [Download](https://www.python.org/)
3. **Ollama** - [Download & Install](https://ollama.ai/)
4. **Supabase CLI** (optional, for local testing)

---

## 🎯 Quick Start (3 Steps)

### Step 1: Start Ollama Service

Open a terminal and run:

```bash
ollama serve
```

Keep this terminal open. Ollama should be running on `http://localhost:11434`

**Pull required models** (if not already pulled):
```bash
ollama pull qwen2.5:7b
ollama pull mistral:7b
ollama pull llama3:8b
```

---

### Step 2: Start Backend Services

You need to start **2 backend services**:

#### 2.1. Ollama Backend (Port 8000)

**⚠️ IMPORTANT:** Set `OLLAMA_BASE_URL` to use local Ollama!

Open a **new terminal** and run:

```powershell
cd AI_Agent\ollama_backend
.\venv\Scripts\Activate.ps1
$env:OLLAMA_BASE_URL="http://localhost:11434"
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

Or on **Windows (Git Bash/Linux)**:
```bash
cd AI_Agent/ollama_backend
source venv/Scripts/activate  # or: source venv/bin/activate
export OLLAMA_BASE_URL="http://localhost:11434"
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

✅ Backend should be running at: `http://localhost:8000`

**Note:** Without setting `OLLAMA_BASE_URL`, you'll see a warning about Cloudflare tunnel. Model requests will fail!

---

#### 2.2. Python Multimodal Backend (Port 8501)

Open **another terminal** and run:

```powershell
cd AI_Agent\multimodal_backend
python main.py
```

Or if you have a virtual environment:
```powershell
cd AI_Agent\multimodal_backend
.\..\..\.venv\Scripts\Activate.ps1  # if using root .venv
python main.py
```

✅ Backend should be running at: `http://localhost:8501`

---

### Step 3: Start Frontend

Open **one more terminal** and run:

```bash
npm install  # Only first time
npm run dev
```

✅ Frontend should be running at: `http://localhost:5173`

---

## ✅ Verify Everything is Running

### Method 1: Check in Browser

Open these URLs in your browser:

- **Frontend**: http://localhost:5173
- **Python Backend Health**: http://localhost:8501/health
- **Ollama Backend Health**: http://localhost:8000/health
- **Ollama Service**: http://localhost:11434/api/tags (should list your models)

### Method 2: Test with PowerShell/curl

**Check Ollama Backend (Port 8000):**
```powershell
# PowerShell
Invoke-WebRequest -Uri http://localhost:8000/health -UseBasicParsing

# Or with curl
curl http://localhost:8000/health
```

**Check Ollama Service (Port 11434):**
```powershell
# PowerShell
Invoke-WebRequest -Uri http://localhost:11434/api/tags -UseBasicParsing

# Or with curl
curl http://localhost:11434/api/tags
```

**Check Python Backend (Port 8501):**
```powershell
# PowerShell
Invoke-WebRequest -Uri http://localhost:8501/health -UseBasicParsing

# Or with curl
curl http://localhost:8501/health
```

### Method 3: Check Terminal Output

Look for these messages in your terminal:

**✅ Good Signs:**
- `INFO:     Application startup complete.`
- `Ollama API Server started`
- `Uvicorn running on http://0.0.0.0:8000`
- No error messages after startup

**❌ Warning Signs:**
- `⚠️  Ollama health check failed`
- `Cloudflare tunnel error (530)`
- `Connection refused` errors

---

## 🔧 Environment Variables

### ⚠️ Important: Two Different Contexts

There are **TWO different places** that use Ollama, with **different requirements**:

#### 1. Local Backend Services (Port 8000, 8501) ✅ Localhost OK

These run on **your local machine** and can use `localhost`:

**For Ollama Backend (Port 8000):**
```powershell
# Windows PowerShell
$env:OLLAMA_BASE_URL="http://localhost:11434"

# Windows CMD
set OLLAMA_BASE_URL=http://localhost:11434

# Linux/Mac
export OLLAMA_BASE_URL=http://localhost:11434
```

**For Python Multimodal Backend (Port 8501):**
```powershell
# Windows PowerShell
$env:OLLAMA_BASE_URL="http://localhost:11434"

# Windows CMD
set OLLAMA_BASE_URL=http://localhost:11434

# Linux/Mac
export OLLAMA_BASE_URL=http://localhost:11434
```

#### 2. Supabase Edge Functions (Cloud) ❌ Localhost NOT Allowed

These run in **Supabase's cloud** and **MUST** use remote HTTPS URLs:

**Configuration:**
- Go to: Supabase Dashboard → Project Settings → Edge Functions → Secrets
- Set: `OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com`

**Why?**
- Edge Functions run in the cloud, not your local machine
- They cannot access `localhost` or `127.0.0.1`
- Must use **HTTPS** remote endpoint (e.g., `https://diego-ski-deutsche-choir.trycloudflare.com`)
- The code **validates and blocks localhost URLs** in Edge Functions

**Example of what's blocked:**
```typescript
// ❌ This will throw an error in Edge Functions:
OLLAMA_BASE_URL=http://localhost:11434

// ✅ This works in Edge Functions:
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
```

### Summary Table

| Context | URL Type | Example | Where to Set |
|---------|----------|---------|--------------|
| **Local Backend** (Port 8000/8501) | `http://localhost:11434` ✅ | Your local machine | Terminal env var |
| **Supabase Edge Functions** | `https://diego-ski-deutsche-choir.trycloudflare.com` ✅ | Supabase cloud | Supabase Dashboard → Secrets |

**Important:** The fix I made only affects the **local backend** - it now allows localhost. Supabase Edge Functions **already block localhost** (this is correct behavior).

---

## 📝 Service Summary

| Service | Port | Command | Terminal |
|---------|------|---------|----------|
| Ollama Service | 11434 | `ollama serve` | 1 |
| Ollama Backend | 8000 | `uvicorn ...` | 2 |
| Python Backend | 8501 | `python main.py` | 3 |
| Frontend | 5173 | `npm run dev` | 4 |

**Total: 4 terminals needed**

---

## 🛠️ Troubleshooting

### Port Already in Use?
```powershell
# Windows - Find process using port
netstat -ano | findstr :8000
netstat -ano | findstr :8501
netstat -ano | findstr :5173

# Kill process (replace PID with actual process ID)
taskkill /PID <PID> /F
```

### Ollama Models Not Found?
```bash
ollama list  # Check installed models
ollama pull qwen2.5:7b  # Pull missing models
```

### Cloudflare Tunnel Error (530)?
**This means the backend is trying to use remote Ollama instead of local.**

**Fix:** Set `OLLAMA_BASE_URL` environment variable before starting the backend:
```powershell
$env:OLLAMA_BASE_URL="http://localhost:11434"
```

Then restart the Ollama Backend service.

### Backend Not Starting?
- Check Python version: `python --version`
- Check dependencies: `pip install -r requirements.txt`
- Check virtual environment is activated

### Frontend Not Starting?
- Check Node.js version: `node --version`
- Install dependencies: `npm install`
- Clear cache: `npm cache clean --force`

---

## 🎯 Using Scripts (Alternative)

If you prefer automated scripts:

**Windows:**
```powershell
.\scripts\ps1\start\start-all-services.ps1
```

**Manual:**
```bash
.\start_project.bat
```

---

## ✨ You're Done!

Open http://localhost:5173 in your browser to use the application.

---

**Note:** Supabase Edge Functions are already deployed to the cloud and don't need local setup.
