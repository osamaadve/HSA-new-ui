# Open browser with cache disabled for development
# This prevents CSS caching issues during development

$url = "http://localhost:3000"

Write-Host "Opening browser with cache disabled..." -ForegroundColor Green
Write-Host "URL: $url" -ForegroundColor Cyan

# Try Chrome first, then Edge, then default browser
if (Get-Command chrome -ErrorAction SilentlyContinue) {
    Start-Process chrome.exe "$url" -ArgumentList "--disable-cache", "--disable-application-cache", "--disable-offline-load-stale-cache", "--disk-cache-size=0"
    Write-Host "✓ Opened in Chrome (cache disabled)" -ForegroundColor Green
}
elseif (Get-Command msedge -ErrorAction SilentlyContinue) {
    Start-Process msedge.exe "$url" -ArgumentList "--disable-cache", "--disable-application-cache", "--disk-cache-size=0"
    Write-Host "✓ Opened in Edge (cache disabled)" -ForegroundColor Green
}
else {
    Start-Process $url
    Write-Host "⚠ Opened in default browser - Press Ctrl+Shift+R to hard refresh" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Tips:" -ForegroundColor Yellow
Write-Host "  - Press Ctrl+Shift+R for hard refresh" -ForegroundColor Gray
Write-Host "  - Press F12 > Network > Disable cache (for persistent cache disabling)" -ForegroundColor Gray
