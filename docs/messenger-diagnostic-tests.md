# Meta Graph API Diagnostic Tests

## Credentials Reference

### Globalagency (NOT WORKING)
```
PAGE_ID=918638918006665
PAGE_NAME=Global Agency - جلوبال اجنسي
PAGE_ACCESS_TOKEN=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct
SYSTEM_USER_TOKEN=EAAh10D4WJJwBQxlHmOqIZC5aJ3QrLO6BtxJNskUk89YNYmNxejAJqMD3p4SdJ6uJj45ZASeu63bi2mqbxS1PsAAOeum6SPOzSYiGsqtDu4QUjyFmtssXpm3yhKM3X7rybqR2tK2wigDgczaEgoW32M3ofBXNR0j6g19ADa1oHN3Rp7fnUET7ZAuNm4obWUcpgZDZD
APP_SECRET=65f9482c0bc30a06db671137404e44e8
```

### Taiz (WORKING)
```
PAGE_ID=[FILL_IN_TAIZ_PAGE_ID]
PAGE_NAME=[FILL_IN_TAIZ_PAGE_NAME]
PAGE_ACCESS_TOKEN=[FILL_IN_TAIZ_PAGE_ACCESS_TOKEN]
SYSTEM_USER_TOKEN=[FILL_IN_TAIZ_SYSTEM_USER_TOKEN]
APP_SECRET=[FILL_IN_TAIZ_APP_SECRET]
```

---

## TEST 1: Debug Token (Check Token Permissions & Validity)

This reveals which permissions the token has and its expiration.

### Globalagency - Page Access Token
```bash
curl -X GET "https://graph.facebook.com/v19.0/debug_token?input_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct&access_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"
```

### Globalagency - System User Token
```bash
curl -X GET "https://graph.facebook.com/v19.0/debug_token?input_token=EAAh10D4WJJwBQxlHmOqIZC5aJ3QrLO6BtxJNskUk89YNYmNxejAJqMD3p4SdJ6uJj45ZASeu63bi2mqbxS1PsAAOeum6SPOzSYiGsqtDu4QUjyFmtssXpm3yhKM3X7rybqR2tK2wigDgczaEgoW32M3ofBXNR0j6g19ADa1oHN3Rp7fnUET7ZAuNm4obWUcpgZDZD&access_token=EAAh10D4WJJwBQxlHmOqIZC5aJ3QrLO6BtxJNskUk89YNYmNxejAJqMD3p4SdJ6uJj45ZASeu63bi2mqbxS1PsAAOeum6SPOzSYiGsqtDu4QUjyFmtssXpm3yhKM3X7rybqR2tK2wigDgczaEgoW32M3ofBXNR0j6g19ADa1oHN3Rp7fnUET7ZAuNm4obWUcpgZDZD"
```

### Taiz - Page Access Token
```bash
curl -X GET "https://graph.facebook.com/v19.0/debug_token?input_token=[TAIZ_PAGE_ACCESS_TOKEN]&access_token=[TAIZ_PAGE_ACCESS_TOKEN]"
```

### Taiz - System User Token
```bash
curl -X GET "https://graph.facebook.com/v19.0/debug_token?input_token=[TAIZ_SYSTEM_USER_TOKEN]&access_token=[TAIZ_SYSTEM_USER_TOKEN]"
```

**EXPECTED OUTPUT - Look for:**
- `data.app_id` - Which app owns this token?
- `data.type` - "PAGE" or "USER" or "SYSTEM_USER"?
- `data.is_valid` - Is the token valid?
- `data.expires_at` - When does it expire? (0 = never)
- `data.scopes` - List of granted permissions (CRITICAL!)
- `data.granular_scopes` - Page-specific permissions

---

## TEST 2: Get Page Info (Basic Access Check)

### Globalagency
```bash
curl -X GET "https://graph.facebook.com/v19.0/918638918006665?fields=id,name,access_token,tasks&access_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"
```

### Taiz
```bash
curl -X GET "https://graph.facebook.com/v19.0/[TAIZ_PAGE_ID]?fields=id,name,access_token,tasks&access_token=[TAIZ_PAGE_ACCESS_TOKEN]"
```

