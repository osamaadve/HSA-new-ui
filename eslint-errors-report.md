# ESLint Errors Report - Updated

**Generated:** February 24, 2026 (5:00 PM UTC+3)  
**Project:** HSA Admin Application  
**Status:** In Progress - Phase 2 Complete ✅

---

## Executive Summary

| Metric               | Previous | Current | Change  | Status        |
| -------------------- | -------- | ------- | ------- | ------------- |
| **Total Errors**     | 1,186    | 1,073   | -113 ⬇️ | � In Progress |
| **Total Warnings**   | 162      | 162     | 0       | 🟢 Stable     |
| **any Types**        | 503      | 416     | -87 ⬇️  | 🟡 Improving  |
| **Unused Vars**      | 593      | 575     | -18 ⬇️  | � Improving   |
| **Core Files Fixed** | 34/34    | 40/40   | +6 ✅   | ✅ Complete   |

---

## Error Types - Categorized by Priority

### 🔴 CRITICAL - Type Safety Issues (416 errors)

These errors defeat TypeScript's type safety and should be fixed first.

| Rule                                 | Count | Impact  | Effort |
| ------------------------------------ | ----- | ------- | ------ |
| `@typescript-eslint/no-explicit-any` | 416   | 🔴 High | Medium |

**Why Critical:**

- Bypasses TypeScript type checking
- Hides potential runtime errors
- Makes refactoring dangerous
- Reduces IDE autocomplete effectiveness

**Fix Strategy:**

1. Define proper interfaces for data structures
2. Use `unknown` instead of `any` when type is truly unknown
3. Use generics for flexible typing
4. Add type guards for runtime type checking

---

### � HIGH - Code Quality Issues (575 errors)

These errors indicate dead code or potential bugs.

| Rule                                | Count | Impact    | Effort |
| ----------------------------------- | ----- | --------- | ------ |
| `@typescript-eslint/no-unused-vars` | 575   | 🟡 Medium | Low    |

**Why High Priority:**

- Increases bundle size
- Confuses developers reading code
- May indicate incomplete refactoring
- Some may be actual bugs (typos in variable names)

**Fix Strategy:**

1. Run `npx eslint . --fix` to auto-remove unused imports
2. Prefix intentionally unused params with `_` (e.g., `_event`)
3. Remove commented-out code
4. Review destructured variables

---

### 🟢 MEDIUM - React Best Practices (86 warnings)

These warnings may cause subtle bugs but aren't critical.

| Rule                          | Count | Impact    | Effort |
| ----------------------------- | ----- | --------- | ------ |
| `react-hooks/exhaustive-deps` | 86    | 🟢 Medium | Medium |

**Why Medium Priority:**

- May cause stale closures in effects
- Can lead to infinite re-render loops
- Usually requires understanding component logic

**Fix Strategy:**

1. Add missing dependencies to dependency arrays
2. Use `useCallback` for function dependencies
3. Use `useMemo` for computed values
4. Add `// eslint-disable-next-line` with explanation when intentional

---

### 🟢 LOW - Presentation & Accessibility (157 errors/warnings)

These are mostly cosmetic or minor accessibility issues.

| Rule                          | Count | Impact | Effort   |
| ----------------------------- | ----- | ------ | -------- |
| `react/no-unescaped-entities` | 79    | 🟢 Low | Very Low |
| `@next/next/no-img-element`   | 68    | 🟢 Low | Low      |
| `jsx-a11y/alt-text`           | 8     | 🟢 Low | Very Low |

**Why Low Priority:**

- `no-unescaped-entities`: Just needs proper escaping
- `no-img-element`: Performance optimization (use Next.js Image)
- `alt-text`: Accessibility improvement

**Fix Strategy:**

1. Replace `"` with `&quot;` or `{'"'}` in JSX
2. Replace `<img>` with `<Image>` from next/image
3. Add `alt=""` for decorative images

---

### ⚪ TRIVIAL - Configuration & Edge Cases (3 errors)

These are non-issues or intentional patterns.

| Rule                                      | Count | Impact     | Effort   |
| ----------------------------------------- | ----- | ---------- | -------- |
| `@typescript-eslint/no-empty-object-type` | 2     | ⚪ Trivial | Very Low |
| `@typescript-eslint/ban-ts-comment`       | 1     | ⚪ Trivial | N/A      |

**Why Trivial:**

- Often intentional patterns
- May need eslint-disable comments
- `@ts-expect-error` is valid for type workarounds

---

## Progress Tracking

### ✅ Phase 1: Core Infrastructure (COMPLETE)

- [x] `lib/types/` - 0 errors
- [x] `lib/utils/` - 0 errors
- [x] `middleware.ts` - 0 errors
- [x] Widget files - 0 errors

### ✅ Phase 2: API & Data Layer (COMPLETE)

- [x] `lib/api.ts` - 0 errors (was 40)
- [x] `lib/supabase.ts` - 0 errors (was 21)
- [x] `lib/realtime.ts` - 0 errors (was 12)
- [x] `lib/hooks/use-ticket-realtime.ts` - 0 errors (was 14)
- [x] `lib/analytics/data-transformer.ts` - 0 errors (was 4)
- [x] `lib/tenant-context.tsx` - 0 errors (was 3)
- [x] Config files - 0 errors (was 8)

### 🔄 Phase 3: Remaining Library Files (IN PROGRESS)

