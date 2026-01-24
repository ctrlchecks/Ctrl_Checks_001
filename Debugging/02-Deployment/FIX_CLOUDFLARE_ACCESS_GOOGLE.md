# 🔧 Fix Cloudflare Access 403 Error (Google Account)

## 🔍 The Problem

You have Cloudflare Access configured to require **Google authentication**, but:
- ✅ Your browser login works (you're authenticated)
- ❌ API requests from Supabase Edge Functions are **unauthenticated**
- ❌ `curl` requests are **unauthenticated**
- ❌ Result: **403 Forbidden** for all API calls

## ✅ Solution Options

### Option 1: Disable Access for API Endpoint (Recommended)

**For a public API endpoint, you typically don't want Access protection.**

1. Go to **Cloudflare Dashboard** → **Zero Trust** → **Access** → **Applications**
2. Find the application for `coverage-francis-distributor-sauce.trycloudflare.com`
3. Click **Delete** or **Disable**
4. Wait 1-2 minutes

**Result:** API becomes publicly accessible (no authentication required).

---

### Option 2: Allow Unauthenticated Access (Keep Access Enabled)

**If you want to keep Access but allow API calls:**

1. Go to **Zero Trust** → **Access** → **Applications** → `coverage-francis-distributor-sauce.trycloudflare.com`
2. Click **Edit** on the application
3. Go to **Policies** tab
4. Add a new policy:
   - **Policy name:** "Allow API Access"
   - **Action:** Allow
   - **Include:** 
     - Select "Everyone" OR
     - Select "Service Token" (if you want to use tokens)
   - **Require:** None (or specific conditions)
5. **Move this policy to the TOP** (policies are evaluated in order)
6. Save

**Result:** API is accessible without authentication, but Access is still enabled for other features.

---

### Option 3: Use Service Token (For Programmatic Access)

**If you want to keep Access but allow Supabase to connect:**

1. Go to **Zero Trust** → **Access** → **Service Tokens**
2. Click **Create Service Token**
3. Name it: `supabase-edge-functions`
4. Copy the **Client ID** and **Client Secret**
5. Go to **Applications** → `coverage-francis-distributor-sauce.trycloudflare.com` → **Policies**
6. Add policy:
   - **Include:** Service Token
   - Select the token you just created
7. In Supabase Edge Functions, add header:
   ```
   CF-Access-Client-ID: <your-client-id>
   CF-Access-Client-Secret: <your-client-secret>
   ```

**Note:** This requires modifying the Ollama client code to include these headers.

---

## 🎯 Recommended: Option 1 (Disable Access)

**For a public API endpoint like Ollama, you typically want it publicly accessible:**

1. **Go to Cloudflare Dashboard:**
   - https://dash.cloudflare.com
   - Select domain: `ctrlchecks.ai`

2. **Disable Access:**
   - **Zero Trust** → **Access** → **Applications**
   - Find: `coverage-francis-distributor-sauce.trycloudflare.com`
   - Click **Delete** or **Disable**
   - Confirm

3. **Wait 1-2 minutes** for changes to propagate

4. **Test:**
   ```powershell
   curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
   ```

**Should return:** Your models list (200 OK), not 403.

---

## 🔍 Why This Happens

**Cloudflare Access works like this:**
- Browser requests → Redirects to Google login → You authenticate → Access granted
- API requests (curl, Supabase) → No authentication → **403 Forbidden**

**The API endpoint needs to be publicly accessible** for Supabase Edge Functions to work.

---

## 📝 Security Considerations

**If you disable Access:**
- ✅ API is publicly accessible
- ✅ Anyone can call your Ollama API
- ⚠️ Consider rate limiting in Cloudflare
- ⚠️ Consider IP allowlisting if needed

**If you keep Access with "Allow Everyone":**
- ✅ Access is still enabled (can add rules later)
- ✅ API is accessible without login
- ✅ More flexible for future changes

---

## ✅ Quick Fix Steps

1. **Open Cloudflare Dashboard:**
   ```
   https://dash.cloudflare.com
   ```

2. **Navigate to Access:**
   - Click **Zero Trust** (or **Access** in sidebar)
   - Click **Access** → **Applications**

3. **Find and Delete:**
   - Look for `coverage-francis-distributor-sauce.trycloudflare.com`
   - Click **Delete**
   - Confirm

4. **Test:**
   ```powershell
   curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
   ```

5. **Verify:**
   ```powershell
   .\scripts\ps1\test\test-cloudflare-tunnel.ps1
   ```

---

## 🎯 Expected Result

After disabling Access:
- ✅ `curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags` → Returns models (200 OK)
- ✅ No more 403 Forbidden errors
- ✅ Supabase Edge Functions can connect
- ✅ Test script shows [OK] Tunnel Connection

---

## 🔗 Alternative: Use Different Subdomain

If you want to keep Access on some endpoints but not the API:

1. Create a new subdomain: `ollama-api-public.ctrlchecks.ai`
2. Point it to the same tunnel
3. Don't enable Access on this subdomain
4. Use this for Supabase Edge Functions

But the simplest solution is to **disable Access for the API endpoint**.