**EXPECTED OUTPUT - Look for:**
- `tasks` array - Should include "MESSAGING" if pages_messaging is granted
- `access_token` - If returned, the token can manage this page

---

## TEST 3: Get App Info (Check App Mode)

### Globalagency
```bash
curl -X GET "https://graph.facebook.com/v19.0/app?access_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"
```

### Taiz
```bash
curl -X GET "https://graph.facebook.com/v19.0/app?access_token=[TAIZ_PAGE_ACCESS_TOKEN]"
```

**EXPECTED OUTPUT - Look for:**
- `id` - App ID
- `name` - App name
- Compare if both apps are the same or different

---

## TEST 4: Check Page Conversations Access

### Globalagency
```bash
curl -X GET "https://graph.facebook.com/v19.0/918638918006665/conversations?fields=id,participants,updated_time&access_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"
```

### Taiz
```bash
curl -X GET "https://graph.facebook.com/v19.0/[TAIZ_PAGE_ID]/conversations?fields=id,participants,updated_time&access_token=[TAIZ_PAGE_ACCESS_TOKEN]"
```

**EXPECTED OUTPUT:**
- Should return list of conversations
- If error, check the error code and message

---

## TEST 5: Check Subscribed Apps (Webhook Subscription)

### Globalagency
```bash
curl -X GET "https://graph.facebook.com/v19.0/918638918006665/subscribed_apps?access_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"
```

### Taiz
```bash
curl -X GET "https://graph.facebook.com/v19.0/[TAIZ_PAGE_ID]/subscribed_apps?access_token=[TAIZ_PAGE_ACCESS_TOKEN]"
```

**EXPECTED OUTPUT - Look for:**
- `subscribed_fields` - Should include "messages", "messaging_postbacks", etc.
- `id` - The app ID subscribed to this page

---

## TEST 6: Send Message Test (THE CRITICAL TEST)

**⚠️ Use a PSID of someone who has messaged your page before**

### Globalagency - Send to the user who got error
```bash
curl -X POST "https://graph.facebook.com/v19.0/me/messages" \
  -H "Content-Type: application/json" \
  -d '{
    "recipient": {"id": "26008570318802877"},
    "message": {"text": "Test from API diagnostic"},
    "messaging_type": "RESPONSE"
  }' \
  --data-urlencode "access_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"
```

**Alternative format (URL-encoded):**
```bash
curl -X POST "https://graph.facebook.com/v19.0/me/messages?access_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct" \
  -H "Content-Type: application/json" \
  -d '{"recipient":{"id":"26008570318802877"},"message":{"text":"Test from API diagnostic"},"messaging_type":"RESPONSE"}'
```

### Taiz - Send to a user who messaged Taiz
```bash
curl -X POST "https://graph.facebook.com/v19.0/me/messages?access_token=[TAIZ_PAGE_ACCESS_TOKEN]" \
  -H "Content-Type: application/json" \
  -d '{"recipient":{"id":"26314195484872131"},"message":{"text":"Test from API diagnostic"},"messaging_type":"RESPONSE"}'
```

**EXPECTED OUTPUT:**
- Success: `{"recipient_id":"...","message_id":"..."}`
- Error Code 10: pages_messaging permission issue
- Error Code 190: Token issue
- Error Code 200: Permission denied

---

## TEST 7: Check Page Token Type (NPE vs Classic)

### Globalagency
```bash
curl -X GET "https://graph.facebook.com/v19.0/918638918006665?fields=id,name,new_like_count,is_published,verification_status,page_token&access_token=EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"
```

### Taiz
```bash
curl -X GET "https://graph.facebook.com/v19.0/[TAIZ_PAGE_ID]?fields=id,name,new_like_count,is_published,verification_status,page_token&access_token=[TAIZ_PAGE_ACCESS_TOKEN]"
```

---

## TEST 8: Get Business Account Info

