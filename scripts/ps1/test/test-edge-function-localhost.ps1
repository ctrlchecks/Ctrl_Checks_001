# Test Edge Function with Localhost Ollama
# This allows testing Edge Functions locally before fixing Cloudflare tunnel

param(
    [Parameter(Mandatory=$false)]
    [string]$FunctionName = "generate-workflow",
    
    [Parameter(Mandatory=$false)]
    [string]$Port = "9999"
)

$projectRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$functionPath = Join-Path $projectRoot "supabase\functions\$FunctionName"

if (-not (Test-Path $functionPath)) {
    Write-Host "❌ Error: Edge Function not found at $functionPath" -ForegroundColor Red
    Write-Host "Available functions:" -ForegroundColor Yellow
    Get-ChildItem (Join-Path $projectRoot "supabase\functions") -Directory | Select-Object -ExpandProperty Name
    exit 1
}

Write-Host "🧪 Testing Edge Function with Localhost Ollama" -ForegroundColor Cyan
Write-Host "Function: $FunctionName" -ForegroundColor Gray
Write-Host "Port: $Port" -ForegroundColor Gray
Write-Host ""

# Set environment variables for localhost testing
Write-Host "📝 Setting environment variables..." -ForegroundColor Yellow
$env:OLLAMA_ALLOW_LOCALHOST = "true"
$env:OLLAMA_BASE_URL = "http://localhost:11434"

Write-Host "   ✅ OLLAMA_ALLOW_LOCALHOST=true" -ForegroundColor Green
Write-Host "   ✅ OLLAMA_BASE_URL=http://localhost:11434" -ForegroundColor Green
Write-Host ""

# Verify Ollama is running locally
Write-Host "🔍 Verifying local Ollama is running..." -ForegroundColor Yellow
try {
    $ollamaCheck = Invoke-WebRequest -Uri "http://localhost:11434/api/tags" -Method GET -UseBasicParsing -TimeoutSec 5
    if ($ollamaCheck.StatusCode -eq 200) {
        Write-Host "   ✅ Ollama is running on localhost:11434" -ForegroundColor Green
    }
} catch {
    Write-Host "   ❌ Ollama is NOT running on localhost:11434" -ForegroundColor Red
    Write-Host "   Please start Ollama first: ollama serve" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "📝 Creating .env.local file for Edge Function..." -ForegroundColor Yellow
$envLocalPath = Join-Path $projectRoot ".env.local"

# Create .env.local file with localhost settings
$envContent = @"
# Localhost testing - allows Edge Functions to use local Ollama
OLLAMA_ALLOW_LOCALHOST=true
OLLAMA_BASE_URL=http://localhost:11434
"@

$envContent | Out-File -FilePath $envLocalPath -Encoding UTF8 -Force
Write-Host "   ✅ Created .env.local with localhost settings" -ForegroundColor Green
Write-Host ""

Write-Host "🚀 Starting Edge Function server..." -ForegroundColor Cyan
Write-Host "   Function: $FunctionName" -ForegroundColor Gray
Write-Host "   URL: http://localhost:$Port" -ForegroundColor Gray
Write-Host "   OLLAMA_ALLOW_LOCALHOST: true" -ForegroundColor Gray
Write-Host "   OLLAMA_BASE_URL: http://localhost:11434" -ForegroundColor Gray
Write-Host ""
Write-Host "⚠️  Keep this terminal open! Press Ctrl+C to stop." -ForegroundColor Yellow
Write-Host ""

# Start supabase functions serve
Set-Location $projectRoot
supabase functions serve $FunctionName --env-file .env.local --no-verify-jwt --port $Port
