# Threat Detection Channel Integration Report

## Cybersecurity Ticketing Channel for HSA Platform

**Date:** April 3, 2026  
**Status:** Proposal & Architecture Design  
**Scope:** New `threat_detection` channel integration into the existing multi-channel webhook & ticketing system

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Current System Architecture Review](#2-current-system-architecture-review)
3. [Open-Source Threat Detection Software Options](#3-open-source-threat-detection-software-options)
4. [Recommended Architecture: Wazuh + Custom Webhook](#4-recommended-architecture)
5. [Visual System Flow](#5-visual-system-flow)
6. [Detailed Implementation Plan](#6-detailed-implementation-plan)
7. [Database Changes](#7-database-changes)
8. [Edge Function: `threat-detection-webhook`](#8-edge-function-threat-detection-webhook)
9. [Channel Type System Changes](#9-channel-type-system-changes)
10. [Threat-Specific Ticket Categories Template](#10-threat-specific-ticket-categories-template)
11. [Client Agent Options](#11-client-agent-options)
12. [Admin UI Changes](#12-admin-ui-changes)
13. [Security Considerations](#13-security-considerations)
14. [Rollout Plan & Phases](#14-rollout-plan--phases)
15. [Open Questions](#15-open-questions)
16. [Remote Access & Device Control Integration](#16-remote-access--device-control-integration)
17. [Open-Source Remote Access Software Options](#17-open-source-remote-access-software-options)
18. [Recommended Remote Access Architecture: MeshCentral](#18-recommended-remote-access-architecture-meshcentral)
19. [Remote Access Visual Flow & UI Integration](#19-remote-access-visual-flow--ui-integration)
20. [Remote Access Implementation Plan](#20-remote-access-implementation-plan)
21. [Client Device Requirements](#21-client-device-requirements)
22. [Access Model, Consent & How Remote Access Works](#22-access-model-consent--how-remote-access-works)

---

## 1. Executive Summary

This report outlines the integration of a new **Threat Detection** channel into the HSA platform's existing multi-channel ticketing system. The channel will:

- **Receive security logs** from client-side endpoint detection agents (Windows/Mac)
- **Auto-create tickets** when threats are detected, categorized under cybersecurity-specific ticket categories
- **Assign tickets** to the appropriate security team/category using the existing `auto-assignment` and SLA management infrastructure
- **Leverage existing patterns** from WhatsApp, Telegram, Messenger, Instagram, and TikTok webhook channels

The integration follows the **exact same architectural patterns** already established in the codebase:

- Supabase Edge Function webhook receiver
- `messaging_channels` table configuration per tenant
- Provider abstraction for multiple threat detection backends
- Ticket creation via `create_ticket` RPC with category/priority mapping
- SLA management and auto-assignment

---

## 2. Current System Architecture Review

### 2.1 Existing Channel Pattern

Every channel in the system follows this flow:

```
External Source → Webhook Edge Function → Tenant Resolution → Contact/Device Resolution
    → Session Management → AI Chat RAG (optional) → Ticket Creation → Auto-Assignment → SLA
```

### 2.2 Key Components Analyzed

| Component              | File                            | Role                                                                                                    |
| ---------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Channel Types**      | `_shared/channel-types.ts`      | Defines `ChannelType` union, `ChannelCategory`, characteristics                                         |
| **WhatsApp Webhook**   | `whatsapp-webhook/index.ts`     | Reference implementation: signature verification, dedup, async processing, ticket creation              |
| **Telegram Webhook**   | `telegram-webhook/index.ts`     | Tenant ID via URL param, secret token verification                                                      |
| **AI Chat RAG**        | `ai-chat-rag/index.ts`          | Conversation AI, ticket analysis with category matching, problem detection                              |
| **Auto-Assignment**    | `auto-assignment/index.ts`      | Round-robin, load-balanced, skill-based assignment                                                      |
| **SLA Management**     | `sla-management/index.ts`       | Deadline calculation, breach detection, escalation                                                      |
| **Realtime Broadcast** | `_shared/realtime-broadcast.ts` | Real-time UI updates for new messages/alerts                                                            |
| **Messaging Channels** | `{schema}.messaging_channels`   | Per-tenant channel config: `channel_type`, `provider_type`, `config`, `webhook_secret`, `auth_settings` |
| **Tickets**            | `{schema}.tickets`              | `category_id`, `priority_id`, `source`, `metadata`, `status`                                            |
| **Categories**         | `{schema}.ticket_categories`    | Hierarchical parent/child, `default_team_id`, `default_priority_id`                                     |
| **Priorities**         | `{schema}.ticket_priorities`    | `level`, `response_time_hours`, `resolution_time_hours`                                                 |

### 2.3 Ticket Creation Flow (Current)

From the WhatsApp webhook, tickets are created via:

1. **AI-suggested tickets** — `ai-chat-rag` analyzes conversation, returns `ticket_suggestion` with `category_id`, `priority_id`
2. **Escalation tickets** — Created on AI failure via `createEscalationTicket()`
3. **Both use** `create_ticket` RPC with `p_tenant_id`, `p_ticket_data`, `p_user_id`

The threat detection channel will use **path #2 style** (direct ticket creation without AI conversation), since security alerts are machine-generated, not conversational.

---

## 3. Open-Source Threat Detection Software Options

### 3.1 Option A: Wazuh (RECOMMENDED)

| Attribute              | Details                                                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | Open-source XDR / SIEM platform                                                                                                          |
| **License**            | GPLv2                                                                                                                                    |
| **Agents**             | Windows, macOS, Linux native agents                                                                                                      |
| **Architecture**       | Agent → Manager → Indexer (ELK/OpenSearch)                                                                                               |
| **Webhook Support**    | Built-in Integrator module with custom webhook support                                                                                   |
| **Alert Format**       | JSON with rule ID, level, description, agent info, MITRE ATT&CK mapping                                                                  |
| **Key Features**       | File integrity monitoring, malware detection, vulnerability scanning, log analysis, rootkit detection, compliance (PCI-DSS, HIPAA, GDPR) |
| **Custom Integration** | Python scripts in `/var/ossec/integrations/` can forward alerts to any webhook URL                                                       |
| **Maturity**           | 20M+ downloads, 10k+ GitHub stars, active development                                                                                    |

**Why Wazuh is the best fit:**

- Native agents for Windows & macOS — no custom agent development needed
- Built-in custom integration module sends JSON alerts to any webhook URL (our Edge Function)
- Alert JSON structure includes `rule.level`, `rule.description`, `agent.name`, `agent.id`, MITRE ATT&CK mappings — perfect for ticket categorization
- Configurable alert levels (1-15) allow filtering which alerts create tickets
- Already supports integration with Slack, PagerDuty, VirusTotal — our webhook is just another integration

**Wazuh Alert JSON Example:**

```json
{
  "timestamp": "2026-04-03T15:30:00.000+0000",
  "rule": {
    "level": 12,
    "description": "Possible ransomware activity detected",
    "id": "87105",
    "mitre": {
      "tactic": ["Impact"],
      "id": ["T1486"],
      "technique": ["Data Encrypted for Impact"]
    },
    "groups": ["ransomware", "malware"]
  },
  "agent": {
    "id": "003",
    "name": "DESKTOP-CLIENT01",
    "ip": "192.168.1.50"
  },
  "syscheck": {
    "path": "C:\\Users\\admin\\Documents\\important.docx.encrypted",
    "event": "modified"
  },
  "data": {
    "win": {
      "eventdata": {
        "processName": "suspicious.exe",
        "processId": "4582"
      }
    }
  },
  "location": "syscheck",
  "full_log": "File 'C:\\Users\\admin\\Documents\\important.docx.encrypted' modified"
}
```

### 3.2 Option B: OSSEC (Legacy Alternative)

| Attribute   | Details                                                  |
| ----------- | -------------------------------------------------------- |
| **Type**    | Host-based intrusion detection (HIDS)                    |
| **License** | GPLv2                                                    |
| **Agents**  | Windows, macOS, Linux                                    |
| **Webhook** | Requires custom scripting via `active-response`          |
| **Status**  | Wazuh is the modern fork of OSSEC with far more features |

**Verdict:** Use Wazuh instead — it's the evolved version of OSSEC with better API support.

### 3.3 Option C: OpenEDR / Comodo EDR

| Attribute   | Details                                  |
| ----------- | ---------------------------------------- |
| **Type**    | Full EDR with MITRE ATT&CK visibility    |
| **License** | Open source (Xcitium)                    |
| **Agents**  | Windows primarily                        |
| **Webhook** | Limited — requires custom export scripts |
| **Status**  | Less mature than Wazuh, Windows-focused  |

**Verdict:** Viable for Windows-only environments but lacks Wazuh's webhook integration maturity.

### 3.4 Option D: CrowdSec

| Attribute   | Details                                                                     |
| ----------- | --------------------------------------------------------------------------- |
| **Type**    | Collaborative security engine (network/IP-focused)                          |
| **License** | MIT                                                                         |
| **Agents**  | Linux, Windows, macOS                                                       |
| **Webhook** | HTTP notification plugin available                                          |
| **Focus**   | Network-level threats (brute force, scanning, DDoS) — less endpoint-focused |

**Verdict:** Good complement to Wazuh for network threats, but not a standalone endpoint solution.

### 3.5 Option E: Custom Python Agent (Build Our Own)

| Attribute      | Details                                                                |
| -------------- | ---------------------------------------------------------------------- |
| **Type**       | Lightweight custom agent                                               |
| **Tech Stack** | Python + PyInstaller (exe), or Tauri/Electron for GUI                  |
| **Features**   | File integrity, process monitoring, log collection, webhook forwarding |
| **Pros**       | Full control, lightweight, sends directly to our webhook               |
| **Cons**       | Significant development effort, no community rules/signatures          |

**Verdict:** Only recommended as a **lightweight companion** to Wazuh, not a replacement. Could serve as a simplified "HSA Security Agent" that wraps Wazuh alerts or provides a basic monitoring layer for smaller clients.

### 3.6 Recommendation Matrix

| Criteria                 | Wazuh      | OSSEC     | OpenEDR         | CrowdSec  | Custom Python |
| ------------------------ | ---------- | --------- | --------------- | --------- | ------------- |
| Windows + Mac agents     | ✅         | ✅        | ⚠️ Windows only | ✅        | ✅            |
| Built-in webhook         | ✅ Native  | ❌ Manual | ❌ Manual       | ✅ Plugin | ✅ Direct     |
| Threat detection quality | ⭐⭐⭐⭐⭐ | ⭐⭐⭐    | ⭐⭐⭐⭐        | ⭐⭐⭐    | ⭐⭐          |
| MITRE ATT&CK mapping     | ✅         | ❌        | ✅              | ❌        | ❌            |
| Compliance support       | ✅         | ⚠️        | ❌              | ❌        | ❌            |
| Community & support      | ⭐⭐⭐⭐⭐ | ⭐⭐      | ⭐⭐            | ⭐⭐⭐    | N/A           |
| Development effort       | Low        | Medium    | Medium          | Low       | High          |
| **Overall Score**        | **9/10**   | **5/10**  | **6/10**        | **6/10**  | **4/10**      |

**Primary Recommendation: Wazuh** with optional custom lightweight Python agent for simplified deployments.

---

## 4. Recommended Architecture

### 4.1 Integration Model: Wazuh → HSA Webhook

```
┌─────────────────────────────────────────────────────────────────────┐
│                      CLIENT ENVIRONMENT                              │
│                                                                      │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐          │
│  │  Windows PC   │    │   Mac Device  │    │  Linux Server │          │
│  │ Wazuh Agent   │    │ Wazuh Agent   │    │ Wazuh Agent   │          │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘          │
│         │                    │                    │                   │
│         └────────────────────┼────────────────────┘                  │
│                              │                                       │
│                    ┌─────────▼──────────┐                           │
│                    │   Wazuh Manager     │                           │
│                    │   (On-Prem/Cloud)   │                           │
│                    │                     │                           │
│                    │ ┌─────────────────┐ │                           │
│                    │ │ Integrator      │ │                           │
│                    │ │ Module          │ │                           │
│                    │ │ (Custom Script) │ │                           │
│                    │ └────────┬────────┘ │                           │
│                    └──────────┼──────────┘                           │
│                               │                                      │
└───────────────────────────────┼──────────────────────────────────────┘
                                │ HTTPS POST (JSON alerts)
                                │ + HMAC signature + API key
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        HSA PLATFORM (Supabase)                       │
│                                                                      │
│  ┌──────────────────────────────────────────┐                       │
│  │  threat-detection-webhook (Edge Function) │                       │
│  │                                           │                       │
│  │  1. Verify HMAC signature                 │                       │
│  │  2. Parse alert JSON                      │                       │
│  │  3. Resolve tenant (API key → tenant)     │                       │
│  │  4. Resolve device/agent                  │                       │
│  │  5. Map threat → category + priority      │                       │
│  │  6. Dedup (alert ID + time window)        │                       │
│  │  7. Create ticket via create_ticket RPC   │                       │
│  │  8. Broadcast realtime alert              │                       │
│  └──────────────┬───────────────────────────┘                       │
│                  │                                                    │
│      ┌───────────┼───────────────────────┐                          │
│      ▼           ▼                       ▼                          │
│  ┌────────┐ ┌──────────────┐  ┌──────────────────┐                 │
│  │Tickets │ │Auto-Assignment│  │ SLA Management   │                 │
│  │ Table  │ │ Edge Function │  │ Edge Function    │                 │
│  └────────┘ └──────────────┘  └──────────────────┘                 │
│                                                                      │
│  ┌──────────────────────────────────────────┐                       │
│  │  Admin Dashboard                          │                       │
│  │  - Security Alerts view                   │                       │
│  │  - Threat tickets management              │                       │
│  │  - Agent status monitoring                │                       │
│  │  - Threat analytics dashboard             │                       │
│  └──────────────────────────────────────────┘                       │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 4.2 Alternative: Custom Lightweight Python Agent → HSA Webhook

For clients who don't want to deploy full Wazuh infrastructure:

```
┌──────────────────────────────────────────┐
│          CLIENT MACHINE                   │
│                                           │
│  ┌─────────────────────────────────────┐ │
│  │  HSA Security Agent (Python .exe)    │ │
│  │                                      │ │
│  │  - File integrity monitoring         │ │
│  │  - Process whitelist/blacklist       │ │
│  │  - Windows Event Log monitoring      │ │
│  │  - Network connection monitoring     │ │
│  │  - USB device tracking               │ │
│  │  - Scheduled scan reporting          │ │
│  │                                      │ │
│  │  Sends JSON alerts directly to       │ │
│  │  HSA webhook via HTTPS               │ │
│  └──────────────────┬──────────────────┘ │
└─────────────────────┼────────────────────┘
                      │ HTTPS POST
                      ▼
            threat-detection-webhook
            (Same Edge Function)
```

---

## 5. Visual System Flow

### 5.1 End-to-End Threat → Ticket Flow

```
 ┌─────────┐     ┌───────────┐     ┌──────────────────────┐
 │ Threat   │────▶│  Wazuh    │────▶│ threat-detection-    │
 │ Occurs   │     │  Manager  │     │ webhook              │
 │ on       │     │  detects  │     │ (Edge Function)      │
 │ Endpoint │     │  & alerts │     │                      │
 └─────────┘     └───────────┘     └──────────┬───────────┘
                                               │
                          ┌────────────────────┤
                          │                    │
                          ▼                    ▼
                   ┌─────────────┐    ┌───────────────────┐
                   │ Resolve     │    │ Map Alert to      │
                   │ Tenant &    │    │ Category &        │
                   │ Device      │    │ Priority          │
                   └──────┬──────┘    └────────┬──────────┘
                          │                    │
                          └────────┬───────────┘
                                   │
                                   ▼
                          ┌─────────────────┐
                          │  Deduplication   │
                          │  Check           │
                          │  (alert_id +     │
                          │   time window)   │
                          └────────┬────────┘
                                   │
                          ┌────────▼────────┐
                          │  create_ticket   │
                          │  RPC             │
                          │                  │
                          │  source:         │
                          │  'threat_        │
                          │   detection'     │
                          └────────┬────────┘
                                   │
                    ┌──────────────┼──────────────┐
                    │              │              │
                    ▼              ▼              ▼
            ┌────────────┐ ┌────────────┐ ┌────────────────┐
            │ Auto-      │ │ SLA Timer  │ │ Realtime       │
            │ Assignment │ │ Starts     │ │ Broadcast      │
            │ (Security  │ │ (Based on  │ │ (Admin gets    │
            │  Team)     │ │  severity) │ │  instant alert)│
            └────────────┘ └────────────┘ └────────────────┘
```

### 5.2 Priority Mapping: Wazuh Alert Level → Ticket Priority

```
Wazuh Alert Level    →    HSA Ticket Priority    →    SLA Response Time
─────────────────         ──────────────────          ─────────────────
Level 12-15 (Critical)    Critical (level 1)          15 minutes
Level 9-11  (High)        High (level 2)              1 hour
Level 5-8   (Medium)      Normal (level 3)            4 hours
Level 1-4   (Low/Info)    Low (level 4) / Log only    24 hours
```

### 5.3 Category Mapping: Wazuh Rule Groups → Ticket Categories

```
Wazuh Rule Group              →    Ticket Category (Parent → Child)
──────────────────                 ──────────────────────────────────
malware, ransomware            →    Malware & Ransomware → Malware Detection / Ransomware Alert
authentication_failures        →    Access & Authentication → Failed Login / Brute Force
rootkit                        →    Malware & Ransomware → Rootkit Detection
syscheck (file integrity)      →    File Integrity → Unauthorized Change / Suspicious Modification
vulnerability-detector         →    Vulnerability Management → CVE Alert / Patch Required
web, attack                    →    Network Security → Web Attack / Intrusion Attempt
policy_changed                 →    Compliance & Policy → Policy Violation / Config Change
multiple_drops, firewall       →    Network Security → Firewall Alert / Port Scan
```

---

## 6. Detailed Implementation Plan

### 6.1 New Files to Create

| #   | File                                                                        | Purpose                                           |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------- |
| 1   | `supabase/functions/threat-detection-webhook/index.ts`                      | Main webhook Edge Function                        |
| 2   | `supabase/functions/_shared/threat-providers/mod.ts`                        | Provider abstraction (Wazuh, custom agent, OSSEC) |
| 3   | `supabase/functions/_shared/threat-providers/wazuh.ts`                      | Wazuh alert parser & normalizer                   |
| 4   | `supabase/functions/_shared/threat-providers/custom-agent.ts`               | Custom Python agent alert parser                  |
| 5   | `supabase/functions/_shared/threat-providers/types.ts`                      | Shared types for threat events                    |
| 6   | `supabase/migrations/templates/create_threat_detection_tables_and_rpcs.sql` | DB migration for threat-specific tables & RPCs    |
| 7   | `supabase/migrations/templates/create_security_ticket_categories.sql`       | Cybersecurity-specific ticket categories seed     |

### 6.2 Files to Modify

| #   | File                                                        | Change                                                                                                     |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | `supabase/functions/_shared/channel-types.ts`               | Add `'threat_detection'` to `ChannelType` union, add `'security'` to `ChannelCategory`, add channel config |
| 2   | `supabase/functions/_shared/realtime-broadcast.ts`          | Add `'threat_alert'` event type                                                                            |
| 3   | `supabase/functions/auto-assignment/index.ts`               | Support `source: 'threat_detection'` for security team routing                                             |
| 4   | `supabase/functions/sla-management/index.ts`                | Add security-specific SLA profiles (faster response for critical threats)                                  |
| 5   | `supabase/migrations/templates/_template_creator_blank.sql` | Add `threat_detection` channel type to `messaging_channels` setup                                          |
| 6   | Admin UI                                                    | New security dashboard components (separate task)                                                          |

---

## 7. Database Changes

### 7.1 New Tables (Per Tenant Schema)

#### `{schema}.threat_detection_agents`

Tracks registered endpoint agents (equivalent to `whatsapp_contacts` or `telegram_contacts`).

```sql
CREATE TABLE {schema}.threat_detection_agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_external_id TEXT NOT NULL,          -- Wazuh agent ID or custom agent UUID
    agent_name TEXT NOT NULL,                  -- Hostname (e.g., 'DESKTOP-CLIENT01')
    agent_ip TEXT,                             -- Last known IP
    agent_os TEXT,                             -- 'windows', 'macos', 'linux'
    agent_os_version TEXT,                     -- e.g., 'Windows 11 23H2'
    agent_version TEXT,                        -- Wazuh agent version or custom agent version
    provider_type TEXT NOT NULL DEFAULT 'wazuh', -- 'wazuh', 'custom_agent', 'ossec'
    status TEXT NOT NULL DEFAULT 'active',     -- 'active', 'disconnected', 'deregistered'
    last_seen_at TIMESTAMPTZ DEFAULT NOW(),
    last_alert_at TIMESTAMPTZ,
    total_alerts_count INTEGER DEFAULT 0,
    metadata JSONB DEFAULT '{}',              -- Extra agent metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(agent_external_id, provider_type)
);
```

#### `{schema}.threat_alerts`

Stores raw alert data for audit trail and deduplication (equivalent to `chat_messages`).

```sql
CREATE TABLE {schema}.threat_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID REFERENCES {schema}.threat_detection_agents(id),
    alert_external_id TEXT,                    -- Wazuh alert ID for dedup
    rule_id TEXT,                              -- Wazuh rule ID (e.g., '87105')
    rule_level INTEGER,                        -- Wazuh alert level (1-15)
    rule_description TEXT,                     -- Human-readable description
    rule_groups TEXT[],                         -- Array of groups: ['malware', 'ransomware']
    mitre_tactic TEXT[],                       -- MITRE ATT&CK tactics
    mitre_technique TEXT[],                    -- MITRE ATT&CK technique IDs
    mitre_id TEXT[],                           -- MITRE ATT&CK IDs
    severity TEXT NOT NULL DEFAULT 'medium',   -- 'critical', 'high', 'medium', 'low', 'info'
    source_location TEXT,                      -- Where the alert originated (syscheck, etc.)
    affected_path TEXT,                        -- File/registry path if applicable
    affected_process TEXT,                     -- Process name if applicable
    raw_alert JSONB NOT NULL,                  -- Full original alert JSON
    ticket_id UUID,                            -- Link to created ticket (if any)
    status TEXT DEFAULT 'new',                 -- 'new', 'ticket_created', 'acknowledged', 'false_positive'
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(alert_external_id)                  -- Deduplication
);

CREATE INDEX idx_threat_alerts_agent ON {schema}.threat_alerts(agent_id);
CREATE INDEX idx_threat_alerts_severity ON {schema}.threat_alerts(severity);
CREATE INDEX idx_threat_alerts_created ON {schema}.threat_alerts(created_at DESC);
CREATE INDEX idx_threat_alerts_ticket ON {schema}.threat_alerts(ticket_id) WHERE ticket_id IS NOT NULL;
```

### 7.2 New RPC Functions

#### `public.get_threat_detection_channel_by_api_key(p_api_key TEXT)`

Searches all tenant schemas for a matching threat detection channel (same pattern as `get_messenger_channel_by_page_id`).

```sql
CREATE OR REPLACE FUNCTION public.get_threat_detection_channel_by_api_key(p_api_key TEXT)
RETURNS TABLE(
    tenant_id UUID,
    tenant_schema_name TEXT,
    channel_id UUID,
    provider_type TEXT,
    config JSONB,
    webhook_secret TEXT,
    auth_settings JSONB,
    is_enabled BOOLEAN
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_tenant RECORD;
    v_channel RECORD;
BEGIN
    FOR v_tenant IN
        SELECT id, schema_name FROM public.tenants
        WHERE schema_name IS NOT NULL AND status = 'active'
    LOOP
        BEGIN
            EXECUTE format(
                'SELECT mc.id, mc.provider_type, mc.config, mc.webhook_secret, mc.auth_settings, mc.is_enabled
                 FROM %I.messaging_channels mc
                 WHERE mc.channel_type = ''threat_detection''
                 AND mc.config->>''api_key'' = $1
                 LIMIT 1',
                v_tenant.schema_name
            ) INTO v_channel USING p_api_key;

            IF v_channel IS NOT NULL THEN
                tenant_id := v_tenant.id;
                tenant_schema_name := v_tenant.schema_name;
                channel_id := v_channel.id;
                provider_type := COALESCE(v_channel.provider_type, 'wazuh');
                config := v_channel.config;
                webhook_secret := v_channel.webhook_secret;
                auth_settings := v_channel.auth_settings;
                is_enabled := v_channel.is_enabled;
                RETURN NEXT;
                RETURN;
            END IF;
        EXCEPTION WHEN OTHERS THEN CONTINUE;
        END;
    END LOOP;
END;
$$;
```

#### `public.resolve_threat_agent(p_tenant_id UUID, p_agent_external_id TEXT, p_agent_name TEXT, p_provider_type TEXT)`

Creates or updates an agent record (same pattern as `resolve_whatsapp_contact`).

#### `public.try_claim_threat_alert(p_tenant_id UUID, p_alert_id TEXT)`

Deduplication — prevents duplicate ticket creation for the same alert.

### 7.3 Messaging Channel Config for Threat Detection

```sql
INSERT INTO {schema}.messaging_channels (
    channel_type, provider, provider_type, is_enabled,
    auth_settings, rate_limits, config, webhook_secret
) VALUES (
    'threat_detection',
    'wazuh',
    'wazuh',
    false,  -- Disabled until configured
    '{"min_alert_level": 5, "auto_create_tickets": true, "alert_level_ticket_threshold": 7}'::jsonb,
    '{"alerts_per_minute": 100, "tickets_per_hour": 50}'::jsonb,
    jsonb_build_object(
        'api_key', NULL,            -- Generated on setup
        'wazuh_manager_url', NULL,   -- Optional: for status checks
        'alert_level_mapping', jsonb_build_object(
            'critical', 12,
            'high', 9,
            'medium', 5,
            'low', 1
        ),
        'group_to_category_mapping', '{}'::jsonb
    ),
    NULL  -- HMAC webhook secret, generated on setup
);
```

---

## 8. Edge Function: `threat-detection-webhook`

### 8.1 Function Signature & Flow

```typescript
// supabase/functions/threat-detection-webhook/index.ts

/**
 * Threat Detection Webhook Edge Function
 *
 * Receives security alerts from endpoint detection agents (Wazuh, custom),
 * processes them, and creates tickets when threats are detected.
 *
 * Features:
 * - Provider abstraction (Wazuh, Custom Agent, OSSEC)
 * - HMAC webhook signature verification
 * - Alert deduplication (alert_id + time window)
 * - Severity → Priority mapping
 * - Rule group → Category mapping
 * - Auto-ticket creation for alerts above threshold
 * - Realtime broadcast to admin dashboard
 * - Agent registration & status tracking
 */
```

### 8.2 Request Format (Wazuh Integration Script Output)

```json
POST /functions/v1/threat-detection-webhook
Headers:
  X-Threat-Signature: HMAC-SHA256 signature
  X-Api-Key: tenant-specific API key
  Content-Type: application/json

Body:
{
  "provider": "wazuh",
  "alert": {
    "id": "1712345678.123456",
    "timestamp": "2026-04-03T15:30:00.000+0000",
    "rule": {
      "level": 12,
      "description": "Possible ransomware activity detected",
      "id": "87105",
      "mitre": {
        "tactic": ["Impact"],
        "id": ["T1486"],
        "technique": ["Data Encrypted for Impact"]
      },
      "groups": ["ransomware", "malware"]
    },
    "agent": {
      "id": "003",
      "name": "DESKTOP-CLIENT01",
      "ip": "192.168.1.50"
    },
    "syscheck": {
      "path": "C:\\Users\\admin\\Documents\\important.docx.encrypted"
    },
    "full_log": "..."
  }
}
```

### 8.3 Processing Pipeline

```
1. Verify HMAC signature (X-Threat-Signature header)
2. Extract API key → Resolve tenant via get_threat_detection_channel_by_api_key()
3. Check channel is_enabled
4. Parse alert via provider adapter (Wazuh/Custom/OSSEC)
5. Dedup check via try_claim_threat_alert()
6. Resolve/register agent via resolve_threat_agent()
7. Store raw alert in threat_alerts table
8. Map severity: rule.level → ticket priority
9. Map category: rule.groups → ticket category
10. If alert level >= threshold:
    a. Create ticket via create_ticket RPC
    b. Call auto-assignment Edge Function
    c. Broadcast realtime 'threat_alert' event
11. Update agent last_seen_at, increment alert count
12. Return 200 OK with processing status
```

---

## 9. Channel Type System Changes

### 9.1 Changes to `_shared/channel-types.ts`

```typescript
// Add to ChannelType union
export type ChannelType =
  | 'web'
  | 'whatsapp'
  | 'messenger'
  | 'instagram'
  | 'telegram'
  | 'tiktok'
  | 'threat_detection'   // NEW

// Add to ChannelCategory
export type ChannelCategory = 'internal' | 'social_media' | 'security'   // NEW

// Add to CHANNEL_CONFIG
threat_detection: {
    type: 'threat_detection',
    category: 'security',
    displayName: 'Threat Detection',
    displayNameAr: 'كشف التهديدات',
    maxMessageLength: 50000,        // Alerts can be verbose
    supportsRichText: false,
    supportsMarkdown: false,
    supportsMedia: false,
    supportsButtons: false,
    supportsQuickReplies: false,
    preferredResponseStyle: 'detailed',
    useEmojis: false,
    emojiFrequency: 'none',
    typingIndicatorSupported: false,
    readReceiptsSupported: false,
    sessionTimeoutMinutes: 0,       // No sessions — each alert is standalone
    features: {
      // Security-specific features (extend ChannelFeatures)
    }
}
```

### 9.2 Changes to `_shared/realtime-broadcast.ts`

```typescript
// Add to AIConversationEventType
export type AIConversationEventType =
  | "new_message"
  | "message_update"
  | "delivery_status"
  | "mode_change"
  | "session_update"
  | "new_session"
  | "session_ended"
  | "new_alert"
  | "typing_indicator"
  | "threat_alert"; // NEW — for real-time security notifications

// New broadcast function
export async function broadcastThreatAlert(
  supabase: SupabaseClient,
  tenantSchema: string,
  alert: {
    id: string;
    severity: string;
    description: string;
    agent_name: string;
    ticket_id?: string;
    ticket_number?: number;
    mitre_tactic?: string[];
  },
): Promise<void>;
```

---

## 10. Threat-Specific Ticket Categories Template

### 10.1 Security Ticket Categories Hierarchy

```
Cybersecurity (Parent)
├── Malware & Ransomware
│   ├── Malware Detection
│   ├── Ransomware Alert
│   ├── Rootkit Detection
│   └── Suspicious File
├── Access & Authentication
│   ├── Brute Force Attack
│   ├── Failed Login Attempt
│   ├── Unauthorized Access
│   └── Privilege Escalation
├── Network Security
│   ├── Intrusion Attempt
│   ├── Port Scan Detected
│   ├── Web Application Attack
│   ├── DDoS Alert
│   └── Firewall Violation
├── File Integrity
│   ├── Unauthorized File Change
│   ├── System File Modification
│   ├── Registry Change (Windows)
│   └── Config File Tampering
├── Vulnerability Management
│   ├── Critical CVE Detected
│   ├── High CVE Detected
│   ├── Patch Required
│   └── End-of-Life Software
├── Compliance & Policy
│   ├── Policy Violation
│   ├── Configuration Drift
│   ├── Audit Failure
│   └── Data Leak Potential
└── Endpoint Health
    ├── Agent Disconnected
    ├── Agent Outdated
    ├── Resource Exhaustion
    └── Service Stopped
```

### 10.2 Security-Specific Priorities

```sql
INSERT INTO {schema}.ticket_priorities (name, level, color, response_time_hours, resolution_time_hours, is_default) VALUES
('Critical - Active Threat',  0, '#7F1D1D', 0.25, 2,  false),   -- 15 min response, 2h resolution
('High - Security Alert',     1, '#DC2626', 1,    8,  false),   -- 1h response, 8h resolution
('Medium - Security Warning', 2, '#F59E0B', 4,    24, true),    -- 4h response, 24h resolution
('Low - Security Info',       3, '#6B7280', 24,   72, false);   -- 24h response, 72h resolution
```

---

## 11. Client Agent Options

### 11.1 Option A: Full Wazuh Deployment

**Setup for each client tenant:**

1. **Deploy Wazuh Manager** (cloud VM or on-prem)
2. **Install Wazuh Agents** on Windows/Mac endpoints
3. **Configure Custom Integration** in Wazuh Manager's `ossec.conf`:

```xml
<ossec_config>
  <integration>
    <name>custom-hsa-webhook</name>
    <hook_url>https://<SUPABASE_PROJECT>.supabase.co/functions/v1/threat-detection-webhook</hook_url>
    <api_key>TENANT_SPECIFIC_API_KEY</api_key>
    <level>5</level>
    <alert_format>json</alert_format>
  </integration>
</ossec_config>
```

4. **Deploy integration script** at `/var/ossec/integrations/custom-hsa-webhook`:

```python
#!/usr/bin/env python3
import sys, json, hashlib, hmac, requests

ALERT_FILE = sys.argv[1]
API_KEY = sys.argv[2]
HOOK_URL = sys.argv[3]

with open(ALERT_FILE) as f:
    alert = json.load(f)

# Build HMAC signature
body = json.dumps({"provider": "wazuh", "alert": alert})
signature = hmac.new(API_KEY.encode(), body.encode(), hashlib.sha256).hexdigest()

requests.post(HOOK_URL,
    json={"provider": "wazuh", "alert": alert},
    headers={
        "X-Threat-Signature": signature,
        "X-Api-Key": API_KEY,
        "Content-Type": "application/json"
    },
    timeout=10
)
```

### 11.2 Option B: Lightweight Custom Python Agent

For smaller clients who don't need full Wazuh:

**Features:**

- **File integrity monitoring** — Watch critical directories for changes
- **Process monitoring** — Alert on blacklisted processes or suspicious behavior
- **Windows Event Log monitoring** — Failed logins, privilege escalation
- **macOS Security Log monitoring** — Similar event collection
- **Periodic health check** — Agent alive pings
- **Direct HTTPS webhook** — No intermediate server needed

**Tech Stack:**

- Python 3.10+ with `watchdog`, `psutil`, `requests`
- Packaged as `.exe` (PyInstaller) for Windows / `.app` for macOS
- Runs as Windows Service / macOS LaunchDaemon
- Config file: `hsa-agent.yaml`

**Agent Config Example:**

```yaml
# hsa-agent.yaml
api_key: "tenant-specific-api-key"
webhook_url: "https://<project>.supabase.co/functions/v1/threat-detection-webhook"
check_interval_seconds: 30
provider: "custom_agent"

monitors:
  file_integrity:
    enabled: true
    paths:
      - "C:\\Windows\\System32"
      - "C:\\Program Files"
    exclude:
      - "*.tmp"
      - "*.log"

  process_monitor:
    enabled: true
    blacklist:
      - "mimikatz.exe"
      - "psexec.exe"
      - "cobaltstrike.exe"
    alert_on_new_service: true

  event_log:
    enabled: true
    channels:
      - "Security"
      - "System"
    event_ids:
      - 4625 # Failed logon
      - 4648 # Logon with explicit credentials
      - 4720 # User account created
      - 7045 # New service installed
```

---

## 12. Admin UI Changes

### 12.1 New Pages/Components Needed

| Component                            | Description                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------- |
| **Security Dashboard**               | Overview of threat alerts, severity distribution, active agents              |
| **Threat Alerts List**               | Filterable table of all alerts with severity, agent, MITRE mapping           |
| **Agent Management**                 | List of registered agents, status, last seen, alert counts                   |
| **Channel Config: Threat Detection** | Enable/disable, API key generation, alert level thresholds, category mapping |
| **Security Ticket Template**         | Pre-configured ticket categories for security tenants                        |

### 12.2 Dashboard Widgets

- **Active Threats** — Real-time count of critical/high severity open tickets
- **Alerts Timeline** — Time-series chart of alerts by severity
- **MITRE ATT&CK Heatmap** — Visual mapping of detected tactics
- **Agent Health** — Status indicators for all registered agents
- **Top Affected Endpoints** — Agents with most alerts
- **Category Distribution** — Pie chart of threat ticket categories

---

## 13. Security Considerations

### 13.1 Webhook Security

| Concern                | Mitigation                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------ |
| **Authentication**     | API key + HMAC-SHA256 signature on every request (same as WhatsApp webhook pattern)  |
| **Rate Limiting**      | Configurable per-tenant rate limits (`alerts_per_minute`, `tickets_per_hour`)        |
| **Deduplication**      | Unique `alert_external_id` constraint prevents duplicate tickets from alert retries  |
| **Input Validation**   | Strict JSON schema validation for alert payloads                                     |
| **Tenant Isolation**   | Each tenant has separate API key, agents, alerts — multi-tenant isolation via schema |
| **Data at Rest**       | Raw alerts stored with full audit trail in `threat_alerts` table                     |
| **Transport Security** | HTTPS only — Supabase Edge Functions enforce TLS                                     |

### 13.2 Alert Fatigue Prevention

- **Configurable ticket threshold** — Only create tickets for alerts above a configurable level (default: level 7+)
- **Dedup time window** — Same alert ID within 5 minutes → skip
- **Alert aggregation** — Multiple low-level alerts from same agent within time window → single ticket
- **False positive marking** — Admin can mark alerts as false positive → excluded from future matching

---

## 14. Rollout Plan & Phases

### Phase 1: Foundation (Week 1-2)

- [ ] Add `threat_detection` to `ChannelType` in `_shared/channel-types.ts`
- [ ] Create `threat-providers/` shared module (types, Wazuh parser, custom agent parser)
- [ ] Create DB migration for `threat_detection_agents` and `threat_alerts` tables
- [ ] Create `threat-detection-webhook` Edge Function (basic receive + store)
- [ ] Create RPC functions (`get_threat_detection_channel_by_api_key`, `resolve_threat_agent`, `try_claim_threat_alert`)

### Phase 2: Ticket Integration (Week 2-3)

- [ ] Implement severity → priority mapping
- [ ] Implement rule group → category mapping
- [ ] Create security-specific ticket categories template
- [ ] Integrate with `create_ticket` RPC
- [ ] Integrate with `auto-assignment` Edge Function
- [ ] Add `threat_alert` to realtime broadcast system
- [ ] Create `update_threat_detection_config` RPC (same pattern as other channels)

### Phase 3: Wazuh Integration Script (Week 3-4)

- [ ] Create Wazuh custom integration script (Python)
- [ ] Test with Wazuh Manager → HSA webhook flow
- [ ] Document Wazuh setup guide for clients
- [ ] Test HMAC signature verification end-to-end

### Phase 4: Admin UI (Week 4-6)

- [ ] Security Dashboard page
- [ ] Threat Alerts list/detail view
- [ ] Agent Management view
- [ ] Channel Configuration UI for Threat Detection
- [ ] Security ticket categories configuration

### Phase 5: Custom Agent (Optional, Week 6-8)

- [ ] Develop Python-based lightweight agent
- [ ] Package as Windows `.exe` and macOS `.app`
- [ ] Implement file integrity, process, event log monitors
- [ ] Create agent installer and configuration wizard
- [ ] Test on Windows 10/11 and macOS

### Phase 6: Testing & Documentation (Week 8-9)

- [ ] End-to-end integration testing
- [ ] Load testing (high alert volume)
- [ ] Security audit of webhook
- [ ] Client deployment documentation
- [ ] API documentation

---

## 15. Open Questions

Before implementation begins, the following decisions need input:

1. **Wazuh Manager hosting** — Should HSA offer hosted Wazuh Managers for clients, or require clients to self-host?
2. **Alert storage retention** — How long to keep raw alerts in `threat_alerts`? (30 days? 90 days? Configurable per tenant?)
3. **Custom agent priority** — Should we build the custom Python agent in Phase 5, or defer to a later release?
4. **AI integration** — Should `ai-chat-rag` be involved for threat analysis (e.g., enriching ticket descriptions with AI-generated context), or keep it purely rule-based?
5. **Notification channels** — Should threat alerts also trigger WhatsApp/Telegram notifications to admins via existing channels?
6. **Billing model** — Should threat detection be a separate subscription tier in the Suppra pricing model?
7. **Compliance templates** — Should we pre-build compliance-specific category sets (PCI-DSS, HIPAA, SOC2)?

---

## Appendix A: File Change Summary

### New Files (7)

| File                                                                        | Lines (est.) |
| --------------------------------------------------------------------------- | ------------ |
| `supabase/functions/threat-detection-webhook/index.ts`                      | ~500         |
| `supabase/functions/_shared/threat-providers/mod.ts`                        | ~50          |
| `supabase/functions/_shared/threat-providers/wazuh.ts`                      | ~200         |
| `supabase/functions/_shared/threat-providers/custom-agent.ts`               | ~150         |
| `supabase/functions/_shared/threat-providers/types.ts`                      | ~100         |
| `supabase/migrations/templates/create_threat_detection_tables_and_rpcs.sql` | ~400         |
| `supabase/migrations/templates/create_security_ticket_categories.sql`       | ~150         |

### Modified Files (6)

| File                                               | Change                                                    |
| -------------------------------------------------- | --------------------------------------------------------- |
| `_shared/channel-types.ts`                         | Add `threat_detection` type + config (~30 lines)          |
| `_shared/realtime-broadcast.ts`                    | Add `threat_alert` event + broadcast function (~40 lines) |
| `auto-assignment/index.ts`                         | Security team routing logic (~20 lines)                   |
| `sla-management/index.ts`                          | Security SLA profiles (~15 lines)                         |
| `migrations/templates/_template_creator_blank.sql` | Threat detection channel seed (~10 lines)                 |
| Admin UI components                                | New pages (separate scope)                                |

### Total Estimated Effort

- **Backend (Edge Functions + DB):** ~1,550 lines of code
- **Admin UI:** ~2,000 lines (separate scope)
- **Wazuh Integration Script:** ~100 lines Python
- **Custom Agent (optional):** ~1,500 lines Python

---

# PART 2: Remote Access & Device Control

---

## 16. Remote Access & Device Control Integration

### 16.1 The Problem

When a threat alert arrives and a ticket is created, the security team currently has **no way to directly interact with the affected device** from within the HSA admin dashboard. They would need to:

1. Read the ticket details (affected device, IP, hostname)
2. Open a separate remote desktop tool (TeamViewer, AnyDesk, etc.)
3. Manually connect to the device
4. Perform remediation
5. Come back to HSA and update the ticket

This is **slow, fragmented, and error-prone** — especially during active security incidents where response time is critical.

### 16.2 The Solution

Integrate a **self-hosted, open-source remote access platform** into HSA so that admins can:

- **Take control** of a client device directly from a threat ticket or agent management page
- **Open a remote terminal/shell** on the affected endpoint
- **Browse and manage files** remotely (quarantine, delete, inspect suspicious files)
- **All from within the HSA admin UI** — embedded via iframe or dedicated panel
- **No third-party cloud dependency** — fully self-hosted, data stays under the tenant's control

### 16.3 How It Connects to Threat Detection

```
Threat Alert Arrives → Ticket Created → Admin Opens Ticket
                                              │
                                              ▼
                                    ┌──────────────────────┐
                                    │  Ticket Detail Page   │
                                    │                       │
                                    │  [Take Control]       │ ◄── Launches remote desktop
                                    │  [Remote Terminal]    │ ◄── Opens shell session
                                    │  [File Browser]       │ ◄── Browse device files
                                    │  [Agent Status: 🟢]   │ ◄── Live agent connectivity
                                    └──────────────────────┘
```

The remote access agent runs **alongside the Wazuh agent** on the same endpoint. When a threat is detected:

1. Wazuh sends the alert → HSA creates a ticket
2. The ticket links to the device agent (via `threat_detection_agents.agent_external_id`)
3. The admin clicks "Take Control" → HSA generates a login token for MeshCentral → opens an embedded remote session targeting that specific device

---

## 17. Open-Source Remote Access Software Options

### 17.1 Option A: MeshCentral (RECOMMENDED)

| Attribute              | Details                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**               | Full web-based remote monitoring & management (RMM) platform                                                         |
| **License**            | Apache 2.0 (very permissive — allows commercial use)                                                                 |
| **Agents**             | Windows, macOS, Linux, Android                                                                                       |
| **Server**             | Node.js — self-hosted, Docker-ready                                                                                  |
| **Remote Features**    | Remote Desktop, Remote Terminal, File Browser, Wake-on-LAN, Process Manager                                          |
| **Web-Based**          | 100% browser-based — HTML5 canvas for remote desktop, no plugins                                                     |
| **Iframe Embedding**   | ✅ First-class `allowIframing` support with login tokens                                                             |
| **API**                | REST API + WebSocket — programmatic agent management, session creation                                               |
| **Login Tokens**       | Generate short-lived auth tokens to create scoped sessions for specific devices                                      |
| **Proven Integration** | Tactical RMM (popular open-source RMM) embeds MeshCentral in iframes for "Take Control" — exact same pattern we need |
| **Multi-Tenancy**      | Device groups with permission isolation                                                                              |
| **GitHub**             | 4.5k+ stars, actively maintained by Ylianst                                                                          |

**Why MeshCentral is the best fit for HSA:**

1. **Proven embedding pattern** — Tactical RMM does exactly what we need: generates a login token → wraps MeshCentral's UI in an iframe for a specific agent → user sees only that device's remote session. This is a battle-tested approach.

2. **Login Token API** — MeshCentral can generate temporary, scoped tokens that grant access to specific devices without exposing the full MeshCentral UI. Our backend generates the token, passes it to the frontend, and the frontend loads the iframe.

3. **Same agent infrastructure** — MeshCentral agents can run alongside Wazuh agents on endpoints. In some cases, MeshCentral can even be combined with Wazuh for unified endpoint management.

4. **Apache 2.0 license** — No copyleft restrictions. We can embed, modify, and distribute freely.

5. **Docker deployment** — Easy to deploy as part of the HSA infrastructure.

**MeshCentral config for iframe embedding:**

```json
{
  "settings": {
    "allowIframing": true,
    "allowLoginToken": true,
    "port": 4430,
    "redirPort": 800
  },
  "domains": {
    "": {
      "title": "HSA Remote Access",
      "allowSavingDeviceCredentials": true
    }
  }
}
```

**Login token generation (Node.js API call):**

```javascript
// Generate a login token for a specific user session
const response = await fetch("https://mesh.example.com/api/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "loginToken",
    username: "admin",
    password: "password",
    tokenName: "hsa-session-" + ticketId,
    expire: 60, // Token expires in 60 minutes
  }),
});
const { loginToken } = await response.json();

// Build iframe URL targeting a specific device
const iframeUrl = `https://mesh.example.com/?login=${loginToken}&node=${meshAgentId}&viewmode=11`;
// viewmode=11 = desktop only, no sidebar/navigation
```

### 17.2 Option B: Apache Guacamole

| Attribute            | Details                                                               |
| -------------------- | --------------------------------------------------------------------- |
| **Type**             | Clientless remote desktop gateway                                     |
| **License**          | Apache 2.0                                                            |
| **Agents**           | ❌ **No agents** — connects via existing protocols (RDP, VNC, SSH)    |
| **Server**           | Java (Tomcat) + guacd (C daemon) — Docker available                   |
| **Remote Features**  | Remote Desktop (RDP/VNC), Terminal (SSH/Telnet), File transfer (SFTP) |
| **Web-Based**        | 100% browser-based — HTML5 canvas                                     |
| **API**              | REST API + JSON authentication extension for programmatic connections |
| **Iframe Embedding** | Possible but requires custom authentication integration               |
| **Multi-Tenancy**    | Connection groups with user permissions                               |
| **GitHub**           | Very mature, Apache Foundation project                                |

**Pros:**

- No agent needed on client — just needs RDP/VNC/SSH enabled
- Mature and stable
- JSON auth extension allows dynamic connection creation with encrypted payloads

**Cons:**

- **Requires RDP/VNC/SSH to be pre-configured** on client devices — not automatic
- No agent means no push-install, no file browser, no process manager
- Less suitable for endpoint security response where you need agent-level access
- More complex to set up (Java + guacd + database)

**JSON Authentication (Programmatic connection):**

```json
{
  "username": "hsa-admin",
  "expires": "1712345678000",
  "connections": {
    "Affected Device - DESKTOP-CLIENT01": {
      "protocol": "rdp",
      "parameters": {
        "hostname": "192.168.1.50",
        "port": "3389",
        "username": "admin",
        "password": "...",
        "security": "nla",
        "ignore-cert": "true"
      }
    }
  }
}
// Signed with HMAC/SHA-256, encrypted with AES-128-CBC, then base64 encoded
// Passed to: https://guac.example.com/api/tokens?data=BASE64_ENCRYPTED_JSON
```

**Verdict:** Excellent for accessing servers/infrastructure, but **not ideal for endpoint security** because it requires pre-configured remote access protocols and has no agent for push-based access.

### 17.3 Option C: RustDesk

| Attribute            | Details                                                                 |
| -------------------- | ----------------------------------------------------------------------- |
| **Type**             | P2P remote desktop (TeamViewer/AnyDesk alternative)                     |
| **License**          | AGPLv3 (open source) / Pro version (paid, more features)                |
| **Agents**           | Windows, macOS, Linux                                                   |
| **Server**           | Rust — self-hosted relay (hbbs + hbbr)                                  |
| **Remote Features**  | Remote Desktop, File Transfer, Chat                                     |
| **Web-Based**        | ⚠️ Limited — Pro version has web client, OSS version is native app only |
| **Iframe Embedding** | ❌ No built-in iframe support                                           |
| **API**              | Pro version has REST API; OSS version has minimal API                   |
| **Multi-Tenancy**    | Pro version only                                                        |

**Pros:**

- Very lightweight and fast (Rust-based)
- Good P2P connectivity (NAT traversal)
- Simple deployment

**Cons:**

- **No iframe embedding** in open-source version — cannot embed in HSA UI
- **No web client** in OSS version — admin would need to install RustDesk client
- AGPLv3 is more restrictive than Apache 2.0
- Pro features (web client, API, multi-tenancy) are paid
- No terminal or file browser (desktop-only remote access)

**Verdict:** Great standalone remote desktop tool, but **poor fit for web app embedding**. Would require the Pro (paid) version for meaningful integration.

### 17.4 Option D: Remotely

| Attribute            | Details                                                   |
| -------------------- | --------------------------------------------------------- |
| **Type**             | Remote control and remote scripting solution              |
| **License**          | GPL-3.0                                                   |
| **Agents**           | Windows, macOS, Linux                                     |
| **Server**           | ASP.NET Core — Docker available                           |
| **Remote Features**  | Remote Desktop, Remote Terminal, File Transfer, Scripting |
| **Web-Based**        | ✅ Full web-based UI                                      |
| **Iframe Embedding** | ⚠️ Possible but not a designed feature                    |
| **API**              | REST API with API login support                           |

**Pros:**

- Full web-based remote control
- API login support for automation
- Remote scripting capability (useful for remediation)

**Cons:**

- .NET Core dependency (different tech stack from HSA's Node.js/Deno)
- Less mature than MeshCentral
- Smaller community
- GPL license is more restrictive
- iframe embedding not officially supported

**Verdict:** Viable but less mature and less embeddable than MeshCentral.

### 17.5 Option E: DWService

| Attribute       | Details                                                        |
| --------------- | -------------------------------------------------------------- |
| **Type**        | Web-based remote access                                        |
| **License**     | Agent: open source / **Server: proprietary (NOT open source)** |
| **Agents**      | Windows, macOS, Linux                                          |
| **Self-Hosted** | ❌ **Server cannot be self-hosted**                            |

**Verdict:** Disqualified — server component is not open source and cannot be self-hosted.

### 17.6 Option F: Custom-Built Solution (WebRTC + Agent)

| Attribute  | Details                                                                        |
| ---------- | ------------------------------------------------------------------------------ |
| **Type**   | Build our own remote access system                                             |
| **Tech**   | WebRTC for screen sharing, WebSocket for terminal/file ops, custom agent       |
| **Effort** | Very High (~3-6 months for a basic implementation)                             |
| **Pros**   | Full control, perfect UI integration, no dependencies                          |
| **Cons**   | Massive development effort, need to solve NAT traversal, security, performance |

**Verdict:** Only if all open-source options fail. **Not recommended** when MeshCentral already does this perfectly.

### 17.7 Recommendation Matrix

| Criteria           | MeshCentral    | Guacamole    | RustDesk    | Remotely | DWService   | Custom    |
| ------------------ | -------------- | ------------ | ----------- | -------- | ----------- | --------- |
| Agents (Win + Mac) | ✅             | ❌ No agents | ✅          | ✅       | ✅          | ✅        |
| Web-based UI       | ✅             | ✅           | ⚠️ Pro only | ✅       | ✅          | ✅        |
| Iframe embedding   | ✅ Native      | ⚠️ Custom    | ❌          | ⚠️       | ❌          | ✅        |
| Login token API    | ✅             | ✅ JSON auth | ❌ OSS      | ⚠️       | ❌          | ✅        |
| Remote terminal    | ✅             | ✅ SSH only  | ❌          | ✅       | ✅          | ✅        |
| File browser       | ✅             | ⚠️ SFTP      | ❌          | ✅       | ✅          | ✅        |
| Self-hosted        | ✅             | ✅           | ✅          | ✅       | ❌          | ✅        |
| License            | Apache 2.0     | Apache 2.0   | AGPLv3      | GPL-3.0  | Proprietary | N/A       |
| Proven embedding   | ✅ TacticalRMM | ⚠️           | ❌          | ❌       | ❌          | N/A       |
| Dev effort         | Low            | Medium       | N/A (paid)  | Medium   | N/A         | Very High |
| **Overall Score**  | **10/10**      | **6/10**     | **4/10**    | **5/10** | **2/10**    | **3/10**  |

**Primary Recommendation: MeshCentral** — it's the clear winner for embedding remote access into a web application, with a proven integration pattern (Tactical RMM), Apache 2.0 license, and full agent-based remote desktop/terminal/file browser capabilities.

---

## 18. Recommended Remote Access Architecture: MeshCentral

### 18.1 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                      CLIENT ENDPOINT                                 │
│                                                                      │
│  ┌──────────────────┐    ┌──────────────────┐                       │
│  │  Wazuh Agent      │    │  MeshCentral     │                       │
│  │  (Threat          │    │  Agent            │                       │
│  │   Detection)      │    │  (Remote Access)  │                       │
│  │                   │    │                   │                       │
│  │ • File integrity  │    │ • Remote desktop  │                       │
│  │ • Malware scan    │    │ • Remote terminal │                       │
│  │ • Log monitoring  │    │ • File browser    │                       │
│  │ • Rootkit detect  │    │ • Process manager │                       │
│  └────────┬─────────┘    └────────┬─────────┘                       │
│           │                       │                                  │
└───────────┼───────────────────────┼──────────────────────────────────┘
            │                       │
            │ HTTPS (Alerts)        │ WSS (WebSocket — persistent)
            │                       │
            ▼                       ▼
┌───────────────────────┐  ┌───────────────────────┐
│  HSA Supabase         │  │  MeshCentral Server   │
│  Edge Functions       │  │  (Self-Hosted)        │
│                       │  │                       │
│  threat-detection-    │  │  • Agent management   │
│  webhook              │  │  • Session relay      │
│  ──────────────────   │  │  • Login token API    │
│  • Receive alerts     │  │  • WebRTC/WebSocket   │
│  • Create tickets     │  │  • iframe serving     │
│  • Link to device     │  │                       │
│                       │  │  Config:              │
│  remote-access-proxy  │  │  allowIframing: true  │
│  ──────────────────   │  │  allowLoginToken: true│
│  • Generate tokens    │  │                       │
│  • Map agent IDs      │  └───────────┬───────────┘
│  • Permission checks  │              │
└───────────┬───────────┘              │
            │                          │
            └──────────┬───────────────┘
                       │
                       ▼
            ┌──────────────────────┐
            │  HSA Admin Dashboard  │
            │                       │
            │  Ticket #1234         │
            │  ┌─────────────────┐ │
            │  │ 🔴 Ransomware   │ │
            │  │ Agent: DESKTOP01│ │
            │  │                 │ │
            │  │ [Take Control]  │ │
            │  │ [Terminal]      │ │
            │  │ [File Browser]  │ │
            │  └─────────────────┘ │
            │                       │
            │  ┌─────────────────┐ │
            │  │ ┌─────────────┐ │ │
            │  │ │  Embedded   │ │ │
            │  │ │  MeshCentral│ │ │
            │  │ │  Remote     │ │ │
            │  │ │  Desktop    │ │ │
            │  │ │  (iframe)   │ │ │
            │  │ └─────────────┘ │ │
            │  └─────────────────┘ │
            └──────────────────────┘
```

### 18.2 Agent ID Linking

The critical integration point is **mapping Wazuh agents to MeshCentral agents** on the same device:

```
┌─────────────────────────────────────────────────────────┐
│  threat_detection_agents table                           │
│                                                          │
│  id: UUID                                                │
│  agent_external_id: "003"          ← Wazuh agent ID     │
│  agent_name: "DESKTOP-CLIENT01"    ← Hostname            │
│  mesh_agent_id: "node//abc123..."  ← MeshCentral node ID │
│  mesh_device_group: "group//xyz"   ← MeshCentral group   │
│  agent_ip: "192.168.1.50"                                │
│  provider_type: "wazuh"                                  │
│  remote_access_provider: "meshcentral"                   │
└─────────────────────────────────────────────────────────┘
```

**How linking works:**

1. When the MeshCentral agent is installed, it registers with the MeshCentral server and gets a unique `node ID`
2. A setup script or admin UI maps this `node ID` to the corresponding Wazuh agent entry in `threat_detection_agents`
3. When a Wazuh alert creates a ticket, the ticket references the agent → the agent has the `mesh_agent_id` → the UI can generate a remote session URL

**Automatic linking option:** Both agents report the hostname. The system can auto-match by hostname:

```sql
-- Auto-link MeshCentral agent to threat detection agent by hostname
UPDATE {schema}.threat_detection_agents
SET mesh_agent_id = p_mesh_node_id,
    mesh_device_group = p_mesh_group_id
WHERE agent_name = p_hostname
  AND mesh_agent_id IS NULL;
```

### 18.3 MeshCentral Deployment Options

| Option             | Description                                                  | Best For                         |
| ------------------ | ------------------------------------------------------------ | -------------------------------- |
| **Co-located**     | MeshCentral runs on the same server/VPS as Supabase          | Small deployments, single tenant |
| **Dedicated VM**   | MeshCentral on its own VPS (e.g., `mesh.hsa-platform.com`)   | Production, multi-tenant         |
| **Docker Compose** | MeshCentral as a Docker service alongside other HSA services | DevOps-friendly deployments      |
| **Per-Tenant**     | Each tenant gets their own MeshCentral instance              | Maximum isolation (enterprise)   |

**Recommended: Dedicated VM with Docker**, shared across tenants using MeshCentral's device group isolation.

**Docker Compose example:**

```yaml
version: "3.8"
services:
  meshcentral:
    image: ghcr.io/ylianst/meshcentral:latest
    ports:
      - "4430:4430" # HTTPS
      - "800:800" # HTTP redirect
    volumes:
      - ./meshcentral/data:/opt/meshcentral/meshcentral-data
      - ./meshcentral/files:/opt/meshcentral/meshcentral-files
    environment:
      - NODE_ENV=production
      - HOSTNAME=mesh.hsa-platform.com
      - ALLOW_NEW_ACCOUNTS=false
      - ALLOW_IFRAMING=true
      - ALLOW_LOGIN_TOKEN=true
    restart: unless-stopped
```

---

## 19. Remote Access Visual Flow & UI Integration

### 19.1 Flow: Alert → Ticket → Remote Session

```
  ┌─────────┐     ┌──────────────┐     ┌───────────────┐     ┌─────────────────┐
  │ Wazuh   │────▶│ HSA Creates  │────▶│ Admin Opens   │────▶│ Admin Clicks    │
  │ Alert   │     │ Ticket #1234 │     │ Ticket Detail │     │ "Take Control"  │
  └─────────┘     └──────────────┘     └───────────────┘     └────────┬────────┘
                                                                      │
                                                                      ▼
                                                           ┌──────────────────────┐
                                                           │ HSA Backend:         │
                                                           │ remote-access-proxy  │
                                                           │                      │
                                                           │ 1. Verify admin perms│
                                                           │ 2. Look up agent →   │
                                                           │    mesh_agent_id     │
                                                           │ 3. Call MeshCentral  │
                                                           │    login token API   │
                                                           │ 4. Build iframe URL  │
                                                           │ 5. Return URL to UI  │
                                                           └──────────┬───────────┘
                                                                      │
                                                                      ▼
                                                           ┌──────────────────────┐
                                                           │ HSA Admin UI:        │
                                                           │                      │
                                                           │ ┌──────────────────┐ │
                                                           │ │                  │ │
                                                           │ │  Remote Desktop  │ │
                                                           │ │  Session         │ │
                                                           │ │  (MeshCentral    │ │
                                                           │ │   in iframe)     │ │
                                                           │ │                  │ │
                                                           │ └──────────────────┘ │
                                                           │                      │
                                                           │ [Full Screen] [End]  │
                                                           └──────────────────────┘
```

### 19.2 UI Component: Ticket Remote Actions Panel

```
┌──────────────────────────────────────────────────────────────────┐
│  Ticket #1234 — 🔴 Critical: Ransomware Activity Detected       │
│  Agent: DESKTOP-CLIENT01 (192.168.1.50) — Windows 11            │
│  Status: Open │ Assigned to: Security Team                       │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  📋 Alert Details    🖥️ Remote Access    📊 Agent History         │
│  ─────────────────────────────────────────────────────            │
│                                                                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │ 🖥️ Take     │  │ 💻 Remote   │  │ 📁 File     │              │
│  │ Control     │  │ Terminal    │  │ Browser     │              │
│  │             │  │             │  │             │              │
│  │ Full remote │  │ CMD/Bash    │  │ Browse,     │              │
│  │ desktop     │  │ shell       │  │ quarantine  │              │
│  │ access      │  │ access      │  │ files       │              │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
│                                                                   │
│  Agent Status: 🟢 Online │ Last Seen: 2 min ago                  │
│  MeshCentral Link: Connected │ Wazuh Agent: Active               │
│                                                                   │
│  ⚠️ Remote access requires Security Admin or higher permissions   │
│                                                                   │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │                                                            │  │
│  │              [Remote Desktop Session - iframe]             │  │
│  │                                                            │  │
│  │     Embedded MeshCentral remote desktop view for           │  │
│  │     DESKTOP-CLIENT01 renders here when activated           │  │
│  │                                                            │  │
│  │                                                            │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                   │
│  [🔲 Full Screen] [📋 Clipboard Sync] [⏹️ End Session]           │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

### 19.3 Permission Model

Remote access is a **highly privileged action** — not all admin users should have it.

| Permission Level   | Capabilities                                                 |
| ------------------ | ------------------------------------------------------------ |
| **Viewer**         | View threat alerts and tickets only                          |
| **Responder**      | View + Remote Terminal (read-only commands)                  |
| **Security Admin** | View + Full Remote Desktop + Terminal + File Browser         |
| **Super Admin**    | All above + Configure remote access settings + Manage agents |

```sql
-- New permission flags in user/role settings
{
  "remote_access": {
    "can_take_control": true,      -- Remote desktop
    "can_open_terminal": true,      -- Remote shell
    "can_browse_files": true,       -- File browser
    "can_transfer_files": true,     -- Upload/download files
    "can_manage_processes": true,   -- Kill/start processes
    "requires_approval": false,     -- Require manager approval before session
    "max_session_minutes": 60,      -- Auto-disconnect after timeout
    "audit_all_sessions": true      -- Log all remote actions
  }
}
```

### 19.4 Audit Trail

Every remote access session must be logged for compliance:

```sql
CREATE TABLE {schema}.remote_access_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID REFERENCES {schema}.threat_detection_agents(id),
    ticket_id UUID REFERENCES {schema}.tickets(id),
    user_id UUID NOT NULL,                          -- Admin who initiated
    session_type TEXT NOT NULL,                      -- 'desktop', 'terminal', 'file_browser'
    mesh_session_id TEXT,                            -- MeshCentral session ID
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    duration_seconds INTEGER,
    actions_summary JSONB DEFAULT '{}',             -- Summary of actions taken
    ip_address TEXT,                                 -- Admin's IP
    user_agent TEXT,                                 -- Admin's browser
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_remote_sessions_agent ON {schema}.remote_access_sessions(agent_id);
CREATE INDEX idx_remote_sessions_ticket ON {schema}.remote_access_sessions(ticket_id);
CREATE INDEX idx_remote_sessions_user ON {schema}.remote_access_sessions(user_id);
```

---

## 20. Remote Access Implementation Plan

### 20.1 New Components

| #   | Component                                                       | Purpose                                                                           |
| --- | --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1   | `supabase/functions/remote-access-proxy/index.ts`               | Edge Function: generates MeshCentral login tokens, maps agents, permission checks |
| 2   | `supabase/migrations/templates/create_remote_access_tables.sql` | DB migration for `remote_access_sessions` table and permissions                   |
| 3   | Admin UI: `RemoteAccessPanel` component                         | Iframe container with session controls (full screen, end session, clipboard)      |
| 4   | Admin UI: `AgentRemoteActions` component                        | Take Control / Terminal / File Browser buttons                                    |
| 5   | MeshCentral Docker deployment config                            | Docker Compose + nginx config for MeshCentral server                              |
| 6   | Agent setup scripts                                             | Scripts to install MeshCentral agent alongside Wazuh agent                        |

### 20.2 Modifications to Existing Components

| #   | Component                       | Change                                                                     |
| --- | ------------------------------- | -------------------------------------------------------------------------- |
| 1   | `threat_detection_agents` table | Add `mesh_agent_id`, `mesh_device_group`, `remote_access_provider` columns |
| 2   | Ticket detail UI                | Add "Remote Access" tab with session controls                              |
| 3   | Permission system               | Add `remote_access` permission flags to roles                              |
| 4   | `realtime-broadcast.ts`         | Add `'remote_session_started'` and `'remote_session_ended'` event types    |

### 20.3 Edge Function: `remote-access-proxy`

```typescript
// supabase/functions/remote-access-proxy/index.ts

/**
 * Remote Access Proxy Edge Function
 *
 * Provides secure, scoped access to MeshCentral for remote device management.
 *
 * Endpoints:
 * POST /generate-session  — Generate a login token + iframe URL for a device
 * POST /end-session       — End a remote session and log it
 * GET  /agent-status      — Check if MeshCentral agent is online
 *
 * Security:
 * - Requires authenticated admin user with remote_access permissions
 * - Generates short-lived tokens (default: 60 min)
 * - All sessions logged in remote_access_sessions table
 * - Rate limited per user
 */

// Request: Generate session
interface GenerateSessionRequest {
  agent_id: string; // threat_detection_agents.id
  ticket_id?: string; // Optional: link session to ticket
  session_type: "desktop" | "terminal" | "file_browser";
}

// Response
interface GenerateSessionResponse {
  iframe_url: string; // Full URL for iframe src
  session_id: string; // For tracking/ending
  expires_at: string; // Token expiry
  agent_online: boolean; // Whether device is currently reachable
}
```

**Processing flow:**

```
1. Authenticate admin user (JWT from Supabase Auth)
2. Check user has remote_access permission for this tenant
3. Look up agent → get mesh_agent_id from threat_detection_agents
4. Check MeshCentral agent online status
5. Call MeshCentral API → generate login token scoped to this device
6. Build iframe URL:
   - Desktop: https://mesh.example.com/?login={token}&node={meshId}&viewmode=11
   - Terminal: https://mesh.example.com/?login={token}&node={meshId}&viewmode=12
   - Files: https://mesh.example.com/?login={token}&node={meshId}&viewmode=13
7. Log session start in remote_access_sessions
8. Return iframe URL to frontend
```

### 20.4 MeshCentral Integration Code Pattern

Based on how Tactical RMM integrates MeshCentral:

```typescript
// Backend: Generate MeshCentral login token
async function generateMeshToken(
  meshUrl: string,
  meshAdminUser: string,
  meshAdminPassword: string,
  targetNodeId: string,
  sessionType: "desktop" | "terminal" | "files",
  expiryMinutes: number = 60,
): Promise<{ token: string; iframeUrl: string }> {
  // Step 1: Login to MeshCentral API
  const loginResponse = await fetch(`${meshUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "loginToken",
      username: meshAdminUser,
      password: meshAdminPassword,
      tokenName: `hsa-${Date.now()}`,
      expire: expiryMinutes,
    }),
  });

  const { loginToken } = await loginResponse.json();

  // Step 2: Build scoped iframe URL
  const viewModes = {
    desktop: 11, // Remote desktop only
    terminal: 12, // Terminal only
    files: 13, // File browser only
  };

  const iframeUrl = new URL(meshUrl);
  iframeUrl.searchParams.set("login", loginToken);
  iframeUrl.searchParams.set("node", targetNodeId);
  iframeUrl.searchParams.set("viewmode", viewModes[sessionType].toString());
  iframeUrl.searchParams.set("hide", "31"); // Hide header, tabs, toolbar

  return { token: loginToken, iframeUrl: iframeUrl.toString() };
}
```

```tsx
// Frontend: Embedded remote session component (React)
function RemoteAccessPanel({ agentId, ticketId, sessionType }) {
  const [iframeUrl, setIframeUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);

  const startSession = async () => {
    setLoading(true);
    const response = await fetch("/functions/v1/remote-access-proxy", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        action: "generate-session",
        agent_id: agentId,
        ticket_id: ticketId,
        session_type: sessionType,
      }),
    });
    const { iframe_url } = await response.json();
    setIframeUrl(iframe_url);
    setLoading(false);
  };

  return (
    <div className={isFullScreen ? "fixed inset-0 z-50" : "w-full h-[600px]"}>
      {!iframeUrl ? (
        <button onClick={startSession} disabled={loading}>
          {loading ? "Connecting..." : "Start Session"}
        </button>
      ) : (
        <>
          <iframe
            src={iframeUrl}
            className="w-full h-full border-0"
            sandbox="allow-same-origin allow-scripts allow-forms"
            allow="clipboard-read; clipboard-write"
          />
          <div className="flex gap-2 p-2">
            <button onClick={() => setIsFullScreen(!isFullScreen)}>
              {isFullScreen ? "Exit Full Screen" : "Full Screen"}
            </button>
            <button onClick={endSession}>End Session</button>
          </div>
        </>
      )}
    </div>
  );
}
```

### 20.5 Combined Agent Installation

Single script to install both Wazuh + MeshCentral agents on a client device:

**Windows (PowerShell):**

```powershell
# install-hsa-agents.ps1
param(
    [string]$TenantApiKey,
    [string]$WazuhManagerIP,
    [string]$MeshCentralUrl,
    [string]$MeshInstallKey
)

Write-Host "=== HSA Security Agent Installer ==="

# 1. Install Wazuh Agent
Write-Host "Installing Wazuh Agent..."
Invoke-WebRequest -Uri "https://packages.wazuh.com/4.x/windows/wazuh-agent-4.9.0-1.msi" -OutFile "$env:TEMP\wazuh-agent.msi"
Start-Process msiexec.exe -Wait -ArgumentList "/i $env:TEMP\wazuh-agent.msi /q WAZUH_MANAGER=$WazuhManagerIP"
Start-Service WazuhSvc

# 2. Install MeshCentral Agent
Write-Host "Installing MeshCentral Agent..."
$meshAgentUrl = "$MeshCentralUrl/meshagents?id=3&meshid=$MeshInstallKey&installflags=0"
Invoke-WebRequest -Uri $meshAgentUrl -OutFile "$env:TEMP\meshagent.exe"
Start-Process "$env:TEMP\meshagent.exe" -Wait -ArgumentList "-install"

# 3. Report installation to HSA
Write-Host "Registering with HSA platform..."
$hostname = $env:COMPUTERNAME
Invoke-RestMethod -Uri "https://<project>.supabase.co/functions/v1/threat-detection-webhook" -Method POST -Headers @{
    "X-Api-Key" = $TenantApiKey
    "Content-Type" = "application/json"
} -Body (@{
    provider = "agent_registration"
    agent = @{
        name = $hostname
        os = "windows"
        os_version = (Get-CimInstance Win32_OperatingSystem).Caption
        wazuh_agent_id = (Get-Content "C:\Program Files (x86)\ossec-agent\etc\client.keys" | Select-String '^\d+' -AllMatches).Matches.Value
    }
} | ConvertTo-Json)

Write-Host "=== Installation Complete ==="
```

**macOS (Bash):**

```bash
#!/bin/bash
# install-hsa-agents.sh

TENANT_API_KEY="$1"
WAZUH_MANAGER_IP="$2"
MESHCENTRAL_URL="$3"
MESH_INSTALL_KEY="$4"

echo "=== HSA Security Agent Installer ==="

# 1. Install Wazuh Agent
echo "Installing Wazuh Agent..."
curl -so /tmp/wazuh-agent.pkg "https://packages.wazuh.com/4.x/macos/wazuh-agent-4.9.0-1.intel64.pkg"
sudo WAZUH_MANAGER="$WAZUH_MANAGER_IP" installer -pkg /tmp/wazuh-agent.pkg -target /
sudo /Library/Ossec/bin/wazuh-control start

# 2. Install MeshCentral Agent
echo "Installing MeshCentral Agent..."
curl -so /tmp/meshagent "$MESHCENTRAL_URL/meshagents?id=6&meshid=$MESH_INSTALL_KEY&installflags=0"
chmod +x /tmp/meshagent
sudo /tmp/meshagent -install

# 3. Report to HSA
echo "Registering with HSA platform..."
HOSTNAME=$(hostname)
curl -X POST "https://<project>.supabase.co/functions/v1/threat-detection-webhook" \
  -H "X-Api-Key: $TENANT_API_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"provider\":\"agent_registration\",\"agent\":{\"name\":\"$HOSTNAME\",\"os\":\"macos\"}}"

echo "=== Installation Complete ==="
```

### 20.6 Rollout Phases for Remote Access

| Phase          | Tasks                                                                                 | Timeline |
| -------------- | ------------------------------------------------------------------------------------- | -------- |
| **Phase RA-1** | Deploy MeshCentral server (Docker), configure iframe embedding + login tokens         | Week 1   |
| **Phase RA-2** | Create `remote-access-proxy` Edge Function, DB migration for `remote_access_sessions` | Week 1-2 |
| **Phase RA-3** | Add `mesh_agent_id` to `threat_detection_agents`, auto-linking by hostname            | Week 2   |
| **Phase RA-4** | Build `RemoteAccessPanel` UI component (iframe + controls)                            | Week 2-3 |
| **Phase RA-5** | Integrate into ticket detail page ("Remote Access" tab)                               | Week 3   |
| **Phase RA-6** | Permission model + audit logging                                                      | Week 3-4 |
| **Phase RA-7** | Combined agent installer scripts (Windows + macOS)                                    | Week 4   |
| **Phase RA-8** | End-to-end testing: alert → ticket → remote session                                   | Week 4-5 |

### 20.7 Updated Open Questions

Adding to the questions from Section 15:

8. **MeshCentral hosting** — Should MeshCentral be deployed per-tenant or shared across tenants with device group isolation?
9. **Session recording** — Should remote sessions be recorded (screen capture) for compliance? MeshCentral supports this but increases storage needs.
10. **Consent model** — Should the client device user be notified/prompted before an admin takes remote control? (Legal requirement in some jurisdictions)
11. **Network topology** — For clients behind NAT/firewalls, should we use MeshCentral's relay server or require VPN setup?
12. **Agent bundling** — Should we create a single "HSA Security Agent" installer that bundles both Wazuh + MeshCentral, or keep them as separate installations?

---

## 21. Client Device Requirements

### 21.1 Minimum Hardware Requirements

| Component      | Windows                                                | macOS                      |
| -------------- | ------------------------------------------------------ | -------------------------- |
| **OS Version** | Windows 10 (1809+) / Windows 11 / Windows Server 2016+ | macOS 10.15 (Catalina)+    |
| **CPU**        | 1 GHz+ (x86_64 or ARM64)                               | Intel or Apple Silicon     |
| **RAM**        | 512 MB free (agents use ~50-150 MB combined)           | 512 MB free                |
| **Disk**       | ~200 MB for both agents + logs                         | ~200 MB                    |
| **Network**    | Stable internet connection (1 Mbps+ recommended)       | Stable internet connection |

### 21.2 Software Requirements

| Requirement               | Wazuh Agent             | MeshCentral Agent                 | Notes                                                                                           |
| ------------------------- | ----------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Admin/root privileges** | ✅ Required for install | ✅ Required for install           | Both agents install as system services                                                          |
| **.NET Framework**        | ❌ Not needed           | ❌ Not needed                     | MeshCentral agent is standalone                                                                 |
| **Antivirus exclusions**  | ⚠️ Recommended          | ⚠️ Recommended                    | Some AV may flag agent behaviors (file scanning, remote desktop). Whitelist install directories |
| **Firewall**              | Outbound TCP 1514, 1515 | Outbound TCP 443 (or custom port) | **No inbound ports needed** — both agents connect outbound                                      |

### 21.3 Network Requirements

```
CLIENT DEVICE                                    YOUR INFRASTRUCTURE
─────────────────                                ─────────────────────

                    OUTBOUND ONLY (no inbound ports required)
                    ─────────────────────────────────────────

Wazuh Agent    ──── TCP 1514 (events) ──────────▶  Wazuh Manager
               ──── TCP 1515 (enrollment) ──────▶  Wazuh Manager

MeshCentral    ──── TCP 443 / WSS ──────────────▶  MeshCentral Server
Agent               (WebSocket, persistent)

               ──── UDP (WebRTC, optional) ─────▶  MeshCentral Server
                    (for faster remote desktop)
```

**Key point: No inbound firewall rules needed on the client.** Both agents establish **outbound** connections:

- **Wazuh Agent** → connects outbound to Wazuh Manager on TCP 1514/1515
- **MeshCentral Agent** → connects outbound to MeshCentral Server on TCP 443 via WebSocket

This means the system works even when the client is:

- Behind a corporate firewall
- Behind NAT (home router, office network)
- On a VPN
- On a mobile hotspot

The only requirement is that **outbound HTTPS/WebSocket traffic is not blocked**.

### 21.4 Agent Behavior on the Client Device

| Behavior                       | Wazuh Agent                            | MeshCentral Agent                           |
| ------------------------------ | -------------------------------------- | ------------------------------------------- |
| **Runs as**                    | Windows Service / macOS Daemon         | Windows Service / macOS Daemon              |
| **Starts on boot**             | ✅ Automatic                           | ✅ Automatic                                |
| **CPU usage (idle)**           | ~1-3%                                  | ~0.5-1%                                     |
| **CPU usage (active scan)**    | ~5-15% (during file integrity check)   | ~5-20% (during remote desktop)              |
| **Memory usage**               | ~40-80 MB                              | ~30-60 MB                                   |
| **Visible to user**            | ❌ No UI — runs silently in background | ⚠️ Configurable (see consent section below) |
| **Can be uninstalled by user** | Only with admin privileges             | Only with admin privileges                  |
| **Auto-updates**               | Via Wazuh Manager push                 | Via MeshCentral Server push                 |

### 21.5 What the Client Sees (or Doesn't See)

**Default behavior — Silent/Background mode:**

- Both agents run as system services with **no visible UI** and **no system tray icon**
- The end user sees **nothing** on their desktop — no popups, no notifications
- This is typical for **managed corporate devices** where IT has full control

**This is configurable** — see Section 22 for consent options.

---

## 22. Access Model, Consent & How Remote Access Works

### 22.1 How Does the Admin Access the Device?

Here's the step-by-step technical flow:

```
STEP 1: Agent Installation (One-time setup)
════════════════════════════════════════════
IT Admin runs install script on client device (or deploys via GPO/MDM)
  → Wazuh Agent installs as a service, connects outbound to Wazuh Manager
  → MeshCentral Agent installs as a service, connects outbound to MeshCentral Server
  → Both agents register and appear in their respective management consoles
  → HSA auto-links both agents by hostname

STEP 2: Persistent Connection (Always-on)
══════════════════════════════════════════
MeshCentral Agent maintains a persistent WebSocket connection to MeshCentral Server
  → This is like a "phone line" that's always open
  → Agent sends heartbeats every 30 seconds
  → Server knows if the device is online/offline in real-time
  → NO incoming firewall port needed — the agent calls out, not in

STEP 3: Admin Initiates Remote Session
══════════════════════════════════════
Admin clicks "Take Control" on a ticket in HSA
  → HSA backend calls MeshCentral API to generate a login token
  → Token is scoped to ONE specific device (not the whole fleet)
  → HSA returns an iframe URL to the admin's browser
  → Admin's browser loads MeshCentral UI in an iframe

STEP 4: Remote Desktop Session
═══════════════════════════════
MeshCentral Server sends a command through the WebSocket to the agent:
  "Start screen capture and input relay"
  → Agent captures the screen (using OS-level screen capture APIs)
  → Agent compresses frames and sends them to the server
  → Server relays frames to the admin's browser (HTML5 Canvas)
  → Admin's keyboard/mouse inputs go: Browser → Server → Agent → OS

STEP 5: Session End
═══════════════════
Admin clicks "End Session" or session times out
  → Agent stops screen capture and input relay
  → Session is logged in remote_access_sessions table
  → Audit record includes: who, when, how long, from what IP
```

### 22.2 Does It Require Approval from the Client?

**Short answer: It depends on the deployment model you choose.**

MeshCentral supports **three consent modes**, and this is a critical decision:

#### Mode A: Silent Access (No Consent Required)

```
Admin clicks "Take Control" → Session starts immediately
Client user sees: NOTHING (or a small toolbar if configured)
```

| Aspect                 | Details                                                                        |
| ---------------------- | ------------------------------------------------------------------------------ |
| **How it works**       | Admin connects instantly. No popup, no notification on the client device       |
| **Client awareness**   | User may not know they're being observed/controlled                            |
| **Use case**           | Corporate managed devices, server management, unattended support               |
| **Legal**              | ✅ Legal if device is company-owned AND employee signed an IT policy/agreement |
| **MeshCentral config** | `"consent": 0` (no consent flags)                                              |

**When this is appropriate:**

- Company-owned devices where employees have signed an IT usage policy
- Server/infrastructure machines with no interactive users
- Security incident response where speed is critical
- Devices enrolled in an MDM (Mobile Device Management) program

#### Mode B: Notification Only (User is Informed)

```
Admin clicks "Take Control" → Session starts → Client sees a notification
Client user sees: "Your IT admin has connected to this device" (non-blocking)
```

| Aspect                 | Details                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| **How it works**       | Admin connects immediately, but the client user sees a **notification bar** or **system tray popup** |
| **Client awareness**   | User knows someone is connected but **cannot block it**                                              |
| **Use case**           | Managed devices where transparency is required but the user cannot refuse                            |
| **Legal**              | ✅ Compliant with most EU/GDPR workplace monitoring regulations                                      |
| **MeshCentral config** | `"consent": 8` (notify user)                                                                         |

**Notification appearance on client:**

```
┌─────────────────────────────────────────────┐
│ ℹ️ HSA Security: Remote session active       │
│ Admin "Ahmed" is connected to this device.  │
│ Session started at 3:30 PM                  │
│                                    [OK]     │
└─────────────────────────────────────────────┘
```

MeshCentral also supports showing a **desktop toolbar**:

```
╔══════════════════════════════════════════════════╗
║ 🔴 Remote session active — Admin: Ahmed K.  [X] ║
╚══════════════════════════════════════════════════╝
```

#### Mode C: Consent Required (User Must Approve)

```
Admin clicks "Take Control" → Client sees a popup → User must click "Allow"
If user clicks "Deny" or doesn't respond → Session is REJECTED
```

| Aspect                 | Details                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| **How it works**       | Client user gets a **blocking popup** and must explicitly click **"Allow"** before the session starts |
| **Client awareness**   | Full awareness and control — user can refuse                                                          |
| **Timeout**            | If user doesn't respond within X seconds (configurable), session is denied                            |
| **Use case**           | BYOD (personal devices), external client support, regulated industries                                |
| **Legal**              | ✅ Maximum compliance — appropriate for all jurisdictions                                             |
| **MeshCentral config** | `"consent": 24` (prompt for consent + show toolbar)                                                   |

**Consent popup on client:**

```
┌───────────────────────────────────────────────┐
│                                               │
│  🔒 Remote Access Request                      │
│                                               │
│  "Ahmed K." from HSA Security Team is         │
│  requesting remote access to this device.     │
│                                               │
│  They will be able to:                        │
│  • See your screen                            │
│  • Control your keyboard and mouse            │
│  • Access files on this computer              │
│                                               │
│  Reason: Security Alert - Ticket #1234        │
│  "Possible ransomware activity detected"      │
│                                               │
│  ┌──────────┐         ┌──────────┐           │
│  │  Allow   │         │  Deny    │           │
│  └──────────┘         └──────────┘           │
│                                               │
│  ⏱️ Auto-deny in 120 seconds                   │
│                                               │
└───────────────────────────────────────────────┘
```

### 22.3 Recommended Consent Strategy per Scenario

| Scenario                                | Recommended Mode | Reason                                          |
| --------------------------------------- | ---------------- | ----------------------------------------------- |
| **Company-owned office PCs**            | Mode B (Notify)  | Transparency without blocking incident response |
| **Company-owned servers**               | Mode A (Silent)  | No interactive user, speed matters              |
| **Employee laptops (company-owned)**    | Mode B (Notify)  | Employee sees activity, can't block             |
| **BYOD personal devices**               | Mode C (Consent) | Legal requirement — user must approve           |
| **External client devices**             | Mode C (Consent) | Cannot access without explicit permission       |
| **Active security incident (critical)** | Mode A or B      | Speed is critical, policy should pre-authorize  |
| **Routine maintenance**                 | Mode B or C      | Not urgent, transparency is good practice       |

### 22.4 Configuring Consent in MeshCentral

MeshCentral uses **consent flags** (bitmask) per device group:

```json
{
  "domains": {
    "": {
      "deviceGroupConsentFlags": {
        "corporate_devices": 8,
        "byod_devices": 24,
        "servers": 0
      }
    }
  }
}
```

| Flag Value | Behavior                           |
| ---------- | ---------------------------------- |
| `0`        | No consent — silent access         |
| `1`        | Desktop notify                     |
| `2`        | Terminal notify                    |
| `4`        | Files notify                       |
| `8`        | Desktop prompt (consent required)  |
| `16`       | Terminal prompt (consent required) |
| `32`       | Files prompt (consent required)    |
| `64`       | Desktop connection toolbar         |

**Common combinations:**

- `0` = Full silent access
- `7` = Notify only (desktop + terminal + files)
- `8` = Desktop consent, everything else silent
- `24` = Desktop consent + terminal consent
- `56` = Consent for everything (desktop + terminal + files)
- `88` = Desktop consent + toolbar (most user-friendly)

### 22.5 HSA Platform Integration: Per-Tenant Consent Config

Each tenant can configure their own consent model in the HSA admin:

```sql
-- Added to messaging_channels config for threat_detection channel
{
  "remote_access": {
    "provider": "meshcentral",
    "mesh_url": "https://mesh.hsa-platform.com",
    "consent_mode": "notify",              -- "silent" | "notify" | "consent"
    "consent_timeout_seconds": 120,
    "show_connection_toolbar": true,
    "max_session_duration_minutes": 60,
    "allow_file_transfer": true,
    "allow_clipboard_sync": true,
    "record_sessions": false,
    "device_groups": {
      "corporate": { "consent_flags": 8 },
      "byod": { "consent_flags": 88 },
      "servers": { "consent_flags": 0 }
    }
  }
}
```

### 22.6 What Happens When the Device is Offline?

| Scenario                                             | Behavior                                                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Device powered off**                               | Agent status shows 🔴 Offline. Admin cannot connect. Ticket notes "Device unreachable"         |
| **Device sleeping/hibernating**                      | Same as offline. MeshCentral supports **Wake-on-LAN** if device is on the same network segment |
| **Device online but agent not running**              | Shows 🔴 Offline. Agent auto-starts on boot, so this is rare unless manually stopped           |
| **Device online, poor internet**                     | Session may be slow/laggy. MeshCentral auto-adjusts quality. Admin sees quality indicator      |
| **Device behind strict firewall (outbound blocked)** | Agent cannot connect to server. Requires firewall rule to allow outbound TCP 443               |

### 22.7 Security Safeguards on the Client Side

| Safeguard                     | Description                                                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Agent authentication**      | Agent must authenticate with the MeshCentral server using its unique key pair (generated at install). A rogue agent cannot impersonate a device |
| **TLS encryption**            | All traffic between agent and server is encrypted (TLS 1.2+)                                                                                    |
| **No inbound ports**          | Agent only makes outbound connections — attack surface on client is minimal                                                                     |
| **Admin privileges required** | Agent runs as SYSTEM/root — regular users cannot tamper with or uninstall it                                                                    |
| **Scoped tokens**             | Even if a login token is intercepted, it only grants access to ONE device for a limited time                                                    |
| **Session auto-timeout**      | Sessions automatically disconnect after configurable timeout (default 60 min)                                                                   |
| **Audit logging**             | Every remote session is logged (who, when, what device, duration) — cannot be tampered with by the admin who initiated it                       |

### 22.8 Legal & Compliance Considerations

| Jurisdiction                | Key Requirements                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **EU / GDPR**               | Must inform employees about monitoring. Consent mode B (notify) or C (consent) recommended. Document in employee handbook/IT policy |
| **US (varies by state)**    | Most states allow employer monitoring of company devices with notice. California requires explicit notice                           |
| **Middle East / GCC**       | Generally employer-friendly for company devices. Policy documentation recommended                                                   |
| **BYOD (any jurisdiction)** | **Always use consent mode C.** Cannot access personal devices without explicit approval                                             |

**Recommended legal documentation:**

1. **IT Acceptable Use Policy** — Employees sign acknowledging monitoring capabilities
2. **Remote Access Policy** — Specifies when and how remote access is used
3. **Incident Response Policy** — Pre-authorizes silent access during confirmed security incidents
4. **BYOD Agreement** — Separate agreement for personal devices with consent requirements

---

## Appendix B: Updated File Change Summary (Including Remote Access)

### New Files (10 total — 7 original + 3 new)

| File                                                                        | Lines (est.) |
| --------------------------------------------------------------------------- | ------------ |
| `supabase/functions/threat-detection-webhook/index.ts`                      | ~500         |
| `supabase/functions/_shared/threat-providers/mod.ts`                        | ~50          |
| `supabase/functions/_shared/threat-providers/wazuh.ts`                      | ~200         |
| `supabase/functions/_shared/threat-providers/custom-agent.ts`               | ~150         |
| `supabase/functions/_shared/threat-providers/types.ts`                      | ~100         |
| `supabase/migrations/templates/create_threat_detection_tables_and_rpcs.sql` | ~400         |
| `supabase/migrations/templates/create_security_ticket_categories.sql`       | ~150         |
| **`supabase/functions/remote-access-proxy/index.ts`**                       | **~350**     |
| **`supabase/migrations/templates/create_remote_access_tables.sql`**         | **~100**     |
| **`docker/meshcentral/docker-compose.yml`**                                 | **~50**      |

### Modified Files (8 total — 6 original + 2 new)

| File                                               | Change                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `_shared/channel-types.ts`                         | Add `threat_detection` type + config (~30 lines)                               |
| `_shared/realtime-broadcast.ts`                    | Add `threat_alert` + `remote_session` events (~60 lines)                       |
| `auto-assignment/index.ts`                         | Security team routing logic (~20 lines)                                        |
| `sla-management/index.ts`                          | Security SLA profiles (~15 lines)                                              |
| `migrations/templates/_template_creator_blank.sql` | Threat detection channel seed (~10 lines)                                      |
| Admin UI components                                | New pages (separate scope)                                                     |
| **`threat_detection_agents` table**                | **Add `mesh_agent_id`, `mesh_device_group`, `remote_access_provider` columns** |
| **Admin UI: Ticket detail page**                   | **Add "Remote Access" tab with embedded iframe**                               |

### Updated Total Estimated Effort

- **Backend (Edge Functions + DB):** ~2,000 lines of code
- **Admin UI (Threat + Remote Access):** ~3,000 lines (separate scope)
- **Wazuh Integration Script:** ~100 lines Python
- **Custom Agent (optional):** ~1,500 lines Python
- **MeshCentral Deployment:** ~50 lines Docker config + ~200 lines setup scripts
- **Combined Agent Installers:** ~100 lines PowerShell + ~80 lines Bash
