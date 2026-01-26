# Restart WAHA Session
$apiKey = "7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"
$headers = @{
    "X-Api-Key" = $apiKey
    "Content-Type" = "application/json"
}

Write-Host "Restarting WAHA session..." -ForegroundColor Cyan

# Stop the session first
try {
    Invoke-RestMethod -Uri "http://localhost:3005/api/sessions/default/stop" -Method POST -Headers $headers
    Write-Host "Session stopped" -ForegroundColor Yellow
    Start-Sleep -Seconds 2
} catch {
    Write-Host "Could not stop (might not be running): $($_.Exception.Message)" -ForegroundColor Yellow
}

# Start the session
try {
    $body = @{
        name = "default"
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "http://localhost:3005/api/sessions/start" -Method POST -Headers $headers -Body $body
    Write-Host "Session started!" -ForegroundColor Green
    Write-Host "Status: $($response.status)" -ForegroundColor Cyan
    
    if ($response.status -eq "SCAN_QR_CODE") {
        Write-Host "`nQR Code needed! Open one of:" -ForegroundColor Yellow
        Write-Host "  Local:  http://localhost:3005/api/default/auth/qr" -ForegroundColor White
        Write-Host "  Public: https://unfamiliar-georgeanna-supervenient.ngrok-free.dev/api/default/auth/qr" -ForegroundColor White
    }
} catch {
    Write-Host "Error starting session: $($_.Exception.Message)" -ForegroundColor Red
}
