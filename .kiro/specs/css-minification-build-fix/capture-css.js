// Script to capture generated CSS before minification
const fs = require('fs');
const path = require('path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const autoprefixer = require('autoprefixer');

async function generateCSS() {
  const cssPath = path.join(__dirname, '../../../apps/admin/app/globals.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  
  const result = await postcss([
    tailwindcss({
      config: path.join(__dirname, '../../../apps/admin/tailwind.config.ts')
    }),
    autoprefixer
  ]).process(css, {
    from: cssPath,
    to: path.join(__dirname, 'generated.css')
  });
  
  // Save the generated CSS
  fs.writeFileSync(
    path.join(__dirname, 'generated.css'),
    result.css
  );
  
  console.log('Generated CSS saved to generated.css');
  console.log(`Total lines: ${result.css.split('\n').length}`);
  
  // Extract line 499 and surrounding context
  const lines = result.css.split('\n');
  if (lines.length >= 499) {
    console.log('\n--- Lines 495-505 ---');
    for (let i = 494; i < 505 && i < lines.length; i++) {
      const lineNum = i + 1;
      const marker = lineNum === 499 ? ' >>> ' : '     ';
      console.log(`${marker}${lineNum}: ${lines[i]}`);
    }
    
    // Show character 41 on line 499
    if (lines[498]) {
      console.log(`\n--- Line 499, character 41 ---`);
      console.log(lines[498]);
      console.log(' '.repeat(40) + '^');
    }
  }
}

generateCSS().catch(console.error);
