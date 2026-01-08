# Manager Escalation Customization Capability Report

**Date**: 2026-01-08  
**Analysis Target**: Tenant `nojomarwa` Configured Capabilities

---

## 1. Executive Summary

The system is fully configured to allow Team Managers to function as "mini-admins" for their specific teams. They can override global defaults with high granularity, specifically regarding **time limits (minutes vs hours)**, **escalation targets**, and **approval workflows**.

The database logic (`escalate_ticket` RPC) is smart: it checks for team-specific settings first, and gracefully falls back to global admin settings if no team overrides exist.

---

## 2. Detailed Customization Capabilities

### A. Operational Limits (Time & Frequency)
This is the most powerful customization area. While Admins set broad "safety nets" (e.g., 1 hour cooldown), Managers can tune this for high-velocity teams.

| Feature | Global Setting (Admin) | Manager Override (Team) | Logic Applied |
|---------|------------------------|-------------------------|---------------|
| **Cooldown Period** | **Hours** (Integer) | **Minutes** (Integer) | **Team First**. The system converts global hours to minutes (e.g., 1 hr = 60 mins) and compares. <br>✅ *Benefit*: Managers can set distinct, faster cooldowns (e.g., "15 minutes" for urgent teams). |
| **Max Escalations** | Global limit (e.g., 3) | Team limit (e.g., 5) | **Team First**. Specific teams can be allowed more (or fewer) "hops" than the global default. |

### B. Traffic Control (Allowed Targets)
Managers control where their agents can send tickets. This prevents "dumping" tickets on wrong teams.

*   **Administration Matrix**: The Admin defines the "Physical Capability" (e.g., Team A *can* physically escalate to B).
*   **Manager Filter**: The Manager defines the "Operational Policy" (e.g., Even if I *can* escalate to B, I only want my agents escalating to C right now).
*   **Logic**: A target must be in **BOTH** the Admin's matrix AND the Manager's allowed list. This ensures Managers can restrict flow but cannot bypass Admin security limits.

### C. Workflow & Governance

1.  **Agent Permissions**:
    *   Managers can toggle `allow_agent_escalation`.
    *   *Use Case*: Turn this OFF to force all escalations to go through the Manager/Lead.

2.  **Incoming QA (Approvals)**:
    *   Setting: `require_manager_approval`
    *   *Use Case*: New teams or sensitive queues can require the Manager to "accept" an escalation before it lands in the general pool.

3.  **Assignment Logic**:
    *   Setting: `auto_assign_on_receive`
    *   *Use Case*: If ON, the ticket stays unassigned. If OFF (or custom logic), it can go to a specific member.

### D. Notifications
Managers can customize *who* gets bothered by incoming escalations.
*   **Options**: `manager` only, `all_agents`, or specific roles.
*   *Benefit*: Reduces noise. Critical teams usually alert "all agents", while standard tiers might only notify the lead.

---

## 3. Operations & API Structure

The backend structure supports these features robustly:

### RPC Function: `escalate_ticket`
*   **Smart Fallback**: `v_cooldown_minutes := COALESCE(v_team_cooldown_minutes, v_global_settings.escalation_cooldown_hours * 60, 60);`
    *   This code proves the system prioritizes the manager's minute-level setting.
*   **Safety Checks**: It validates status, ownership, and permissions *before* applying any routing.

### Settings Storage
*   Stored in `teams.escalation_settings` (JSONB).
*   This schema-less structure allows adding new flags (e.g., `VIP_escalation_only`) in the future without database migrations.

---

## 4. Recommendations for Managers

To fully utilize these tools, Managers should:

1.  **Define "Fast Lanes"**: For L1 Support, set `escalation_cooldown_minutes` to `15` or `30` (overriding the global `1` hour) to keep tickets moving.
2.  **Restrict Destinations**: Initially, selecting *only* the specific "Next Tier" team (e.g., L2) in `allowed_target_teams` prevents accidental escalations to unrelated departments (like HR or Finance).
3.  **Monitor "Bounce"**: If `max_escalations_per_ticket` is hit frequently, consider increasing the team limit or investigating why tickets aren't being resolved.

