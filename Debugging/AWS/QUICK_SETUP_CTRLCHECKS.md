# ⚡ Quick Setup for ctrlchecks.ai - Copy & Paste Commands

**Run these commands on your EC2 instance to connect `ctrlchecks.ai` to your AWS server.**

---

## 🧪 Testing First (Without Domain)

**You can test with temporary Cloudflare tunnel first, then add your domain later!**

### Quick Test Setup (Temporary URL)

```bash
# On your EC2 instance, run:
cloudflared tunnel --url http://localhost:8000
```

**You'll get a temporary URL like:**
```
https://random-name-1234.trycloudflare.com
```

**Use this URL for testing:**
- Test API: `curl https://random-name-1234.trycloudflare.com/health`
- Update Vercel: Set `VITE_PYTHON_BACKEND_URL` to this temporary URL
- Test your frontend integration

**⚠️ Note:** This URL changes each time you restart the tunnel. For production, use the domain setup below.

---

## 🌐 Production Setup (With Domain)

**After testing works, follow the steps below to use `ctrlchecks.ai`:**

---

## 🚀 Quick Setup (Choose One Option)

### Option A: Use Subdomain `api.ctrlchecks.ai` (Recommended)

**Step 1: Login**
```bash
cloudflared tunnel login
```
(Select `ctrlchecks.ai` when prompted)

**Step 2: Create Tunnel**
```bash
cloudflared tunnel create ctrlchecks-backend
```
(Copy the tunnel ID that appears)

**Step 3: Create Config**
```bash
mkdir -p ~/.cloudflared

# Replace YOUR_TUNNEL_ID with the UUID from Step 2
cat > ~/.cloudflared/config.yml << 'EOF'
tunnel: YOUR_TUNNEL_ID
credentials-file: /home/ubuntu/.cloudflared/YOUR_TUNNEL_ID.json

ingress:
  - hostname: api.ctrlchecks.ai
    service: http://localhost:8000
  - service: http_status:404
EOF
```

**Step 4: Create DNS Record**
```bash
cloudflared tunnel route dns ctrlchecks-backend api.ctrlchecks.ai
```

**Step 5: Install Service**
```bash
sudo cloudflared service install
sudo systemctl start cloudflared
sudo systemctl enable cloudflared
sudo systemctl status cloudflared
```

**Step 6: Test**
```bash
curl https://api.ctrlchecks.ai/health
```

---

### Option B: Use Root Domain `ctrlchecks.ai`

**Step 1: Login**
```bash
cloudflared tunnel login
```
(Select `ctrlchecks.ai` when prompted)

**Step 2: Create Tunnel**
```bash
cloudflared tunnel create ctrlchecks-backend
```
(Copy the tunnel ID that appears)

**Step 3: Create Config**
```bash
mkdir -p ~/.cloudflared

# Replace YOUR_TUNNEL_ID with the UUID from Step 2
cat > ~/.cloudflared/config.yml << 'EOF'
tunnel: YOUR_TUNNEL_ID
credentials-file: /home/ubuntu/.cloudflared/YOUR_TUNNEL_ID.json

ingress:
  - hostname: ctrlchecks.ai
    service: http://localhost:8000
  - service: http_status:404
EOF
```

**Step 4: Create DNS Record**
```bash
cloudflared tunnel route dns ctrlchecks-backend ctrlchecks.ai
```

**Step 5: Install Service**
```bash
sudo cloudflared service install
sudo systemctl start cloudflared
sudo systemctl enable cloudflared
sudo systemctl status cloudflared
```

**Step 6: Test**
```bash
curl https://ctrlchecks.ai/health
```

---

## 📝 After Setup

**Update Vercel Environment Variable:**
- Go to: Vercel Dashboard → Settings → Environment Variables
- Set `VITE_PYTHON_BACKEND_URL` to:
  - `https://api.ctrlchecks.ai` (if using subdomain)
  - `https://ctrlchecks.ai` (if using root domain)

---

## 🔍 Verify Everything Works

```bash
# Check tunnel status
sudo systemctl status cloudflared

# View logs
sudo journalctl -u cloudflared -f

# Test API
curl https://api.ctrlchecks.ai/health
# or
curl https://ctrlchecks.ai/health
```

---

## ⚠️ Important Notes

1. **Replace `YOUR_TUNNEL_ID`** with the actual UUID from Step 2
2. **Wait 5-15 minutes** for DNS propagation
3. **Ensure DNS record is Proxied** (orange cloud) in Cloudflare Dashboard
4. **Stop temporary tunnel** if still running: `pkill cloudflared`

---

**Your backend will be accessible at:**
- `https://api.ctrlchecks.ai` (subdomain option)
- `https://ctrlchecks.ai` (root domain option)

🎉 **Done!**
