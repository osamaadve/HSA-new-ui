# UI Testing Checklist - Ticket Status System

## Quick Reference for Manual Testing

### Pre-Test Setup
- [ ] Database migrations applied
- [ ] Dev server running
- [ ] Test user accounts ready:
  - [ ] Agent account
  - [ ] Client/Customer account  
  - [ ] Manager account
- [ ] Test tickets created in various statuses

---

## Critical Path Tests (Must Pass for Production)

### ✅ Agent Flow
- [ ] **TC-001**: Mark ticket as solved with valid solution (≥30 chars)
- [ ] **TC-002**: Cannot submit with <30 char solution
- [ ] **TC-003**: Cancel mark as solved - no changes
- [ ] **TC-207**: Cannot transition pending → solved directly

### ✅ Client Evaluation Flow  
- [ ] **TC-101**: Accept solution with 5-star rating
- [ ] **TC-102**: Accept solution without rating
- [ ] **TC-103**: Reject solution with valid reason (≥20 chars)
- [ ] **TC-104**: Cannot submit rejection with <20 char reason
- [ ] **TC-105**: Evaluation banner NOT visible to non-requester
- [ ] **TC-106**: Evaluation banner NOT visible when status != solved

### ✅ Security & Permissions
- [ ] **TC-401**: Client cannot mark tickets as solved
- [ ] **TC-402**: Agent cannot evaluate their own solutions
- [ ] **TC-403**: Cross-tenant isolation works
- [ ] **TC-209**: Manager cannot force-close from solved status

### ✅ Status Transitions
- [ ] **TC-201**: open → in_progress (with assignee)
- [ ] **TC-202**: in_progress → pending (with reason)
- [ ] **TC-208**: Manager force close (from in_progress)
- [ ] **TC-210**: Reopen closed ticket (with reason)

---

## Visual & UX Tests

### Consistency Checks
- [ ] All status badges use correct colors
  - open: Blue
  - in_progress: Yellow
  - pending: Orange
  - solved/resolved: Purple
  - closed: Gray
- [ ] Buttons match design system (height, padding)
- [ ] Modals match existing style (Transfer, Escalate)
- [ ] Arabic text properly RTL aligned
- [ ] Loading states show spinners

### Responsive Design
- [ ] Test on mobile (375px)
- [ ] Test on tablet (768px)
- [ ] Test on desktop (1024px+)
- [ ] Buttons stack properly on mobile
- [ ] Text wraps without horizontal scroll

---

## Edge Cases

- [ ] **TC-501**: Cannot re-evaluate already evaluated ticket
- [ ] **TC-502**: Concurrent status changes handled
- [ ] **TC-503**: Long solution summary displays properly
- [ ] **TC-504**: Special characters escaped (no XSS)

---

## Accessibility

- [ ] Tab through all form fields (keyboard only)
- [ ] Focus indicators visible
- [ ] Screen reader announces buttons properly
- [ ] Error messages read by screen reader
- [ ] Color contrast meets WCAG AA (use browser tools)

---

## Performance

- [ ] API responses < 500ms (check Network tab)
- [ ] No console errors in production build
- [ ] Components render smoothly (no lag)

---

## Notifications (If Time Permits)

- [ ] Client receives notification when ticket marked solved
- [ ] Agent receives notification when solution accepted
- [ ] Agent receives HIGH priority notification when rejected
- [ ] Email sent for evaluation request (if configured)

---

## Test Data Templates

### Valid Solution Summary
```
تم حل المشكلة عن طريق إعادة تعيين كلمة المرور وإرسال رابط التفعيل إلى بريدك الإلكتروني
```

### Valid Rejection Reason
```
المشكلة لا تزال موجودة عند محاولة تسجيل الدخول من الجوال
```

### Invalid (Too Short) Solution
```
تم حل المشكلة
```

### Invalid (Too Short) Rejection
```
لم يعمل
```

---

## Pass/Fail Criteria

**PASS:**
- ✅ All critical path tests pass
- ✅ No console errors
- ✅ Security tests pass
- ✅ Mobile responsive

**FAIL:**
- ❌ Any critical path test fails
- ❌ Data corruption possible
- ❌ Security vulnerability found
- ❌ XSS or injection possible

---

## Bug Reporting Template

```markdown
**Test Case:** TC-XXX
**Severity:** Critical / High / Medium / Low
**Status:** Open / In Progress / Fixed

**Steps to Reproduce:**
1. 
2. 
3. 

**Expected Result:**


**Actual Result:**


**Screenshots/Logs:**

**Environment:**
- Browser: 
- OS: 
- User Role:
```

---

## Sign-Off

**Tester Name:** ________________  
**Date:** ________________  
**Result:** PASS / FAIL  
**Notes:**


---

**Quick Start:**
1. Print this checklist
2. Follow tests in order
3. Check off each item
4. Report any failures immediately
