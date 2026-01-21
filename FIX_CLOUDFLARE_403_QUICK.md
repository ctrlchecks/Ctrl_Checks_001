# 🔧 Quick Fix: Cloudflare 403 Forbidden Error

## ❌ Current Error

```
curl https://ollama-api.ctrlchecks.ai/api/tags
403 Forbidden
```

## ✅ Solution: Disable Cloudflare Access

The tunnel is **working** (you can see "Registered tunnel connection" in logs), but **Cloudflare Access is blocking requests**.

### Step 1: Go to Cloudflare Dashboard

1. Open: https://dash.cloudflare.com
2. Select your account
3. Select domain: **ctrlchecks.ai**

### Step 2: Disable Access for ollama-api.ctrlchecks.ai

**Option A: Via Zero Trust Dashboard (Recommended)**

1. Go to: **Zero Trust** → **Access** → **Applications**
2. Look for application with hostname: `ollama-api.ctrlchecks.ai`
3. Click on it
4. Click **Delete** or **Disable**
5. Confirm deletion

**Option B: Check if Access is enabled**

1. Go to: **Zero Trust** → **Access** → **Applications**
2. If you see `ollama-api.ctrlchecks.ai` listed → **Delete it**
3. If not listed → Access might be enabled at domain level

### Step 3: Check Domain-Level Access

1. Go to: **Zero Trust** → **Access** → **Policies**
2. Check if there's a policy blocking `*.ctrlchecks.ai` or `ollama-api.ctrlchecks.ai`
3. If yes, either:
   - Delete the policy
   - Or add an exception for `ollama-api.ctrlchecks.ai`

### Step 4: Verify DNS Record

1. Go to: **DNS** → **Records**
2. Find: `ollama-api` (CNAME record)
3. Should point to: `f8dffe0b-25b2-4101-8b3a-2e92733b0c58.cfargotunnel.com`
4. Should be **Proxied** (orange cloud icon)

### Step 5: Test Again

Wait 1-2 minutes for changes to propagate, then:

```powershell
curl https://ollama-api.ctrlchecks.ai/api/tags
```

**Should return:** Your models list (JSON), not 403.

---

## 🔍 Alternative: Check WAF Rules

If disabling Access doesn't work:

1. Go to: **Security** → **WAF**
2. Check **Custom Rules**
3. Temporarily disable rules that might block `/api/tags`
4. Test again

---

## 📝 DNS Resolver Error (Non-Critical)

The error you see:
```
ERR Failed to initialize DNS local resolver error="lookup region1.v2.argotunnel.com: i/o timeout"
```

**This is usually non-critical** because:
- ✅ Tunnel connections are still being registered
- ✅ You see "Registered tunnel connection" messages
- ✅ The tunnel is actually working

**If you want to fix it:**
- Check your network/firewall settings
- Ensure DNS resolution works: `nslookup region1.v2.argotunnel.com`
- The tunnel will still work even with this warning

---

## ✅ Quick Test After Fix

```powershell
# Test 1: Check tunnel is running
Get-Process -Name "cloudflared"

# Test 2: Test endpoint
curl https://ollama-api.ctrlchecks.ai/api/tags

# Test 3: Run full test
.\scripts\ps1\test\test-cloudflare-tunnel.ps1
```

---

## 🎯 Expected Result

After disabling Cloudflare Access:
- ✅ `curl https://ollama-api.ctrlchecks.ai/api/tags` returns models (200 OK)
- ✅ No more 403 Forbidden errors
- ✅ Supabase Edge Functions can connect
