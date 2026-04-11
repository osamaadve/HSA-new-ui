import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==========================================
// CONFIGURATION
// ==========================================
// SAFETY SWITCH: Set to false to actually modify the files.
// When true, it will only log what it *would* change.
const DRY_RUN = false; 

// Directories and files to explicitly protect/exclude
const EXCLUDES = [
  'whatsapp',
  'WhatsAppTemplatePreview.tsx',
  'whatsapp-conversation-panel.tsx',
  'whatsapp-template.ts',
  'performance-monitor-display.tsx',
  'node_modules',
  '.next',
];

// Semantic color mappings
const BASE_COLOR_MAP = {
  red: 'destructive',
  rose: 'destructive',
  amber: 'warning',
  yellow: 'warning',
  orange: 'warning',
  green: 'success',
  emerald: 'success',
  teal: 'success',
  lime: 'success',
  blue: 'primary',
  sky: 'primary',
  indigo: 'primary',
  cyan: 'primary',
  purple: 'primary', 
  violet: 'primary',
  pink: 'primary',
};

function getReplacement(prefix, color, weight, opacity, hasDark) {
  const semantic = BASE_COLOR_MAP[color];
  if (!semantic) return null; // Unmapped generic color (e.g. gray, slate)

  const numWeight = parseInt(weight, 10);
  const opacityStr = opacity ? `/${opacity}` : '';

  // Background heuristics
  if (prefix === 'bg') {
    if (numWeight >= 500 && numWeight <= 700) {
      return `bg-${semantic}${opacityStr}`; // e.g., bg-primary
    }
    if (numWeight < 500) {
      // Light backgrounds become subtle semantic backgrounds
      if (hasDark) return `bg-${semantic}/20`;
      return `bg-${semantic}/10`;
    }
    if (numWeight > 700) {
      // Dark backgrounds become darker semi-transparent layers
      return `bg-${semantic}/30`;
    }
  }

  // Text heuristics
  if (prefix === 'text') {
    return `text-${semantic}${opacityStr}`;
  }

  // Border & Ring heuristics
  if (prefix === 'border' || prefix === 'ring') {
    if (numWeight >= 500) {
      return `${prefix}-${semantic}${opacityStr}`;
    } else {
      return `${prefix}-${semantic}/30`;
    }
  }

  // Gradients
  if (['from', 'via', 'to'].includes(prefix)) {
    if (numWeight >= 500) return `${prefix}-${semantic}${opacityStr}`;
    return `${prefix}-${semantic}/10`;
  }

  return `${prefix}-${semantic}`; // Fallback catch-all
}

function processFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  let newContent = content;
  let matchesFound = 0;
  let replacementsMade = 0;

  // Extremely accurate Tailwind regex 
  const tailwindColorRegex = /(dark:)?(text|bg|border|ring|from|via|to|fill|stroke)-([a-z]+)-(\d{2,3})(?:\/(\d{2,3}))?\b/g;

  newContent = newContent.replace(tailwindColorRegex, (fullMatch, darkModifier, prefix, color, weight, opacity) => {
    matchesFound++;
    const isDark = !!darkModifier;
    
    // Ignore colors not explicitly in our map (like gray or zinc)
    if (!BASE_COLOR_MAP[color]) {
      return fullMatch; 
    }

    const replacementCore = getReplacement(prefix, color, weight, opacity, isDark);
    if (!replacementCore) return fullMatch;

    const replacement = isDark ? `dark:${replacementCore}` : replacementCore;
    
    // In DRY RUN mode, we just want to count without writing.
    if (fullMatch !== replacement) {
      replacementsMade++;
    }
    
    return replacement;
  });

  if (replacementsMade > 0 && !DRY_RUN) {
    fs.writeFileSync(filePath, newContent, 'utf8');
  }

  if (replacementsMade > 0) {
    console.log(`[${DRY_RUN ? 'DRY-RUN' : 'UPDATED'}] ${filePath} (${replacementsMade} replacements)`);
  }

  return { matchesFound, replacementsMade };
}

function walkDir(dir, callback) {
  if (!fs.existsSync(dir)) return;

  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    
    if (EXCLUDES.some(exclude => fullPath.includes(exclude))) continue;

    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      walkDir(fullPath, callback);
    } else if (stat.isFile() && (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts'))) {
      callback(fullPath);
    }
  }
}

const targetDir = path.resolve(__dirname, '../apps/admin');

console.log('Starting automated color refactoring script...');
if (DRY_RUN) console.log('⚠️ RUNNING IN DRY-RUN MODE (No files will be changed) ⚠️\n');

let totalMatches = 0;
let totalReplacements = 0;
let filesModified = 0;

walkDir(targetDir, (filePath) => {
  const { matchesFound, replacementsMade } = processFile(filePath);
  totalMatches += matchesFound;
  totalReplacements += replacementsMade;
  if (replacementsMade > 0) {
    filesModified++;
  }
});

console.log('\n--- Refactoring Complete ---');
console.log(`Total Tailwind color classes found: ${totalMatches}`);
console.log(`Total instances mapped for replacement: ${totalReplacements}`);
console.log(`Total files affected: ${filesModified}`);

if (DRY_RUN) {
  console.log('\n✅ DRY RUN complete. If you are happy with these hit counts, set DRY_RUN = false at the top of the file to execute.');
} else {
  console.log('\n✅ Script executed successfully. Please review the changes via git diff before committing.');
}