### Globalagency
```bash
curl -X GET "https://graph.facebook.com/v19.0/me/accounts?fields=id,name,access_token,tasks,instagram_business_account&access_token=EAAh10D4WJJwBQxlHmOqIZC5aJ3QrLO6BtxJNskUk89YNYmNxejAJqMD3p4SdJ6uJj45ZASeu63bi2mqbxS1PsAAOeum6SPOzSYiGsqtDu4QUjyFmtssXpm3yhKM3X7rybqR2tK2wigDgczaEgoW32M3ofBXNR0j6g19ADa1oHN3Rp7fnUET7ZAuNm4obWUcpgZDZD"
```

### Taiz
```bash
curl -X GET "https://graph.facebook.com/v19.0/me/accounts?fields=id,name,access_token,tasks,instagram_business_account&access_token=[TAIZ_SYSTEM_USER_TOKEN]"
```

**EXPECTED OUTPUT - Look for:**
- `tasks` array for each page - Must include "MESSAGING"

---

## Postman Collection

Import this JSON into Postman:

```json
{
  "info": {
    "name": "Meta Messenger Diagnostic",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "variable": [
    {"key": "GA_PAGE_ID", "value": "918638918006665"},
    {"key": "GA_PAGE_TOKEN", "value": "EAAh10D4WJJwBQ6L9zqycRl2ZAbLG7kPuC70ZA40jevbQlxcgjR8fuTVvUZBw8UP6xKYQVdiN8mt8K4SJBjo8H968NOIeBlv4oLB5pzw5KsNy41FybNxrIlZAUWRZB0v8YQX62w9S2SvUgLiyBzD0YU9RUgwYoUhZBylQGx1ofyq9wFQmLYp0Ju63ZAFiFN7Afgrolct"},
    {"key": "GA_SYSTEM_TOKEN", "value": "EAAh10D4WJJwBQxlHmOqIZC5aJ3QrLO6BtxJNskUk89YNYmNxejAJqMD3p4SdJ6uJj45ZASeu63bi2mqbxS1PsAAOeum6SPOzSYiGsqtDu4QUjyFmtssXpm3yhKM3X7rybqR2tK2wigDgczaEgoW32M3ofBXNR0j6g19ADa1oHN3Rp7fnUET7ZAuNm4obWUcpgZDZD"},
    {"key": "TAIZ_PAGE_ID", "value": "FILL_IN"},
    {"key": "TAIZ_PAGE_TOKEN", "value": "FILL_IN"},
    {"key": "TAIZ_SYSTEM_TOKEN", "value": "FILL_IN"},
    {"key": "graph_url", "value": "https://graph.facebook.com/v19.0"}
  ],
  "item": [
    {
      "name": "1. GA - Debug Page Token",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/debug_token?input_token={{GA_PAGE_TOKEN}}&access_token={{GA_PAGE_TOKEN}}"
      }
    },
    {
      "name": "2. GA - Debug System Token",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/debug_token?input_token={{GA_SYSTEM_TOKEN}}&access_token={{GA_SYSTEM_TOKEN}}"
      }
    },
    {
      "name": "3. GA - Get Page Info",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/{{GA_PAGE_ID}}?fields=id,name,access_token,tasks&access_token={{GA_PAGE_TOKEN}}"
      }
    },
    {
      "name": "4. GA - Get App Info",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/app?access_token={{GA_PAGE_TOKEN}}"
      }
    },
    {
      "name": "5. GA - Get Conversations",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/{{GA_PAGE_ID}}/conversations?fields=id,participants,updated_time&access_token={{GA_PAGE_TOKEN}}"
      }
    },
    {
      "name": "6. GA - Get Subscribed Apps",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/{{GA_PAGE_ID}}/subscribed_apps?access_token={{GA_PAGE_TOKEN}}"
      }
    },
    {
      "name": "7. GA - Send Message Test",
      "request": {
        "method": "POST",
        "url": "{{graph_url}}/me/messages?access_token={{GA_PAGE_TOKEN}}",
        "header": [{"key": "Content-Type", "value": "application/json"}],
        "body": {
          "mode": "raw",
          "raw": "{\"recipient\":{\"id\":\"26008570318802877\"},\"message\":{\"text\":\"Postman diagnostic test\"},\"messaging_type\":\"RESPONSE\"}"
        }
      }
    },
    {
      "name": "8. GA - Get Business Accounts",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/me/accounts?fields=id,name,access_token,tasks&access_token={{GA_SYSTEM_TOKEN}}"
      }
    },
    {
      "name": "9. TAIZ - Debug Page Token",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/debug_token?input_token={{TAIZ_PAGE_TOKEN}}&access_token={{TAIZ_PAGE_TOKEN}}"
      }
    },
    {
      "name": "10. TAIZ - Debug System Token",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/debug_token?input_token={{TAIZ_SYSTEM_TOKEN}}&access_token={{TAIZ_SYSTEM_TOKEN}}"
      }
    },
    {
      "name": "11. TAIZ - Get Page Info",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/{{TAIZ_PAGE_ID}}?fields=id,name,access_token,tasks&access_token={{TAIZ_PAGE_TOKEN}}"
      }
    },
    {
      "name": "12. TAIZ - Get App Info",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/app?access_token={{TAIZ_PAGE_TOKEN}}"
      }
    },
    {
      "name": "13. TAIZ - Get Conversations",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/{{TAIZ_PAGE_ID}}/conversations?fields=id,participants,updated_time&access_token={{TAIZ_PAGE_TOKEN}}"
      }
    },
    {
      "name": "14. TAIZ - Get Subscribed Apps",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/{{TAIZ_PAGE_ID}}/subscribed_apps?access_token={{TAIZ_PAGE_TOKEN}}"
      }
    },
    {
      "name": "15. TAIZ - Send Message Test",
      "request": {
        "method": "POST",
        "url": "{{graph_url}}/me/messages?access_token={{TAIZ_PAGE_TOKEN}}",
        "header": [{"key": "Content-Type", "value": "application/json"}],
        "body": {
          "mode": "raw",
          "raw": "{\"recipient\":{\"id\":\"26314195484872131\"},\"message\":{\"text\":\"Postman diagnostic test\"},\"messaging_type\":\"RESPONSE\"}"
        }
      }
    },
    {
      "name": "16. TAIZ - Get Business Accounts",
      "request": {
        "method": "GET",
        "url": "{{graph_url}}/me/accounts?fields=id,name,access_token,tasks&access_token={{TAIZ_SYSTEM_TOKEN}}"
      }
    }
  ]
}
```

