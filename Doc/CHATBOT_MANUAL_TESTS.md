# AI Chatbot Manual Test Scenarios

## Overview

This document contains manual test scenarios for the AI RAG Chatbot. Use these tests to verify all implemented features are working correctly.

**Date Created:** January 4, 2026  
**Last Updated:** January 4, 2026

---

## Test Environment Setup

- [ ] Clear browser localStorage (DevTools → Application → Clear site data)
- [ ] Open chat widget in a fresh session
- [ ] Have Supabase logs open for debugging

---

## 1. Basic Functionality Tests

### 1.1 Chat Open/Close

| #     | Test            | Steps                    | Expected Result                   | Pass |
| ----- | --------------- | ------------------------ | --------------------------------- | ---- |
| 1.1.1 | Open chat       | Click chat bubble button | Chat window opens with animation  | ☐    |
| 1.1.2 | Close chat      | Click X button           | Chat window closes with animation | ☐    |
| 1.1.3 | Keyboard close  | Press Escape key         | Chat window closes                | ☐    |
| 1.1.4 | Keyboard toggle | Press Ctrl+Shift+C       | Chat toggles open/close           | ☐    |

### 1.2 Message Sending

| #     | Test          | Steps                        | Expected Result                                   | Pass |
| ----- | ------------- | ---------------------------- | ------------------------------------------------- | ---- |
| 1.2.1 | Send message  | Type "مرحبا" and press Enter | Message appears immediately with "sending" status | ☐    |
| 1.2.2 | Send button   | Type message and click Send  | Same as above                                     | ☐    |
| 1.2.3 | Empty message | Click Send with empty input  | Nothing happens (button disabled)                 | ☐    |
| 1.2.4 | Status update | Send message and wait        | Status changes to "sent" ✓ after response         | ☐    |

### 1.3 AI Response

| #     | Test             | Steps                | Expected Result                            | Pass |
| ----- | ---------------- | -------------------- | ------------------------------------------ | ---- |
| 1.3.1 | Streaming        | Send any message     | Response streams in character by character | ☐    |
| 1.3.2 | Arabic response  | Send Arabic message  | AI responds in Arabic                      | ☐    |
| 1.3.3 | English response | Send English message | AI responds in English                     | ☐    |
| 1.3.4 | Typing indicator | Send message         | Shows "جاري التحليل..." while loading      | ☐    |

---

## 2. Session & Persistence Tests

### 2.1 Session Management

| #     | Test                | Steps                      | Expected Result            | Pass |
| ----- | ------------------- | -------------------------- | -------------------------- | ---- |
| 2.1.1 | Session creation    | Send first message         | New session ID created     | ☐    |
| 2.1.2 | Session persistence | Refresh page, reopen chat  | Previous messages restored | ☐    |
| 2.1.3 | Session continuity  | Send message after refresh | AI remembers context       | ☐    |

### 2.2 Message History

| #     | Test            | Steps                     | Expected Result          | Pass |
| ----- | --------------- | ------------------------- | ------------------------ | ---- |
| 2.2.1 | History storage | Send 5 messages, refresh  | All 5 messages visible   | ☐    |
| 2.2.2 | History limit   | Send 25 messages, refresh | Last 20 messages visible | ☐    |

---

## 3. Entity Extraction Tests (P3-02)

### 3.1 Phone Number Extraction

| #     | Test             | Steps                   | Expected Result              | Pass |
| ----- | ---------------- | ----------------------- | ---------------------------- | ---- |
| 3.1.1 | Yemen mobile     | Send "رقمي 781184922"   | Extracted as phone, NOT room | ☐    |
| 3.1.2 | Saudi mobile     | Send "جوالي 0512345678" | Extracted as phone           | ☐    |
| 3.1.3 | With keyword     | Send "هاتفي 771234567"  | Extracted as phone           | ☐    |
| 3.1.4 | WhatsApp mention | Send "واتس 777123456"   | Extracted as phone           | ☐    |

