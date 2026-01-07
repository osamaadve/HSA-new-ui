# Escalation Settings - Test Scenarios

**Date Created**: 2026-01-07  
**Feature**: Manager Access to Global Escalation Settings

---

## Test Environment Setup

### Prerequisites
- [ ] Database migration `20260107000001_fix_manager_global_escalation_access.sql` applied
- [ ] Admin user account with `system_admin` role
- [ ] Manager user account with `support_manager` role
- [ ] At least 2 teams configured in the tenant
- [ ] Manager assigned to at least 1 team

---

## Section 1: Admin Panel - Global Escalation Settings

### 1.1 Access Global Settings Page
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 1.1.1 | Admin can access tenant escalation settings | 1. Login as system_admin<br>2. Navigate to tenant management<br>3. Select a tenant<br>4. Click on "Escalation Settings" | Settings page loads with all fields | [ ] |
| 1.1.2 | Non-admin cannot access admin settings | 1. Login as support_manager<br>2. Try to access `/admin/tenants/[id]/escalation-settings` | Access denied or redirect | [ ] |

### 1.2 View Global Settings
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 1.2.1 | All settings fields display | 1. Open escalation settings page | See: escalation_enabled, max_escalations_per_ticket, cooldown hours, auto-escalation fields | [ ] |
| 1.2.2 | Auto-escalation thresholds display | 1. Enable auto-escalation<br>2. Check thresholds section | Warning%, Critical%, Response hours, Resolution hours visible | [ ] |
| 1.2.3 | Escalation matrix displays | 1. Check allowed paths section | Matrix shows from/to team mappings | [ ] |

### 1.3 Modify Global Settings
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 1.3.1 | Toggle escalation enabled | 1. Toggle "Escalation Enabled" switch<br>2. Save | Setting persists on page reload | [ ] |
| 1.3.2 | Change max escalations | 1. Enter value between 1-10<br>2. Save | Value saved and displayed | [ ] |
| 1.3.3 | Change cooldown hours | 1. Enter valid cooldown value<br>2. Save | Value saved | [ ] |
| 1.3.4 | Enable auto-escalation | 1. Toggle auto-escalation on<br>2. Configure thresholds<br>3. Save | Auto-escalation active with thresholds | [ ] |
| 1.3.5 | Modify escalation matrix | 1. Add new from/to path<br>2. Save | Path appears in matrix | [ ] |
| 1.3.6 | Validation: Invalid max escalations | 1. Enter 0 or 11<br>2. Try to save | Validation error displayed | [ ] |

---

## Section 2: Manager Panel - Global Settings Visibility

### 2.1 Access Manager Escalation Settings Page
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 2.1.1 | Manager can access page | 1. Login as support_manager<br>2. Navigate to `/manager-escalation-settings` | Page loads with team selector | [ ] |
| 2.1.2 | Agent cannot access page | 1. Login as support_agent<br>2. Navigate to `/manager-escalation-settings` | Access denied or redirect | [ ] |
| 2.1.3 | Manager sees their teams only | 1. Login as manager<br>2. Check team list | Only managed teams appear | [ ] |

### 2.2 View Global Settings (NEW FEATURE)
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 2.2.1 | Global settings info box displays | 1. Open manager escalation settings<br>2. Select a team | Blue info box with admin settings appears | [ ] |
| 2.2.2 | Escalation enabled status shows | Check info box | Shows "التصعيد مفعل: ✓ نعم" or "✗ لا" | [ ] |
| 2.2.3 | Max escalations limit shows | Check info box | Shows "الحد الأقصى للتصعيدات: X" | [ ] |
| 2.2.4 | Cooldown hours shows | Check info box | Shows "فترة الانتظار: X ساعة" | [ ] |
| 2.2.5 | Reason required status shows | Check info box | Shows if escalation reason is required | [ ] |
| 2.2.6 | Auto-escalation shows when enabled | Enable auto-escalation in admin<br>Check manager view | Shows auto-escalation status and warning % | [ ] |
| 2.2.7 | Global settings are read-only | 1. View info box<br>2. Try to modify | No edit controls available | [ ] |

### 2.3 Team-Level Settings
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 2.3.1 | Toggle agent escalation | 1. Toggle "السماح للموظفين بالتصعيد"<br>2. Save | Setting persists | [ ] |
| 2.3.2 | Select allowed target teams | 1. Enable escalation<br>2. Check available teams<br>3. Select teams<br>4. Save | Only admin-allowed teams appear in list | [ ] |
| 2.3.3 | Toggle manager approval required | 1. Toggle approval setting<br>2. Save | Setting saved | [ ] |
| 2.3.4 | Toggle auto-assign on receive | 1. Toggle setting<br>2. Save | Setting saved | [ ] |
| 2.3.5 | Configure notifications | 1. Check/uncheck Manager<br>2. Check/uncheck All agents<br>3. Save | Notification preferences saved | [ ] |
| 2.3.6 | Set team-level max escalations | 1. Enter value (overrides global)<br>2. Save | Team-specific limit applied | [ ] |
| 2.3.7 | Set team-level cooldown | 1. Enter minutes value<br>2. Save | Team-specific cooldown applied | [ ] |
| 2.3.8 | Clear team-level overrides | 1. Clear max and cooldown fields<br>2. Save | Falls back to global settings | [ ] |

