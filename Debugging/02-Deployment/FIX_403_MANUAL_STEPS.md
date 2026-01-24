# 🔧 Manual Fix for Cloudflare 403 Error

## Current Status

- ✅ Tunnel is running and connected
- ✅ Security Level: `essentially_off`
- ✅ No Access Applications found
- ✅ DNS record is correct and proxied
- ❌ Still getting **403 Forbidden**

## 🎯 Manual Steps in Cloudflare Dashboard

Since API calls have limitations, here's how to fix it manually:

### Step 1: Check Bot Fight Mode

1. Go to: **https://dash.cloudflare.com**
2. Select domain: **ctrlchecks.ai**
3. Go to: **Security** → **Bots**
4. Find: **Bot Fight Mode**
5. **Turn it OFF** (if enabled)
6. Click **Save**

**Why:** Bot Fight Mode can block automated requests like API calls.

---

### Step 2: Check WAF Custom Rules

1. Go to: **Security** → **WAF**
2. Click: **Custom Rules**
3. Look for any rules that might block `/api/tags` or `coverage-francis-distributor-sauce.trycloudflare.com`
4. **Temporarily disable** any blocking rules
5. Or create an **allow rule** for `coverage-francis-distributor-sauce.trycloudflare.com`

**To create an allow rule:**
- Click **Create rule**
- Name: "Allow Ollama API"
- Field: `Hostname`
- Operator: `equals`
- Value: `coverage-francis-distributor-sauce.trycloudflare.com`
- Action: **Allow**
- Save

---

### Step 3: Check Zero Trust Access (Domain-Wide)

1. Go to: **Zero Trust** → **Access** → **Applications**
2. Check if there's a **domain-wide** or **catch-all** policy
3. Look for policies affecting `*.ctrlchecks.ai` or `ctrlchecks.ai`
4. **Delete or disable** any such policies

**Also check:**
- **Zero Trust** → **Access** → **Policies**
- Look for policies that might affect the subdomain

---

### Step 4: Check Security Settings

1. Go to: **Security** → **Settings**
2. Check these settings:
   - **Security Level**: Should be `Essentially Off` (already done ✅)
   - **Challenge Passage**: Should be `0` or disabled
   - **Browser Integrity Check**: Try disabling temporarily

---

### Step 5: Check Rate Limiting

1. Go to: **Security** → **WAF** → **Rate limiting rules**
2. Check if there are any rate limiting rules
3. **Temporarily disable** or add exception for `coverage-francis-distributor-sauce.trycloudflare.com`

---

### Step 6: Check Page Rules

1. Go to: **Rules** → **Page Rules**
2. Check if there are any page rules affecting `coverage-francis-distributor-sauce.trycloudflare.com`
3. **Disable** any rules that might be blocking

---

## 🚀 Quick Test After Each Step

After making each change, wait 1-2 minutes, then test:

```powershell
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

**Expected:** Should return your models list (JSON), not 403.

---

## 🔍 Alternative: Check Cloudflare Logs

1. Go to: **Analytics & Logs** → **Security Events**
2. Look for recent **403** errors for `coverage-francis-distributor-sauce.trycloudflare.com`
3. Check the **Action taken** column
4. This will tell you **which security feature** is blocking

---

## 📋 Most Likely Causes (In Order)

1. **Bot Fight Mode** - Most common cause for API 403s
2. **WAF Custom Rules** - Blocking specific paths
3. **Zero Trust Access** - Domain-wide policy
4. **Rate Limiting** - Too many requests
5. **Challenge Passage** - Requiring browser checks

---

## ✅ Quick Checklist

Go through each item and disable/allow:

- [ ] **Security** → **Bots** → **Bot Fight Mode** = OFF
- [ ] **Security** → **WAF** → **Custom Rules** = No blocking rules
- [ ] **Zero Trust** → **Access** → **Applications** = No domain-wide policies
- [ ] **Security** → **Settings** → **Challenge Passage** = 0 or disabled
- [ ] **Security** → **WAF** → **Rate limiting** = No blocking rules
- [ ] **Rules** → **Page Rules** = No blocking rules

---

## 🎯 Recommended: Start with Bot Fight Mode

**Most likely fix:**

1. Go to: **Security** → **Bots**
2. Turn **Bot Fight Mode** to **OFF**
3. Wait 2 minutes
4. Test: `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags`

If this doesn't work, continue with the other steps.

---

## 📝 After Fixing

Once you get **200 OK**:

1. **Test the endpoint:**
   ```powershell
   curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
   ```

2. **Run full test:**
   ```powershell
   .\scripts\ps1\test\test-cloudflare-tunnel.ps1
   ```

3. **Test from Supabase Edge Functions** - Should work now!

---

## 🔗 Your Cloudflare Info

- **Dashboard:** https://dash.cloudflare.com
- **Domain:** ctrlchecks.ai
- **Subdomain:** coverage-francis-distributor-sauce.trycloudflare.com
- **Zone ID:** e855c58329f079afc2e5c8ba8bfd975b
- **Account ID:** 201625088e5bc6142832014d02731ada

---

## 💡 Pro Tip

If you want to keep security features enabled but allow the API:

1. Create a **WAF Custom Rule** that **allows** `coverage-francis-distributor-sauce.trycloudflare.com`
2. Set it to **Allow** action
3. Place it **before** any blocking rules (rules are evaluated in order)

This way, your API is accessible but other security features remain active.
