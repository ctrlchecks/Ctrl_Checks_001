# Virtual Environment Activation Fix

## 🔧 Quick Fix for "Activate.ps1 not recognized" Error

### The Problem

You're getting this error:
```
The term '.\.venv\Scripts\Activate.ps1' is not recognized
```

### The Solution

Use the **call operator (`&`)** instead of just the path:

**❌ Wrong:**
```powershell
.\.venv\Scripts\Activate.ps1
```

**✅ Correct:**
```powershell
& .\venv\Scripts\Activate.ps1
```

---

## 📋 Complete Fix Steps

### Step 1: Check Which Virtual Environment Exists

```powershell
# Navigate to ollama_backend
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os\AI_Agent\ollama_backend

# Check for virtual environment folders
Get-ChildItem -Directory | Where-Object { $_.Name -match "venv" }
```

**Expected Output:**
- `venv` (for ollama_backend) ✅
- OR `.venv` (for multimodal_backend) ✅

---

### Step 2: Fix Execution Policy (If Needed)

If you get an execution policy error:

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

---

### Step 3: Activate with Correct Command

**For ollama_backend (uses `venv` folder):**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os\AI_Agent\ollama_backend
& .\venv\Scripts\Activate.ps1
```

**For multimodal_backend (uses `.venv` folder):**
```powershell
cd C:\Users\User\Desktop\ctrlchecks-ai-workflow-os\AI_Agent\multimodal_backend
& .\.venv\Scripts\Activate.ps1
```

---

## 🎯 Quick Reference

| Directory | Virtual Env Folder | Activation Command |
|-----------|-------------------|-------------------|
| `ollama_backend` | `venv` | `& .\venv\Scripts\Activate.ps1` |
| `multimodal_backend` | `.venv` | `& .\.venv\Scripts\Activate.ps1` |

---

## ✅ Verify Activation

After running the activation command, you should see:

```
(venv) PS C:\Users\User\Desktop\ctrlchecks-ai-workflow-os\AI_Agent\ollama_backend>
```

The `(venv)` prefix indicates the virtual environment is active.

---

## 🚀 Start the Server

Once activated, start the server:

```powershell
# For ollama_backend
uvicorn src.api.endpoints:app --host 0.0.0.0 --port 8000 --reload

# For multimodal_backend
python main.py
```

---

## 🐛 Troubleshooting

### Still Getting Errors?

1. **Check the file exists:**
   ```powershell
   Test-Path ".\venv\Scripts\Activate.ps1"
   # Should return: True
   ```

2. **Try full path:**
   ```powershell
   & "C:\Users\User\Desktop\ctrlchecks-ai-workflow-os\AI_Agent\ollama_backend\venv\Scripts\Activate.ps1"
   ```

3. **Recreate virtual environment:**
   ```powershell
   Remove-Item -Recurse -Force venv
   python -m venv venv
   & .\venv\Scripts\Activate.ps1
   ```
