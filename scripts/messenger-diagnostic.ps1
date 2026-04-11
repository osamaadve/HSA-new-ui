# Meta Graph API Diagnostic Script
# Run: .\messenger-diagnostic.ps1

$GraphAPI = "https://graph.facebook.com/v19.0"

# =====================================================
# GLOBALAGENCY CREDENTIALS
# =====================================================
$GA = @{
    PAGE_ID = "918638918006665"
    PAGE_TOKEN = "EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"
    SYSTEM_TOKEN = "EAAh10D4WJJwBQxlHmOqIZC5aJ3QrLO6BtxJNskUk89YNYmNxejAJqMD3p4SdJ6uJj45ZASeu63bi2mqbxS1PsAAOeum6SPOzSYiGsqtDu4QUjyFmtssXpm3yhKM3X7rybqR2tK2wigDgczaEgoW32M3ofBXNR0j6g19ADa1oHN3Rp7fnUET7ZAuNm4obWUcpgZDZD"
    TEST_PSID = "26008570318802877"
}

# =====================================================
# TAIZ CREDENTIALS (WORKING)
# =====================================================
$TAIZ = @{
    PAGE_ID = "563983153476009"
    PAGE_TOKEN = "EAAhrVjxOkbwBQZBC2zkeBOIv0CorNvZCZBAxAAu2lgLyTeMU98ZChOPHz3ZByBQb6NHuWFmGthZAqQhvd1ipWL3wkrxsg9WANCrrZCnP6B4YdcPRMCV0WdSnjbgGvxicpJMmZAuQzZC9qZAKMZAXw7b2tRBlICmDrU7IL30VkC0wffmvQzxAZCrZBc6pZCZBUG1ZC3wZALjSv1p1KrWxbZBAZDZD"
    SYSTEM_TOKEN = "EAAhrVjxOkbwBQozyxA8EEhTXjeMw2s8K8x8Kx6T8ZBgrMfBPtPRbnRCBpk0q1tG9zjxjtHO3kZCQRFNkhJZC3NwMGbNQiTug8PDmStbMmPQdZB3Lv0ZCpgGtF89anZBcEApwZBIKvxYw8pXsq52y0LjZCOo1ulW8UeA7TYX3aEeToGBHH46z9m2s6ZAsaewgzV9G24hWOLAZDZD"
    TEST_PSID = "26314195484872131"
    APP_SECRET = "b85130f541864a339014732eeb427e78"
}

# =====================================================
# HELPER FUNCTIONS
# =====================================================
function Test-GraphAPI {
    param (
        [string]$Name,
        [string]$Url,
        [string]$Method = "GET",
        [string]$Body = $null
    )
    
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host "TEST: $Name" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "URL: $Url" -ForegroundColor Gray
    
    try {
        if ($Method -eq "POST" -and $Body) {
            $response = Invoke-RestMethod -Uri $Url -Method $Method -Body $Body -ContentType "application/json"
        } else {
            $response = Invoke-RestMethod -Uri $Url -Method $Method
        }
        Write-Host "SUCCESS:" -ForegroundColor Green
        $response | ConvertTo-Json -Depth 10
        return $response
    }
    catch {
        Write-Host "ERROR:" -ForegroundColor Red
        $errorBody = $_.ErrorDetails.Message
        if ($errorBody) {
            $errorBody | ConvertFrom-Json | ConvertTo-Json -Depth 10
        } else {
            Write-Host $_.Exception.Message
        }
        return $null
    }
}

# =====================================================
# RUN TESTS
# =====================================================
Write-Host @"

╔══════════════════════════════════════════════════════════════╗
║           META GRAPH API DIAGNOSTIC TESTS                    ║
║                                                              ║
║  Comparing: Globalagency (NOT WORKING) vs Taiz (WORKING)     ║
╚══════════════════════════════════════════════════════════════╝

"@ -ForegroundColor Yellow

# Check if Taiz credentials are filled
if ($TAIZ.PAGE_ID -eq "FILL_IN_TAIZ_PAGE_ID") {
    Write-Host "WARNING: Taiz credentials not filled in. Only running Globalagency tests." -ForegroundColor Yellow
    Write-Host "Edit this script and fill in the TAIZ credentials to compare both." -ForegroundColor Yellow
} else {
    Write-Host "Running tests for BOTH tenants for comparison..." -ForegroundColor Green
}

