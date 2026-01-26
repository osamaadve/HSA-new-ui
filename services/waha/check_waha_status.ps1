# Quick WAHA Status Checker
# Verifies WAHA service, ngrok tunnel, and session status

Write-Host "`n🔍 WAHA Service Status Check" -ForegroundColor Cyan
Write-Host "================================`n" -ForegroundColor Cyan

# 1. Check Docker Container
Write-Host "1️⃣  Checking WAHA Docker container..." -ForegroundColor Yellow
try {
    $container = docker ps --filter "name=waha" --format "{{.Status}}"
    if ($container) {
        Write-Host "   ✅ WAHA container is running: $container" -ForegroundColor Green
    } else {
        Write-Host "   ❌ WAHA container is not running" -ForegroundColor Red
        Write-Host "   Run: docker compose up -d" -ForegroundColor Yellow
        exit 1
    }
} catch {
    Write-Host "   ❌ Docker not available or error occurred" -ForegroundColor Red
    exit 1
}

# 2. Check Ngrok Tunnel
Write-Host "`n2️⃣  Checking ngrok tunnel..." -ForegroundColor Yellow
try {
    $ngrokInfo = Invoke-RestMethod -Uri "http://localhost:4040/api/tunnels" -ErrorAction Stop
    $publicUrl = $ngrokInfo.tunnels[0].public_url
    Write-Host "   ✅ Ngrok tunnel active: $publicUrl" -ForegroundColor Green
} catch {
    Write-Host "   ❌ Ngrok tunnel not found" -ForegroundColor Red
    Write-Host "   Run: ngrok http 3005 --log=stdout" -ForegroundColor Yellow
    exit 1
}

# 3. Check WAHA API (Local)
Write-Host "`n3️⃣  Checking WAHA API (local)..." -ForegroundColor Yellow
try {
    $headers = @{
        "X-Api-Key" = "7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"
    }
    $response = Invoke-RestMethod -Uri "http://localhost:3005/api/sessions/default" -Headers $headers -ErrorAction Stop
    $status = $response.status
    
    if ($status -eq "WORKING") {
        Write-Host "   ✅ Session status: WORKING (Connected)" -ForegroundColor Green
        if ($response.me) {
            $phone = $response.me.id -replace "`@c.us", ""
            Write-Host "   📱 Phone: $phone" -ForegroundColor Cyan
        }
    }
    elseif ($status -eq "SCAN_QR_CODE") {
        Write-Host "   ⚠️  Session status: SCAN_QR_CODE (Needs QR scan)" -ForegroundColor Yellow
        Write-Host "   Open: http://localhost:3005/api/default/auth/qr" -ForegroundColor Cyan
    }
    elseif ($status -eq "STARTING") {
        Write-Host "   ⏳ Session status: STARTING (Please wait...)" -ForegroundColor Yellow
    }
    else {
        Write-Host "   ⚠️  Session status: $status" -ForegroundColor Yellow
    }
} catch {
    if ($_.Exception.Response.StatusCode -eq 404) {
        Write-Host "   ⚠️  Session not found - needs to be started" -ForegroundColor Yellow
        Write-Host "   Start session via admin panel or API" -ForegroundColor Cyan
    } else {
        Write-Host "   ❌ Error checking WAHA API: $($_.Exception.Message)" -ForegroundColor Red
    }
}

# 4. Check WAHA API (via Ngrok)
Write-Host "`n4️⃣  Checking WAHA API (via ngrok)..." -ForegroundColor Yellow
try {
    $headers = @{
        "X-Api-Key" = "7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"
        "ngrok-skip-browser-warning" = "true"
    }
    $response = Invoke-RestMethod -Uri "$publicUrl/api/sessions/default" -Headers $headers -ErrorAction Stop -TimeoutSec 10
    Write-Host "   ✅ Ngrok tunnel is accessible" -ForegroundColor Green
} catch {
    Write-Host "   ⚠️  Could not reach via ngrok (this is okay if session doesn't exist yet)" -ForegroundColor Yellow
}

# Summary
Write-Host "`n📊 Summary" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host "WAHA Local:     http://localhost:3005" -ForegroundColor White
Write-Host "WAHA Public:    $publicUrl" -ForegroundColor White
Write-Host "Ngrok Dashboard: http://localhost:4040" -ForegroundColor White
Write-Host "Admin Panel:    http://localhost:3000" -ForegroundColor White
Write-Host "`n💡 Next: Open admin panel -> Tenants -> Taiz -> Integrations tab" -ForegroundColor Yellow
