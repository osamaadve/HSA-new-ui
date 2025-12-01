# Dashboard Analytics Backend Specification

**Date:** December 1, 2024  
**Status:** Backend Required

---

## Overview

Backend API specification for Dashboard Analytics. Provides aggregated metrics, trend data, and system-wide statistics for the admin dashboard.

---

## API Endpoints

### 1. Get Dashboard Analytics Overview

**Endpoint:** `GET /api/admin/analytics/overview`

**Description:** Returns comprehensive dashboard metrics including key stats, trends, and recent activity.

**Query Parameters:**
- `from` (optional): Start date (ISO 8601 format, default: 30 days ago)
- `to` (optional): End date (ISO 8601 format, default: now)
- `tenant_id` (optional): Filter by specific tenant

**Response:**
```json
{
  "metrics": {
    "tenants": {
      "total": 45,
      "active": 42,
      "inactive": 3,
      "trend": 12.5,
      "new_this_period": 5
    },
    "users": {
      "total": 1234,
      "active": 856,
      "trend": 8.2,
      "new_this_period": 95
    },
    "tickets": {
      "open": 23,
      "in_progress": 45,
      "pending": 12,
      "resolved": 145,
      "closed": 890,
      "trend": -5.1
    },
    "avgResponseTime": {
      "value": 2.3,
      "unit": "hours",
      "trend": -15.0
    }
  },
  "ticketTrends": [
    {
      "date": "2024-11-01",
      "created": 12,
      "resolved": 10,
      "open": 23
    },
    ...
  ],
  "userGrowth": [
    {
      "date": "2024-11-01",
      "total": 1200,
      "active": 840
    },
    ...
  ],
  "responseTime": [
    {
      "priority": "urgent",
      "avgResponseTime": 0.5,
      "slaTarget": 1.0
    },
    {
      "priority": "high",
      "avgResponseTime": 2.1,
      "slaTarget": 4.0
    },
    {
      "priority": "medium",
      "avgResponseTime": 8.3,
      "slaTarget": 12.0
    },
    {
      "priority": "low",
      "avgResponseTime": 18.5,
      "slaTarget": 24.0
    }
  ],
  "tenantDistribution": [
    {
      "name": "Starter",
      "value": 20
    },
    {
      "name": "Professional",
      "value": 15
    },
    {
      "name": "Enterprise",
      "value": 10
    }
  ],
  "recentActivity": [
    {
      "id": "uuid",
      "type": "tenant_activated",
      "description": "New tenant 'Acme Corp' activated",
      "timestamp": "2024-12-01T10:30:00Z",
      "tenant": "Acme Corp",
      "user": null
    },
    ...
  ]
}
```

**Permissions:** System Admin

**Caching:** 5 minutes for common date ranges (today, last 7 days, last 30 days)

---

### 2. Get Ticket Trends

**Endpoint:** `GET /api/admin/analytics/tickets/trends`

**Description:** Returns ticket creation and resolution trends over time.

**Query Parameters:**
- `from`: Start date (required)
- `to`: End date (required)
- `granularity`: `day` | `week` | `month` (default: `day`)
- `tenant_id` (optional): Filter by tenant

**Response:**
```json
{
  "data": [
    {
      "date": "2024-11-01",
      "created": 12,
      "resolved": 10,
      "open": 23,
      "in_progress": 8,
      "pending": 5
    },
    ...
  ],
  "summary": {
    "totalCreated": 350,
    "totalResolved": 320,
    "avgDailyCreated": 11.7,
    "avgDailyResolved": 10.7
  }
}
```

---

### 3. Get User Growth

**Endpoint:** `GET /api/admin/analytics/users/growth`

**Description:** Returns user growth metrics over time.

**Query Parameters:**
- `from`: Start date (required)
- `to`: End date (required)
- `granularity`: `day` | `week` | `month` (default: `day`)

**Response:**
```json
{
  "data": [
    {
      "date": "2024-11-01",
      "total": 1200,
      "active": 840,
      "new": 15
    },
    ...
  ],
  "summary": {
    "totalUsers": 1234,
    "activeUsers": 856,
    "growthRate": 8.2,
    "avgDailySignups": 3.2
  }
}
```

