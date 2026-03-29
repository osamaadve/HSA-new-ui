#!/usr/bin/env node
/**
 * HSA UI Design System Upgrade Script
 *
 * Usage:
 *   node scripts/ui-upgrade.mjs --phase 2a --dry-run     # preview gray-scale → semantic
 *   node scripts/ui-upgrade.mjs --phase 2a               # apply gray-scale → semantic
 *   node scripts/ui-upgrade.mjs --phase 3  --dry-run     # preview animate-pulse → skeleton
 *   node scripts/ui-upgrade.mjs --phase 3                 # apply animate-pulse → skeleton
 *   node scripts/ui-upgrade.mjs --phase 4  --dry-run     # preview shadow → branded
 *   node scripts/ui-upgrade.mjs --phase 4                 # apply shadow → branded
 *   node scripts/ui-upgrade.mjs --phase 1  --dry-run     # preview RTL physical → logical
 *   node scripts/ui-upgrade.mjs --phase 1                 # apply RTL physical → logical
 *   node scripts/ui-upgrade.mjs --phase 6  --dry-run     # preview font-heading additions
 *   node scripts/ui-upgrade.mjs --phase 6                 # apply font-heading additions
 *   node scripts/ui-upgrade.mjs --phase 7  --dry-run     # preview named colors → semantic
 *   node scripts/ui-upgrade.mjs --phase 7                 # apply named colors → semantic
 *   node scripts/ui-upgrade.mjs --phase 8  --dry-run     # preview hand-rolled spinners → .spinner
 *   node scripts/ui-upgrade.mjs --phase 8                 # apply hand-rolled spinners → .spinner
 *   node scripts/ui-upgrade.mjs --phase 9  --dry-run     # preview button.tsx RTL fix
 *   node scripts/ui-upgrade.mjs --phase 9                 # apply button.tsx RTL fix
 *   node scripts/ui-upgrade.mjs --all      --dry-run     # preview all phases
 *   node scripts/ui-upgrade.mjs --all                     # apply all phases
 */

import fs from "fs";
import path from "path";

// ─── Configuration ──────────────────────────────────────────────────────────

const ROOT = path.resolve("apps/admin");

/** Directories / glob patterns to skip entirely */
const EXCLUDE_DIRS = [
  "node_modules",
  ".next",
  "__tests__",
  "lib/branding",
];

/** Files to skip entirely (relative to ROOT) */
const EXCLUDE_FILES = [
  "app/design-system/page.tsx",
];

/** Extra exclusions per phase */
const PHASE_EXCLUDE = {
  // Phase 1 (RTL): keep physical positioning in Radix indicator components
  "1": {
    dirs: ["components/ui"],
    files: [],
  },
  // Phase 2a: keep hex/gray in branding settings & landing editors
  "2a": {
    dirs: [],
    files: [
      "app/(admin)/settings/branding/page.tsx",
    ],
  },
  // Phase 7: keep WhatsApp-branded green in WhatsApp components (channel branding)
  "7": {
    dirs: [],
    files: [
      "components/whatsapp/WhatsAppTemplatePreview.tsx",
      "components/whatsapp/whatsapp-conversation-panel.tsx",
      "app/(manager)/manager-whatsapp-templates/page.tsx",
      "components/shared/performance-monitor-display.tsx",
    ],
  },
  // Phase 9: ONLY targets button.tsx
  "9": {
    dirs: [],
    files: [],
  },
};

// ─── Replacement Maps ───────────────────────────────────────────────────────

/**
 * Phase 2a – Gray-scale → Semantic Colors
 * Each entry: [regex, replacement]
 * Order matters: more specific patterns first.
 */
