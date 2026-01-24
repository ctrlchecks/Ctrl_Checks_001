from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import subprocess
import time
import httpx
import json

app = FastAPI(title="CtrlChecks AI Backend")

# -------------------------------------------------
# CORS CONFIG
# -------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

import os

# -------------------------------------------------
# CONSTANTS
# -------------------------------------------------
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")

# -------------------------------------------------
# REQUEST MODELS
# -------------------------------------------------
class RunRequest(BaseModel):
    prompt: str
    model: str = "qwen2.5:7b"
    timeout: int = 180


class ProcessRequest(BaseModel):
    task: str
    input: str
    model: str = "qwen2.5:7b"
    timeout: int = 180


# -------------------------------------------------
# OLLAMA HELPERS (Legacy Subprocess)
# -------------------------------------------------
def get_models_subprocess():
    try:
        result = subprocess.run(
            ["ollama", "list"],
            capture_output=True,
            text=True,
            timeout=10
        )
        return result.stdout.strip()
    except Exception as e:
        return f"Error fetching models: {e}"


def run_ollama(model: str, prompt: str, timeout: int):
    try:
        process = subprocess.Popen(
            ["ollama", "run", model],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )

        stdout, stderr = process.communicate(input=prompt, timeout=timeout)

        if process.returncode != 0:
            raise RuntimeError(stderr.strip())

        return stdout.strip()

    except subprocess.TimeoutExpired:
        process.kill()
        raise HTTPException(
            status_code=504,
            detail="Ollama timed out (model loading or generation too slow)"
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# -------------------------------------------------
# ROUTES
# -------------------------------------------------
@app.get("/")
def root():
    return {
        "service": "CtrlChecks AI Backend",
        "status": "running",
        "endpoints": {
            "/": "Root",
            "/health": "Health check",
            "/run": "Direct LLM prompt",
            "/process": "Task-based processing",
            "/api/chat": "Ollama Chat Proxy"
        }
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "ollama": "running",
        "proxy_active": True
    }


# -------------------------------------------------
# LEGACY ENDPOINTS (Keep for compatibility)
# -------------------------------------------------
@app.post("/run")
def run(req: RunRequest):
    start = time.time()

    response = run_ollama(
        model=req.model,
        prompt=req.prompt,
        timeout=req.timeout
    )

    return {
        "success": True,
        "model": req.model,
        "response": response,
        "latency": round(time.time() - start, 2)
    }


@app.post("/process")
def process(req: ProcessRequest):
    start = time.time()

    # Convert task → prompt
    prompt = f"""
You are an AI assistant.
Task: {req.task}

Input:
{req.input}

Provide a clear and concise result.
"""

    output = run_ollama(
        model=req.model,
        prompt=prompt,
        timeout=req.timeout
    )

    return {
        "success": True,
        "task": req.task,
        "output": output,
        "model_used": req.model,
        "processing_time": round(time.time() - start, 2)
    }


# -------------------------------------------------
# OLLAMA PROXY ENDPOINTS (For Workflow Wizard)
# -------------------------------------------------
@app.get("/api/tags")
async def list_models_proxy():
    """Proxy for ollama list"""
    async with httpx.AsyncClient() as client:
        try:
            resp = await client.get(f"{OLLAMA_URL}/api/tags")
            return resp.json()
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Ollama proxy error: {str(e)}")

# Alias for health checks
@app.get("/models")
async def list_models_alias():
    return await list_models_proxy()


@app.post("/api/chat")
async def chat_proxy(request: Request):
    """Proxy for ollama chat"""
    try:
        body = await request.json()
        
        # Create a generator for streaming response if requested
        if body.get('stream'):
            pass # TODO: Implement streaming if needed on frontend, currently Adapter uses stream=false
            
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(f"{OLLAMA_URL}/api/chat", json=body)
            if resp.status_code != 200:
                raise HTTPException(status_code=resp.status_code, detail=resp.text)
            return resp.json()
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Proxy error: {str(e)}")

@app.post("/api/generate")
async def generate_proxy(request: Request):
    """Proxy for ollama generate"""
    try:
        body = await request.json()
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(f"{OLLAMA_URL}/api/generate", json=body)
            if resp.status_code != 200:
                raise HTTPException(status_code=resp.status_code, detail=resp.text)
            return resp.json()
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Proxy error: {str(e)}")
