# 🧪 Testing AWS Backend Without Domain - Quick Guide

**Test your AWS EC2 backend with temporary Cloudflare tunnel before setting up your domain.**

---

## Quick Test Setup

### Step 1: Start Temporary Tunnel

On your EC2 instance:

```bash
cloudflared tunnel --url http://localhost:8000
```

**Expected output:**
```
+--------------------------------------------------------------------------------------------+
|  Your quick Tunnel has started! Visit it at (it may take some time to be reachable):       |
|  https://random-name-1234.trycloudflare.com                                                |
+--------------------------------------------------------------------------------------------+
```

**⚠️ Save this URL!** You'll use it for testing.

### Step 2: Test Your Backend

**From your local machine or EC2:**

```bash
# Test health endpoint
curl https://random-name-1234.trycloudflare.com/health

# Test API endpoint
curl -X POST https://random-name-1234.trycloudflare.com/run \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Hello, test message",
    "model": "qwen2.5:7b"
  }'
```

**Expected response:**
```json
{"status": "healthy", "ollama": "running", "timestamp": 1234567890}
```

### Step 3: Update Frontend for Testing

**In Vercel Dashboard:**

1. Go to **Settings** → **Environment Variables**
2. Add/Update:
   - `VITE_PYTHON_BACKEND_URL` = `https://random-name-1234.trycloudflare.com`
   - `VITE_USE_DIRECT_BACKEND` = `true`
3. **Redeploy** your frontend

### Step 4: Test Frontend Integration

1. Open your Vercel frontend
2. Test AI workflows
3. Check browser console for API calls
4. Verify requests go to your temporary URL

---

## Keep Tunnel Running

**Important:** The tunnel must stay running for testing!

**Option A: Keep terminal open**
- Just leave the terminal running
- Tunnel stops when you close terminal

**Option B: Run in background**
```bash
# Run in background
nohup cloudflared tunnel --url http://localhost:8000 > tunnel.log 2>&1 &

# Check if running
ps aux | grep cloudflared

# View logs
tail -f tunnel.log

# Stop tunnel
pkill cloudflared
```

---

## Limitations of Temporary Tunnel

**⚠️ Temporary tunnel limitations:**
- ❌ URL changes each time you restart
- ❌ Not persistent (stops when you close terminal)
- ❌ Not suitable for production
- ✅ Perfect for testing!

**For production, you need:**
- ✅ Your domain (`ctrlchecks.ai`)
- ✅ Persistent tunnel (see `CONNECT_DOMAIN_TO_AWS.md`)
- ✅ System service (auto-start on boot)

---

## When Ready for Production

**After testing works:**

1. ✅ **Add domain to Cloudflare** (see `ADD_DOMAIN_TO_CLOUDFLARE.md`)
2. ✅ **Set up persistent tunnel** (see `CONNECT_DOMAIN_TO_AWS.md`)
3. ✅ **Update Vercel** with your domain URL
4. ✅ **Test with domain**

---

## Quick Commands

```bash
# Start temporary tunnel
cloudflared tunnel --url http://localhost:8000

# Test health
curl https://YOUR_TEMP_URL.trycloudflare.com/health

# Test API
curl -X POST https://YOUR_TEMP_URL.trycloudflare.com/run \
  -H "Content-Type: application/json" \
  -d '{"prompt":"test","model":"qwen2.5:7b"}'

# Stop tunnel (Ctrl+C or)
pkill cloudflared
```

---

## Troubleshooting

### Issue: "Connection refused"

**Check:**
1. FastAPI backend is running: `curl http://localhost:8000/health`
2. Ollama is running: `ollama list`
3. Tunnel is running: Check terminal output

### Issue: "403 Forbidden"

**Solution:**
1. Go to Cloudflare Dashboard (if you have account)
2. Security → Bots → Turn OFF Bot Fight Mode
3. Or just use the temporary URL (it should work without domain setup)

### Issue: "Tunnel URL not working"

**Solutions:**
1. Wait 1-2 minutes after starting tunnel
2. Check tunnel is running: Look for "Registered tunnel connection"
3. Restart tunnel: Stop and start again

---

## Summary

✅ **Use temporary tunnel for testing**  
✅ **Test your backend API**  
✅ **Test frontend integration**  
✅ **When ready, set up domain for production**

**Temporary tunnel is perfect for development and testing! 🧪**
