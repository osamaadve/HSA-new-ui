# Disable WAHA webhooks to stop 404 errors
$apiKey = "7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"
$headers = @{
    "X-Api-Key" = $apiKey
    "Content-Type" = "application/json"
}

Write-Host "Disabling WAHA webhooks..." -ForegroundColor Cyan

try {
    # Set empty webhooks array
    $body = @{
        webhooks = @()
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "http://localhost:3005/api/sessions/default" -Method PATCH -Headers $headers -Body $body
    Write-Host "✅ Webhooks disabled successfully!" -ForegroundColor Green
    Write-Host "Session config updated" -ForegroundColor Cyan
} catch {
    Write-Host "❌ Error: $($_.Exception.Message)" -ForegroundColor Red
}