Write-Host "`n`n### GLOBALAGENCY TESTS ###" -ForegroundColor Magenta

# Test 1: Debug Page Token
$ga_debug_page = Test-GraphAPI `
    -Name "GA: Debug Page Token" `
    -Url "$GraphAPI/debug_token?input_token=$($GA.PAGE_TOKEN)&access_token=$($GA.PAGE_TOKEN)"

# Test 2: Debug System Token
$ga_debug_system = Test-GraphAPI `
    -Name "GA: Debug System Token" `
    -Url "$GraphAPI/debug_token?input_token=$($GA.SYSTEM_TOKEN)&access_token=$($GA.SYSTEM_TOKEN)"

# Test 3: Get Page Info
$ga_page_info = Test-GraphAPI `
    -Name "GA: Get Page Info" `
    -Url "$GraphAPI/$($GA.PAGE_ID)?fields=id,name,access_token,tasks&access_token=$($GA.PAGE_TOKEN)"

# Test 4: Get App Info
$ga_app_info = Test-GraphAPI `
    -Name "GA: Get App Info" `
    -Url "$GraphAPI/app?access_token=$($GA.PAGE_TOKEN)"

# Test 5: Get Conversations
$ga_conversations = Test-GraphAPI `
    -Name "GA: Get Conversations" `
    -Url "$GraphAPI/$($GA.PAGE_ID)/conversations?fields=id,participants,updated_time&limit=3&access_token=$($GA.PAGE_TOKEN)"

# Test 6: Get Subscribed Apps
$ga_subscribed = Test-GraphAPI `
    -Name "GA: Get Subscribed Apps" `
    -Url "$GraphAPI/$($GA.PAGE_ID)/subscribed_apps?access_token=$($GA.PAGE_TOKEN)"

# Test 7: Get Business Accounts (using System Token)
$ga_accounts = Test-GraphAPI `
    -Name "GA: Get Business Accounts (System Token)" `
    -Url "$GraphAPI/me/accounts?fields=id,name,tasks&access_token=$($GA.SYSTEM_TOKEN)"

# Test 8: Send Message (THE CRITICAL TEST)
Write-Host "`n" -NoNewline
Write-Host "CRITICAL TEST: Send Message" -ForegroundColor Red -BackgroundColor White
$sendBody = @{
    recipient = @{ id = $GA.TEST_PSID }
    message = @{ text = "PowerShell diagnostic test - $(Get-Date -Format 'HH:mm:ss')" }
    messaging_type = "RESPONSE"
} | ConvertTo-Json -Compress

$ga_send = Test-GraphAPI `
    -Name "GA: Send Message" `
    -Url "$GraphAPI/me/messages?access_token=$($GA.PAGE_TOKEN)" `
    -Method "POST" `
    -Body $sendBody