- [ ] `lib/swr-config.ts` - 8 errors
- [ ] `lib/notifications.ts` - 2 errors
- [ ] `lib/auth/*.ts` - ~10 errors
- [ ] `lib/messaging/*.ts` - ~8 errors
- [ ] `lib/hooks/*.ts` - ~15 errors

### ⏳ Phase 4: Component Files (PENDING)

- [ ] `components/` - ~500 errors
- [ ] `app/` - ~300 errors

---

## Detailed Analysis

## Complete Error Type Reference

### All ESLint Rules - Current Status

| #   | Rule                                      | Count | Priority    | Category      | Auto-Fix |
| --- | ----------------------------------------- | ----- | ----------- | ------------- | -------- |
| 1   | `@typescript-eslint/no-unused-vars`       | 575   | 🟡 High     | Code Quality  | Partial  |
| 2   | `@typescript-eslint/no-explicit-any`      | 416   | 🔴 Critical | Type Safety   | No       |
| 3   | `react-hooks/exhaustive-deps`             | 86    | 🟢 Medium   | React         | No       |
| 4   | `react/no-unescaped-entities`             | 79    | 🟢 Low      | Presentation  | No       |
| 5   | `@next/next/no-img-element`               | 68    | 🟢 Low      | Performance   | No       |
| 6   | `jsx-a11y/alt-text`                       | 8     | 🟢 Low      | Accessibility | No       |
| 7   | `@typescript-eslint/no-empty-object-type` | 2     | ⚪ Trivial  | Type Safety   | No       |
| 8   | `@typescript-eslint/ban-ts-comment`       | 1     | ⚪ Trivial  | Type Safety   | No       |

**Total: 1,235 issues (1,073 errors + 162 warnings)**

---

## Priority Matrix

```bash
                    HIGH IMPACT
                         │
    ┌────────────────────┼────────────────────┐
    │                    │                    │
    │  🔴 CRITICAL       │  🟡 HIGH           │
    │  no-explicit-any   │  no-unused-vars    │
    │  (416 errors)      │  (575 errors)      │
    │                    │                    │
LOW ├────────────────────┼────────────────────┤ HIGH
EFFORT                   │                    EFFORT
    │                    │                    │
    │  🟢 LOW            │  🟢 MEDIUM         │
    │  no-unescaped...   │  exhaustive-deps   │
    │  no-img-element    │  (86 warnings)     │
    │  (155 errors)      │                    │
    │                    │                    │
    └────────────────────┴────────────────────┘
                    LOW IMPACT
```

---

## Files Fixed This Session

| File                                | Before  | After | Change   |
| ----------------------------------- | ------- | ----- | -------- |
| `lib/api.ts`                        | 40      | 0     | ✅ -40   |
| `lib/supabase.ts`                   | 21      | 0     | ✅ -21   |
| `lib/realtime.ts`                   | 12      | 0     | ✅ -12   |
| `lib/hooks/use-ticket-realtime.ts`  | 14      | 0     | ✅ -14   |
| `lib/analytics/data-transformer.ts` | 4       | 0     | ✅ -4    |
| `lib/tenant-context.tsx`            | 3       | 0     | ✅ -3    |
| `tailwind.config.js`                | 2       | 0     | ✅ -2    |
| `jest.config.js`                    | 1       | 0     | ✅ -1    |
| `test-supabase-connection.js`       | 1       | 0     | ✅ -1    |
| `scripts/test-auth-flows.js`        | 4       | 0     | ✅ -4    |
| API routes (various)                | 10      | 0     | ✅ -10   |
| **TOTAL**                           | **112** | **0** | **-112** |

---

## Remaining Work by Directory

| Directory     | Errors | Warnings | Top Issues         |
| ------------- | ------ | -------- | ------------------ |
| `components/` | ~500   | ~80      | `any`, unused vars |
| `app/`        | ~300   | ~50      | `any`, unused vars |
| `lib/`        | ~50    | ~20      | `any`, hooks deps  |
| **Total**     | ~850   | ~150     |                    |

---

## Quick Reference Commands

```bash
# Get current error count
npx eslint . --quiet 2>&1 | Select-String "problem"

# Get errors by rule type
npx eslint . --format json | ConvertFrom-Json | ForEach-Object { $_.messages } | Group-Object ruleId | Sort-Object Count -Descending

# Auto-fix what's possible
npx eslint . --fix

# Check specific file
npx eslint path/to/file.tsx --quiet

# Check specific rule
npx eslint . --rule '@typescript-eslint/no-explicit-any: error' --quiet
```

---

## Success Metrics

| Goal         | Target | Current | Status         |
| ------------ | ------ | ------- | -------------- |
| Total Errors | <1,000 | 1,073   | 🟡 Close       |
| `any` Types  | <400   | 416     | 🟡 Close       |
| Unused Vars  | <500   | 575     | 🟡 In Progress |
| Core Files   | 0      | 0       | ✅ Complete    |
| Config Files | 0      | 0       | ✅ Complete    |

---

## Next Steps

### Immediate (< 1 hour)

1. Run `npx eslint . --fix` to auto-fix ~100 unused imports
2. Fix remaining `lib/` files (~50 errors)

### Short-term (< 1 day)

1. Fix high-frequency component files
2. Target top 20 files with most errors
3. Reduce total below 1,000

### Long-term (ongoing)

1. Add ESLint to CI/CD pipeline
2. Prevent new `any` types via PR checks
3. Gradual component cleanup

---

**Last Updated:** February 24, 2026 (5:00 PM UTC+3)  
**Session Progress:** -113 errors fixed  
**Next Review:** After Phase 3 completion
