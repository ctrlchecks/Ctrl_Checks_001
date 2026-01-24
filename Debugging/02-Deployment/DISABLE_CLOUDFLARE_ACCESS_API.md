# 🔧 Disable Cloudflare Access Using API

## Quick Solution

Since you have Cloudflare API access, you can disable Access programmatically instead of using the dashboard.

---

## 🚀 Method 1: Use the Script (Easiest)

**Run the script:**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os
.\scripts\ps1\setup\disable-cloudflare-access.ps1
```

**The script will:**
1. Ask for your Cloudflare API Token
2. Find the Access Application for `coverage-francis-distributor-sauce.trycloudflare.com`
3. Delete it
4. Test the endpoint

---

## 📝 Method 2: Manual API Call

**Step 1: Get API Token**

1. Go to: https://dash.cloudflare.com/profile/api-tokens
2. Click **Create Token**
3. Use **Edit zone DNS** template OR create custom token with:
   - **Account**: Cloudflare Zero Trust:Edit
   - **Zone**: Zone:Read
4. Copy the token

**Step 2: List Access Applications**

```powershell
$apiToken = "YOUR_API_TOKEN_HERE"
$accountId = "201625088e5bc6142832014d02731ada"

$headers = @{
    "Authorization" = "Bearer $apiToken"
    "Content-Type" = "application/json"
}

# List all Access applications
$url = "https://api.cloudflare.com/client/v4/accounts/$accountId/access/apps"
$response = Invoke-RestMethod -Uri $url -Method GET -Headers $headers

# Find ollama-api application
$app = $response.result | Where-Object { $_.domains -contains "coverage-francis-distributor-sauce.trycloudflare.com" }
Write-Host "Application ID: $($app.id)"
Write-Host "Application Name: $($app.name)"
```

**Step 3: Delete Access Application**

```powershell
# Use the Application ID from Step 2
$appId = "APPLICATION_ID_FROM_STEP_2"

$deleteUrl = "https://api.cloudflare.com/client/v4/accounts/$accountId/access/apps/$appId"
$deleteResponse = Invoke-RestMethod -Uri $deleteUrl -Method DELETE -Headers $headers

if ($deleteResponse.success) {
    Write-Host "Access Application deleted successfully!"
}
```

**Step 4: Test**

```powershell
# Wait 30 seconds, then test
Start-Sleep -Seconds 30
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags
```

---

## 🔑 Getting Your API Token

**From your dashboard info:**
- Zone ID: `e855c58329f079afc2e5c8ba8bfd975b`
- Account ID: `201625088e5bc6142832014d02731ada`

**Create API Token:**
1. Go to: https://dash.cloudflare.com/profile/api-tokens
2. Click **Create Token**
3. Use **Edit zone DNS** template (has most permissions)
4. Or create **Custom token** with:
   - **Permissions:**
     - Account → Cloudflare Zero Trust → Edit
     - Zone → Zone → Read
   - **Account Resources:** Include → All accounts
   - **Zone Resources:** Include → All zones
5. Click **Continue to summary** → **Create Token**
6. **Copy the token immediately** (you won't see it again!)

---

## ✅ Quick Test After Disabling

```powershell
# Test 1: Check endpoint
curl https://diego-ski-deutsche-choir.trycloudflare.com/api/tags

# Test 2: Run full test
.\scripts\ps1\test\test-cloudflare-tunnel.ps1
```

**Expected:** Should return models list (200 OK), not 403.

---

## 🎯 Alternative: Use cURL (If PowerShell API doesn't work)

**List applications:**
```bash
curl -X GET "https://api.cloudflare.com/client/v4/accounts/201625088e5bc6142832014d02731ada/access/apps" \
  -H "Authorization: Bearer YOUR_API_TOKEN" \
  -H "Content-Type: application/json"
```

**Delete application (replace APP_ID):**
```bash
curl -X DELETE "https://api.cloudflare.com/client/v4/accounts/201625088e5bc6142832014d02731ada/access/apps/APP_ID" \
  -H "Authorization: Bearer YOUR_API_TOKEN" \
  -H "Content-Type: application/json"
```

---

## 📋 Your Cloudflare Info

From your dashboard:
- **Zone ID:** `e855c58329f079afc2e5c8ba8bfd975b`
- **Account ID:** `201625088e5bc6142832014d02731ada`
- **Domain:** `ctrlchecks.ai`
- **Hostname:** `coverage-francis-distributor-sauce.trycloudflare.com`

---

## 🚀 Recommended: Use the Script

The easiest way is to use the script I created:

```powershell
.\scripts\ps1\setup\disable-cloudflare-access.ps1
```

It will:
- ✅ Prompt for API token
- ✅ Find the Access Application
- ✅ Delete it
- ✅ Test the endpoint
- ✅ Show you the results

---

## ⚠️ Important Notes

1. **API Token Permissions:** Your token needs `Cloudflare Zero Trust:Edit` permission
2. **Propagation Time:** Changes may take 1-2 minutes to propagate
3. **Keep Token Secure:** Don't share your API token or commit it to git

---

## 🔗 API Documentation

- Cloudflare API Docs: https://developers.cloudflare.com/api/
- Access API: https://developers.cloudflare.com/cloudflare-one/api/access/