const PHASE_2A_REPLACEMENTS = [
  // ── bg- replacements ──
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-50\b/g,   "bg-background"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-100\b/g,  "bg-muted/40"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-200\b/g,  "bg-muted"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-300\b/g,  "bg-muted"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-400\b/g,  "bg-muted-foreground/20"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-500\b/g,  "bg-muted-foreground/40"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-600\b/g,  "bg-muted-foreground/60"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-700\b/g,  "bg-foreground/70"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-800\b/g,  "bg-foreground/80"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-900\b/g,  "bg-foreground"],
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-950\b/g,  "bg-foreground"],

  // ── text- replacements ──
  [/\btext-(?:gray|slate|zinc|neutral|stone)-50\b/g,   "text-background"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-100\b/g,  "text-muted-foreground/50"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-200\b/g,  "text-muted-foreground/60"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-300\b/g,  "text-muted-foreground/70"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-400\b/g,  "text-muted-foreground"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-500\b/g,  "text-muted-foreground"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-600\b/g,  "text-foreground/70"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-700\b/g,  "text-foreground"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-800\b/g,  "text-foreground"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-900\b/g,  "text-foreground"],
  [/\btext-(?:gray|slate|zinc|neutral|stone)-950\b/g,  "text-foreground"],

  // ── border- replacements ──
  [/\bborder-(?:gray|slate|zinc|neutral|stone)-100\b/g, "border-border/50"],
  [/\bborder-(?:gray|slate|zinc|neutral|stone)-200\b/g, "border-border"],
  [/\bborder-(?:gray|slate|zinc|neutral|stone)-300\b/g, "border-border"],
  [/\bborder-(?:gray|slate|zinc|neutral|stone)-400\b/g, "border-border"],
  [/\bborder-(?:gray|slate|zinc|neutral|stone)-500\b/g, "border-muted-foreground/40"],
  [/\bborder-(?:gray|slate|zinc|neutral|stone)-600\b/g, "border-muted-foreground/60"],
  [/\bborder-(?:gray|slate|zinc|neutral|stone)-700\b/g, "border-foreground/70"],
  [/\bborder-(?:gray|slate|zinc|neutral|stone)-800\b/g, "border-foreground/80"],

  // ── ring- replacements ──
  [/\bring-(?:gray|slate|zinc|neutral|stone)-200\b/g, "ring-border"],
  [/\bring-(?:gray|slate|zinc|neutral|stone)-300\b/g, "ring-border"],
  [/\bring-(?:gray|slate|zinc|neutral|stone)-400\b/g, "ring-ring"],

  // ── divide- replacements ──
  [/\bdivide-(?:gray|slate|zinc|neutral|stone)-200\b/g, "divide-border"],
  [/\bdivide-(?:gray|slate|zinc|neutral|stone)-300\b/g, "divide-border"],
];

/**
 * Phase 3 – animate-pulse → skeleton
 * We target the common loading placeholder pattern.
 */
const PHASE_3_REPLACEMENTS = [
  // Full pattern: "bg-{gray/muted} animate-pulse rounded*" → "skeleton"
  // Remove animate-pulse when next to bg-gray-*/bg-muted and rounded*
  [/\bbg-(?:gray|slate|zinc|neutral|stone)-(?:100|200|300)\s+animate-pulse\b/g, "skeleton"],
  [/\banimate-pulse\s+bg-(?:gray|slate|zinc|neutral|stone)-(?:100|200|300)\b/g, "skeleton"],
  [/\bbg-muted\s+animate-pulse\b/g, "skeleton"],
  [/\banimate-pulse\s+bg-muted\b/g, "skeleton"],
  // Remove redundant rounded after skeleton (skeleton has its own border-radius)
  [/\bskeleton\s+rounded(?:-(?:sm|md|lg|xl|2xl|full))?\b/g, "skeleton"],
  [/\brounded(?:-(?:sm|md|lg|xl|2xl|full))?\s+skeleton\b/g, "skeleton"],
];

/**
 * Phase 4 – Non-branded shadows → branded shadows
 */
const PHASE_4_REPLACEMENTS = [
  [/\bshadow-2xl\b/g, "shadow-elevated"],
  [/\bshadow-xl\b/g,  "shadow-elevated"],
  [/\bshadow-lg\b/g,  "shadow-card-soft"],
];

/**
 * Phase 1 – Physical RTL → Logical
 * Handles spacing, positioning, borders, text alignment.
 */