### 3.2 Location/Room Extraction

| #     | Test         | Steps                      | Expected Result            | Pass |
| ----- | ------------ | -------------------------- | -------------------------- | ---- |
| 3.2.1 | Room number  | Send "غرفة 101"            | Extracted as room/location | ☐    |
| 3.2.2 | Unit number  | Send "وحدة 5"              | Extracted as room/location | ☐    |
| 3.2.3 | Office       | Send "مكتب 12"             | Extracted as room/location | ☐    |
| 3.2.4 | Not confused | Send "781184922 اسمي عمار" | Phone extracted, NOT room  | ☐    |

### 3.3 Customer Name Extraction

| #     | Test         | Steps                      | Expected Result               | Pass |
| ----- | ------------ | -------------------------- | ----------------------------- | ---- |
| 3.3.1 | Arabic name  | Send "اسمي عمار عادل"      | Name extracted                | ☐    |
| 3.3.2 | English name | Send "my name is John"     | Name extracted                | ☐    |
| 3.3.3 | With phone   | Send "اسمي محمد 771234567" | Both name and phone extracted | ☐    |

---

## 4. Context & Conversation Tests

### 4.1 Confirmation Handling

| #     | Test         | Steps                          | Expected Result                     | Pass |
| ----- | ------------ | ------------------------------ | ----------------------------------- | ---- |
| 4.1.1 | Arabic yes   | AI asks question, reply "نعم"  | AI understands what was confirmed   | ☐    |
| 4.1.2 | Arabic ok    | AI asks question, reply "تمام" | AI understands confirmation         | ☐    |
| 4.1.3 | English yes  | AI asks question, reply "yes"  | AI understands confirmation         | ☐    |
| 4.1.4 | No re-asking | Reply "نعم" to offer           | AI does NOT ask "what do you mean?" | ☐    |

### 4.2 Context Memory

| #     | Test              | Steps                                   | Expected Result      | Pass |
| ----- | ----------------- | --------------------------------------- | -------------------- | ---- |
| 4.2.1 | Remember name     | Give name, then ask "ما اسمي؟"          | AI recalls your name | ☐    |
| 4.2.2 | Remember issue    | Describe problem, then ask "ما مشكلتي؟" | AI recalls the issue | ☐    |
| 4.2.3 | Long conversation | 10+ messages, ask about first issue     | AI still remembers   | ☐    |

### 4.3 Conversation State (P3-03)

| #     | Test             | Steps                        | Expected Result                  | Pass |
| ----- | ---------------- | ---------------------------- | -------------------------------- | ---- |
| 4.3.1 | Greeting phase   | Say "مرحبا"                  | AI greets and asks how to help   | ☐    |
| 4.3.2 | Problem phase    | Describe a problem           | AI acknowledges and asks details | ☐    |
| 4.3.3 | Gathering phase  | AI asks clarifying questions | AI asks one at a time            | ☐    |
| 4.3.4 | Resolution phase | Complete info given          | AI offers solution/ticket        | ☐    |

---

## 5. Ticket Creation Tests

### 5.1 Ticket Suggestion Flow

| #     | Test             | Steps                                 | Expected Result                  | Pass |
| ----- | ---------------- | ------------------------------------- | -------------------------------- | ---- |
| 5.1.1 | Not too early    | First message describes problem       | No ticket suggestion yet         | ☐    |
| 5.1.2 | After details    | Provide full details over 3+ messages | Ticket suggestion appears        | ☐    |
| 5.1.3 | Correct category | Describe specific issue               | Suggested category matches issue | ☐    |
| 5.1.4 | Accurate summary | Review suggestion                     | Summary matches what you said    | ☐    |

### 5.2 No Hallucination

| #     | Test               | Steps                      | Expected Result                                   | Pass |
| ----- | ------------------ | -------------------------- | ------------------------------------------------- | ---- |
| 5.2.1 | No invented issues | Describe ONE problem       | Ticket only mentions that ONE problem             | ☐    |
| 5.2.2 | Phone not room     | Provide phone 781184922    | Ticket does NOT say "room 781184922"              | ☐    |
| 5.2.3 | Exact description  | Describe "missing receipt" | Ticket says "missing receipt", not something else | ☐    |

