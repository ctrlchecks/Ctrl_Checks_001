# 🔧 Environment Variables Refactor - All URLs Now from Env

**All hardcoded backend URLs have been removed. Everything now uses environment variables.**

---

## ✅ What Was Changed

### 1. Frontend (Already Using Env Vars) ✅

**File:** `src/config/endpoints.ts`

Already configured correctly:
- Uses `VITE_PYTHON_BACKEND_URL` from environment
- Uses `VITE_OLLAMA_BASE_URL` from environment
- No hardcoded URLs

**Components using it:**
- `src/components/multimodal/ImageProcessing.tsx` ✅
- `src/components/multimodal/TextProcessing.tsx` ✅
- All other components ✅

---

### 2. Supabase Edge Functions (Fixed) ✅

#### 2.1. Endpoint Audit (`supabase/functions/_shared/endpoint-audit.ts`)

**Before:**
```typescript
export const KNOWN_ENDPOINTS = [
  { url: 'https://diego-ski-deutsche-choir.trycloudflare.com/api/chat', ... }
];
```

**After:**
```typescript
export function getKnownEndpoints(): EndpointInfo[] {
  const ollamaBaseUrl = Deno.env.get('OLLAMA_BASE_URL') || '';
  // Builds endpoints dynamically from env vars
}
```

**Changes:**
- ✅ Removed hardcoded Cloudflare tunnel URLs
- ✅ Uses `OLLAMA_BASE_URL` environment variable
- ✅ Uses `SUPABASE_URL` environment variable
- ✅ Only adds Ollama endpoints if `OLLAMA_BASE_URL` is set

#### 2.2. Generate Workflow (`supabase/functions/generate-workflow/index.ts`)

**Before:**
```typescript
const ollamaBaseUrl = Deno.env.get('OLLAMA_BASE_URL') || 
  'https://diego-ski-deutsche-choir.trycloudflare.com';
```

**After:**
```typescript
const ollamaBaseUrl = requestBody.config?.ollamaBaseUrl ||
  Deno.env.get('OLLAMA_BASE_URL');

if (!ollamaBaseUrl) {
  return error: 'OLLAMA_BASE_URL not configured'
}
```

**Changes:**
- ✅ Removed hardcoded default URL
- ✅ Requires `OLLAMA_BASE_URL` to be set
- ✅ Error messages now reference env var instead of hardcoded URL

#### 2.3. Execute Workflow (`supabase/functions/execute-workflow/index.ts`)

**Before:**
```typescript
throw new Error(
  'Use a remote HTTPS endpoint (e.g., https://diego-ski-deutsche-choir.trycloudflare.com)'
);
```

**After:**
```typescript
throw new Error(
  'Set OLLAMA_BASE_URL to a remote HTTPS endpoint in Supabase Dashboard → Edge Functions → Secrets'
);
```

**Changes:**
- ✅ Removed hardcoded URL from error messages
- ✅ Error messages now guide to env var configuration

#### 2.4. Ollama Client (`supabase/functions/_shared/ollama-client.ts`)

**Before:**
```typescript
throw new Error(
  `use a remote HTTPS endpoint (e.g., https://diego-ski-deutsche-choir.trycloudflare.com)`
);
```

**After:**
```typescript
throw new Error(
  `set OLLAMA_BASE_URL to a remote HTTPS endpoint in Supabase Dashboard → Edge Functions → Secrets`
);
```

**Changes:**
- ✅ Removed hardcoded URLs from error messages
- ✅ Uses actual `baseUrl` value in error messages

#### 2.5. Execute Multimodal Agent (`supabase/functions/execute-multimodal-agent/index.ts`)

**Before:**
```typescript
const PYTHON_BACKEND_URL = Deno.env.get("PYTHON_BACKEND_URL") || "http://localhost:8501";
```

**After:**
```typescript
const PYTHON_BACKEND_URL = Deno.env.get("PYTHON_BACKEND_URL");