function buildPhase1Replacements() {
  const replacements = [];

  // Spacing: pl/pr → ps/pe, ml/mr → ms/me
  // Cover sizes: 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96, px, auto
  const sizes = "(?:0|0\\.5|1|1\\.5|2|2\\.5|3|3\\.5|4|5|6|7|8|9|10|11|12|14|16|20|24|28|32|36|40|44|48|52|56|60|64|72|80|96|px|auto)";

  // Also handle responsive/state prefixes like sm:, md:, lg:, hover:, focus:, etc.
  const prefixOpt = "(?:(?:sm|md|lg|xl|2xl|hover|focus|active|group-hover|dark|rtl|ltr)\\:)*";

  replacements.push(
    [new RegExp(`\\b(${prefixOpt})pl-(${sizes})\\b`, "g"), "$1ps-$2"],
    [new RegExp(`\\b(${prefixOpt})pr-(${sizes})\\b`, "g"), "$1pe-$2"],
    [new RegExp(`\\b(${prefixOpt})ml-(${sizes})\\b`, "g"), "$1ms-$2"],
    [new RegExp(`\\b(${prefixOpt})mr-(${sizes})\\b`, "g"), "$1me-$2"],
  );

  // Text alignment
  replacements.push(
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)text-left\b/g, "$1text-start"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)text-right\b/g, "$1text-end"],
  );

  // Positioning: left-* → start-*, right-* → end-*
  replacements.push(
    [new RegExp(`\\b(${prefixOpt})left-(${sizes})\\b`, "g"), "$1start-$2"],
    [new RegExp(`\\b(${prefixOpt})right-(${sizes})\\b`, "g"), "$1end-$2"],
  );

  // Borders: border-l → border-s, border-r → border-e
  replacements.push(
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)border-l\b(?!-)/g, "$1border-s"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)border-r\b(?!-)/g, "$1border-e"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)border-l-/g, "$1border-s-"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)border-r-/g, "$1border-e-"],
  );

  // Rounded corners: rounded-l → rounded-s, rounded-r → rounded-e
  replacements.push(
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)rounded-l\b/g, "$1rounded-s"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)rounded-r\b/g, "$1rounded-e"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)rounded-tl\b/g, "$1rounded-ss"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)rounded-tr\b/g, "$1rounded-se"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)rounded-bl\b/g, "$1rounded-es"],
    [/\b((?:(?:sm|md|lg|xl|2xl|hover|focus|active|dark|rtl|ltr):)*)rounded-br\b/g, "$1rounded-ee"],
  );

  // Scroll: scroll-pl/scroll-pr → scroll-ps/scroll-pe
  replacements.push(
    [new RegExp(`\\b(${prefixOpt})scroll-pl-(${sizes})\\b`, "g"), "$1scroll-ps-$2"],
    [new RegExp(`\\b(${prefixOpt})scroll-pr-(${sizes})\\b`, "g"), "$1scroll-pe-$2"],
  );

  return replacements;
}

const PHASE_1_REPLACEMENTS = buildPhase1Replacements();

/**
 * Phase 6 – Add font-heading to heading-like elements
 * Targets patterns like: text-3xl font-bold, text-2xl font-semibold, text-xl font-bold
 * that don't already have font-heading.
 */
const PHASE_6_REPLACEMENTS = [
  // text-{3xl|4xl|5xl} font-{bold|semibold|extrabold} without font-heading already present
  // We match the pattern and inject font-heading before font-bold/semibold
  [/\b(text-(?:3xl|4xl|5xl))\s+(font-(?:bold|semibold|extrabold))\b(?!.*font-heading)/g, "$1 font-heading $2"],
  // Also handle when font-weight comes before text-size
  [/\b(font-(?:bold|semibold|extrabold))\s+(text-(?:3xl|4xl|5xl))\b(?!.*font-heading)/g, "$1 $2 font-heading"],
];

/**
 * Phase 7 – Hardcoded Named Colors → Semantic
 * Targets blue-*, green-*, red-*, amber-*, emerald-* etc. used as UI chrome
 * (NOT WhatsApp channel branding — those are excluded)
 */