---

## Results Template

Please fill in the results:

### TEST 1: Debug Token Results

| Field | Globalagency PAGE | Globalagency SYSTEM | Taiz PAGE | Taiz SYSTEM |
|-------|-------------------|---------------------|-----------|-------------|
| app_id | | | | |
| type | | | | |
| is_valid | | | | |
| expires_at | | | | |
| scopes (list all) | | | | |
| granular_scopes | | | | |

### TEST 2: Page Info Results

| Field | Globalagency | Taiz |
|-------|--------------|------|
| id | | |
| name | | |
| tasks | | |
| access_token returned? | | |

### TEST 3: App Info Results

| Field | Globalagency | Taiz |
|-------|--------------|------|
| id | | |
| name | | |

### TEST 4: Conversations Results

| Field | Globalagency | Taiz |
|-------|--------------|------|
| Success? | | |
| Error code (if any) | | |
| Conversations count | | |

### TEST 5: Subscribed Apps Results

| Field | Globalagency | Taiz |
|-------|--------------|------|
| App ID | | |
| subscribed_fields | | |

### TEST 6: Send Message Results (CRITICAL)

| Field | Globalagency | Taiz |
|-------|--------------|------|
| Success? | | |
| Error code | | |
| Error message | | |
| recipient_id | | |
| message_id | | |

### TEST 7: Business Accounts Results

| Field | Globalagency | Taiz |
|-------|--------------|------|
| Pages listed | | |
| Tasks per page | | |

---

## Key Differences to Look For

1. **Token Scopes** - Does one have more scopes than the other?
2. **App ID** - Are they using different apps?
3. **Token Type** - PAGE vs USER vs SYSTEM_USER
4. **Tasks Array** - Does one include "MESSAGING" and the other doesn't?
5. **Subscribed Fields** - Different webhook subscriptions?
6. **Granular Scopes** - Page-specific permission differences?
