const fs = require('fs');
const path = require('path');

// Configuration
const DIRECTORIES_TO_SCAN = [
  path.join(__dirname, '../apps/admin/app'),
  path.join(__dirname, '../apps/admin/components'),
];
const EXTENSIONS = ['.tsx', '.ts'];

// Safe Heuristic Mapping
// We map common hardcoded Tailwind patterns to our 3-Layer Semantic System
const REPLACEMENTS = [
  // 1. Text Colors
  { regex: /\btext-(gray|slate|zinc|neutral|stone)-[56]00\b/g, replacement: 'text-muted-foreground' },
  { regex: /\btext-(gray|slate|zinc|neutral|stone)-[789]00\b/g, replacement: 'text-foreground' },
  { regex: /\btext-white\b/g, replacement: 'text-primary-foreground' },
  { regex: /\btext-black\b/g, replacement: 'text-foreground' },

  // 2. Borders & Dividers
  { regex: /\bborder-(gray|slate|zinc|neutral|stone)-[23]00\b/g, replacement: 'border-border' },
  { regex: /\bdivide-(gray|slate|zinc|neutral|stone)-[23]00\b/g, replacement: 'divide-border' },
  { regex: /\bborder-(gray|slate|zinc|neutral|stone)-100\b/g, replacement: 'border-border-subtle' },

  // 3. Layer 2: Surfaces (Cards, Modals)
  // Usually bg-white in light mode
  { regex: /\bbg-white\b/g, replacement: 'bg-card text-card-foreground' },
  { regex: /\bdark:bg-(zinc|slate|gray)-[89]00\b/g, replacement: '' }, // Clean up explicit dark mode overrides since bg-card handles it
  { regex: /\bdark:bg-(zinc|slate|gray)-950\b/g, replacement: '' },

  // 4. Layer 1: Backgrounds
  // Usually bg-gray-50 or bg-slate-50 for app backgrounds
  { regex: /\bbg-(gray|slate|zinc|neutral)-50\b/g, replacement: 'bg-background' },

  // 5. Layer 3: Components (Recessed areas, hover states)
  // Usually bg-gray-100/200
  { regex: /\bbg-(gray|slate|zinc|neutral)-100\b/g, replacement: 'bg-muted' },
  { regex: /\bbg-(gray|slate|zinc|neutral)-200\b/g, replacement: 'bg-muted/60' },
  { regex: /\bhover:bg-(gray|slate|zinc|neutral)-100\b/g, replacement: 'hover:bg-muted' },
  
  // 6. Modern Shadows and Interactions (from globals.css)
  { regex: /\bshadow-md\b/g, replacement: 'shadow-card-soft' },
  { regex: /\bshadow-lg\b/g, replacement: 'shadow-card-soft' },
  { regex: /\bhover:shadow-lg transition-all\b/g, replacement: 'card-interactive' },
  { regex: /\bhover:shadow-md transition-all\b/g, replacement: 'card-interactive' },
];

let filesModified = 0;
let totalMatchesReplaced = 0;

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let originalContent = content;
  let fileMatches = 0;

  REPLACEMENTS.forEach(({ regex, replacement }) => {
    const matches = content.match(regex);
    if (matches) {
      fileMatches += matches.length;
      content = content.replace(regex, replacement);
    }
  });

  // Cleanup potential artifact double-spaces created by removing dark classes
  content = content.replace(/\s{2,}/g, ' ');
  content = content.replace(/className="\s+/g, 'className="');
  content = content.replace(/\s+"/g, '"');

  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`[UPDATED] ${path.relative(path.join(__dirname, '..'), filePath)} (${fileMatches} replacements)`);
    filesModified++;
    totalMatchesReplaced += fileMatches;
  }
}

function scanDirectory(dir) {
  const files = fs.readdirSync(dir);

  files.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      scanDirectory(fullPath);
    } else if (EXTENSIONS.includes(path.extname(fullPath))) {
      processFile(fullPath);
    }
  });
}

console.log('🚀 Starting 3-Layer Semantic UI Migration Script...');
DIRECTORIES_TO_SCAN.forEach(dir => {
  if (fs.existsSync(dir)) {
    scanDirectory(dir);
  } else {
    console.warn(`Directory not found: ${dir}`);
  }
});

console.log('----------------------------------------------------');
console.log('✅ Migration Complete!');
console.log(`Files modified: ${filesModified}`);
console.log(`Total replacements made: ${totalMatchesReplaced}`);
console.log('----------------------------------------------------');
console.log('⚠️ IMPORTANT: Review changes carefully! A dumb regex script cannot perfectly distinguish between a Layer 1 Background and a Layer 3 Component. You may need to manually adjust some `bg-card` classes back to `bg-background` where appropriate.');