if (!PYTHON_BACKEND_URL) {
  return error: "PYTHON_BACKEND_URL not configured"
}
```

**Changes:**
- ✅ Removed localhost default
- ✅ Requires `PYTHON_BACKEND_URL` to be set
- ✅ Validates env var is present

#### 2.6. Ollama Health (`supabase/functions/ollama-health/index.ts`)

**Before:**
```typescript
import { KNOWN_ENDPOINTS } from "../_shared/endpoint-audit.ts";
const ollamaEndpoints = KNOWN_ENDPOINTS.filter(...);
```

**After:**
```typescript
import { getKnownEndpoints } from "../_shared/endpoint-audit.ts";
const ollamaEndpoints = getKnownEndpoints().filter(...);
```

**Changes:**
- ✅ Uses `getKnownEndpoints()` which reads from env vars
- ✅ No hardcoded URLs

#### 2.7. Node Reference Loader (`supabase/functions/generate-workflow/node-reference-loader.ts`)

**Before:**
```typescript
- Ollama Server URL (default: "https://diego-ski-deutsche-choir.trycloudflare.com")
```

**After:**
```typescript
- Ollama Server URL: Set via OLLAMA_BASE_URL environment variable or node config
```

**Changes:**
- ✅ Removed hardcoded default URL
- ✅ References environment variable

---

## 📋 Required Environment Variables

### For Supabase Edge Functions

**Set in:** Supabase Dashboard → Edge Functions → Secrets

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `OLLAMA_BASE_URL` | ✅ Yes | Ollama backend URL (HTTPS only) | `https://api.ctrlchecks.ai` |
| `PYTHON_BACKEND_URL` | ✅ Yes | Python multimodal backend URL | `https://api.ctrlchecks.ai` |
| `SUPABASE_URL` | ⚠️ Optional | Supabase project URL (auto-detected) | `https://xxx.supabase.co` |

### For Frontend (Vercel)

**Set in:** Vercel Dashboard → Settings → Environment Variables

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `VITE_PYTHON_BACKEND_URL` | ✅ Yes | Backend API URL | `https://api.ctrlchecks.ai` |
| `VITE_OLLAMA_BASE_URL` | ⚠️ Optional | Ollama URL (defaults to `VITE_PYTHON_BACKEND_URL`) | `https://api.ctrlchecks.ai` |
| `VITE_USE_DIRECT_BACKEND` | ⚠️ Optional | Use direct backend (true/false) | `true` |

---

## 🚀 How to Configure

### Step 1: Configure Supabase Edge Functions

1. Go to: **Supabase Dashboard** → **Edge Functions** → **Secrets**
2. Add/Update these variables:

```
OLLAMA_BASE_URL=https://api.ctrlchecks.ai
PYTHON_BACKEND_URL=https://api.ctrlchecks.ai
```

**For testing (temporary tunnel):**
```
OLLAMA_BASE_URL=https://random-name-1234.trycloudflare.com
PYTHON_BACKEND_URL=https://random-name-1234.trycloudflare.com
```

### Step 2: Configure Vercel Frontend

1. Go to: **Vercel Dashboard** → **Settings** → **Environment Variables**
2. Add/Update these variables:

```
VITE_PYTHON_BACKEND_URL=https://api.ctrlchecks.ai
VITE_USE_DIRECT_BACKEND=true
```

**For testing (temporary tunnel):**
```
VITE_PYTHON_BACKEND_URL=https://random-name-1234.trycloudflare.com
VITE_USE_DIRECT_BACKEND=true
```

### Step 3: Redeploy

**Supabase:**
```bash
npx supabase functions deploy generate-workflow
npx supabase functions deploy execute-workflow
npx supabase functions deploy execute-multimodal-agent
```

**Vercel:**
- Automatically redeploys when env vars change
- Or manually trigger redeploy from dashboard

---

## ✅ Benefits

1. **Single Source of Truth:** All URLs come from environment variables
2. **Easy Updates:** Change URL in one place (env var), not multiple files
3. **No Code Changes:** Switch between dev/staging/prod by changing env vars
4. **Better Errors:** Error messages guide to env var configuration
5. **Production Ready:** No hardcoded URLs that need updating

---

## 🔍 Verification

### Check Frontend Configuration

```typescript
// In browser console
console.log(import.meta.env.VITE_PYTHON_BACKEND_URL);
console.log(import.meta.env.VITE_OLLAMA_BASE_URL);
```

### Check Supabase Functions

```typescript
// In edge function logs
console.log('OLLAMA_BASE_URL:', Deno.env.get('OLLAMA_BASE_URL'));
console.log('PYTHON_BACKEND_URL:', Deno.env.get('PYTHON_BACKEND_URL'));
```

---

## 📝 Summary

**Before:** Hardcoded URLs in multiple files → Had to change code every time  
**After:** All URLs from environment variables → Change env var once, works everywhere

**To change backend URL:**
1. Update environment variable (Supabase/Vercel)
2. Redeploy (if needed)
3. Done! ✅

**No more code changes needed!** 🎉
