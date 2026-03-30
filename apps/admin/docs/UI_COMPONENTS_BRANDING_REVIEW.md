# UI Components Branding Compliance Review

This document tracks the branding compliance review for all 42 UI components in `apps/admin/components/ui/`.

## Review Checklist

For each component, verify:
- [ ] Uses `bg-background` or appropriate layer color for backgrounds
- [ ] Uses `text-foreground` for primary text
- [ ] Uses `text-muted-foreground` for secondary text
- [ ] Uses `border-border` for borders
- [ ] Uses `bg-primary` / `text-primary-foreground` for primary actions
- [ ] Uses `bg-secondary` / `text-secondary-foreground` for secondary actions
- [ ] Uses `bg-input` / `border-input` for form inputs
- [ ] Uses `ring-ring` for focus states
- [ ] No hardcoded colors (e.g., `bg-white`, `text-black`, `bg-blue-500`)
- [ ] No arbitrary Tailwind values (e.g., `bg-[#123456]`)

## Components Status

| # | Component | Status | Reviewer | Notes |
|---|-----------|--------|----------|-------|
| 1 | accordion.tsx | ⏳ Pending | - | - |
| 2 | alert-dialog.tsx | ⏳ Pending | - | - |
| 3 | alert.tsx | ⏳ Pending | - | - |
| 4 | avatar.tsx | ⏳ Pending | - | - |
| 5 | badge.tsx | ⏳ Pending | - | - |
| 6 | button.tsx | ⏳ Pending | - | - |
| 7 | calendar.tsx | ⏳ Pending | - | - |
| 8 | card.tsx | ⏳ Pending | - | - |
| 9 | checkbox.tsx | ⏳ Pending | - | - |
| 10 | collapsible.tsx | ⏳ Pending | - | - |
| 11 | combobox.tsx | ⏳ Pending | - | - |
| 12 | command.tsx | ⏳ Pending | - | - |
| 13 | data-table.tsx | ⏳ Pending | - | - |
| 14 | dialog.tsx | ⏳ Pending | - | - |
| 15 | dropdown-menu.tsx | ⏳ Pending | - | - |
| 16 | form.tsx | ⏳ Pending | - | - |
| 17 | input.tsx | ⏳ Pending | - | - |
| 18 | label.tsx | ⏳ Pending | - | - |
| 19 | modal.tsx | ⏳ Pending | - | - |
| 20 | multi-select.tsx | ⏳ Pending | - | - |
| 21 | navigation-link.tsx | ⏳ Pending | - | - |
| 22 | navigation-progress.tsx | ⏳ Pending | - | - |
| 23 | pagination.tsx | ⏳ Pending | - | - |
| 24 | popover.tsx | ⏳ Pending | - | - |
| 25 | progress.tsx | ⏳ Pending | - | - |
| 26 | radio-group.tsx | ⏳ Pending | - | - |
| 27 | scroll-area.tsx | ⏳ Pending | - | - |
| 28 | section-selector.tsx | ⏳ Pending | - | - |
| 29 | select.tsx | ⏳ Pending | - | - |
| 30 | separator.tsx | ⏳ Pending | - | - |
| 31 | sheet.tsx | ⏳ Pending | - | - |
| 32 | skeleton.tsx | ⏳ Pending | - | - |
| 33 | slider.tsx | ⏳ Pending | - | - |
| 34 | switch.tsx | ⏳ Pending | - | - |
| 35 | table-primitives.tsx | ⏳ Pending | - | - |
| 36 | table.tsx | ⏳ Pending | - | - |
| 37 | tabs.tsx | ⏳ Pending | - | - |
| 38 | textarea.tsx | ⏳ Pending | - | - |
| 39 | theme-toggle.tsx | ⏳ Pending | - | - |
| 40 | toast.tsx | ⏳ Pending | - | - |
| 41 | toaster.tsx | ⏳ Pending | - | - |
| 42 | tooltip.tsx | ⏳ Pending | - | - |

## Status Legend

- ⏳ **Pending** - Not yet reviewed
- 🔄 **In Progress** - Currently being reviewed
- ✅ **Compliant** - Passes all branding requirements
- ⚠️ **Needs Fixes** - Has branding issues that need correction
- ❌ **Non-Compliant** - Requires significant refactoring

## Priority Order

Review components in this priority order based on usage frequency:

### High Priority (Core shadcn components)
1. button.tsx
2. card.tsx
3. input.tsx
4. label.tsx
5. select.tsx
6. dialog.tsx
7. dropdown-menu.tsx
8. table.tsx
9. tabs.tsx
10. badge.tsx

### Medium Priority (Form components)
11. checkbox.tsx
12. radio-group.tsx
13. switch.tsx
14. textarea.tsx
15. calendar.tsx
16. form.tsx
17. command.tsx
18. combobox.tsx
19. multi-select.tsx
20. popover.tsx

### Lower Priority (Display/Feedback)
21. alert.tsx
22. toast.tsx
23. toaster.tsx
24. skeleton.tsx
25. progress.tsx
26. spinner.tsx (if exists)
27. tooltip.tsx
28. avatar.tsx
29. separator.tsx

### Layout/Navigation
30. accordion.tsx
31. collapsible.tsx
32. scroll-area.tsx
33. sheet.tsx
34. navigation-link.tsx
35. navigation-progress.tsx
36. section-selector.tsx

### Dialog/Overlay
37. alert-dialog.tsx
38. modal.tsx
39. data-table.tsx
40. table-primitives.tsx
41. pagination.tsx
42. theme-toggle.tsx

## Review Template

When reviewing a component, use this template:

```markdown
### Component: [component-name].tsx

**Status:** ✅ Compliant / ⚠️ Needs Fixes / ❌ Non-Compliant

**Issues Found:**
- [ ] Issue 1: [description]
- [ ] Issue 2: [description]

**Fixes Applied:**
- Line X: Changed `bg-white` to `bg-card`
- Line Y: Changed `text-gray-500` to `text-muted-foreground`

**Tested:**
- [ ] Light mode
- [ ] Dark mode
- [ ] Theme toggle works correctly
```

## Quick Review Commands

Run these grep commands to find common issues:

```bash
# Find hardcoded white backgrounds
grep -r "bg-white" components/ui/

# Find hardcoded black text
grep -r "text-black" components/ui/

# Find hardcoded gray colors
grep -r "text-gray-" components/ui/
grep -r "bg-gray-" components/ui/
grep -r "border-gray-" components/ui/

# Find arbitrary values
grep -r "bg-\[" components/ui/
grep -r "text-\[" components/ui/
grep -r "border-\[" components/ui/

# Find hardcoded blue (often used for primary)
grep -r "bg-blue-" components/ui/
grep -r "text-blue-" components/ui/
```

## Post-Review Actions

After all components are reviewed:

1. Update this document with final status for each component
2. Create a PR with all fixes
3. Add branding compliance check to CI/CD pipeline
4. Document any exceptions or special cases

## References

- [Branding Usage Guide](./BRANDING_USAGE_GUIDE.md) - How to use branding colors
- `lib/branding/branding-css-injector.tsx` - Dynamic CSS injection
- `app/globals.css` - CSS variable definitions
- `tailwind.config.js` - Tailwind color mappings
