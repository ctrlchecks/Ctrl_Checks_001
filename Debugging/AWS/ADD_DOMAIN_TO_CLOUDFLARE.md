# 🌐 Add Domain to Cloudflare - Complete Guide

**Guide for adding `ctrlchecks.ai` to Cloudflare when domain was purchased by investor/third party.**

---

## 📋 Prerequisites

- ✅ Access to the email account associated with the domain (project email)
- ✅ Domain registrar login credentials (if needed)
- ✅ Cloudflare account (free account works)

---

## Step 1: Create/Login to Cloudflare Account

1. Go to: https://dash.cloudflare.com/sign-up
2. **Sign up** for a free account (or login if you already have one)
3. Use your **project email** (the one your investor gave you access to)

**Note:** Free Cloudflare plan includes:
- ✅ DNS management
- ✅ SSL/TLS certificates (free)
- ✅ CDN
- ✅ DDoS protection
- ✅ Cloudflare Tunnel (for your AWS setup)

---

## Step 2: Add Domain to Cloudflare

### Step 2.1: Add Site

1. In Cloudflare Dashboard, click **"Add a Site"** or **"Add Site"**
2. Enter your domain: **`ctrlchecks.ai`**
3. Click **"Add site"**

### Step 2.2: Choose Plan

1. Select **Free plan** (sufficient for your needs)
2. Click **"Continue"**

### Step 2.3: Review DNS Records