const PHASE_7_REPLACEMENTS = [
  // ── Border accent strips (bulk-action bars, active indicators) ──
  [/\bborder-s-blue-500\b/g,    "border-s-primary"],
  [/\bborder-e-blue-500\b/g,    "border-e-primary"],
  [/\bborder-s-emerald-500\b/g, "border-s-success"],
  [/\bborder-e-emerald-500\b/g, "border-e-success"],

  // ── Informational callout blocks ──
  // Red / destructive callouts
  [/\bbg-red-50\/50\b/g,        "bg-destructive/10"],
  [/\bbg-red-100\/50\b/g,       "bg-destructive/10"],
  [/\bbg-red-200\/50\b/g,       "bg-destructive/15"],
  [/\bborder-2 border-red-300\b/g, "border-2 border-destructive/30"],
  [/\bborder-red-300\b/g,       "border-destructive/30"],
  [/\btext-red-700\b/g,         "text-destructive"],
  [/\btext-red-600\/90\b/g,     "text-destructive/90"],
  [/\btext-red-600\b/g,         "text-destructive"],
  [/\bdark:bg-red-950\/10\b/g,  "dark:bg-destructive/10"],
  [/\bdark:bg-red-900\/20\b/g,  "dark:bg-destructive/15"],

  // Green / success callouts
  [/\bbg-green-100\/50\b/g,     "bg-success/10"],
  [/\bbg-green-200\/50\b/g,     "bg-success/15"],
  [/\bborder-green-300\b/g,     "border-success/30"],
  [/\btext-green-700\b/g,       "text-success"],
  [/\btext-green-600\/90\b/g,   "text-success/90"],
  [/\btext-green-600\b/g,       "text-success"],
  [/\bdark:bg-green-900\/20\b/g, "dark:bg-success/15"],

  // Amber / warning callouts
  [/\bbg-amber-50\/50\b/g,      "bg-warning/10"],
  [/\bborder-amber-200\b/g,     "border-warning/30"],
  [/\btext-amber-700\b/g,       "text-warning"],
  [/\btext-amber-600\b/g,       "text-warning"],
  [/\bdark:bg-amber-950\/10\b/g, "dark:bg-warning/10"],

  // Blue / info callouts
  [/\bbg-blue-50\b/g,           "bg-primary/10"],
  [/\bborder-blue-200\b/g,      "border-primary/20"],
  [/\btext-blue-700\b/g,        "text-primary"],
  [/\btext-blue-600\b/g,        "text-primary/90"],
  [/\bdark:bg-blue-950\/20\b/g, "dark:bg-primary/15"],
  [/\bdark:bg-blue-900\/40\b/g, "dark:bg-primary/20"],
  [/\bbg-blue-100\b/g,          "bg-primary/15"],
  [/\btext-blue-300\b/g,        "text-primary/70"],

  // ── Standalone named-color badges / icons ──
  [/\btext-blue-500\b/g,        "text-primary"],
  [/\bbg-blue-600\b/g,          "bg-primary"],
  [/\bhover:bg-blue-700\b/g,    "hover:bg-primary/90"],
];

/**
 * Phase 8 – Hand-rolled spinners → .spinner class
 * The design system defines a `.spinner` class in globals.css.
 * Replace common hand-rolled patterns.
 */
const PHASE_8_REPLACEMENTS = [
  // h-8 w-8 pattern (large spinner) — uses border-primary → .spinner
  [/\bh-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent\b/g,
   "spinner spinner-lg"],
  [/\bh-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent\b/g,
   "spinner spinner-lg"],
  [/\banimate-spin rounded-full h-8 w-8 border-b-2 border-primary\b/g,
   "spinner spinner-lg"],
  // h-6 w-6 pattern (medium spinner)
  [/\bh-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent\b/g,
   "spinner"],
  // NOTE: border-current spinners (in buttons) are kept as-is because they
  // inherit the button's text color, which is different from .spinner that
  // always uses --primary. Those are fixed in Phase 9 for RTL only.
];

