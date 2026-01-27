# PowerShell script to automatically update WAHA ngrok URL in Supabase
# Usage: .\update_ngrok_url.ps1 -Tenant "taiz"

param(
    [Parameter(Mandatory=$true)]
    [ValidateSet("taiz", "nojomarwa")]
    [string]$Tenant
)

Write-Host "🔍 Fetching current ngrok URL..." -ForegroundColor Cyan

# Wait a moment for ngrok to fully start
Start-Sleep -Seconds 2

# Get the ngrok public URL
try {
    $ngrokUrl = (Invoke-RestMethod -Uri "http://localhost:4040/api/tunnels").tunnels[0].public_url
    Write-Host "✅ Ngrok URL: $ngrokUrl" -ForegroundColor Green
} catch {
    Write-Host "❌ Failed to get ngrok URL. Is ngrok running?" -ForegroundColor Red
    Write-Host "   Run: ngrok http 3005 --log=stdout" -ForegroundColor Yellow
    exit 1
}

# Generate SQL update script
$schemaName = "tenant_$Tenant"
$sqlFile = "..\..\update_waha_${Tenant}_auto.sql"

$sqlContent = @"
-- Auto-generated WAHA configuration update for $schemaName
-- Generated at: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
-- Ngrok URL: $ngrokUrl

UPDATE ${schemaName}.messaging_channels
SET 
    config = jsonb_set(
        jsonb_set(
            COALESCE(config, '{}'::jsonb),
            '{waha_server_url}',
            '"$ngrokUrl"'::jsonb
        ),
        '{waha_api_key}',
        '"7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"'::jsonb
    ),
    provider_type = 'waha',
    session_name = 'default',
    is_enabled = true,
    updated_at = now()
WHERE channel_type = 'whatsapp';

-- Verify the update
SELECT 
    config->>'waha_server_url' as waha_url,
    session_name,
    is_enabled,
    updated_at
FROM ${schemaName}.messaging_channels
WHERE channel_type = 'whatsapp';
"@

# Save SQL file
$sqlContent | Out-File -FilePath $sqlFile -Encoding UTF8
Write-Host "✅ SQL file generated: $sqlFile" -ForegroundColor Green

# Display instructions
Write-Host "`n📋 Next steps:" -ForegroundColor Cyan
Write-Host "1. Open Supabase SQL Editor: https://supabase.com/dashboard/project/qgzptpenxndjcsekrbur/sql" -ForegroundColor White
Write-Host "2. Copy and run the SQL from: $sqlFile" -ForegroundColor White
Write-Host "3. Refresh your admin panel to see WhatsApp connected" -ForegroundColor White

# Optional: Copy to clipboard if available
if (Get-Command Set-Clipboard -ErrorAction SilentlyContinue) {
    $sqlContent | Set-Clipboard
    Write-Host "`n✅ SQL copied to clipboard!" -ForegroundColor Green
}

Write-Host "`n🔗 Ngrok URL: $ngrokUrl" -ForegroundColor Yellow
