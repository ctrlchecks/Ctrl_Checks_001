# Ollama Remote API Configuration

## Overview

The multimodal backend processors (Text, Image, Audio) now use the remote Ollama API at `https://diego-ski-deutsche-choir.trycloudflare.com` by default.

## Configuration

### Option 1: Environment Variable (Recommended)

Set the `OLLAMA_BASE_URL` environment variable before starting the backend:

**Windows PowerShell:**
```powershell
$env:OLLAMA_BASE_URL="https://diego-ski-deutsche-choir.trycloudflare.com"
cd AI_Agent\multimodal_backend
python main.py
```

**Linux/Mac:**
```bash
export OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
cd AI_Agent/multimodal_backend
python main.py
```

### Option 2: .env File

Create a `.env` file in `AI_Agent/multimodal_backend/`:

```env
OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
```

The backend will automatically load this file on startup.

### Option 3: Default (Already Configured)

The processors now default to `https://diego-ski-deutsche-choir.trycloudflare.com` if no environment variable is set.

## Verification

When you start the backend, you should see in the logs:

```
[INFO] OLLAMA_BASE_URL configured: https://diego-ski-deutsche-choir.trycloudflare.com
[INFO] TextProcessor initialized with Ollama at https://diego-ski-deutsche-choir.trycloudflare.com
[INFO] ImageProcessor initialized with Ollama at https://diego-ski-deutsche-choir.trycloudflare.com
```

## Files Modified

1. **`AI_Agent/multimodal_backend/services/text_processor_ollama.py`**
   - Default changed from `http://localhost:11434` to `https://diego-ski-deutsche-choir.trycloudflare.com`
   - Added logging to show which URL is being used

2. **`AI_Agent/multimodal_backend/services/image_processor_ollama.py`**
   - Default changed from `http://localhost:11434` to `https://diego-ski-deutsche-choir.trycloudflare.com`
   - Added logging to show which URL is being used

3. **`AI_Agent/multimodal_backend/main.py`**
   - Added startup logging for OLLAMA_BASE_URL
   - Warns if URL is not HTTPS

## Testing

After starting the backend, test the connection:

```powershell
# Test health endpoint
Invoke-WebRequest -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/api/tags" -Method GET

# Test text processing
$payload = @{
    task = "summarize"
    input = "This is a test input for summarization."
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:8501/api/agent/execute" -Method POST -Body $payload -ContentType "application/json"
```

## Troubleshooting

### Issue: Still using localhost

**Check:**
1. Is environment variable set? Run: `echo $env:OLLAMA_BASE_URL` (PowerShell) or `echo $OLLAMA_BASE_URL` (Bash)
2. Check backend logs for: `OLLAMA_BASE_URL configured: ...`
3. Restart the backend after setting environment variable

**Solution:**
```powershell
# Set environment variable
$env:OLLAMA_BASE_URL="https://diego-ski-deutsche-choir.trycloudflare.com"

# Restart backend
cd AI_Agent\multimodal_backend
python main.py
```

### Issue: Connection refused to remote API

**Check:**
1. Is the remote API accessible? Test: `Invoke-WebRequest -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/api/tags"`
2. Check firewall/network settings
3. Verify DNS resolution: `nslookup coverage-francis-distributor-sauce.trycloudflare.com`

**Solution:**
- Ensure the remote Ollama API is running and accessible
- Check network connectivity
- Verify SSL certificate is valid

### Issue: Want to use local Ollama for development

**Solution:** Set environment variable to localhost:

```powershell
$env:OLLAMA_BASE_URL="http://localhost:11434"
cd AI_Agent\multimodal_backend
python main.py
```

Or create `.env` file:
```env
OLLAMA_BASE_URL=http://localhost:11434
```

## Production Deployment

For production, ensure the environment variable is set:

**Docker:**
```dockerfile
ENV OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
```

**Kubernetes:**
```yaml
env:
  - name: OLLAMA_BASE_URL
    value: "https://diego-ski-deutsche-choir.trycloudflare.com"
```

**Railway/Render/Fly.io:**
Set in the platform's environment variables section.
