# Ollama Quick Reference Card

## 🚀 Installation

```bash
# Install Ollama
curl -fsSL https://ollama.com/install.sh | sh

# Pull models
ollama pull qwen2.5:7b
ollama pull llama3:8b
ollama pull mistral:7b

# Start server
ollama serve
```

## 📡 API Endpoints

### Health Check
```bash
curl http://localhost:8000/health
```

### List Models
```bash
curl http://localhost:8000/models
```

### Completion
```bash
curl -X POST http://localhost:8000/completions \
  -H "Content-Type: application/json" \
  -d '{"model": "mistral:7b", "prompt": "Hello", "temperature": 0.7}'
```

### Chat
```bash
curl -X POST http://localhost:8000/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model": "mistral:7b", "messages": [{"role": "user", "content": "Hello"}]}'
```

## 🔧 Configuration

### Environment Variables
```bash
export OLLAMA_BASE_URL=http://localhost:11434
export OLLAMA_DEFAULT_MODEL=mistral:7b
```

### Model Config (`config/models.yaml`)
```yaml
ollama:
  base_url: "http://localhost:11434"
  models:
    mistral_7b:
      name: "mistral:7b"
      temperature: 0.7
      top_p: 0.9
```

## 🐳 Docker

```bash
# Build
docker build -t ollama-backend .

# Run
docker run -p 8000:8000 -p 11434:11434 --gpus all ollama-backend

# Compose
docker-compose up -d
```

## 🔍 Troubleshooting

### Check Ollama Status
```bash
curl http://localhost:11434/api/tags
```

### Check GPU
```bash
nvidia-smi
```

### Use Quantized Models (Less VRAM)
```bash
ollama pull mistral:7b:q4_0
```

## 🔄 Migration Checklist

- [ ] Install Ollama
- [ ] Pull required models
- [ ] Update environment variables
- [ ] Replace Hugging Face client with Ollama client
- [ ] Update API endpoints
- [ ] Test all endpoints
- [ ] Deploy to production

## 📚 Files Changed

### TypeScript (Supabase)
- `supabase/functions/_shared/ollama-client.ts` (NEW)
- `supabase/functions/generate-workflow/llm-adapter.ts` (UPDATE)
- `supabase/functions/execute-workflow/index.ts` (UPDATE)

### Python
- `AI_Agent/ollama_backend/` (NEW)
- `AI_Agent/multimodal_backend/services/text_processor.py` (UPDATE)

### Frontend
- `src/components/workflow/nodeTypes.ts` (UPDATE)

## 🎯 Key Differences

| Hugging Face | Ollama |
|-------------|--------|
| API Key Required | No API Key |
| Rate Limits | Unlimited |
| Cloud-based | Local |
| API Costs | Free |
| Internet Required | Optional |

## ✅ Benefits

- ✅ Unlimited usage
- ✅ Privacy (local processing)
- ✅ No API costs
- ✅ GPU acceleration
- ✅ Offline capable
- ✅ Custom models
