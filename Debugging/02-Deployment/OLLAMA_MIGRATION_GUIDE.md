# Complete Hugging Face to Ollama Replacement Guide

## 📋 Project Overview

This guide provides a complete migration from Hugging Face to Ollama for unlimited, locally-hosted AI capabilities.

## 🚀 Quick Start

### 1. Install Ollama

**Linux/Mac:**
```bash
curl -fsSL https://ollama.com/install.sh | sh
```

**Windows:**
1. Download from https://ollama.com/download
2. Run the installer
3. Verify: `ollama --version`
4. Start Ollama from Start Menu or run `ollama serve` in PowerShell

### 2. Pull Required Models

```bash
ollama pull qwen2.5:7b
ollama pull llama3:8b
ollama pull mistral:7b
```

### 3. Start Ollama Server

```bash
ollama serve
```

### 4. Start Ollama Backend API

**Linux/Mac:**
```bash
cd AI_Agent/ollama_backend
pip install -r requirements.txt
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

**Windows:**
```powershell
cd AI_Agent\ollama_backend
.\setup-windows.ps1  # Run setup script first
.\start-api.ps1      # Then start the server
```

Or manually:
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload
```

## 🔧 Architecture

### Project Structure

```
AI_Agent/
├── ollama_backend/          # New Ollama backend
│   ├── config/
│   │   └── models.yaml      # Model configurations
│   ├── src/
│   │   ├── models/
│   │   │   ├── ollama_client.py
│   │   │   └── model_manager.py
│   │   ├── api/
│   │   │   ├── endpoints.py
│   │   │   └── schemas.py
│   │   └── services/
│   │       └── text_processor_ollama.py
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── requirements.txt
└── multimodal_backend/       # Existing (can be migrated)
```

## 🔄 Migration Steps

### Step 1: Replace Hugging Face in Supabase Edge Functions

**File**: `supabase/functions/generate-workflow/llm-adapter.ts`

**Before (Hugging Face)**:
```typescript
async chatHuggingFace(messages, options) {
  const apiKey = options.apiKey || Deno.env.get('HUGGINGFACE_API_KEY');
  // ... Hugging Face API calls
}
```

**After (Ollama)**:
```typescript
import { OllamaClient } from "../_shared/ollama-client.ts";

async chatOllama(messages, options) {
  const ollamaUrl = Deno.env.get('OLLAMA_BASE_URL') || 'http://localhost:11434';
  const client = new OllamaClient(ollamaUrl);
  return await client.chatCompletion('mistral:7b', messages, options);
}
```

### Step 2: Replace Hugging Face in Python Backend

**File**: `AI_Agent/multimodal_backend/services/text_processor.py`

**Before (Hugging Face)**:
```python
from huggingface_hub import InferenceClient

self.chat_client = InferenceClient(
    model="mistralai/Mistral-7B-Instruct-v0.2",
    token=HF_API_KEY
)
```

**After (Ollama)**:
```python
from ollama_backend.src.services.text_processor_ollama import TextProcessorOllama

self.text_processor = TextProcessorOllama(
    base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
)
```

### Step 3: Update Environment Variables

**Remove**:
- `HUGGINGFACE_API_KEY`
- `HF_API_KEY`

**Add**:
- `OLLAMA_BASE_URL=http://localhost:11434` (or your Ollama server URL)

### Step 4: Update Node Types

**File**: `src/components/workflow/nodeTypes.ts`

Replace `hugging_face` node type with `ollama`:

```typescript
{
  type: 'ollama',
  label: 'Ollama',
  category: 'ai',
  icon: 'Sparkles',
  description: 'Local Ollama AI models',
  defaultConfig: { model: 'mistral:7b' },
  configFields: [
    { key: 'model', label: 'Model', type: 'select', 
      options: [
        { label: 'Mistral 7B', value: 'mistral:7b' },
        { label: 'Llama 3 8B', value: 'llama3:8b' },
        { label: 'Qwen 2.5 7B', value: 'qwen2.5:7b' }
      ]
    },
    // ... other fields
  ],
}
```

## 🐳 Docker Deployment

### Using Docker Compose

```bash
cd AI_Agent/ollama_backend
docker-compose up -d
```

This will:
- Start Ollama server
- Pull required models
- Start FastAPI backend on port 8000

### Manual Docker Build

```bash
docker build -t ollama-backend .
docker run -p 8000:8000 -p 11434:11434 --gpus all ollama-backend
```

## 🌐 Cloudflare Tunnel Setup

### 1. Install Cloudflare Tunnel

```bash
curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o /usr/local/bin/cloudflared
chmod +x /usr/local/bin/cloudflared
```

### 2. Login and Create Tunnel

```bash
cloudflared tunnel login
cloudflared tunnel create ollama-tunnel
```

### 3. Configure Tunnel

Create `~/.cloudflared/config.yml`:

```yaml
tunnel: <YOUR-TUNNEL-ID>
credentials-file: /root/.cloudflared/<TUNNEL-ID>.json

ingress:
  - hostname: ai.yourdomain.com
    service: http://localhost:8000
    originRequest:
      connectTimeout: 30s
      tlsTimeout: 10s
      noTLSVerify: true
      
  - service: http_status:404
```

### 4. Create DNS Record

```bash
cloudflared tunnel route dns ollama-tunnel ai.yourdomain.com
```

### 5. Run as Service

```bash
cloudflared service install
systemctl start cloudflared
```

## 📊 API Endpoints

### Completion Endpoint

```bash
curl -X POST http://localhost:8000/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "mistral:7b",
    "prompt": "Hello, how are you?",
    "temperature": 0.7,
    "max_tokens": 100
  }'
```

### Chat Completion Endpoint

```bash
curl -X POST http://localhost:8000/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "mistral:7b",
    "messages": [
      {"role": "user", "content": "Hello!"}
    ],
    "temperature": 0.7
  }'
```

### List Models

```bash
curl http://localhost:8000/models
```

## 🔍 Monitoring

### Health Check

```bash
curl http://localhost:8000/health
```

### Check Ollama Status

```bash
curl http://localhost:11434/api/tags
```

## 🚨 Troubleshooting

### Ollama Not Starting

```bash
# Check if Ollama is running
ps aux | grep ollama

# Check GPU drivers (if using GPU)
nvidia-smi

# Start Ollama manually
ollama serve
```

### Out of Memory

Reduce `num_gpu_layers` in `config/models.yaml`:

```yaml
ollama:
  num_gpu_layers: 20  # Reduce for less VRAM
```

### Slow Responses

Use quantized models:

```bash
ollama pull mistral:7b:q4_0  # 4-bit quantization
```

### Cloudflare 502 Errors

1. Check if Ollama is running: `curl http://localhost:11434/api/tags`
2. Check if FastAPI is running: `curl http://localhost:8000/health`
3. Verify tunnel configuration

## ✅ Benefits of Migration

1. **Unlimited Usage** - No API rate limits
2. **Privacy** - All processing happens locally
3. **Cost Savings** - No API fees
4. **GPU Acceleration** - Use local GPU for faster inference
5. **Offline Capability** - Works without internet
6. **Custom Models** - Use any Ollama-compatible model

## 📝 Next Steps

1. Test all endpoints
2. Update frontend to use Ollama endpoints
3. Remove Hugging Face dependencies
4. Update documentation
5. Deploy to production

## 🔗 Resources

- [Ollama Documentation](https://ollama.com/docs)
- [Ollama Models](https://ollama.com/library)
- [Cloudflare Tunnel Docs](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/)
