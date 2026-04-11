# Clear Next.js build cache and restart dev server
# Use this if you experience styling or build issues

Write-Host "🧹 Clearing Next.js build cache..." -ForegroundColor Cyan

# Stop any running node processes
Write-Host "  ► Stopping running dev servers..." -ForegroundColor Gray
Stop-Process -Name "node" -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

# Remove .next directory
Write-Host "  ► Removing .next directory..." -ForegroundColor Gray
if (Test-Path ".next") {
    Remove-Item -Path ".next" -Recurse -Force
    Write-Host "    ✓ Removed .next" -ForegroundColor Green
}

# Remove TypeScript build info
Write-Host "  ► Removing TypeScript build cache..." -ForegroundColor Gray
if (Test-Path "tsconfig.tsbuildinfo") {
    Remove-Item -Path "tsconfig.tsbuildinfo" -Force
    Write-Host "    ✓ Removed tsconfig.tsbuildinfo" -ForegroundColor Green
}

# Remove node_modules cache if it exists
if (Test-Path "node_modules/.cache") {
    Write-Host "  ► Removing node_modules cache..." -ForegroundColor Gray
    Remove-Item -Path "node_modules/.cache" -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "    ✓ Removed node_modules/.cache" -ForegroundColor Green
}

Write-Host ""
Write-Host "✅ Cache cleared successfully!" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "  1. Run: npm run dev" -ForegroundColor Cyan
Write-Host "  2. Wait for 'Ready' message" -ForegroundColor Cyan
Write-Host "  3. Open browser with: .\open-browser.ps1" -ForegroundColor Cyan
Write-Host "  4. Or press Ctrl+Shift+R in your browser" -ForegroundColor Cyan
