# 3-Layer UI Design System

This guide outlines our **3-Layer Semantic UI Architecture**. Following this system strictly ensures that the entire platform is visually consistent, incredibly polished, and 100% theme-reactive for all tenants.

---

## 🏗️ The 3 Layers Explained

The design system relies on nesting distinct "Layers" of depth. Instead of drawing borders around everything or adding heavy shadows to every button, we use contrast to create stunning visual hierarchies.

### 1. Base Canvas (Layer 1)

- **CSS Variable:** `bg-background` or `bg-background-muted`
- **When to use:** The absolute bottom layer. This is for the `<body>`, main page wrappers, or the `min-h-screen` container.
- **Rules:** **Never** use shadows here.

### 2. Surface Layer (Layer 2)

- **CSS Variable:** `bg-card`, `bg-popover`, or `bg-surface-variant`
- **When to use:** Floating containers holding main content. Cards, Modals, Sidebars, and prominent Tables.
- **Rules:**
  - Always combine with `border-border`.
  - Use `shadow-card-soft` to give it a premium, Apple-like diffused elevation.
  - If the card is interactive, use the `card-interactive` utility class for buttery-smooth hover translations.

### 3. Component Layer (Layer 3)

- **CSS Variable:** `bg-muted`/`bg-muted/40`, `bg-primary/10`, or `bg-input`
- **When to use:** Distinct interactive sections or recessed areas _inside_ a Surface (Layer 2). E.g., inner toolbars, filter bars, distinct list items, nested stats.
- **Rules:**
  - **Never use shadows.** This layer creates depth by being "recessed" flat against the floating Card.
  - Use `border-border-subtle` so the borders don't fight with the main Card's border.

---

## 🎨 Example: The Perfect 3-Layer Component

Here is how these classes are nested in practice:

```tsx
export function TenantsPage() {
  return (
    {/* ━━━━━━━━━━ LAYER 1: BASE CANVAS ━━━━━━━━━━ */}
    <div className="min-h-screen bg-background p-8">

      <header className="mb-6">
        <h1 className="text-3xl font-heading font-bold text-foreground">Dashboard</h1>
      </header>

      {/* ━━━━━━━━━━ LAYER 2: SURFACE ━━━━━━━━━━ */}
      <section className="bg-card rounded-2xl border border-border shadow-card-soft overflow-hidden">

        <div className="p-6 border-b border-divider">
          <h2 className="text-xl font-semibold">Activity Stream</h2>

          {/* ━━━━━━━━━━ LAYER 3: COMPONENT ━━━━━━━━━━ */}
          <div className="mt-4 bg-muted/40 p-2 rounded-xl border border-border-subtle flex gap-2">
            <Input className="bg-background shadow-sm border-border-subtle" placeholder="Search..." />
            <Button>Filter</Button>
          </div>

        </div>
      </section>

    </div>
  )
}
```

---

## 🤖 The Automated Migration Script

To help transition older React pages to this strict standard, we built a migration script located at `scripts/apply-3layer-ui.js`.

**What it does:**

1. Strips out hardcoded explicit dark mode classes (`dark:bg-zinc-900`) because our variables natively handle themes.
2. Converts raw `bg-white` primitives to `bg-card text-card-foreground`.
3. Converts harsh shadows (`shadow-md`) to `shadow-card-soft`.
4. Converts generic colors (`border-gray-200`, `text-gray-500`) to semantic defaults (`border-border`, `text-muted-foreground`).

### ⚠️ Manual Cleanup Required!

The script is a "dumb" Regex tool. It cannot read the React DOM Tree.
If applying the script, **you must manually review the file** to ensure:

1. It didn't accidentally turn a Base Canvas (Layer 1) into a Card (Layer 2) by misinterpreting `bg-white`.
2. It didn't add shadows to a Component (Layer 3) that was supposed to sit flat inside a card.

**(Remember rule #3: Layer 3 Components should NEVER have shadows!)**