# =====================================================
# TAIZ TESTS (if credentials provided)
# =====================================================
if ($TAIZ.PAGE_ID -ne "FILL_IN_TAIZ_PAGE_ID") {
    Write-Host "`n`n### TAIZ TESTS ###" -ForegroundColor Magenta
    
    # Test 1: Debug Page Token
    $taiz_debug_page = Test-GraphAPI `
        -Name "TAIZ: Debug Page Token" `
        -Url "$GraphAPI/debug_token?input_token=$($TAIZ.PAGE_TOKEN)&access_token=$($TAIZ.PAGE_TOKEN)"

    # Test 2: Debug System Token
    $taiz_debug_system = Test-GraphAPI `
        -Name "TAIZ: Debug System Token" `
        -Url "$GraphAPI/debug_token?input_token=$($TAIZ.SYSTEM_TOKEN)&access_token=$($TAIZ.SYSTEM_TOKEN)"

    # Test 3: Get Page Info
    $taiz_page_info = Test-GraphAPI `
        -Name "TAIZ: Get Page Info" `
        -Url "$GraphAPI/$($TAIZ.PAGE_ID)?fields=id,name,access_token,tasks&access_token=$($TAIZ.PAGE_TOKEN)"

    # Test 4: Get App Info
    $taiz_app_info = Test-GraphAPI `
        -Name "TAIZ: Get App Info" `
        -Url "$GraphAPI/app?access_token=$($TAIZ.PAGE_TOKEN)"

    # Test 5: Get Conversations
    $taiz_conversations = Test-GraphAPI `
        -Name "TAIZ: Get Conversations" `
        -Url "$GraphAPI/$($TAIZ.PAGE_ID)/conversations?fields=id,participants,updated_time&limit=3&access_token=$($TAIZ.PAGE_TOKEN)"

    # Test 6: Get Subscribed Apps
    $taiz_subscribed = Test-GraphAPI `
        -Name "TAIZ: Get Subscribed Apps" `
        -Url "$GraphAPI/$($TAIZ.PAGE_ID)/subscribed_apps?access_token=$($TAIZ.PAGE_TOKEN)"

    # Test 7: Get Business Accounts
    $taiz_accounts = Test-GraphAPI `
        -Name "TAIZ: Get Business Accounts (System Token)" `
        -Url "$GraphAPI/me/accounts?fields=id,name,tasks&access_token=$($TAIZ.SYSTEM_TOKEN)"

    # Test 8: Send Message
    $sendBodyTaiz = @{
        recipient = @{ id = $TAIZ.TEST_PSID }
        message = @{ text = "PowerShell diagnostic test - $(Get-Date -Format 'HH:mm:ss')" }
        messaging_type = "RESPONSE"
    } | ConvertTo-Json -Compress

    $taiz_send = Test-GraphAPI `
        -Name "TAIZ: Send Message" `
        -Url "$GraphAPI/me/messages?access_token=$($TAIZ.PAGE_TOKEN)" `
        -Method "POST" `
        -Body $sendBodyTaiz
}

# =====================================================
# SUMMARY
# =====================================================
Write-Host @"

╔══════════════════════════════════════════════════════════════╗
║                      SUMMARY                                  ║
╚══════════════════════════════════════════════════════════════╝

"@ -ForegroundColor Yellow

Write-Host "GLOBALAGENCY Results:" -ForegroundColor Cyan
Write-Host "  App ID: $($ga_app_info.id)" -ForegroundColor White
Write-Host "  App Name: $($ga_app_info.name)" -ForegroundColor White
Write-Host "  Page Tasks: $($ga_page_info.tasks -join ', ')" -ForegroundColor White
Write-Host "  Token Type (Page): $($ga_debug_page.data.type)" -ForegroundColor White
Write-Host "  Token Type (System): $($ga_debug_system.data.type)" -ForegroundColor White
Write-Host "  Token Valid (Page): $($ga_debug_page.data.is_valid)" -ForegroundColor White
Write-Host "  Token Scopes (Page): $($ga_debug_page.data.scopes -join ', ')" -ForegroundColor White
Write-Host "  Subscribed Fields: $($ga_subscribed.data.subscribed_fields -join ', ')" -ForegroundColor White
Write-Host "  Send Message: $(if($ga_send.message_id){'SUCCESS'}else{'FAILED'})" -ForegroundColor $(if($ga_send.message_id){'Green'}else{'Red'})

if ($TAIZ.PAGE_ID -ne "FILL_IN_TAIZ_PAGE_ID") {
    Write-Host "`nTAIZ Results:" -ForegroundColor Cyan
    Write-Host "  App ID: $($taiz_app_info.id)" -ForegroundColor White
    Write-Host "  App Name: $($taiz_app_info.name)" -ForegroundColor White
    Write-Host "  Page Tasks: $($taiz_page_info.tasks -join ', ')" -ForegroundColor White
    Write-Host "  Token Type (Page): $($taiz_debug_page.data.type)" -ForegroundColor White
    Write-Host "  Token Type (System): $($taiz_debug_system.data.type)" -ForegroundColor White
    Write-Host "  Token Valid (Page): $($taiz_debug_page.data.is_valid)" -ForegroundColor White
    Write-Host "  Token Scopes (Page): $($taiz_debug_page.data.scopes -join ', ')" -ForegroundColor White
    Write-Host "  Subscribed Fields: $($taiz_subscribed.data.subscribed_fields -join ', ')" -ForegroundColor White
    Write-Host "  Send Message: $(if($taiz_send.message_id){'SUCCESS'}else{'FAILED'})" -ForegroundColor $(if($taiz_send.message_id){'Green'}else{'Red'})
}

Write-Host "`n`nDone! Copy the full output above and share for analysis." -ForegroundColor Green
