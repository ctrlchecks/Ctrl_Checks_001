# 🔧 Handle 403 Errors in Code

## ✅ What We Added

We've added **403 error handling** directly in the code to provide helpful error messages and guide users to fix Cloudflare Access/WAF blocking issues.

## 📋 Changes Made

### 1. `ollama-client.ts` - Health Check (403 Detection)

**Location:** `supabase/functions/_shared/ollama-client.ts`

**Added:** Specific 403 error handling in `healthCheck()` method:

```typescript
// Handle 403 Forbidden - Cloudflare Access/WAF blocking
if (response.status === 403) {
  const helpfulMessage = `Health check failed: HTTP 403 Forbidden. ` +
    `Cloudflare is blocking access to ${this.baseUrl}. ` +
    `This is usually caused by Cloudflare Access, Bot Fight Mode, or WAF rules. ` +
    `To fix: 1) Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode, ` +
    `2) Go to Zero Trust → Access → Applications → Remove/disable coverage-francis-distributor-sauce.trycloudflare.com, ` +
    `3) Check Security → WAF → Custom Rules for blocking rules. ` +
    `See FIX_CLOUDFLARE_403_ERROR.md for detailed instructions.`;
  throw new OllamaHealthCheckError(this.baseUrl, helpfulMessage);
}
```

### 2. `ollama-client.ts` - HTTP Requests (403 Detection)

**Location:** `supabase/functions/_shared/ollama-client.ts`

**Added:** Specific 403 error handling in `_makeRequest()` method:

```typescript
// Handle 403 Forbidden - Cloudflare Access/WAF blocking
if (actualStatusCode === 403) {
  const helpfulMessage = `HTTP 403 Forbidden: Cloudflare is blocking access to ${this.baseUrl}. ` +
    `This is usually caused by Cloudflare Access, Bot Fight Mode, or WAF rules. ` +
    `To fix: 1) Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode, ` +
    `2) Go to Zero Trust → Access → Applications → Remove/disable coverage-francis-distributor-sauce.trycloudflare.com, ` +
    `3) Check Security → WAF → Custom Rules for blocking rules. ` +
    `See FIX_CLOUDFLARE_403_ERROR.md for detailed instructions.`;
  throw new OllamaHTTPError(403, this.baseUrl, helpfulMessage);
}
```

### 3. `llm-adapter.ts` - Generate Workflow (403 Error Messages)

**Location:** `supabase/functions/generate-workflow/llm-adapter.ts`

**Added:** Specific 403 error handling in `chatOllama()` method:

```typescript
// Check if it's a 403 error (Cloudflare blocking)
if (errorMsg.includes('403') || errorMsg.includes('Forbidden')) {
  const helpfulError = new Error(
    `Ollama API blocked by Cloudflare (403 Forbidden). ` +
    `The remote endpoint ${ollamaBaseUrl} is accessible but Cloudflare security is blocking requests. ` +
    `To fix: 1) Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode, ` +
    `2) Go to Zero Trust → Access → Applications → Remove/disable coverage-francis-distributor-sauce.trycloudflare.com, ` +
    `3) Check Security → WAF → Custom Rules. ` +
    `Original error: ${errorMsg}`
  );
  throw helpfulError;
}
```

## ✨ Benefits

1. **Clear Error Messages:** Users get helpful instructions directly in error logs
2. **No Silent Failures:** 403 errors are caught and explained
3. **Guided Fix:** Step-by-step instructions in error messages
4. **Better Debugging:** Logs show exactly what's blocking and how to fix it

## 🔍 What Happens Now

When a **403 error** occurs:

1. **Error is detected** in `ollama-client.ts` (health check or HTTP request)
2. **Helpful error message** is thrown with fix instructions
3. **Error is caught** in `llm-adapter.ts` (generate-workflow)
4. **User sees clear message** in Supabase Edge Function logs:
   ```
   Ollama API blocked by Cloudflare (403 Forbidden).
   The remote endpoint https://diego-ski-deutsche-choir.trycloudflare.com is accessible but Cloudflare security is blocking requests.
   To fix: 1) Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode,
   2) Go to Zero Trust → Access → Applications → Remove/disable coverage-francis-distributor-sauce.trycloudflare.com,
   3) Check Security → WAF → Custom Rules.
   ```

## 📝 Important Notes

- **Code cannot bypass Cloudflare Access/WAF** - these are security layers that must be configured in Cloudflare Dashboard
- **Error messages guide users** to the exact Cloudflare settings to fix
- **No automatic fallback** - users must fix Cloudflare configuration
- **All Edge Functions using ollama-client** will benefit from this fix (execute-workflow, generate-workflow)

## ✅ Deployment Status

- ✅ `generate-workflow` deployed with 403 error handling
- ✅ `execute-workflow` deployed with 403 error handling (via shared ollama-client.ts)
- ✅ All functions now provide helpful 403 error messages

## 🧪 Testing

When a 403 error occurs, check Edge Function logs:
```powershell
npx supabase functions logs generate-workflow --project-ref nvrrqvlqnnvlihtlgmzn
```

You should see:
```
[OLLAMA] Ollama API blocked by Cloudflare (403 Forbidden).
The remote endpoint https://diego-ski-deutsche-choir.trycloudflare.com is accessible but Cloudflare security is blocking requests.
To fix: 1) Go to Cloudflare Dashboard → Security → Bots → Turn OFF Bot Fight Mode,
2) Go to Zero Trust → Access → Applications → Remove/disable coverage-francis-distributor-sauce.trycloudflare.com,
3) Check Security → WAF → Custom Rules.
```

---

**Note:** The code now **handles 403 errors gracefully** with helpful messages, but **Cloudflare settings must still be fixed manually** in the Cloudflare Dashboard.
