# Test Edge Function Request with Localhost Ollama
# Run this AFTER starting the Edge Function server with test-edge-function-localhost.ps1

param(
    [Parameter(Mandatory=$false)]
    [string]$FunctionName = "generate-workflow",
    
    [Parameter(Mandatory=$false)]
    [string]$Port = "9999",
    
    [Parameter(Mandatory=$false)]
    [string]$Prompt = "I want to analyze text documents and extract key information"
)

$url = "http://localhost:$Port"
Write-Host "🧪 Testing Edge Function: $FunctionName" -ForegroundColor Cyan
Write-Host "URL: $url" -ForegroundColor Gray
Write-Host "Prompt: $Prompt" -ForegroundColor Gray
Write-Host ""

$body = @{
    prompt = $Prompt
    files = @()
} | ConvertTo-Json

try {
    Write-Host "📤 Sending request..." -ForegroundColor Yellow
    $response = Invoke-WebRequest -Uri $url -Method POST -Body $body -ContentType "application/json" -UseBasicParsing
    
    Write-Host "✅ Response received!" -ForegroundColor Green
    Write-Host "Status: $($response.StatusCode)" -ForegroundColor Gray
    Write-Host ""
    Write-Host "Response Body:" -ForegroundColor Cyan
    Write-Host ($response.Content | ConvertFrom-Json | ConvertTo-Json -Depth 10)
    
} catch {
    Write-Host "❌ Request failed!" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Yellow
    
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $responseBody = $reader.ReadToEnd()
        Write-Host "Response: $responseBody" -ForegroundColor Yellow
    }
    
    exit 1
}
