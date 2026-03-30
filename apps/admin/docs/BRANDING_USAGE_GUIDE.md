# Branding Usage Guide for UI Components

This guide documents how to use the 3-layer design system colors in UI components to ensure consistency with the dynamic branding system.

## Overview

The branding system provides **dynamic CSS variables** that change based on the current theme (light/dark) and tenant branding settings. All UI components should use these variables instead of hardcoded colors.

## 3-Layer Design System

### Layer 1: Background Layer (App Canvas)

Used for the main app background areas.

| CSS Variable          | Tailwind                | Usage                        |
| --------------------- | ----------------------- | ---------------------------- |
| `--background`        | `bg-background`         | Main app background          |
| `--background-subtle` | Use inline style        | Subtle background variations |
| `--background-muted`  | Use inline style        | Muted/disabled backgrounds   |
| `--foreground`        | `text-foreground`       | Primary text color           |
| `--foreground-muted`  | `text-muted-foreground` | Secondary/muted text         |

```tsx
// ✅ CORRECT - Uses branding colors
<div className="min-h-screen bg-background">
  <h1 className="text-foreground">Title</h1>
  <p className="text-muted-foreground">Subtitle</p>
</div>

// ❌ WRONG - Hardcoded colors
<div className="min-h-screen bg-white">
  <h1 className="text-black">Title</h1>
</div>
```

### Layer 2: Surface Layer (Cards, Panels, Modals)

Used for elevated surfaces that sit above the background.

| CSS Variable        | Tailwind               | Usage                        |
| ------------------- | ---------------------- | ---------------------------- |
| `--card`            | `bg-card`              | Card backgrounds             |
| `--popover`         | `bg-popover`           | Popover/dropdown backgrounds |
| `--card-foreground` | `text-card-foreground` | Text on cards                |
| `--border`          | `border-border`        | Card borders                 |

```tsx
// ✅ CORRECT - Card with branding
<Card className="bg-card border-border">
  <CardHeader>
    <CardTitle className="text-card-foreground">Title</CardTitle>
  </CardHeader>
</Card>

// ❌ WRONG - Hardcoded card styles
<div className="bg-white border-gray-200">
  <h2 className="text-gray-900">Title</h2>
</div>
```

### Layer 3: Component Layer (Buttons, Inputs, Interactive Elements)

Used for interactive components.

| CSS Variable           | Tailwind                  | Usage                        |
| ---------------------- | ------------------------- | ---------------------------- |
| `--input`              | `bg-input`                | Input field backgrounds      |
| `--primary`            | `bg-primary`              | Primary button background    |
| `--primary-foreground` | `text-primary-foreground` | Text on primary buttons      |
| `--secondary`          | `bg-secondary`            | Secondary button background  |
| `--accent`             | `bg-accent`               | Accent/highlight backgrounds |
| `--ring`               | `ring-ring`               | Focus ring color             |
| `--border`             | `border-input`            | Input borders                |

```tsx
// ✅ CORRECT - Input with branding
<Input className="bg-input border-input text-foreground" />

// ✅ CORRECT - Button with branding
<Button className="bg-primary text-primary-foreground hover:bg-primary/90">
  Click me
</Button>

// ❌ WRONG - Hardcoded button
<button className="bg-blue-500 text-white">
  Click me
</button>
```

## Color Scale Usage (50-900)

For more granular control, use the brand color scales:

```tsx
// Primary scale examples
<div className="bg-primary-50">Lightest primary</div>
<div className="bg-primary-100">Very light primary</div>
<div className="bg-primary-500">Base primary (same as bg-primary)</div>
<div className="bg-primary-900">Darkest primary</div>

// Secondary scale examples
<div className="text-secondary-600">Secondary text</div>
<div className="border-secondary-200">Secondary border</div>

// Accent scale examples
<div className="bg-accent-100 text-accent-900">Accent combo</div>
```

## Complete Component Examples

### Card Component

```tsx
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function FeatureCard({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="text-card-foreground">{title}</CardTitle>
        <CardDescription className="text-muted-foreground">
          {description}
        </CardDescription>
      </CardHeader>
      <CardContent className="text-card-foreground">
        Content goes here
      </CardContent>
    </Card>
  );
}
```

### Form Components

```tsx
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export function FormExample() {
  return (
    <form className="space-y-4">
      <div className="space-y-2">
        <Label className="text-foreground">Email</Label>
        <Input
          type="email"
          className="bg-input border-input text-foreground placeholder:text-muted-foreground"
          placeholder="Enter email..."
        />
      </div>
      <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
        Submit
      </Button>
    </form>
  );
}
```

### Alert/Notification

```tsx
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";

export function AlertExample() {
  return (
    <Alert className="bg-destructive/10 border-destructive/20">
      <AlertCircle className="h-4 w-4 text-destructive" />
      <AlertTitle className="text-destructive">Error</AlertTitle>
      <AlertDescription className="text-destructive/80">
        Something went wrong.
      </AlertDescription>
    </Alert>
  );
}
```

