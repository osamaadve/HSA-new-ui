# Mobile Architecture & Scroll Strategy Update

**Date:** April 2026  
**Component Scope:** Administrative Layouts (`admin-shell`, `agent-shell`, `manager-shell`, `customer-shell`)  
**Context:** This document outlines a fundamental architectural shift made to our dashboard layouts to ensure absolute stability on mobile devices, tablets, and small viewports, particularly when rendering massive data structures.

---

## 1. The Core Problems Addressed

Historically, our dashboard architecture faced three compounding layout bugs that destroyed the mobile user experience:

### A. The Browser Viewport Trap (`100vh`)
Using standard `min-h-screen` (`100vh`) caused the bottom of our application to be perpetually hidden on mobile devices. Because mobile browsers (iOS Safari, Android Chrome) do not subtract their expanding/collapsing address bars from `100vh`, actionable elements at the bottom of the screen were rendered unreachable.

### B. The "Flex Blowout" Incident
Due to native CSS Flexbox specifications, a flex item (`flex-1`) inherits `min-width: auto`. This means it *cannot* shrink smaller than its widest child. When we rendered massive `1200px` Data Tables, the content flex column refused to adhere to the 400px mobile screen widths. It forcefully expanded to `1200px` behind the scenes. Because the parent container had `overflow-hidden`, the right-side of our tables became permanently clipped off-screen and trapped.

### C. The Global Scroll UI Breakdown
An initial attempt to fix the trapped tables involved applying `overflow-x-auto` broadly to the `<main>` container. This was a catastrophic UX failure. It caused the *entire page* to scroll laterally. A user trying to swipe across a table would simultaneously swipe the page title, breadcrumbs, search filters, and stat cards entirely off the mobile screen.

---

## 2. The Architectural Solution (What We Edited)

We went back to the drawing board and implemented a true **Isolated App Shell Pattern** across all four system shells:
*   `apps/admin/app/(admin)/admin-shell.tsx`
*   `apps/admin/app/(agent)/agent-shell.tsx`
*   `apps/admin/app/(manager)/manager-shell.tsx`
*   `apps/admin/app/(customer)/customer-shell.tsx`

### Step-by-Step Fixes:

1. **`h-[100dvh]` Boundary Lock**
   We replaced `min-h-screen` with `h-[100dvh] w-full overflow-hidden` on the outermost shell wrappers. Dynamic Viewport Height (`dvh`) mathematically accounts for the mobile browser address bars. The layout is now perfectly bolted to the *visible* physical screen. Native rubber-band scrolling is eliminated.

2. **Crushing Flex Blowout (`min-w-0`)**
   We added `min-w-0` to the flex column housing the main page content. This is a critical CSS override that forces the flex item to shrink to fit the viewport (`100vw`), absolutely preventing wide tables from destroying the global width constraint.

3. **Strict Axis Isolation**
   We locked the `<main>` wrapper strictly to `overflow-y-auto overflow-x-hidden relative`. 
   *   **Vertical Scrolling** now functions beautifully, scrolling the page perfectly beneath the pinned App Header.
   *   **Horizontal Scrolling** is globally neutralized. Page elements will never disjoint or slide horizontally out of view.

4. **Delegated Local Scrolling**
   Because we locked the global layout but fixed the flex limits, any wrapper inside the page natively recognizes its boundaries. If a Table is wrapped in `<div className="overflow-x-auto">`, it perfectly handles horizontal scrolling *internally*. The user can swipe left and right on the data seamlessly, without budging the primary layout.

---

## 3. Developer Guidelines (Moving Forward)

For any developer building new pages or modifying old ones within the Admin applications, you must abide by the following rules to maintain mobile compatibility:

*   **Rule 1:** NEVER apply `overflow-x-auto` or `overflow-x-scroll` to the `<main>` tag or global page wrappers.
*   **Rule 2:** Ensure your highly complex, wide components (DataTables, Kanban boards, Gantt charts) are wrapped directly in localized `overflow-x-auto` blocks. *They must be responsible for handling their own horizontal overflow.*
*   **Rule 3:** Do not override `min-w-0` on top-level flex containers. If you observe strange UI clipping where a horizontal scrollbar simply refuses to appear, check to ensure a deeply nested flex-child hasn't implicitly reverted to `min-width: auto`.

> **Summary:** We stopped relying on the browser to magically contain our layout and built an explicit `100dvh` App Shell with strict, localized scroll boundaries. Mobile data interaction is now completely stabilized.