---

## Section 3: Allowed Escalation Targets API

### 3.1 API Behavior
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 3.1.1 | Returns only admin-allowed targets | 1. Admin configures matrix A→B,C<br>2. Manager for A calls API | Only B and C returned | [ ] |
| 3.1.2 | Empty when no paths defined | 1. No paths for team D<br>2. Manager for D calls API | Empty array with message | [ ] |
| 3.1.3 | Requires team_id parameter | 1. Call without team_id | 400 error returned | [ ] |
| 3.1.4 | Requires manager context | 1. Call without auth | 401/403 error returned | [ ] |

---

## Section 4: Global Escalation Settings API

### 4.1 GET /api/manager/global-escalation-settings
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 4.1.1 | Manager can fetch settings | 1. Auth as manager<br>2. GET endpoint | Returns all 9 settings fields | [ ] |
| 4.1.2 | Agent cannot fetch settings | 1. Auth as agent<br>2. GET endpoint | 403 Forbidden | [ ] |
| 4.1.3 | Unauthenticated request fails | 1. No auth<br>2. GET endpoint | 401 Unauthorized | [ ] |
| 4.1.4 | Returns auto-escalation fields | 1. Fetch settings | Response includes auto_escalation_enabled, thresholds | [ ] |

---

## Section 5: Cross-Feature Integration

### 5.1 Admin Changes Reflected to Manager
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 5.1.1 | Max escalations change propagates | 1. Admin changes max to 5<br>2. Manager refreshes page | Manager sees "5" in info box | [ ] |
| 5.1.2 | Cooldown change propagates | 1. Admin changes cooldown to 2h<br>2. Manager refreshes page | Manager sees "2 ساعة" | [ ] |
| 5.1.3 | Escalation matrix change propagates | 1. Admin adds path A→Z<br>2. Manager for A refreshes | Team Z appears in target list | [ ] |
| 5.1.4 | Disabling escalation propagates | 1. Admin disables escalation globally<br>2. Manager views page | Shows disabled status, controls may be inactive | [ ] |

### 5.2 Escalation Matrix Constraints
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 5.2.1 | Manager cannot exceed admin matrix | 1. Admin allows A→B only<br>2. Manager tries to select C | C does not appear in list | [ ] |
| 5.2.2 | Manager subset of admin matrix | 1. Admin allows A→B,C,D<br>2. Manager selects B,C only | Only B,C saved as team targets | [ ] |

---

## Section 6: Error Handling

### 6.1 API Errors
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 6.1.1 | Invalid tenant returns error | 1. Use nonexistent tenant ID | "Tenant not found" error | [ ] |
| 6.1.2 | Database connection error | 1. Simulate DB unavailable | 500 error with message | [ ] |
| 6.1.3 | Invalid team ID format | 1. Pass non-UUID team_id | 400 validation error | [ ] |

### 6.2 UI Error States
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 6.2.1 | Settings load failure shows toast | 1. Block API call<br>2. Open page | Error toast displayed | [ ] |
| 6.2.2 | Save failure shows toast | 1. Block save API<br>2. Try to save | Error toast displayed | [ ] |
| 6.2.3 | No teams assigned message | 1. Login as unassigned manager<br>2. Open page | "لا توجد فرق" message | [ ] |

---

## Section 7: Multi-Team Manager Scenarios

### 7.1 Managing Multiple Teams
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 7.1.1 | Team selector appears | 1. Manager with 2+ teams<br>2. Open page | Team selection buttons visible | [ ] |
| 7.1.2 | Switch between teams | 1. Select Team A<br>2. Modify settings<br>3. Select Team B | Team B settings load, A changes persisted | [ ] |
| 7.1.3 | Each team has separate settings | 1. Configure Team A differently from B<br>2. Refresh and verify | Each team retains its own settings | [ ] |

---

## Section 8: Pending Escalation Requests

### 8.1 Request Display
| # | Test Case | Steps | Expected Result | Status |
|---|-----------|-------|-----------------|--------|
| 8.1.1 | Pending requests component shows | 1. Manager opens page | Pending escalation requests section visible | [ ] |
| 8.1.2 | Requests for managed teams only | 1. Create request for manager's team<br>2. Create request for other team | Only own team's requests visible | [ ] |

---

## Test Execution Log

| Date | Tester | Sections Completed | Issues Found |
|------|--------|-------------------|--------------|
|      |        |                   |              |

---

## Notes

- All tests should be run in both Arabic (RTL) and English (LTR) modes if applicable
- Test on multiple browsers: Chrome, Firefox, Safari
- Test responsive behavior on mobile viewport