### 5.3 Ticket Creation

| #     | Test            | Steps                               | Expected Result              | Pass |
| ----- | --------------- | ----------------------------------- | ---------------------------- | ---- |
| 5.3.1 | Create ticket   | Click "Create Ticket" on suggestion | Ticket created successfully  | ☐    |
| 5.3.2 | Cancel          | Click "Cancel" on suggestion        | Suggestion dismissed         | ☐    |
| 5.3.3 | Duplicate check | Try to create same ticket again     | Warning about similar ticket | ☐    |

---

## 6. Rate Limiting & Protection Tests (P2-06, P6-04)

### 6.1 Rate Limiting

| #     | Test           | Steps                            | Expected Result                  | Pass |
| ----- | -------------- | -------------------------------- | -------------------------------- | ---- |
| 6.1.1 | Fast messages  | Send 2 messages within 2 seconds | Second blocked with "انتظر لحظة" | ☐    |
| 6.1.2 | Burst messages | Send 11 messages in 1 minute     | 11th blocked with limit message  | ☐    |

### 6.2 Request Deduplication

| #     | Test              | Steps                              | Expected Result                 | Pass |
| ----- | ----------------- | ---------------------------------- | ------------------------------- | ---- |
| 6.2.1 | Double click      | Click Send button twice quickly    | Only one message sent           | ☐    |
| 6.2.2 | Duplicate message | Send same message within 5 seconds | Second blocked as "رسالة مكررة" | ☐    |
| 6.2.3 | Button disabled   | Send message                       | Button disabled while loading   | ☐    |

---

## 7. UI/UX Tests

### 7.1 Optimistic UI (P6-02)

| #     | Test              | Steps                | Expected Result                | Pass |
| ----- | ----------------- | -------------------- | ------------------------------ | ---- |
| 7.1.1 | Immediate display | Send message         | Message appears instantly      | ☐    |
| 7.1.2 | Sending status    | Check message status | Shows "جاري الإرسال..."        | ☐    |
| 7.1.3 | Sent status       | After response       | Shows "تم" ✓                   | ☐    |
| 7.1.4 | Auto-scroll       | Send/receive message | Chat scrolls to latest message | ☐    |

### 7.2 Visual Elements

| #     | Test         | Steps                   | Expected Result                     | Pass |
| ----- | ------------ | ----------------------- | ----------------------------------- | ---- |
| 7.2.1 | Timestamps   | Check messages          | Relative time shown (الآن, منذ 5 د) | ☐    |
| 7.2.2 | Copy message | Click copy button       | Message copied, shows ✓             | ☐    |
| 7.2.3 | Markdown     | AI sends formatted text | Lists, bold, links render properly  | ☐    |
| 7.2.4 | Code blocks  | AI sends code           | Syntax highlighted with copy button | ☐    |

### 7.3 Feedback

| #     | Test        | Steps                  | Expected Result                   | Pass |
| ----- | ----------- | ---------------------- | --------------------------------- | ---- |
| 7.3.1 | Thumbs up   | Click 👍 on AI message | Feedback recorded, shows "شكراً!" | ☐    |
| 7.3.2 | Thumbs down | Click 👎 on AI message | Feedback recorded, shows "تم"     | ☐    |

### 7.4 Mobile

| #     | Test        | Steps                        | Expected Result          | Pass |
| ----- | ----------- | ---------------------------- | ------------------------ | ---- |
| 7.4.1 | Full screen | Open on mobile/narrow screen | Chat fills entire screen | ☐    |
| 7.4.2 | Touch input | Tap to type, tap to send     | Works smoothly           | ☐    |

---

## 8. Offline & Error Tests (P2-03)

### 8.1 Network Issues

