# 🔗 Connect Your Domain to AWS EC2 Server - Quick Guide

**Follow these steps on your EC2 instance to connect your domain via Cloudflare Tunnel.**

---

## 🧪 Testing First (Recommended)

**Before setting up your domain, you can test with a temporary Cloudflare tunnel:**

### Quick Test (Temporary URL)

```bash
# On your EC2 instance
cloudflared tunnel --url http://localhost:8000
```

**You'll get a temporary URL like:**
```
https://random-name-1234.trycloudflare.com
```

**Use this for testing:**
- ✅ Test your backend API
- ✅ Test frontend integration
- ✅ Verify everything works

**⚠️ Note:** This URL changes each restart. For production, set up your domain below.

**When ready for production, continue with the domain setup steps below.**

---

## Prerequisites

- ✅ EC2 instance running with FastAPI backend on port 8000
- ✅ Cloudflare account with your domain added
- ✅ Domain DNS managed by Cloudflare (nameservers pointing to Cloudflare)

---

## Step-by-Step Instructions

### Step 1: Stop Temporary Tunnel (If Running)

If you're currently running the temporary tunnel (`cloudflared tunnel --url http://localhost:8000`), stop it:

```bash
# Press Ctrl+C to stop the temporary tunnel
# Or if running in background:
pkill cloudflared
```

---

### Step 2: Login to Cloudflare

```bash
cloudflared tunnel login
```

**What happens:**
1. Browser opens automatically
2. Login to your Cloudflare account
3. Select your domain: **`ctrlchecks.ai`**
4. Click **Authorize**

**Expected output:**
```
You have successfully logged in.
```

---

### Step 3: Create Named Tunnel

```bash
cloudflared tunnel create ctrlchecks-backend
```

**Expected output:**
```
Created tunnel ctrlchecks-backend with id: abc12345-def6-7890-abcd-ef1234567890
```

**⚠️ IMPORTANT:** Copy the tunnel ID (the UUID) - you'll need it in the next step!

---

### Step 4: Create Configuration File

**Choose one option below:**

**Option A: Use subdomain `api.ctrlchecks.ai` (Recommended)**

```bash
# Create config directory
mkdir -p ~/.cloudflared

# Create config file (replace YOUR_TUNNEL_ID with the UUID from Step 3)
cat > ~/.cloudflared/config.yml << 'EOF'
tunnel: YOUR_TUNNEL_ID
credentials-file: /home/ubuntu/.cloudflared/YOUR_TUNNEL_ID.json

ingress:
  - hostname: api.ctrlchecks.ai
    service: http://localhost:8000
  - service: http_status:404
EOF
```

**Option B: Use root domain `ctrlchecks.ai`**

```bash
# Create config directory
mkdir -p ~/.cloudflared

# Create config file (replace YOUR_TUNNEL_ID with the UUID from Step 3)
cat > ~/.cloudflared/config.yml << 'EOF'
tunnel: YOUR_TUNNEL_ID
credentials-file: /home/ubuntu/.cloudflared/YOUR_TUNNEL_ID.json

ingress:
  - hostname: ctrlchecks.ai
    service: http://localhost:8000
  - service: http_status:404
EOF
```

**⚠️ Replace `YOUR_TUNNEL_ID` with the actual UUID from Step 3!**

**Verify config:**
```bash
cat ~/.cloudflared/config.yml
```

---

### Step 5: Create DNS Record

**Option A: Automatic (Recommended)**

**For subdomain `api.ctrlchecks.ai`:**
```bash
cloudflared tunnel route dns ctrlchecks-backend api.ctrlchecks.ai
```

**For root domain `ctrlchecks.ai`:**
```bash
cloudflared tunnel route dns ctrlchecks-backend ctrlchecks.ai
```

**Option B: Manual (Cloudflare Dashboard)**

1. Go to: https://dash.cloudflare.com
2. Select domain: **`ctrlchecks.ai`**
3. Go to **DNS** → **Records**
4. Click **Add record**
5. Fill in:
   - **Type:** `CNAME`
   - **Name:** `api` (for subdomain) or leave blank (for root domain)
   - **Target:** `YOUR_TUNNEL_ID.cfargotunnel.com` (replace with your tunnel ID)
   - **Proxy status:** ✅ **Proxied** (orange cloud) - **CRITICAL!**
