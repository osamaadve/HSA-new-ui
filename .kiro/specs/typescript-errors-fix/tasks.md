# Implementation Plan

- [x] 1. Foundation: Install dependencies and update configuration
  - Install vitest, @playwright/test, and @testing-library/jest-dom packages
  - Add downlevelIteration flag to tsconfig.json
  - Verify TypeScript compiler recognizes new configuration
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.3, 2.4_

- [ ]* 1.1 Verify dependency installation
  - **Property 1: Dependency Resolution**
  - **Validates: Requirements 1.1, 1.2, 1.3**

- [ ]* 1.2 Verify iteration compilation
  - **Property 2: Iteration Compilation**
  - **Validates: Requirements 2.1, 2.3, 2.4**

- [x] 2. Create Supabase client modules
  - Create @/lib/supabase/client.ts with createClientComponentClient
  - Create @/lib/supabase/server.ts with createServerComponentClient
  - Export RealtimeChannel from @/lib/realtime.ts
  - _Requirements: 6.1, 6.2, 6.3_

- [ ]* 2.1 Verify module resolution
  - **Property 6: Module Resolution**
  - **Validates: Requirements 6.1, 6.2, 6.3**

- [x] 3. Implement and export utility functions
  - Implement formatDate function with date-fns
  - Implement string manipulation functions (truncate, capitalize, slugify)
  - Implement number formatting functions (formatNumber, formatCurrency, formatFileSize)
  - Implement validation functions (isValidEmail, isValidUrl)
  - Implement UI helper functions (getStatusColor, getPriorityColor)
  - Implement ticket helper functions (generateTicketNumber, parseTicketNumber)
  - Export all functions from @/lib/utils.ts
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ]* 3.1 Verify utility exports
  - **Property 5: Utility Export Resolution**
  - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**

- [x] 4. Update type definitions
  - Add app_metadata and user_metadata to User type
  - Add customer_name, sla_breached, tenant_name to Ticket type
  - Add sla_status to TicketDetails type
  - Add 'solved' to TicketStatus type
  - Add addToast method to ToastContextType
  - Add totalPages to PaginationMeta type
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

- [ ]* 4.1 Verify type property access
  - **Property 4: Type Property Access**
  - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

- [x] 5. Fix React Hook Form type errors in form modals
  - Fix create-district-modal.tsx resolver and control types
  - Fix create-priority-modal.tsx resolver and control types
  - Fix create-product-category-modal.tsx resolver and control types
  - Fix create-product-modal.tsx resolver and control types
  - Fix create-service-modal.tsx resolver and control types
  - Fix create-team-modal.tsx resolver and control types
  - Fix create-ticket-modal.tsx resolver and control types
  - Fix edit-service-modal.tsx resolver and control types
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [ ]* 5.1 Verify form type safety
  - **Property 3: Form Type Safety**
  - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

- [x] 6. Fix null handling and type assertions
  - Fix LandingPageConfig null handling in app/landing/[tenantSlug]/page.tsx
  - Fix null handling in landing-page-tab.tsx
  - Fix empty object type assertions in state setters
  - Fix unknown array type assertions
  - Add optional chaining for optional property access
  - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [ ]* 6.1 Verify null safety
  - **Property 7: Null Safety**
  - **Validates: Requirements 7.1, 7.2, 7.3, 7.4**

- [x] 7. Fix implicit any type errors
  - Add explicit Page type to Playwright test functions
  - Add explicit types to event handler parameters
  - Add explicit types to callback function parameters
  - Fix implicit any in theme-settings.tsx
  - _Requirements: 8.1, 8.2, 8.3, 8.4_

- [ ]* 7.1 Verify explicit typing
  - **Property 8: Explicit Typing**
  - **Validates: Requirements 8.1, 8.2, 8.3, 8.4**

- [x] 8. Fix enum and union type errors
  - Fix color value assignments in app/analytics/page.tsx
  - Fix TicketPriority index type constraint in ticket-priority-badge.tsx
  - Add 'solved' status to ticket-status-badge.tsx
  - Map invalid color values to valid alternatives
  - _Requirements: 9.1, 9.2, 9.3_

- [ ]* 8.1 Verify type constraints
  - **Property 9: Type Constraint Satisfaction**
  - **Validates: Requirements 9.1, 9.2, 9.3**

- [x] 9. Fix component-specific type errors
  - Fix ref type in conversation-panel.tsx
  - Fix TableColumn types in system-admins-table.tsx
  - Fix ticket property access in tickets-table.tsx
  - Fix ToastActionElement export in use-toast.ts
  - Fix card variant type in card.tsx
  - Fix calendar CustomComponents type in calendar.tsx
  - _Requirements: 7.2, 7.3, 9.2_

- [x] 10. Fix Next.js generated type errors
  - Verify app/global-users/page.tsx exists and is properly structured
  - Clean .next directory and regenerate types
  - Verify Next.js type generation completes successfully
  - _Requirements: 10.1, 10.3_

- [ ]* 10.1 Verify build success
  - **Property 10: Build Success**
  - **Validates: Requirements 10.1, 10.3**

- [x] 11. Final verification and cleanup
  - Run tsc --noEmit and verify zero errors
  - Run npm run build and verify successful build
  - Run npm run lint and verify no new linting errors
  - Run test suite and verify all tests pass
  - Document any remaining edge cases or warnings
  - _Requirements: All_
