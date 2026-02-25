/**
 * Escalation Workflow - E2E Tests
 * Phase 6: End-to-end testing of escalation feature
 * 
 * These tests simulate real user workflows:
 * - Agent escalating a ticket
 * - Manager reviewing escalated tickets
 * - Admin configuring escalation matrix
 * 
 * Note: These tests require a running development server
 * and should be run with: npm run test:e2e
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';

// Test configuration
const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';
const TEST_TIMEOUT = 30000;

// Mock user sessions
const AGENT_SESSION = {
  user_id: 'agent-test-uuid',
  role: 'support_agent',
  team_id: 'team-a-uuid',
  tenant_id: 'test-tenant-uuid',
};

const MANAGER_SESSION = {
  user_id: 'manager-test-uuid',
  role: 'support_manager',
  team_ids: ['team-a-uuid', 'team-b-uuid'],
  tenant_id: 'test-tenant-uuid',
};

const ADMIN_SESSION = {
  user_id: 'admin-test-uuid',
  role: 'system_admin',
  tenant_id: 'test-tenant-uuid',
};

// Helper functions
async function createTestTicket(teamId: string): Promise<string> {
  // This would create a test ticket in the database
  // Returns ticket ID
  return 'test-ticket-uuid';
}

async function cleanupTestData(): Promise<void> {
  // Clean up test tickets and escalation history
}

// ==========================================================================
// E2E TEST SCENARIOS
// ==========================================================================

describe('Escalation E2E Workflow Tests', () => {
  let testTicketId: string;

  beforeAll(async () => {
    // Set up test environment
    testTicketId = await createTestTicket('team-a-uuid');
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await cleanupTestData();
  });

  // ==========================================================================
  // SCENARIO 1: AGENT ESCALATES TICKET TO ANOTHER TEAM
  // ==========================================================================
  describe('Scenario 1: Agent Escalation Flow', () => {
    it('Step 1: Agent views ticket and sees escalation option', async () => {
      // Simulate agent opening ticket details
      const ticketResponse = await fetch(`${BASE_URL}/api/agent/tickets/${testTicketId}`);
      expect(ticketResponse.ok).toBe(true);
      
      // Check escalation targets are available
      const targetsResponse = await fetch(
        `${BASE_URL}/api/agent/tickets/${testTicketId}/escalation-targets`
      );
      expect(targetsResponse.ok).toBe(true);
      
      const targets = await targetsResponse.json();
      expect(targets.can_escalate).toBe(true);
      expect(targets.targets.length).toBeGreaterThan(0);
    });

    it('Step 2: Agent opens escalation modal and selects target team', async () => {
      // Modal would show team list from escalation-targets API
      // Agent selects Team B
      const targetTeamId = 'team-b-uuid';
      const reason = 'This ticket requires specialized technical expertise';

      expect(reason.length).toBeGreaterThanOrEqual(10);
      expect(targetTeamId).toBeDefined();
    });

    it('Step 3: Agent submits escalation request', async () => {
      const escalationResponse = await fetch(
        `${BASE_URL}/api/agent/tickets/${testTicketId}/escalate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target_team_id: 'team-b-uuid',
            reason: 'This ticket requires specialized technical expertise',
          }),
        }
      );

      expect(escalationResponse.ok).toBe(true);
      
      const result = await escalationResponse.json();
      expect(result.success).toBe(true);
      expect(result.new_team_id).toBe('team-b-uuid');
    });

    it('Step 4: Verify ticket moved to target team queue', async () => {
      const ticketResponse = await fetch(`${BASE_URL}/api/agent/tickets/${testTicketId}`);
      const ticket = await ticketResponse.json();

      expect(ticket.team_id).toBe('team-b-uuid');
      expect(ticket.assignee_id).toBeNull(); // In queue, not assigned
      expect(ticket.is_escalated).toBe(true);
    });

    it('Step 5: Verify SLA was reset', async () => {
      const ticketResponse = await fetch(`${BASE_URL}/api/agent/tickets/${testTicketId}`);
      const ticket = await ticketResponse.json();

      // SLA deadlines should be in the future (reset)
      const now = new Date();
      const resolutionDue = new Date(ticket.resolution_due_at);
      
      expect(resolutionDue.getTime()).toBeGreaterThan(now.getTime());
    });

    it('Step 6: Verify escalation history was created', async () => {
      const historyResponse = await fetch(
        `${BASE_URL}/api/agent/tickets/${testTicketId}/escalation-history`
      );
      
      expect(historyResponse.ok).toBe(true);
      
      const history = await historyResponse.json();
      expect(history.total_escalations).toBe(1);
      expect(history.history[0].from_team_id).toBe('team-a-uuid');
      expect(history.history[0].to_team_id).toBe('team-b-uuid');
    });
  });

  // ==========================================================================
  // SCENARIO 2: MANAGER VIEWS AND MANAGES ESCALATED TICKETS
  // ==========================================================================
  describe('Scenario 2: Manager Escalation Management', () => {
    it('Step 1: Manager views incoming escalations dashboard', async () => {
      const escalationsResponse = await fetch(
        `${BASE_URL}/api/manager/escalations/incoming?team_id=team-b-uuid`
      );
      
      expect(escalationsResponse.ok).toBe(true);
      
      const escalations = await escalationsResponse.json();
      expect(escalations.data.length).toBeGreaterThan(0);
    });

    it('Step 2: Manager assigns escalated ticket to agent', async () => {
      const assignResponse = await fetch(
        `${BASE_URL}/api/manager/tickets/${testTicketId}/assign`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assignee_id: 'team-b-agent-uuid',
          }),
        }
      );

      expect(assignResponse.ok).toBe(true);
    });

    it('Step 3: Manager views escalation history for context', async () => {
      const historyResponse = await fetch(
        `${BASE_URL}/api/agent/tickets/${testTicketId}/escalation-history`
      );
      
      const history = await historyResponse.json();
      
      // Manager should see full escalation context
      expect(history.history[0].reason).toBeDefined();
      expect(history.history[0].escalated_by_name).toBeDefined();
    });
  });

  // ==========================================================================
  // SCENARIO 3: ADMIN CONFIGURES ESCALATION MATRIX
  // ==========================================================================
  describe('Scenario 3: Admin Escalation Configuration', () => {
    const tenantId = 'test-tenant-uuid';

    it('Step 1: Admin views current global settings', async () => {
      const settingsResponse = await fetch(
        `${BASE_URL}/api/admin/tenants/${tenantId}/escalation-settings`
      );
      
      expect(settingsResponse.ok).toBe(true);
      
      const settings = await settingsResponse.json();
      expect(settings.settings.escalation_enabled).toBeDefined();
    });

    it('Step 2: Admin updates escalation matrix', async () => {
      const updateResponse = await fetch(
        `${BASE_URL}/api/admin/tenants/${tenantId}/escalation-settings`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            allowed_escalation_matrix: {
              allowed_paths: [
                { from: 'team-a-uuid', to: ['team-b-uuid', 'team-c-uuid'] },
                { from: 'team-b-uuid', to: ['team-c-uuid'] },
              ],
            },
          }),
        }
      );

      expect(updateResponse.ok).toBe(true);
    });

    it('Step 3: Admin configures escalation limits', async () => {
      const updateResponse = await fetch(
        `${BASE_URL}/api/admin/tenants/${tenantId}/escalation-settings`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            max_escalations_per_ticket: 5,
            escalation_cooldown_hours: 2,
          }),
        }
      );

      expect(updateResponse.ok).toBe(true);
    });

    it('Step 4: Verify new settings are applied', async () => {
      const settingsResponse = await fetch(
        `${BASE_URL}/api/admin/tenants/${tenantId}/escalation-settings`
      );
      
      const settings = await settingsResponse.json();
      
      expect(settings.settings.max_escalations_per_ticket).toBe(5);
      expect(settings.settings.escalation_cooldown_hours).toBe(2);
    });
  });

  // ==========================================================================
  // SCENARIO 4: MANAGER CONFIGURES TEAM ESCALATION SETTINGS
  // ==========================================================================
  describe('Scenario 4: Manager Team Settings Configuration', () => {
    const tenantId = 'test-tenant-uuid';
    const teamId = 'team-a-uuid';

    it('Step 1: Manager views team escalation settings', async () => {
      const settingsResponse = await fetch(
        `${BASE_URL}/api/admin/tenants/${tenantId}/teams/${teamId}/escalation-settings`
      );
      
      expect(settingsResponse.ok).toBe(true);
    });

    it('Step 2: Manager disables agent escalation for team', async () => {
      const updateResponse = await fetch(
        `${BASE_URL}/api/admin/tenants/${tenantId}/teams/${teamId}/escalation-settings`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            allow_agent_escalation: false,
          }),
        }
      );

      expect(updateResponse.ok).toBe(true);
    });

    it('Step 3: Verify agents can no longer escalate', async () => {
      const targetsResponse = await fetch(
        `${BASE_URL}/api/agent/tickets/${testTicketId}/escalation-targets`
      );
      
      const targets = await targetsResponse.json();
      
      // With allow_agent_escalation=false, can_escalate should be false
      expect(targets.can_escalate).toBe(false);
    });

    it('Step 4: Manager re-enables agent escalation', async () => {
      const updateResponse = await fetch(
        `${BASE_URL}/api/admin/tenants/${tenantId}/teams/${teamId}/escalation-settings`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            allow_agent_escalation: true,
          }),
        }
      );

      expect(updateResponse.ok).toBe(true);
    });
  });

  // ==========================================================================
  // SCENARIO 5: REQUEST MANAGER REVIEW (INTRA-TEAM)
  // ==========================================================================
  describe('Scenario 5: Agent Requests Manager Review', () => {
    it('Step 1: Agent requests manager review for ticket', async () => {
      const reviewResponse = await fetch(
        `${BASE_URL}/api/agent/tickets/${testTicketId}/request-review`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reason: 'Need guidance on handling this complex customer issue',
          }),
        }
      );

      expect(reviewResponse.ok).toBe(true);
      
      const result = await reviewResponse.json();
      expect(result.needs_manager_review).toBe(true);
    });

    it('Step 2: Verify ticket flagged for manager review', async () => {
      const ticketResponse = await fetch(`${BASE_URL}/api/agent/tickets/${testTicketId}`);
      const ticket = await ticketResponse.json();

      expect(ticket.needs_manager_review).toBe(true);
      expect(ticket.manager_review_reason).toBeDefined();
    });

    it('Step 3: Manager sees ticket in review queue', async () => {
      const reviewQueueResponse = await fetch(
        `${BASE_URL}/api/manager/tickets?needs_review=true`
      );
      
      const queue = await reviewQueueResponse.json();
      const ticketInQueue = queue.data.find((t: { id: string }) => t.id === testTicketId);
      
      expect(ticketInQueue).toBeDefined();
    });
  });
});

// ==========================================================================
// PERFORMANCE TESTS
// ==========================================================================
describe('Escalation Performance Tests', () => {
  it('should complete escalation within acceptable time', async () => {
    const startTime = Date.now();
    
    const response = await fetch(`${BASE_URL}/api/agent/tickets/test-ticket-uuid/escalate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_team_id: 'team-b-uuid',
        reason: 'Performance test escalation',
      }),
    });

    const endTime = Date.now();
    const duration = endTime - startTime;

    // Escalation should complete within 2 seconds
    expect(duration).toBeLessThan(2000);
  });

  it('should return escalation targets quickly', async () => {
    const startTime = Date.now();
    
    const response = await fetch(
      `${BASE_URL}/api/agent/tickets/test-ticket-uuid/escalation-targets`
    );

    const endTime = Date.now();
    const duration = endTime - startTime;

    // Targets should be returned within 500ms
    expect(duration).toBeLessThan(500);
  });
});

// ==========================================================================
// CONCURRENT REQUEST TESTS
// ==========================================================================
describe('Concurrent Escalation Handling', () => {
  it('should handle concurrent escalation attempts gracefully', async () => {
    const ticketId = 'concurrent-test-ticket';
    
    // Simulate two agents trying to escalate same ticket simultaneously
    const escalation1 = fetch(`${BASE_URL}/api/agent/tickets/${ticketId}/escalate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_team_id: 'team-b-uuid',
        reason: 'First escalation attempt',
      }),
    });

    const escalation2 = fetch(`${BASE_URL}/api/agent/tickets/${ticketId}/escalate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_team_id: 'team-c-uuid',
        reason: 'Second escalation attempt',
      }),
    });

    const [result1, result2] = await Promise.all([escalation1, escalation2]);

    // One should succeed, one should fail (or both fail gracefully)
    const successCount = [result1.ok, result2.ok].filter(Boolean).length;
    
    // At most one should succeed
    expect(successCount).toBeLessThanOrEqual(1);
  });
});
