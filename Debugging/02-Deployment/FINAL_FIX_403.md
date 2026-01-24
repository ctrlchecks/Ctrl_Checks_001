# 🎯 Final Fix for Cloudflare 403 Error

## ✅ What We've Done

- ✅ Tunnel is running and connected
- ✅ Security Level: `essentially_off`
- ✅ Browser Integrity Check: Disabled
- ✅ No Access Applications found
- ❌ Still getting **403 Forbidden**

## 🔍 Root Cause

The 403 is most likely caused by **Bot Fight Mode** or **WAF rules** that we cannot disable via API (API returns 400 errors for some settings).

## 🚀 SOLUTION: Manual Fix in Dashboard

### Step 1: Disable Bot Fight Mode (MOST IMPORTANT)

**This is the #1 cause of API 403 errors.**

1. Go to: **https://dash.cloudflare.com**
2. Select domain: **ctrlchecks.ai**
3. Click: **Security** → **Bots**
4. Find: **Bot Fight Mode**
5. **Turn it OFF** (toggle switch)
6. Click **Save**
7. **Wait 2-3 minutes**

**Then test:**
```powershell
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

**If this fixes it, you're done!** ✅

---

### Step 2: If Still 403 - Check WAF Rules

1. Go to: **Security** → **WAF**
2. Click: **Custom Rules**
3. Look for any rules that:
   - Block requests
   - Challenge requests
   - Affect `coverage-francis-distributor-sauce.trycloudflare.com`
4. **Temporarily disable** those rules
5. Or **create an Allow rule**:

   **Create Allow Rule:**
   - Click **Create rule**
   - **Rule name:** "Allow Ollama API"
   - **When incoming requests match:**
     - Field: `Hostname`
     - Operator: `equals`
     - Value: `coverage-francis-distributor-sauce.trycloudflare.com`
   - **Then:** `Allow`
   - **Priority:** `1` (high priority - evaluated first)
   - Click **Deploy**

---

### Step 3: If Still 403 - Check Security Events

**See what's actually blocking:**

1. Go to: **Security** → **Events**
2. Look for recent **403** errors
3. Check the **Action taken** column
4. This tells you **which feature** is blocking

**Common actions:**
- `challenge` = Bot Fight Mode or Challenge Passage
- `block` = WAF rule
- `js_challenge` = JavaScript challenge
- `managed_challenge` = Managed challenge

---

### Step 4: Check Zero Trust (If You Have It)

1. Go to: **Zero Trust** → **Access** → **Applications**
2. Check for:
   - Domain-wide policies (`*.ctrlchecks.ai`)
   - Catch-all policies
3. **Delete or disable** any that affect your subdomain

---

## 📋 Quick Checklist

Go through these in order:

- [ ] **Security** → **Bots** → **Bot Fight Mode** = **OFF** ⭐ (Most Important)
- [ ] **Security** → **WAF** → **Custom Rules** = Create Allow rule for `coverage-francis-distributor-sauce.trycloudflare.com`
- [ ] **Security** → **Events** = Check what's blocking
- [ ] **Zero Trust** → **Access** → **Applications** = No domain-wide policies
- [ ] **Security** → **Settings** → **Challenge Passage** = 0 (if accessible)

---

## 🎯 Most Likely Fix

**90% chance this will fix it:**

1. **Security** → **Bots** → **Bot Fight Mode** = **OFF**
2. Wait 2-3 minutes
3. Test: `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags`

---

## ✅ After It Works

Once you get **200 OK**:

1. **Test the endpoint:**
   ```powershell
   curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
   ```

2. **Run full test:**
   ```powershell
   .\scripts\ps1\test\test-cloudflare-tunnel.ps1
   ```

3. **Test from Supabase:**
   - Your Edge Functions should now work!
   - No more 403 errors

---

## 🔗 Direct Links

- **Dashboard:** https://dash.cloudflare.com
- **Bots Settings:** https://dash.cloudflare.com/[your-account]/ctrlchecks.ai/security/bots
- **WAF Rules:** https://dash.cloudflare.com/[your-account]/ctrlchecks.ai/security/waf
- **Security Events:** https://dash.cloudflare.com/[your-account]/ctrlchecks.ai/security/events

---

## 💡 Why This Happens

**Bot Fight Mode** is designed to block automated requests (like bots), but it also blocks:
- API calls from `curl`
- API calls from Supabase Edge Functions
- Any automated HTTP requests

**For a public API endpoint, you typically want Bot Fight Mode OFF.**

---

## 📝 Summary

**The fix is simple:**
1. Go to Cloudflare Dashboard
2. **Security** → **Bots** → **Bot Fight Mode** = **OFF**
3. Wait 2-3 minutes
4. Test

**That's it!** This should fix your 403 error. 🎉
