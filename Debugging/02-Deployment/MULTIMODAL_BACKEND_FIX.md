# Multimodal Backend Connection Fix

## Problem

The frontend components (TextProcessing, ImageProcessing, AudioProcessing) were failing with:
- `ERR_CONNECTION_REFUSED` on port 8501
- `Failed to fetch` errors
- Malformed URLs (missing protocol)

## Root Cause

1. **Python backend not running**: The multimodal backend service on port 8501 was not started
2. **URL construction issues**: Missing protocol validation could cause malformed URLs
3. **Poor error messages**: Users didn't know how to fix the issue

## Solution

### 1. Fixed URL Construction

Added validation to ensure URLs always have a protocol:

```typescript
const getBackendUrl = () => {
    const url = import.meta.env.VITE_PYTHON_BACKEND_URL || 'http://localhost:8501';
    if (url && !url.startsWith('http://') && !url.startsWith('https://')) {
        return `http://${url}`;
    }
    return url;
};
```

### 2. Enhanced Error Messages

Added helpful error messages that tell users exactly how to fix the issue:

```typescript
if (err.message?.includes('Failed to fetch') || err.message?.includes('ERR_CONNECTION_REFUSED')) {
    errorMessage = `Cannot connect to Python backend at ${PYTHON_BACKEND_URL}. ` +
                   `Please ensure the backend is running. ` +
                   `Start it with: cd AI_Agent\\multimodal_backend && python main.py`;
}
```

### 3. Added Logging

Added console logs to help debug connection issues:

```typescript
console.log('[TextProcessing] Calling backend:', apiUrl);
```

## How to Fix

### Step 1: Start the Python Backend

```powershell
cd AI_Agent\multimodal_backend
python main.py
```

**Wait for:** `Uvicorn running on http://0.0.0.0:8501`

### Step 2: Verify Backend is Running

Run the diagnostic script:

```powershell
.\check-services.ps1
```

Or test manually:

```powershell
# Test health endpoint
Invoke-WebRequest -Uri "http://localhost:8501/health" -Method GET

# Test API endpoint
$payload = @{
    task = "summarize"
    input = "Test input"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:8501/api/agent/execute" -Method POST -Body $payload -ContentType "application/json"
```

### Step 3: Start All Services (Recommended)

Use the convenience script:

```powershell
.\start-all-services.ps1
```

This starts:
- Ollama Backend (port 8000)
- Python Multimodal Backend (port 8501)
- Frontend (port 5173)

## Files Modified

1. **`src/components/multimodal/TextProcessing.tsx`**
   - Added URL validation
   - Enhanced error messages
   - Added logging

2. **`src/components/multimodal/ImageProcessing.tsx`**
   - Added URL validation
   - Enhanced error messages
   - Better error handling

3. **`src/components/multimodal/AudioProcessing.tsx`**
   - Added URL validation
   - Enhanced error messages
   - Better error handling

4. **`check-services.ps1`** (NEW)
   - Diagnostic script to check all services
   - Tests health endpoints
   - Provides helpful instructions

## Testing

After starting the backend:

1. **Text Processing**: Go to `/multimodal-builder` → "Text Processing" tab → Try "Summarize"
2. **Image Processing**: Go to `/multimodal-builder` → "Image Processing" tab → Upload image → "Short Note"
3. **Audio Processing**: Go to `/multimodal-builder` → "Audio Processing" tab → Upload audio → "Transcribe"

All should work without connection errors.

## Troubleshooting

### Issue: Still getting connection refused

**Check:**
1. Is Python backend running? Check terminal for `Uvicorn running on http://0.0.0.0:8501`
2. Is port 8501 free? Run `netstat -ano | findstr :8501`
3. Is firewall blocking? Check Windows Firewall settings

**Solution:**
```powershell
# Kill any process on port 8501
Get-NetTCPConnection -LocalPort 8501 | Select-Object -ExpandProperty OwningProcess | ForEach-Object { Stop-Process -Id $_ -Force }

# Restart backend
cd AI_Agent\multimodal_backend
python main.py
```

### Issue: CORS errors

**Solution:** The Python backend already has CORS enabled. If you see CORS errors:
1. Make sure backend is running
2. Check you're accessing frontend on `localhost` (not `127.0.0.1`)
3. Check browser console for exact error

### Issue: Environment variables not working

**Solution:** Create `.env` file in project root:

```env
VITE_PYTHON_BACKEND_URL=http://localhost:8501
VITE_USE_DIRECT_BACKEND=true
```

Then restart the frontend dev server.

## Next Steps

1. ✅ Backend URL validation fixed
2. ✅ Error messages improved
3. ✅ Diagnostic script created
4. ⏳ Consider adding a health check component in the UI
5. ⏳ Consider auto-starting backend if not running (optional)
