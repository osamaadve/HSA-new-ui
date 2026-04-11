# Navigation Loading Indicators

This document explains the navigation loading indicator system implemented for the HSA Admin Dashboard.

## Overview

The navigation loading indicator system provides visual feedback during page navigation, showing users that the application is responding to their actions. It meets the following requirements:

- Shows loading indicator within 100ms of navigation start
- Removes indicator on navigation complete
- Prevents duplicate navigation requests (deduplication)
- Tracks navigation performance

## Components

### 1. NavigationProgress

A top-loading progress bar that appears during navigation.

**Location:** `components/ui/navigation-progress.tsx`

**Usage:**
```tsx
import { NavigationProgress } from '@/components/ui/navigation-progress'

<NavigationProgress isNavigating={isNavigating} />
```

**Features:**
- Appears immediately when navigation starts
- Animates smoothly from 0% to 90%
- Completes to 100% when navigation finishes
- Auto-hides after animation completes

### 2. NavigationProvider

Wraps the application and manages navigation state.

**Location:** `components/layout/navigation-provider.tsx`

**Usage:**
```tsx
import { NavigationProvider } from '@/components/layout/navigation-provider'

<NavigationProvider>
  {children}
</NavigationProvider>
```

**Features:**
- Automatically detects navigation events
- Logs navigation duration in development
- Warns about slow navigations (>500ms)

### 3. NavigationLink

A wrapper around Next.js Link that integrates with navigation state.

**Location:** `components/ui/navigation-link.tsx`

**Usage:**
```tsx
import { NavigationLink } from '@/components/ui/navigation-link'

<NavigationLink href="/tickets">
  View Tickets
</NavigationLink>
```

**Features:**
- Automatically triggers loading indicators
- Prevents duplicate navigations to the same route
- Prevents multiple simultaneous navigations

### 4. useNavigationState Hook

A hook for accessing and controlling navigation state.

**Location:** `lib/hooks/use-navigation-state.ts`

**Usage:**
```tsx
import { useNavigationState } from '@/lib/hooks/use-navigation-state'

function MyComponent() {
  const { 
    isNavigating, 
    startNavigation, 
    endNavigation,
    getNavigationDuration 
  } = useNavigationState()
  
  // Use navigation state...
}
```

**API:**
- `isNavigating`: Boolean indicating if navigation is in progress
- `from`: Source route (or null)
- `to`: Destination route (or null)
- `startNavigation(url)`: Start navigation to a URL (returns false if prevented)
- `endNavigation()`: Manually end navigation
- `getNavigationDuration()`: Get navigation duration in milliseconds

## Integration

The navigation loading system is integrated into the application at the provider level:

1. **NavigationProvider** is added to `app/providers.tsx`
2. **NavigationLink** replaces standard Next.js Link in:
   - Sidebar navigation (`components/layout/sidebar.tsx`)
   - Breadcrumb navigation (`components/layout/breadcrumb.tsx`)
   - Any other navigation components

## Navigation Deduplication

The system prevents two types of duplicate navigations:

1. **Same Route Prevention**: Clicking a link to the current page does nothing
2. **Simultaneous Navigation Prevention**: Starting a new navigation while one is in progress is blocked

This prevents:
- Unnecessary re-renders
- Race conditions
- Multiple API calls
- Poor user experience

## Performance Monitoring

In development mode, the system logs:
- Navigation start/end events
- Navigation duration
- Warnings for slow navigations (>500ms target)

Example console output:
```
[Navigation] Completed in 342ms
[Navigation] Slow navigation detected: 687ms (target: <500ms)
```

## Testing

Tests are located in `__tests__/components/navigation-loading.test.tsx`

Run tests:
```bash
npm test -- navigation-loading.test.tsx
```

## Requirements Validation

This implementation satisfies the following requirements:

- ✅ **Requirement 1.3**: Loading indicator appears within 100ms
- ✅ **Requirement 7.1**: Loading indicator displays within 100ms of navigation start
- ✅ **Requirement 7.2**: Loading indicator removed on navigation complete
- ✅ **Requirement 7.3**: Navigation deduplication prevents duplicate requests
- ✅ **Requirement 7.4**: Clear error handling (via timeout mechanism)

## Future Enhancements

Potential improvements:
- Add loading indicator for programmatic navigation (router.push)
- Add loading states for specific route segments
- Integrate with React Suspense boundaries
- Add custom loading animations per route
