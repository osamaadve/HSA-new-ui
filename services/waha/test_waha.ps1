# Quick WAHA Test Script
Write-Host "Checking WAHA Status..." -ForegroundColor Cyan

# Check Docker
Write-Host "`n1. Docker Container:" -ForegroundColor Yellow
docker ps --filter "name=waha" --format "table {{.Names}}`t{{.Status}}"

# Check Ngrok
Write-Host "`n2. Ngrok Tunnel:" -ForegroundColor Yellow
try {
    $ngrokUrl = (Invoke-RestMethod -Uri "http://localhost:4040/api/tunnels").tunnels[0].public_url
    Write-Host "   URL: $ngrokUrl" -ForegroundColor Green
} catch {
    Write-Host "   ERROR: Ngrok not running" -ForegroundColor Red
}

# Check WAHA Session
Write-Host "`n3. WAHA Session:" -ForegroundColor Yellow
try {
    $headers = @{
        "X-Api-Key" = "7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"
    }
    $response = Invoke-RestMethod -Uri "http://localhost:3005/api/sessions/default" -Headers $headers
    Write-Host "   Status: $($response.status)" -ForegroundColor Green
    if ($response.me) {
        Write-Host "   Phone: $($response.me.id)" -ForegroundColor Cyan
    }
} catch {
    Write-Host "   ERROR: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`nDone!" -ForegroundColor Green