### Table Component

```tsx
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function DataTable() {
  return (
    <div className="rounded-md border border-border">
      <Table>
        <TableHeader className="bg-muted">
          <TableRow className="border-border hover:bg-transparent">
            <TableHead className="text-muted-foreground">Name</TableHead>
            <TableHead className="text-muted-foreground">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow className="border-border hover:bg-muted/50">
            <TableCell className="text-foreground">John</TableCell>
            <TableCell className="text-foreground">Active</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
```

### Dialog/Modal

```tsx
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function DialogExample({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-popover border-border">
        <DialogHeader>
          <DialogTitle className="text-popover-foreground">
            Confirm Action
          </DialogTitle>
          <DialogDescription className="text-popover-foreground/80">
            Are you sure you want to proceed?
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}
```

### Navigation/Sidebar

```tsx
import { cn } from "@/lib/utils";

export function SidebarItem({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "px-4 py-2 rounded-md cursor-pointer",
        active
          ? "bg-primary/10 text-primary border-r-2 border-primary"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {children}
    </div>
  );
}
```

## Brand Direct Colors (Hex Format)

For cases where you need the actual hex values (e.g., inline styles, canvas drawing):

```tsx
// Direct brand colors (update dynamically with theme)
<div style={{ backgroundColor: 'var(--brand-primary)' }}>
  Primary brand color
</div>

// Gradient using brand colors
<div style={{
  background: `linear-gradient(135deg, var(--brand-gradient-from), var(--brand-gradient-to))`
}}>
  Gradient background
</div>

// Surface colors for custom components
<div style={{ backgroundColor: 'var(--surface)' }}>
  Surface color
</div>
<div style={{ backgroundColor: 'var(--surface-elevated)' }}>
  Elevated surface
</div>
```

## Migration Checklist

When updating existing components:

- [ ] Replace `bg-white` with `bg-background` or `bg-card`
- [ ] Replace `bg-gray-50/100/200` with `bg-muted`
- [ ] Replace `text-black` with `text-foreground`
- [ ] Replace `text-gray-500/600` with `text-muted-foreground`
- [ ] Replace `border-gray-200/300` with `border-border`
- [ ] Replace hardcoded button colors with `bg-primary` / `bg-secondary`
- [ ] Replace hardcoded input backgrounds with `bg-input`
- [ ] Ensure focus states use `ring-ring`

## Quick Reference Table

| Old Pattern           | New Pattern                                                      |
| --------------------- | ---------------------------------------------------------------- |
| `bg-white`            | `bg-background` (page) or `bg-card` (cards)                      |
| `bg-gray-50`          | `bg-muted`                                                       |
| `bg-gray-100`         | `bg-muted`                                                       |
| `bg-gray-200`         | `bg-muted` or `bg-border`                                        |
| `bg-blue-500`         | `bg-primary`                                                     |
| `bg-green-500`        | `bg-success` (or use color scale)                                |
| `bg-red-500`          | `bg-destructive`                                                 |
| `text-black`          | `text-foreground`                                                |
| `text-gray-500`       | `text-muted-foreground`                                          |
| `text-gray-600`       | `text-muted-foreground`                                          |
| `text-white`          | `text-primary-foreground` (on primary) or `text-card-foreground` |
| `border-gray-200`     | `border-border`                                                  |
| `border-gray-300`     | `border-border`                                                  |
| `focus:ring-blue-500` | `focus:ring-ring`                                                |
| `hover:bg-gray-50`    | `hover:bg-muted`                                                 |
| `hover:bg-gray-100`   | `hover:bg-muted`                                                 |

## Testing Branding

To verify your component respects branding:

1. **Toggle theme** - Colors should switch between light/dark
2. **Check CSS variables** - In DevTools, verify values change:
   ```js
   getComputedStyle(document.documentElement).getPropertyValue("--background");
   ```
3. **Check theme class** - Verify `dark` class is added/removed from `<html>`:
   ```js
   document.documentElement.classList.contains("dark");
   ```
4. **Test with different brand colors** - If available, test with different tenant branding

### Debugging Tips

If theme toggle isn't working:

- Check browser console for `[BrandingCssInjector]` logs
- Verify `hasDarkClass` matches the visual theme state
- Ensure no media query (`prefers-color-scheme`) is overriding explicit toggle

## Common Mistakes to Avoid

1. **Don't use hardcoded colors** - Always use CSS variables
2. **Don't mix color systems** - Don't combine shadcn variables with hardcoded Tailwind colors
3. **Don't forget hover states** - Use `hover:bg-primary/90` for opacity-based hover
4. **Don't use arbitrary values** - Avoid `bg-[#123456]` - use the design system

## Support

For questions or issues with the branding system, refer to:

- `lib/branding/branding-css-injector.tsx` - Dynamic CSS injection
- `app/globals.css` - CSS variable definitions
- `tailwind.config.js` - Tailwind color mappings