---

### 4. Get Response Time Analytics

**Endpoint:** `GET /api/admin/analytics/tickets/response-time`

**Description:** Returns average response times by priority level.

**Query Parameters:**
- `from`: Start date (required)
- `to`: End date (required)
- `tenant_id` (optional): Filter by tenant

**Response:**
```json
{
  "data": [
    {
      "priority": "urgent",
      "avgResponseTime": 0.5,
      "slaTarget": 1.0,
      "slaCompliance": 95.5,
      "ticketCount": 45
    },
    ...
  ],
  "overall": {
    "avgResponseTime": 2.3,
    "slaCompliance": 87.2
  }
}
```

---

### 5. Get Tenant Distribution

**Endpoint:** `GET /api/admin/analytics/tenants/distribution`

**Description:** Returns tenant distribution by subscription tier.

**Response:**
```json
{
  "data": [
    {
      "tier": "starter",
      "count": 20,
      "percentage": 44.4,
      "revenue": 2000
    },
    {
      "tier": "professional",
      "count": 15,
      "percentage": 33.3,
      "revenue": 7500
    },
    {
      "tier": "enterprise",
      "count": 10,
      "percentage": 22.2,
      "revenue": 25000
    }
  ],
  "total": 45
}
```

---

### 6. Get Recent Activity

**Endpoint:** `GET /api/admin/analytics/activity/recent`

**Description:** Returns recent system activity events.

**Query Parameters:**
- `limit` (optional): Number of events (default: 50, max: 100)
- `type` (optional): Filter by event type

**Response:**
```json
{
  "events": [
    {
      "id": "uuid",
      "type": "user_created",
      "description": "New user 'john.doe@example.com' created",
      "timestamp": "2024-12-01T10:30:00Z",
      "user": "john.doe@example.com",
      "tenant": "TechStart Inc",
      "metadata": {
        "role": "support_agent"
      }
    },
    ...
  ],
  "total": 50
}
```

**Event Types:**
- `user_created`
- `user_login`
- `ticket_created`
- `ticket_resolved`
- `tenant_activated`
- `tenant_suspended`
- `subscription_upgraded`
- `subscription_downgraded`

---

## Database Queries

### Metrics Calculation

```sql
-- Total tenants with trend
WITH current_period AS (
  SELECT COUNT(*) as total
  FROM public.tenants
  WHERE status = 'active'
),
previous_period AS (
  SELECT COUNT(*) as total
  FROM public.tenants
  WHERE status = 'active'
  AND created_at < (NOW() - INTERVAL '30 days')
)
SELECT 
  c.total,
  ROUND(((c.total - p.total)::numeric / NULLIF(p.total, 0) * 100), 2) as trend
FROM current_period c, previous_period p;

-- Active users (last 24 hours)
SELECT COUNT(DISTINCT user_id) as active_users
FROM user_sessions
WHERE last_activity > NOW() - INTERVAL '24 hours';

-- Ticket trends (daily aggregation)
SELECT 
  DATE(created_at) as date,
  COUNT(*) FILTER (WHERE created_at::date = DATE(created_at)) as created,
  COUNT(*) FILTER (WHERE resolved_at::date = DATE(created_at)) as resolved,
  COUNT(*) FILTER (WHERE status = 'open') as open
FROM tickets
WHERE created_at >= $1 AND created_at <= $2
GROUP BY DATE(created_at)
ORDER BY date;

-- Average response time by priority
SELECT 
  p.name as priority,
  ROUND(AVG(EXTRACT(EPOCH FROM (t.first_response_at - t.created_at)) / 3600)::numeric, 2) as avg_response_time,
  p.sla_hours as sla_target,
  ROUND((COUNT(*) FILTER (WHERE (t.first_response_at - t.created_at) <= (p.sla_hours || ' hours')::interval)::numeric / COUNT(*) * 100), 2) as sla_compliance
FROM tickets t
JOIN ticket_priorities p ON t.priority_id = p.id
WHERE t.first_response_at IS NOT NULL
AND t.created_at >= $1 AND t.created_at <= $2
GROUP BY p.name, p.sla_hours, p.level
ORDER BY p.level;

-- Tenant distribution by tier
SELECT 
  subscription_tier as tier,
  COUNT(*) as count,
  ROUND((COUNT(*)::numeric / (SELECT COUNT(*) FROM public.tenants WHERE status = 'active') * 100), 2) as percentage
FROM public.tenants
WHERE status = 'active'
GROUP BY subscription_tier;
```