| #     | Test              | Steps                         | Expected Result                 | Pass |
| ----- | ----------------- | ----------------------------- | ------------------------------- | ---- |
| 8.1.1 | Offline detection | Disable network, try to send  | Shows "غير متصل" error          | ☐    |
| 8.1.2 | Online restore    | Re-enable network             | Shows "اتصال مستعاد" toast      | ☐    |
| 8.1.3 | Error status      | Message fails to send         | Shows "error" status with retry | ☐    |
| 8.1.4 | Retry button      | Click retry on failed message | Message resent                  | ☐    |

---

## 9. Multi-Problem Detection (P5-03)

### 9.1 Multiple Issues

| #     | Test               | Steps                       | Expected Result                     | Pass |
| ----- | ------------------ | --------------------------- | ----------------------------------- | ---- |
| 9.1.1 | Detect multiple    | "المكيف خربان والماء مقطوع" | AI acknowledges both issues         | ☐    |
| 9.1.2 | Address separately | Continue conversation       | AI addresses one issue at a time    | ☐    |
| 9.1.3 | Separate tickets   | Complete both issues        | Suggests separate tickets if needed | ☐    |

---

## 10. Knowledge Base Tests

### 10.1 KB Retrieval

| #      | Test            | Steps                      | Expected Result              | Pass |
| ------ | --------------- | -------------------------- | ---------------------------- | ---- |
| 10.1.1 | Relevant answer | Ask question covered by KB | AI provides KB-based answer  | ☐    |
| 10.1.2 | Sources shown   | AI uses KB                 | Sources appear below message | ☐    |
| 10.1.3 | No KB match     | Ask unrelated question     | AI says it doesn't have info | ☐    |

---

## 11. Edge Cases

### 11.1 Input Validation

| #      | Test          | Steps                            | Expected Result                          | Pass |
| ------ | ------------- | -------------------------------- | ---------------------------------------- | ---- |
| 11.1.1 | Long message  | Type 2000+ characters            | Character counter shows, input truncated | ☐    |
| 11.1.2 | Special chars | Send "<script>alert(1)</script>" | Sanitized, no XSS                        | ☐    |
| 11.1.3 | Only spaces   | Send " "                         | Blocked as empty                         | ☐    |
| 11.1.4 | Emojis        | Send "مرحبا 👋🏼"                  | Works normally                           | ☐    |

### 11.2 Session Edge Cases

| #      | Test              | Steps                         | Expected Result                    | Pass |
| ------ | ----------------- | ----------------------------- | ---------------------------------- | ---- |
| 11.2.1 | Corrupted storage | Manually corrupt localStorage | Gracefully clears and starts fresh | ☐    |
| 11.2.2 | Multiple tabs     | Open chat in 2 tabs           | Both work independently            | ☐    |

---

## Test Results Summary

| Category               | Total  | Passed | Failed | Blocked |
| ---------------------- | ------ | ------ | ------ | ------- |
| Basic Functionality    | 12     |        |        |         |
| Session & Persistence  | 5      |        |        |         |
| Entity Extraction      | 11     |        |        |         |
| Context & Conversation | 10     |        |        |         |
| Ticket Creation        | 9      |        |        |         |
| Rate Limiting          | 5      |        |        |         |
| UI/UX                  | 12     |        |        |         |
| Offline & Error        | 4      |        |        |         |
| Multi-Problem          | 3      |        |        |         |
| Knowledge Base         | 3      |        |        |         |
| Edge Cases             | 6      |        |        |         |
| **TOTAL**              | **80** |        |        |         |

---

## Notes & Issues Found

| Date | Test # | Issue Description | Severity | Status |
| ---- | ------ | ----------------- | -------- | ------ |
|      |        |                   |          |        |
|      |        |                   |          |        |
|      |        |                   |          |        |

---

## Sign-off

| Role      | Name | Date | Signature |
| --------- | ---- | ---- | --------- |
| Tester    |      |      |           |
| Developer |      |      |           |
| QA Lead   |      |      |           |
