// Branding System Test Script
// Run this in the browser console on http://localhost:3001

console.log('🧪 Testing Dynamic Branding System...\n');

// Test 1: Check if CSS variables are being injected
function testCssVariables() {
  const root = document.documentElement;
  const variables = [
    '--brand-primary',
    '--brand-primary-foreground', 
    '--brand-secondary',
    '--brand-accent',
    '--brand-gradient-from',
    '--brand-gradient-to',
    '--brand-font-heading',
    '--brand-font-body'
  ];
  
  console.log('📊 Current CSS Variables:');
  variables.forEach(variable => {
    const value = getComputedStyle(root).getPropertyValue(variable);
    console.log(`  ${variable}: ${value || 'NOT SET'}`);
  });
  
  return variables.every(variable => getComputedStyle(root).getPropertyValue(variable));
}

// Test 2: Check if branding context is available
function testBrandingContext() {
  // Try to find React DevTools hook
  const hasReactContext = !!document.querySelector('[data-reactroot]') || 
                        !!document.querySelector('[data-testid]');
  
  console.log('\n🔧 React Context Check:');
  console.log(`  React app detected: ${hasReactContext ? '✅' : '❌'}`);
  
  return hasReactContext;
}

// Test 3: Test API endpoint
async function testApiEndpoint() {
  try {
    const response = await fetch('/api/admin/branding');
    const data = await response.json();
    
    console.log('\n🌐 API Endpoint Test:');
    console.log(`  Response status: ${response.status} ${response.ok ? '✅' : '❌'}`);
    console.log(`  Has branding data: ${data && data.color_primary ? '✅' : '❌'}`);
    
    if (data) {
      console.log('\n📋 API Response Sample:');
      console.log(`  Platform Name: ${data.platform_name || 'NOT SET'}`);
      console.log(`  Primary Color: ${data.color_primary || 'NOT SET'}`);
      console.log(`  Secondary Color: ${data.color_secondary || 'NOT SET'}`);
      console.log(`  Font Heading: ${data.font_heading || 'NOT SET'}`);
    }
    
    return response.ok;
  } catch (error) {
    console.log('\n❌ API Endpoint Test Failed:', error.message);
    return false;
  }
}

// Test 4: Check if favicon is updated
function testFavicon() {
  const favicon = document.querySelector('link[rel="icon"]') || 
                  document.querySelector('link[rel="shortcut icon"]');
  
  console.log('\n🖼️ Favicon Test:');
  console.log(`  Favicon element found: ${favicon ? '✅' : '❌'}`);
  if (favicon) {
    console.log(`  Current favicon: ${favicon.href}`);
  }
  
  return !!favicon;
}

// Test 6: Check if fonts are loaded and applied
function testFonts() {
  const root = document.documentElement;
  
  console.log('\n🔤 Font Test:');
  
  // Check CSS variables
  const headingFont = getComputedStyle(root).getPropertyValue('--brand-font-heading');
  const bodyFont = getComputedStyle(root).getPropertyValue('--brand-font-body');
  
  console.log(`  Heading font variable: ${headingFont || 'NOT SET'}`);
  console.log(`  Body font variable: ${bodyFont || 'NOT SET'}`);
  
  // Check if fonts are loaded in the head
  const fontLinks = document.querySelectorAll('link[data-branding-font="true"]');
  console.log(`  Dynamic font links loaded: ${fontLinks.length}`);
  
  // Check actual computed font family
  const bodyElement = document.body;
  const headingElement = document.querySelector('h1') || document.querySelector('h2');
  
  if (bodyElement) {
    const bodyComputedFont = getComputedStyle(bodyElement).fontFamily;
    console.log(`  Body computed font: ${bodyComputedFont}`);
  }
  
  if (headingElement) {
    const headingComputedFont = getComputedStyle(headingElement).fontFamily;
    console.log(`  Heading computed font: ${headingComputedFont}`);
  }
  
  return !!(headingFont && bodyFont);
}
function testThemeColor() {
  const themeColor = document.querySelector('meta[name="theme-color"]');
  
  console.log('\n🎨 Theme Color Test:');
  console.log(`  Theme-color meta found: ${themeColor ? '✅' : '❌'}`);
  if (themeColor) {
    console.log(`  Current theme-color: ${themeColor.getAttribute('content')}`);
  }
  
  return !!themeColor;
}

// Run all tests
async function runAllTests() {
  console.log('🚀 Starting branding system tests...\n');
  
  const results = {
    cssVariables: testCssVariables(),
    reactContext: testBrandingContext(),
    apiEndpoint: await testApiEndpoint(),
    favicon: testFavicon(),
    themeColor: testThemeColor(),
    fonts: testFonts()
  };
  
  const passedTests = Object.values(results).filter(Boolean).length;
  const totalTests = Object.keys(results).length;
  
  console.log(`\n📈 Test Results: ${passedTests}/${totalTests} tests passed`);
  
  if (passedTests === totalTests) {
    console.log('✅ All branding system tests passed! Settings are being applied correctly.');
  } else {
    console.log('⚠️ Some tests failed. Check the implementation.');
  }
  
  return results;
}

// Auto-run tests
runAllTests();

// Also provide manual test functions
window.testBranding = {
  runAllTests,
  testCssVariables,
  testApiEndpoint,
  testFavicon,
  testThemeColor,
  testFonts
};

console.log('\n💡 Manual testing functions available in window.testBranding');
console.log('Example: window.testBranding.testCssVariables()');