/**
 * Phase 9 – Fix button.tsx physical RTL (was excluded from Phase 1)
 * Only targets button.tsx mr-2 → me-2, ml-2 → ms-2
 */
const PHASE_9_REPLACEMENTS = [
  // Fix physical RTL in button.tsx loading/icon wrappers
  [/"mr-2 h-4 w-4 animate-spin/g,
   '"me-2 h-4 w-4 animate-spin'],
  [/className="mr-2">/g, 'className="me-2">'],
  [/className="ml-2">/g, 'className="ms-2">'],
];

/**
 * Phase 10 – hover:bg-accent → hover:bg-muted
 * In this design system --accent is a vibrant brand color (blue/indigo),
 * NOT a subtle hover state. All hover/selected states using accent
 * should use muted instead for neutral interactive feedback.
 */
const PHASE_10_REPLACEMENTS = [
  [/\bhover:bg-accent\/50\b/g,   "hover:bg-muted/50"],
  [/\bhover:bg-accent\b/g,       "hover:bg-muted"],
  [/\bhover:text-accent-foreground\b/g, "hover:text-foreground"],
  // Selected states (e.g. combobox active item)
  // Only replace standalone "bg-accent" NOT preceded by hover: or other prefix
  // We handle this carefully: the pattern bg-accent when used as a selected state
  [/\bfocus:bg-accent\b/g,       "focus:bg-muted"],
  [/\bfocus:text-accent-foreground\b/g, "focus:text-foreground"],
  [/\bdata-\[state=open\]:bg-accent\b/g, "data-[state=open]:bg-muted"],
  [/\bdata-\[state=open\]:text-accent-foreground\b/g, "data-[state=open]:text-foreground"],
];

// ─── File Discovery ─────────────────────────────────────────────────────────

function shouldExclude(relPath, phase) {
  // Global excludes
  for (const dir of EXCLUDE_DIRS) {
    if (relPath.startsWith(dir + "/") || relPath.startsWith(dir + "\\")) return true;
  }
  for (const file of EXCLUDE_FILES) {
    if (relPath.replace(/\\/g, "/") === file) return true;
  }

  // Phase-specific excludes
  const phaseExclude = PHASE_EXCLUDE[phase];
  if (phaseExclude) {
    for (const dir of phaseExclude.dirs) {
      if (relPath.startsWith(dir + "/") || relPath.startsWith(dir + "\\")) return true;
    }
    for (const file of phaseExclude.files) {
      if (relPath.replace(/\\/g, "/") === file) return true;
    }
  }

  return false;
}

function walkDir(dir, ext = ".tsx") {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;
      results.push(...walkDir(full, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(full);
    }
  }
  return results;
}

// ─── Core Engine ────────────────────────────────────────────────────────────

function applyReplacements(content, replacements) {
  let result = content;
  for (const [regex, replacement] of replacements) {
    // Reset regex state (global flag)
    regex.lastIndex = 0;
    result = result.replace(regex, replacement);
  }
  return result;
}

function getReplacements(phase) {
  switch (phase) {
    case "1":  return PHASE_1_REPLACEMENTS;
    case "2a": return PHASE_2A_REPLACEMENTS;
    case "3":  return PHASE_3_REPLACEMENTS;
    case "4":  return PHASE_4_REPLACEMENTS;
    case "6":  return PHASE_6_REPLACEMENTS;
    case "7":  return PHASE_7_REPLACEMENTS;
    case "8":  return PHASE_8_REPLACEMENTS;
    case "9":  return PHASE_9_REPLACEMENTS;
    case "10": return PHASE_10_REPLACEMENTS;
    default:   return [];
  }
}

