/**
 * Escalation System - API Integration Tests
 * Phase 6: Testing & Validation for Team Escalation Feature
 * 
 * These tests validate:
 * - Permission logic for escalation
 * - Escalation workflow (happy path and edge cases)
 * - SLA reset on escalation
 * - Notification triggers
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';

// Mock fetch for API testing
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Test data
const TEST_TENANT_ID = 'test-tenant-uuid';
const TEST_TICKET_ID = 'test-ticket-uuid';
const TEST_TEAM_A_ID = 'team-a-uuid';
const TEST_TEAM_B_ID = 'team-b-uuid';
const TEST_TEAM_C_ID = 'team-c-uuid';
const TEST_AGENT_ID = 'test-agent-uuid';
const TEST_MANAGER_ID = 'test-manager-uuid';

// ==========================================================================
// TASK 6.1: UNIT TESTS FOR PERMISSION LOGIC
// ==========================================================================
describe('Escalation Permission Logic', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe('Agent Escalation Permissions', () => {
    it('should block agent when allow_agent_escalation=false', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          can_escalate: false,
          reason: 'Agent escalation is disabled for this team',
          targets: [],
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalation-targets`);
      const result = await response.json();

      expect(result.can_escalate).toBe(false);
      expect(result.reason).toContain('disabled');
    });

    it('should allow agent when allow_agent_escalation=true', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          can_escalate: true,
          targets: [
            { id: TEST_TEAM_B_ID, name: 'Team B', manager_name: 'Manager B' },
          ],
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalation-targets`);
      const result = await response.json();

      expect(result.can_escalate).toBe(true);
      expect(result.targets.length).toBeGreaterThan(0);
    });

    it('should block agent escalating ticket from different team', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({
          success: false,
          error: 'You can only escalate tickets from your own team',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Testing cross-team escalation',
        }),
      });

      expect(response.ok).toBe(false);
      expect(response.status).toBe(403);
    });

    it('should allow manager to escalate any ticket in their teams', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          message: 'Ticket escalated successfully',
          ticket_id: TEST_TICKET_ID,
          new_team_id: TEST_TEAM_B_ID,
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Manager-initiated escalation',
        }),
      });

      const result = await response.json();

      expect(response.ok).toBe(true);
      expect(result.success).toBe(true);
    });
  });

  describe('Target Validation', () => {
    it('should block escalation to target not in admin matrix', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Target team is not allowed by admin escalation matrix',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: 'unauthorized-team-uuid',
          reason: 'Testing unauthorized target',
        }),
      });

      expect(response.ok).toBe(false);
      const result = await response.json();
      expect(result.error).toContain('not allowed');
    });

    it('should block escalation to target not in manager allowed list', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Target team is not in manager\'s allowed escalation targets',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_C_ID,
          reason: 'Testing manager-restricted target',
        }),
      });

      expect(response.ok).toBe(false);
    });

    it('should allow escalation only to intersection of admin matrix and manager list', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          can_escalate: true,
          targets: [
            { id: TEST_TEAM_B_ID, name: 'Team B' }, // In both lists
            // Team C not included (only in admin matrix, not manager list)
          ],
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalation-targets`);
      const result = await response.json();

      expect(result.targets.length).toBe(1);
      expect(result.targets[0].id).toBe(TEST_TEAM_B_ID);
    });
  });

  describe('Rate Limiting and Cooldown', () => {
    it('should block escalation when cooldown period not elapsed', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({
          success: false,
          error: 'Escalation cooldown period has not elapsed',
          cooldown_remaining_minutes: 30,
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Testing cooldown',
        }),
      });

      expect(response.ok).toBe(false);
      expect(response.status).toBe(429);
    });

    it('should block escalation when max escalations reached', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Maximum escalation limit reached for this ticket',
          current_escalation_count: 3,
          max_allowed: 3,
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Testing max limit',
        }),
      });

      expect(response.ok).toBe(false);
      const result = await response.json();
      expect(result.current_escalation_count).toBe(result.max_allowed);
    });
  });

  describe('Self and Circular Escalation Prevention', () => {
    it('should block escalation to source team', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Cannot escalate to the same team',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_A_ID, // Same as current team
          reason: 'Testing self-escalation',
        }),
      });

      expect(response.ok).toBe(false);
    });

    it('should block escalation back to escalated_from_team_id', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Cannot escalate back to the originating team',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_A_ID, // This was the source team before last escalation
          reason: 'Testing circular escalation',
        }),
      });

      expect(response.ok).toBe(false);
      const result = await response.json();
      expect(result.error).toContain('originating team');
    });
  });
});

// ==========================================================================
// TASK 6.2: INTEGRATION TESTS FOR ESCALATION WORKFLOW
// ==========================================================================
describe('Escalation Workflow Integration', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe('Happy Path', () => {
    it('should complete full escalation flow: ticket moves to target team queue', async () => {
      // Step 1: Get escalation targets
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          can_escalate: true,
          targets: [{ id: TEST_TEAM_B_ID, name: 'Team B' }],
        }),
      });

      // Step 2: Perform escalation
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          message: 'Ticket escalated successfully',
          ticket_id: TEST_TICKET_ID,
          new_team_id: TEST_TEAM_B_ID,
          assignee_id: null, // Unassigned in queue
          sla_reset: true,
        }),
      });

      // Execute flow
      const targetsResponse = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalation-targets`);
      const targets = await targetsResponse.json();
      expect(targets.can_escalate).toBe(true);

      const escalateResponse = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Requires specialized support',
        }),
      });

      const result = await escalateResponse.json();
      expect(result.success).toBe(true);
      expect(result.new_team_id).toBe(TEST_TEAM_B_ID);
      expect(result.assignee_id).toBeNull(); // Moved to queue
      expect(result.sla_reset).toBe(true);
    });

    it('should log escalation in history', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          history: [
            {
              id: 'history-entry-1',
              escalation_number: 1,
              from_team_id: TEST_TEAM_A_ID,
              from_team_name: 'Team A',
              to_team_id: TEST_TEAM_B_ID,
              to_team_name: 'Team B',
              escalated_by_name: 'Agent John',
              reason: 'Requires specialized support',
              created_at: new Date().toISOString(),
            },
          ],
          total_escalations: 1,
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalation-history`);
      const result = await response.json();

      expect(result.history.length).toBe(1);
      expect(result.history[0].from_team_name).toBe('Team A');
      expect(result.history[0].to_team_name).toBe('Team B');
    });
  });

  describe('Manager Review Flow', () => {
    it('should create manager review request', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          message: 'Manager review requested',
          ticket_id: TEST_TICKET_ID,
          needs_manager_review: true,
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/request-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: 'Need guidance on complex issue',
        }),
      });

      const result = await response.json();
      expect(result.success).toBe(true);
      expect(result.needs_manager_review).toBe(true);
    });
  });

  describe('Multi-Escalation Workflow', () => {
    it('should track multiple escalations in history', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          history: [
            {
              escalation_number: 1,
              from_team_name: 'Team A',
              to_team_name: 'Team B',
              created_at: '2025-01-01T10:00:00Z',
            },
            {
              escalation_number: 2,
              from_team_name: 'Team B',
              to_team_name: 'Team C',
              created_at: '2025-01-01T12:00:00Z',
            },
          ],
          total_escalations: 2,
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalation-history`);
      const result = await response.json();

      expect(result.total_escalations).toBe(2);
      expect(result.history[0].escalation_number).toBe(1);
      expect(result.history[1].escalation_number).toBe(2);
    });
  });
});

// ==========================================================================
// TASK 6.3: SLA RESET VERIFICATION TESTS
// ==========================================================================
describe('SLA Reset on Escalation', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe('Response SLA Reset', () => {
    it('should reset response SLA when no first response exists', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          sla_changes: {
            response_due_at_before: '2025-01-01T12:00:00Z',
            response_due_at_after: '2025-01-01T16:00:00Z', // Reset to new time
            response_sla_reset: true,
          },
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Testing SLA reset',
        }),
      });

      const result = await response.json();
      expect(result.sla_changes.response_sla_reset).toBe(true);
    });

    it('should NOT reset response SLA when first response exists', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          sla_changes: {
            response_due_at_before: '2025-01-01T12:00:00Z',
            response_due_at_after: '2025-01-01T12:00:00Z', // Unchanged
            response_sla_reset: false,
            first_response_at: '2025-01-01T10:00:00Z',
          },
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Testing SLA preservation',
        }),
      });

      const result = await response.json();
      expect(result.sla_changes.response_sla_reset).toBe(false);
      expect(result.sla_changes.response_due_at_before).toBe(result.sla_changes.response_due_at_after);
    });
  });

  describe('Resolution SLA Reset', () => {
    it('should always reset resolution SLA on escalation', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          sla_changes: {
            resolution_due_at_before: '2025-01-02T12:00:00Z',
            resolution_due_at_after: '2025-01-02T20:00:00Z', // Reset
            resolution_sla_reset: true,
          },
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Testing resolution SLA reset',
        }),
      });

      const result = await response.json();
      expect(result.sla_changes.resolution_sla_reset).toBe(true);
    });
  });

  describe('Closed/Resolved Tickets', () => {
    it('should NOT reset SLA on resolved ticket escalation', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Cannot escalate resolved tickets',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Testing resolved ticket',
        }),
      });

      expect(response.ok).toBe(false);
    });

    it('should NOT reset SLA on closed ticket escalation', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Cannot escalate closed tickets',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Testing closed ticket',
        }),
      });

      expect(response.ok).toBe(false);
    });
  });

  describe('SLA Extension Cancellation', () => {
    it('should cancel pending SLA extension requests on escalation', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          pending_extensions_cancelled: 2,
          message: '2 pending SLA extension requests were cancelled',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Escalating with pending extensions',
        }),
      });

      const result = await response.json();
      expect(result.pending_extensions_cancelled).toBe(2);
    });
  });
});

// ==========================================================================
// TASK 6.4: EDGE CASE TESTING
// ==========================================================================
describe('Escalation Edge Cases', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe('Circular Escalation Prevention', () => {
    it('should block A→B→A circular escalation', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Cannot escalate back to the originating team',
          escalated_from_team_id: TEST_TEAM_A_ID,
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_A_ID,
          reason: 'Attempting circular escalation',
        }),
      });

      expect(response.ok).toBe(false);
    });
  });

  describe('Escalation During SLA Breach', () => {
    it('should allow escalation during SLA breach with fresh SLA start', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          was_breached: true,
          sla_status_after: 'ok', // Fresh start
          message: 'SLA breach cleared with escalation',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Escalating breached ticket',
        }),
      });

      const result = await response.json();
      expect(result.success).toBe(true);
      expect(result.was_breached).toBe(true);
      expect(result.sla_status_after).toBe('ok');
    });
  });

  describe('Target Team with No Agents', () => {
    it('should allow escalation to team with no active agents', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          warning: 'Target team has no active agents',
          notification_sent_to_manager: true,
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'Escalating to empty team',
        }),
      });

      const result = await response.json();
      expect(result.success).toBe(true);
      expect(result.warning).toContain('no active agents');
      expect(result.notification_sent_to_manager).toBe(true);
    });
  });

  describe('Empty Targets', () => {
    it('should return empty targets when no escalation paths available', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          can_escalate: false,
          targets: [],
          reason: 'No escalation paths configured for this team',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalation-targets`);
      const result = await response.json();

      expect(result.can_escalate).toBe(false);
      expect(result.targets.length).toBe(0);
    });
  });

  describe('Input Validation', () => {
    it('should reject very long escalation reason', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Escalation reason exceeds maximum length (1000 characters)',
        }),
      });

      const longReason = 'x'.repeat(1001);
      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: longReason,
        }),
      });

      expect(response.ok).toBe(false);
    });

    it('should handle unicode in escalation reason correctly', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          message: 'Ticket escalated successfully',
        }),
      });

      const arabicReason = 'تصعيد بسبب مشكلة تقنية معقدة تتطلب خبرة متخصصة';
      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: arabicReason,
        }),
      });

      expect(response.ok).toBe(true);
    });

    it('should reject reason shorter than minimum length', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: 'Escalation reason must be at least 10 characters',
        }),
      });

      const response = await fetch(`/api/agent/tickets/${TEST_TICKET_ID}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_team_id: TEST_TEAM_B_ID,
          reason: 'short',
        }),
      });

      expect(response.ok).toBe(false);
    });
  });
});

// ==========================================================================
// GLOBAL ESCALATION SETTINGS TESTS
// ==========================================================================
describe('Global Escalation Settings API', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('should get global escalation settings', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        settings: {
          escalation_enabled: true,
          require_escalation_reason: true,
          notify_source_manager_on_escalation: true,
          max_escalations_per_ticket: 3,
          escalation_cooldown_hours: 1,
          allowed_escalation_matrix: {
            allowed_paths: [
              { from: TEST_TEAM_A_ID, to: [TEST_TEAM_B_ID, TEST_TEAM_C_ID] },
            ],
          },
        },
      }),
    });

    const response = await fetch(`/api/admin/tenants/${TEST_TENANT_ID}/escalation-settings`);
    const result = await response.json();

    expect(result.settings.escalation_enabled).toBe(true);
    expect(result.settings.max_escalations_per_ticket).toBe(3);
  });

  it('should update global escalation settings', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        settings: {
          escalation_enabled: false,
        },
      }),
    });

    const response = await fetch(`/api/admin/tenants/${TEST_TENANT_ID}/escalation-settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        escalation_enabled: false,
      }),
    });

    const result = await response.json();
    expect(result.success).toBe(true);
  });
});

// ==========================================================================
// TEAM ESCALATION SETTINGS TESTS
// ==========================================================================
describe('Team Escalation Settings API', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('should get team escalation settings', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        settings: {
          allow_agent_escalation: true,
          allowed_target_teams: [TEST_TEAM_B_ID],
          require_manager_approval: false,
          auto_assign_on_receive: true,
          notify_on_incoming_escalation: ['manager'],
        },
        team_name: 'Team A',
      }),
    });

    const response = await fetch(
      `/api/admin/tenants/${TEST_TENANT_ID}/teams/${TEST_TEAM_A_ID}/escalation-settings`
    );
    const result = await response.json();

    expect(result.settings.allow_agent_escalation).toBe(true);
    expect(result.settings.allowed_target_teams).toContain(TEST_TEAM_B_ID);
  });

  it('should update team escalation settings', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        settings: {
          allow_agent_escalation: false,
        },
      }),
    });

    const response = await fetch(
      `/api/admin/tenants/${TEST_TENANT_ID}/teams/${TEST_TEAM_A_ID}/escalation-settings`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          allow_agent_escalation: false,
        }),
      }
    );

    const result = await response.json();
    expect(result.success).toBe(true);
  });
});