---

## Performance Optimization

### Indexes Required

```sql
-- Tickets
CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON tickets(created_at);
CREATE INDEX IF NOT EXISTS idx_tickets_resolved_at ON tickets(resolved_at);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_priority_id ON tickets(priority_id);

-- Users
CREATE INDEX IF NOT EXISTS idx_user_sessions_last_activity ON user_sessions(last_activity);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at);

-- Tenants
CREATE INDEX IF NOT EXISTS idx_tenants_status ON public.tenants(status);
CREATE INDEX IF NOT EXISTS idx_tenants_created_at ON public.tenants(created_at);
CREATE INDEX IF NOT EXISTS idx_tenants_subscription_tier ON public.tenants(subscription_tier);
```

### Materialized Views (Optional)

For expensive aggregations, consider materialized views:

```sql
CREATE MATERIALIZED VIEW analytics_daily_summary AS
SELECT 
  DATE(created_at) as date,
  COUNT(*) FILTER (WHERE entity_type = 'ticket') as tickets_created,
  COUNT(*) FILTER (WHERE entity_type = 'user') as users_created,
  COUNT(*) FILTER (WHERE entity_type = 'tenant') as tenants_created
FROM activity_log
GROUP BY DATE(created_at);

-- Refresh daily
CREATE INDEX ON analytics_daily_summary(date);
```

### Caching Strategy

**Redis Cache Keys:**
- `analytics:overview:{from}:{to}` - TTL: 5 minutes
- `analytics:tickets:trends:{from}:{to}:{granularity}` - TTL: 10 minutes
- `analytics:users:growth:{from}:{to}` - TTL: 10 minutes
- `analytics:response-time:{from}:{to}` - TTL: 15 minutes

**Cache Invalidation:**
- Invalidate on new ticket creation/resolution
- Invalidate on user creation
- Invalidate on tenant status change

---

## Security Considerations

### Authorization
- All endpoints require System Admin role
- Tenant-specific data requires tenant ownership verification
- Rate limiting: 100 requests per minute per user

### Data Privacy
- Aggregate data only (no PII in analytics)
- Tenant names can be included (already public to admins)
- User emails only in activity logs (admin-visible)

---

## Error Responses

```json
{
  "error": {
    "code": "INVALID_DATE_RANGE",
    "message": "End date must be after start date",
    "details": {
      "from": "2024-12-01",
      "to": "2024-11-01"
    }
  }
}
```

**Error Codes:**
- `INVALID_DATE_RANGE` - Invalid date parameters
- `UNAUTHORIZED` - Missing or invalid authentication
- `FORBIDDEN` - Insufficient permissions
- `RATE_LIMIT_EXCEEDED` - Too many requests

---

## Testing Checklist

- [ ] Verify metrics calculation accuracy
- [ ] Test date range filtering
- [ ] Verify trend calculations
- [ ] Test caching behavior
- [ ] Verify permission checks
- [ ] Test with large datasets (performance)
- [ ] Verify SLA compliance calculations
- [ ] Test tenant filtering
- [ ] Verify activity log retrieval
- [ ] Test error handling

---

## Future Enhancements

- [ ] Custom date range presets
- [ ] Export to CSV/PDF
- [ ] Scheduled email reports
- [ ] Real-time WebSocket updates
- [ ] Custom metric definitions
- [ ] Comparison mode (period over period)
- [ ] Drill-down capabilities
- [ ] Alerts and thresholds
- [ ] Team-specific analytics
- [ ] Customer satisfaction metrics
