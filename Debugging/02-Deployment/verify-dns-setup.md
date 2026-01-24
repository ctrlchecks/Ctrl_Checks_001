# DNS Setup Verification Guide

## ✅ Current Status

- **Tunnel**: Running and connected (4 connections active)
- **Backend**: FastAPI running on port 8000
- **Nameservers**: Updated to Cloudflare
- **DNS**: Propagating (resolves via Google DNS, local DNS may take longer)

## 🔍 Verify CNAME Record in Cloudflare

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com)
2. Select domain: **ctrlchecks.ai**
3. Go to **DNS** → **Records**
4. Look for CNAME record:
   - **Name**: `ollama-api`
   - **Type**: `CNAME`
   - **Target**: `f8dffe0b-25b2-4101-8b3a-2e92733b0c58.cfargotunnel.com`
   - **Proxy status**: Should show **Proxied** (orange cloud icon) ✅

## 🧪 Test DNS Resolution

### Option 1: Online DNS Checker
Use an online tool to check from multiple locations:
- https://dnschecker.org/#A/coverage-francis-distributor-sauce.trycloudflare.com
- https://www.whatsmydns.net/#CNAME/coverage-francis-distributor-sauce.trycloudflare.com

### Option 2: PowerShell (with Google DNS)
```powershell
nslookup coverage-francis-distributor-sauce.trycloudflare.com 8.8.8.8
```

### Option 3: Test HTTPS Connection
Once DNS resolves:
```powershell
curl https://diego-ski-deutsche-choir.trycloudflare.com/health
```

Expected response:
```json
{"status":"healthy","service":"ollama-api"}
```

## ⏱️ DNS Propagation Timeline

- **Usually**: 5-30 minutes
- **Sometimes**: Up to 48 hours (rare)
- **Your case**: Already resolving via Google DNS, local DNS may take a bit longer

## 🔧 Troubleshooting

### If DNS still doesn't resolve after 30 minutes:

1. **Check Cloudflare Dashboard**:
   - Verify CNAME record exists
   - Ensure it's **Proxied** (not DNS-only)
   - Check for typos in the target

2. **Verify Tunnel is Running**:
   ```powershell
   cloudflared tunnel list
   ```
   Should show: `ollama-api` with active connections

3. **Check Backend**:
   ```powershell
   netstat -ano | findstr :8000
   ```
   Should show FastAPI listening on port 8000

4. **Restart Tunnel** (if needed):
   ```powershell
   .\start-cloudflare-tunnel.ps1
   ```

## ✅ Success Indicators

When everything is working:
- ✅ DNS resolves: `nslookup coverage-francis-distributor-sauce.trycloudflare.com` returns Cloudflare IPs
- ✅ Health endpoint: `curl https://diego-ski-deutsche-choir.trycloudflare.com/health` returns JSON
- ✅ Tunnel shows active connections: `cloudflared tunnel list`

## 📝 Next Steps After DNS Resolves

1. Update Supabase Edge Function environment variable:
   ```
   OLLAMA_BASE_URL=https://diego-ski-deutsche-choir.trycloudflare.com
   ```

2. Test from Edge Function:
   ```typescript
   const client = new OllamaClient('https://diego-ski-deutsche-choir.trycloudflare.com');
   await client.healthCheck();
   ```

3. Pull recommended Ollama models:
   ```bash
   ollama pull llama3.1:8b
   ```