6. Click **Save**

**Example DNS Record for `api.ctrlchecks.ai`:**
```
Type: CNAME
Name: api
Target: abc12345-def6-7890-abcd-ef1234567890.cfargotunnel.com
Proxy: ✅ Proxied (orange cloud icon)
TTL: Auto
```

---

### Step 6: Install Tunnel as System Service

```bash
# Install cloudflared as system service
sudo cloudflared service install

# Start the service
sudo systemctl start cloudflared

# Enable auto-start on boot
sudo systemctl enable cloudflared

# Check status
sudo systemctl status cloudflared
```

**Expected output:**
```
● cloudflared.service - cloudflared
   Loaded: loaded
   Active: active (running)
```

---

### Step 7: Verify Everything Works

**Check tunnel logs:**
```bash
sudo journalctl -u cloudflared -f
```

**Look for:**
```
INF Registered tunnel connection connIndex=0
```

**Test your domain (wait 2-3 minutes for DNS):**

**For subdomain:**
```bash
curl https://api.ctrlchecks.ai/health
```

**For root domain:**
```bash
curl https://ctrlchecks.ai/health
```

**Expected response:**
```json
{"status": "healthy", "ollama": "running", "timestamp": 1234567890}
```

**Test from browser:**
- Subdomain: `https://api.ctrlchecks.ai/health`
- Root domain: `https://ctrlchecks.ai/health`

---

## Troubleshooting

### Issue: "Tunnel not found"

**Solution:**
```bash
# List all tunnels
cloudflared tunnel list

# Verify tunnel ID in config matches
cat ~/.cloudflared/config.yml
```

### Issue: "DNS not resolving"

**Check:**
1. DNS record exists in Cloudflare Dashboard
2. Record is **Proxied** (orange cloud, not gray)
3. Target is correct: `TUNNEL_ID.cfargotunnel.com`
4. Wait 5-15 minutes for DNS propagation

**Test DNS:**
```bash
# For subdomain
nslookup api.ctrlchecks.ai
dig api.ctrlchecks.ai

# For root domain
nslookup ctrlchecks.ai
dig ctrlchecks.ai
```

### Issue: "Service not starting"

**Check logs:**
```bash
sudo journalctl -u cloudflared -n 50
```

**Common fixes:**
```bash
# Verify config file exists
ls -la ~/.cloudflared/config.yml

# Check credentials file exists
ls -la ~/.cloudflared/*.json

# Restart service
sudo systemctl restart cloudflared
```

### Issue: "403 Forbidden" when accessing domain

**Solution:** Disable Cloudflare Access/Bot Fight Mode:
1. Go to Cloudflare Dashboard
2. Security → Bots → Turn OFF Bot Fight Mode
3. Zero Trust → Access → Applications → Remove your domain

---

## Quick Commands Reference

```bash
# Check tunnel status
sudo systemctl status cloudflared

# View tunnel logs
sudo journalctl -u cloudflared -f

# Restart tunnel
sudo systemctl restart cloudflared

# Stop tunnel
sudo systemctl stop cloudflared

# Test domain (subdomain)
curl https://api.ctrlchecks.ai/health

# Test domain (root)
curl https://ctrlchecks.ai/health

# Check DNS (subdomain)
nslookup api.ctrlchecks.ai

# Check DNS (root)
nslookup ctrlchecks.ai
```

---

## Next Steps

After your domain is connected:

1. **Update Frontend Environment Variables:**
   - Vercel Dashboard → Settings → Environment Variables
   - Set `VITE_PYTHON_BACKEND_URL` to `https://api.ctrlchecks.ai` (or `https://ctrlchecks.ai` if using root domain)

2. **Test Full Integration:**
   - Open your Vercel frontend
   - Test AI workflows
   - Verify API calls go to your domain

3. **Monitor:**
   - Check Cloudflare Analytics
   - Monitor EC2 instance metrics
   - Set up alerts

---

## Summary

✅ **Tunnel created** with your domain  
✅ **DNS configured** in Cloudflare  
✅ **Service running** automatically  
✅ **Domain accessible** at `https://api.ctrlchecks.ai` (or `https://ctrlchecks.ai`)

**Your AWS EC2 backend is now accessible via your custom domain! 🎉**