Cloudflare will scan your domain and show existing DNS records:
- You'll see any existing A, CNAME, MX records
- Click **"Continue"** (we'll configure DNS later)

---

## Step 3: Update Nameservers (CRITICAL STEP)

**This is the most important step!** You need to update nameservers at your domain registrar.

### Step 3.1: Get Cloudflare Nameservers

After adding the domain, Cloudflare will show you **2 nameservers** like:
```
dante.ns.cloudflare.com
gwen.ns.cloudflare.com
```

**⚠️ Copy these nameservers!** You'll need them in the next step.

### Step 3.2: Find Your Domain Registrar

**Common registrars:**
- GoDaddy
- Namecheap
- Google Domains
- Name.com
- AWS Route 53
- Others

**To find your registrar:**
1. Check the email from your investor
2. Look for domain purchase confirmation email
3. Check WHOIS: https://whois.net (search for `ctrlchecks.ai`)

### Step 3.3: Login to Domain Registrar

1. Go to your domain registrar's website
2. Login with credentials (ask investor if needed)
3. Navigate to **Domain Management** or **My Domains**

### Step 3.4: Update Nameservers

**Option A: If you have registrar access:**

1. Find your domain: **`ctrlchecks.ai`**
2. Click **"Manage"** or **"DNS Settings"**
3. Look for **"Nameservers"** or **"DNS"** section
4. Click **"Change Nameservers"** or **"Edit"**
5. Select **"Custom Nameservers"** (not default)
6. Enter the 2 Cloudflare nameservers:
   ```
   dante.ns.cloudflare.com
   gwen.ns.cloudflare.com
   ```
7. Click **"Save"** or **"Update"**

**Option B: If investor needs to do it:**

**Send this to your investor:**

```
Hi [Investor Name],

I need to update the nameservers for ctrlchecks.ai to connect it to Cloudflare.

Please update the nameservers at [Registrar Name] to:

1. dante.ns.cloudflare.com
2. gwen.ns.cloudflare.com

This is required to set up the domain for our AWS deployment.

Thanks!
```

---

## Step 4: Verify Nameserver Update

### Step 4.1: Wait for Propagation

- **Usually takes:** 5-30 minutes
- **Sometimes:** Up to 48 hours (rare)

### Step 4.2: Check Nameservers

**Method 1: Online Tool**
- Go to: https://dnschecker.org
- Search for: `ctrlchecks.ai`
- Select **"NS"** record type
- Should show Cloudflare nameservers

**Method 2: Command Line**
```bash
# Check nameservers
nslookup -type=NS ctrlchecks.ai

# Or with dig
dig NS ctrlchecks.ai
```

**Expected output:**
```
ubuntu@ip-172-31-44-177:~/ctrlchecks-backend$ nslookup -type=NS ctrlchecks.ai
Server:         127.0.0.53
Address:        127.0.0.53#53

Non-authoritative answer:
ctrlchecks.ai   nameserver = jarred.ns.cloudflare.com.
ctrlchecks.ai   nameserver = tani.ns.cloudflare.com.

Authoritative answers can be found from:
```

### Step 4.3: Verify in Cloudflare

1. Go back to Cloudflare Dashboard
2. Your domain should show **"Active"** status
3. You'll see a green checkmark ✅

**If still showing "Pending":**
- Wait a bit longer (up to 24 hours)
- Double-check nameservers are correct
- Contact registrar support if needed

---

## Step 5: Configure DNS Records

Once domain is active in Cloudflare, configure DNS:

### Step 5.1: Access DNS Settings

1. In Cloudflare Dashboard, select **`ctrlchecks.ai`**
2. Go to **DNS** → **Records**

### Step 5.2: Add DNS Records

**For your AWS EC2 backend, you'll need:**

**Record 1: API Subdomain (for backend)**
```
Type: CNAME
Name: api
Target: YOUR_TUNNEL_ID.cfargotunnel.com
Proxy: ✅ Proxied (orange cloud)
TTL: Auto
```

**Record 2: Root Domain (optional - for frontend)**
```
Type: CNAME
Name: @ (or leave blank)
Target: your-vercel-app.vercel.app
Proxy: ✅ Proxied (orange cloud)
TTL: Auto
```

**Record 3: WWW (optional)**
```
Type: CNAME
Name: www
Target: your-vercel-app.vercel.app
Proxy: ✅ Proxied (orange cloud)
TTL: Auto
```

---

## Step 6: Verify Domain is Active

### Check in Cloudflare Dashboard:

1. Domain shows **"Active"** status
2. SSL/TLS shows **"Full"** or **"Flexible"**
3. DNS records are visible and editable

### Test DNS Resolution:

```bash
# Test DNS
nslookup ctrlchecks.ai
dig ctrlchecks.ai

# Should return Cloudflare IPs (104.16.x.x or 172.64.x.x)
```

---

## Troubleshooting

### Issue: "Domain not verified" or "Pending"

**Solutions:**
1. **Check nameservers are updated:**
   ```bash
   nslookup -type=NS ctrlchecks.ai
   ```
   Should show Cloudflare nameservers

2. **Wait longer:** DNS propagation can take up to 48 hours

3. **Verify nameservers at registrar:**
   - Login to registrar
   - Check nameservers match Cloudflare's exactly

4. **Contact registrar support** if nameservers won't update

### Issue: "Can't access registrar"

**Solutions:**
1. **Ask investor for access:**
   - Request login credentials
   - Or ask them to update nameservers

2. **Transfer domain to your account:**
   - Request domain transfer from investor
   - Transfer to your preferred registrar

### Issue: "Email verification required"

**If Cloudflare sends verification email:**
1. Check the **project email** inbox
2. Click verification link
3. Verify domain ownership

### Issue: "Domain already in Cloudflare"

**If domain is already added:**
1. Check if investor already added it
2. Ask for access to the Cloudflare account
3. Or remove domain from their account and add to yours

---

## Common Registrars - Quick Links

**GoDaddy:**
- Login: https://sso.godaddy.com
- Navigate: My Products → Domains → Manage DNS

**Namecheap:**
- Login: https://www.namecheap.com/myaccount/login
- Navigate: Domain List → Manage → Advanced DNS

**Google Domains:**
- Login: https://domains.google.com
- Navigate: My Domains → DNS

**AWS Route 53:**
- Login: https://console.aws.amazon.com/route53
- Navigate: Hosted zones → Your domain → Edit

**Name.com:**
- Login: https://www.name.com/account/login
- Navigate: Domains → Manage → DNS

---

## Quick Checklist

- [ ] Cloudflare account created/logged in
- [ ] Domain `ctrlchecks.ai` added to Cloudflare
- [ ] Cloudflare nameservers copied
- [ ] Nameservers updated at registrar (or investor did it)
- [ ] Nameservers verified (showing Cloudflare nameservers)
- [ ] Domain shows "Active" in Cloudflare
- [ ] DNS records configured
- [ ] SSL/TLS enabled (automatic with Cloudflare)

---

## Next Steps After Domain is Active

1. ✅ **Set up Cloudflare Tunnel** (see `CONNECT_DOMAIN_TO_AWS.md`)
2. ✅ **Configure DNS records** for your AWS backend
3. ✅ **Update Vercel** with your domain
4. ✅ **Test everything** works

---

## Summary

**To add domain to Cloudflare:**
1. ✅ Create Cloudflare account
2. ✅ Add domain `ctrlchecks.ai`
3. ✅ Get Cloudflare nameservers
4. ✅ Update nameservers at registrar (or ask investor)
5. ✅ Wait for DNS propagation (5-30 minutes)
6. ✅ Verify domain is active
7. ✅ Configure DNS records

**Your domain will be ready for AWS EC2 deployment! 🎉**

---

## Need Help?

**If you can't access registrar:**
- Ask investor to update nameservers
- Or request domain transfer to your account

**If domain won't activate:**
- Double-check nameservers are correct
- Wait up to 48 hours for propagation
- Contact Cloudflare support: https://support.cloudflare.com