function runPhase(phase, dryRun) {
  const replacements = getReplacements(phase);
  if (!replacements.length) {
    console.log(`  ⚠  No replacements defined for phase ${phase}`);
    return { changed: 0, totalReplacements: 0 };
  }

  const allFiles = walkDir(ROOT);
  let changedFiles = 0;
  let totalReplacements = 0;
  const changes = [];

  for (const filePath of allFiles) {
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, "/");
    if (shouldExclude(relPath, phase)) continue;

    const original = fs.readFileSync(filePath, "utf-8");
    const updated = applyReplacements(original, replacements);

    if (original !== updated) {
      changedFiles++;

      // Count individual replacements
      let fileReplacements = 0;
      const lines = original.split("\n");
      const newLines = updated.split("\n");
      for (let i = 0; i < Math.max(lines.length, newLines.length); i++) {
        if (lines[i] !== newLines[i]) fileReplacements++;
      }
      totalReplacements += fileReplacements;

      changes.push({ relPath, fileReplacements });

      if (!dryRun) {
        fs.writeFileSync(filePath, updated, "utf-8");
      }
    }
  }

  return { changed: changedFiles, totalReplacements, changes };
}

// ─── CLI ────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const allPhases = args.includes("--all");

let phases = [];
if (allPhases) {
  phases = ["3", "4", "2a", "6", "1", "7", "8", "9", "10"]; // recommended order
} else {
  const phaseIdx = args.indexOf("--phase");
  if (phaseIdx !== -1 && args[phaseIdx + 1]) {
    phases = [args[phaseIdx + 1]];
  }
}

if (!phases.length) {
  console.log(`
HSA UI Upgrade Script
─────────────────────
Usage:
  node scripts/ui-upgrade.mjs --phase <phase> [--dry-run]
  node scripts/ui-upgrade.mjs --all [--dry-run]

Phases:
  1   RTL: physical → logical (pl→ps, pr→pe, ml→ms, mr→me, text-left→text-start, etc.)
  2a  Colors: gray-scale → semantic (bg-gray-200→bg-muted, text-gray-500→text-muted-foreground)
  3   Loading: animate-pulse → skeleton
  4   Shadows: shadow-lg/xl/2xl → shadow-card-soft / shadow-elevated
  6   Typography: add font-heading to large headings
  7   Named colors: blue/green/red/amber → primary/success/destructive/warning
  8   Spinners: hand-rolled animate-spin → .spinner class
  9   Button RTL: fix mr-2/ml-2 in button.tsx
  10  Accent hover: hover:bg-accent → hover:bg-muted (accent is brand color, not hover state)

Flags:
  --dry-run   Preview changes without writing files

Recommended order: 7 → 8 → 9 (new phases)
`);
  process.exit(0);
}

const PHASE_NAMES = {
  "1":  "RTL: Physical → Logical",
  "2a": "Colors: Gray-scale → Semantic",
  "3":  "Loading: animate-pulse → skeleton",
  "4":  "Shadows → Branded",
  "6":  "Typography: font-heading",
  "7":  "Named Colors → Semantic",
  "8":  "Spinners → .spinner class",
  "9":  "Button.tsx RTL fix",
  "10": "Accent Hover → Muted",
};

console.log("");
console.log(dryRun ? "═══ DRY RUN (no files will be modified) ═══" : "═══ APPLYING CHANGES ═══");
console.log("");

let grandTotal = { files: 0, replacements: 0 };

for (const phase of phases) {
  console.log(`── Phase ${phase}: ${PHASE_NAMES[phase] || phase} ──`);

  const { changed, totalReplacements, changes } = runPhase(phase, dryRun);

  if (changes && changes.length) {
    for (const { relPath, fileReplacements } of changes) {
      console.log(`   ${dryRun ? "WOULD" : "✓"} ${relPath}  (${fileReplacements} line${fileReplacements > 1 ? "s" : ""})`);
    }
  }

  console.log(`   ${dryRun ? "→ Would change" : "→ Changed"}: ${changed} file(s), ${totalReplacements} line(s)`);
  console.log("");

  grandTotal.files += changed;
  grandTotal.replacements += totalReplacements;
}

console.log("─────────────────────────────────");
console.log(`Total: ${grandTotal.files} file(s), ${grandTotal.replacements} line(s) ${dryRun ? "(dry run)" : "applied"}`);

if (dryRun) {
  console.log("");
  console.log("Re-run without --dry-run to apply changes.");
}
console.log("");
