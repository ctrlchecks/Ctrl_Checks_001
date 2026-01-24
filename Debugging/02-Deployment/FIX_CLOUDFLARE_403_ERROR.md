# 🔧 Fix Cloudflare 403 Forbidden Error - Ollama API

## ❌ Error Message

```
HTTP 403 Forbidden at https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
OllamaHealthCheckError: Health check failed
```

## 🔍 What This Means

The **Cloudflare Tunnel is running** (no more 530 error!), but **Cloudflare is blocking the request** with a 403 Forbidden error.

This is usually caused by:
1. **Cloudflare Access** rules blocking requests
2. **Cloudflare WAF** (Web Application Firewall) blocking the request
3. **Cloudflare Bot Fight Mode** blocking automated requests
4. **Rate limiting** from Cloudflare

---

## ✅ Step-by-Step Fix

### Step 1: Check Cloudflare Dashboard

Go to **Cloudflare Dashboard** → Your domain (`ctrlchecks.ai`) → **Security**:

1. **Check Access Policies:**
   - Go to **Zero Trust** → **Access** → **Applications**
   - Check if `coverage-francis-distributor-sauce.trycloudflare.com` has Access policies
   - If yes, either:
     - Remove Access protection (for public API)
     - Add Supabase IPs to allowed list
     - Use a service token

2. **Check WAF Rules:**
   - Go to **Security** → **WAF**
   - Check if any custom rules are blocking `/api/tags`
   - Temporarily disable WAF for testing

3. **Check Bot Fight Mode:**
   - Go to **Security** → **Bots**
   - If "Bot Fight Mode" is ON, it may block automated requests
   - Consider disabling or using "Super Bot Fight Mode" with allowlist

---

### Step 2: Test Direct Access

**Test from your local machine:**
```powershell
# Should work from localhost
curl http://localhost:11434/api/tags

# Test via tunnel (should work, but may get 403)
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

**If local works but tunnel doesn't**, it's a Cloudflare security setting.

---

### Step 3: Disable Cloudflare Access (Quick Fix)

**If you don't need Access protection:**

1. Go to **Cloudflare Dashboard** → **Zero Trust** → **Access** → **Applications**
2. Find `coverage-francis-distributor-sauce.trycloudflare.com` application
3. **Delete** or **disable** the Access policy
4. Wait 1-2 minutes for changes to propagate

**Result:** The endpoint should now be publicly accessible.

---

### Step 4: Configure Cloudflare Access (If You Need It)

**If you want to keep Access but allow Supabase:**

1. Go to **Zero Trust** → **Access** → **Applications** → `coverage-francis-distributor-sauce.trycloudflare.com`
2. Edit the **Policy**
3. Add a rule: **Service Token** or **IP Address** allowlist
4. Add Supabase Edge Function IPs to allowlist (check Supabase docs for IP ranges)

---

### Step 5: Check WAF Custom Rules

**Disable WAF for testing:**

1. Go to **Security** → **WAF**
2. Check **Custom Rules**
3. Temporarily disable rules that might block `/api/tags` or `/api/chat`
4. Test again

**Common WAF blocks:**
- Rate limiting
- SQL injection patterns
- Suspicious user agents
- Missing headers

---

### Step 6: Test with Different Endpoint

**Try a different Ollama endpoint:**

The health check uses `/api/tags`. Try testing with `/health` if your Ollama backend has it:

```powershell
curl https://diego-ski-deutsche-choir.trycloudflare.com/health
```

**Or use `/api/version`:**
```powershell
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/version
```

---

## 🔍 Verify Tunnel is Working

**Check if tunnel is responding (even with 403):**

```powershell
# This should give 403 (not 530), meaning tunnel works
Invoke-WebRequest -Uri "https://diego-ski-deutsche-choir.trycloudflare.com/api/tags" -UseBasicParsing
```

**Expected:**
- ✅ **403 Forbidden** = Tunnel is working, but Cloudflare is blocking
- ❌ **530 Error** = Tunnel is not running

---

## 🛠️ Quick Fix: Disable Cloudflare Security (For Testing)

**Temporarily disable all Cloudflare security:**

1. Go to **Security** → **Settings**
2. Set **Security Level** to **Essentially Off** (temporarily)
3. **Disable** Bot Fight Mode
4. **Disable** WAF (or set to "Off")
5. Test the endpoint again

**⚠️ Warning:** Only do this for testing. Re-enable security after fixing!

---

## 📋 Recommended Configuration

### For Public API (Recommended)

**Disable Cloudflare Access:**
- Go to **Zero Trust** → **Access** → **Applications**
- Remove/disable Access for `coverage-francis-distributor-sauce.trycloudflare.com`

**Configure WAF (if needed):**
- Allow `/api/*` paths
- Disable Bot Fight Mode for this subdomain
- Add rate limiting (if needed) instead of blocking

### For Protected API

**Use Service Token or IP Allowlist:**
- Configure Cloudflare Access with service token
- Add Supabase Edge Function IPs to allowlist
- Set `OLLAMA_API_KEY` in Supabase Edge Function secrets

---

## ✅ Success Indicators

You'll know it's working when:

1. ✅ `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags` returns models JSON (not 403)
2. ✅ No more "403 Forbidden" errors in Supabase Edge Functions
3. ✅ Health check passes in Edge Functions

---

## 🔗 Related Issues

- **530 Error** = Tunnel not running → See `FIX_CLOUDFLARE_530_ERROR.md`
- **403 Error** = Tunnel running, but blocked → This guide
- **404 Error** = Endpoint not found → Check tunnel config

---

## 📝 Cloudflare Dashboard Links

- **Security Settings**: `https://dash.cloudflare.com/[YOUR_ACCOUNT_ID]/ctrlchecks.ai/security`
- **Zero Trust Access**: `https://one.dash.cloudflare.com/access`
- **WAF Rules**: `https://dash.cloudflare.com/[YOUR_ACCOUNT_ID]/ctrlchecks.ai/security/waf`

---

## 💡 Most Likely Cause

**Cloudflare Access** is the most common cause of 403 errors. If you don't need access protection, **disable it** for `coverage-francis-distributor-sauce.trycloudflare.com`.
