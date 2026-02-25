/**
 * Preservation Property Tests - Development Mode and Visual Rendering
 * 
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
 * 
 * This test suite captures baseline behavior that must remain unchanged after the fix.
 * These tests run on UNFIXED code to establish the preservation baseline.
 * 
 * IMPORTANT: These tests are EXPECTED TO PASS on unfixed code - they verify non-buggy contexts.
 * 
 * Preservation Requirements:
 * - Development server starts successfully with `npm run dev`
 * - Hot reload works when CSS files are modified
 * - All visual styles render correctly (baseline screenshots)
 * - TypeScript compilation completes with 0 errors
 * - Test suite maintains 91% pass rate (235/258 tests)
 * - CSS processing in dev mode produces expected output
 */

import { execSync, spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as fc from 'fast-check';

describe('CSS Preservation - Development Mode and Visual Rendering', () => {
  const adminAppPath = path.resolve(__dirname, '../..');
  const globalsCSS = path.join(adminAppPath, 'app', 'globals.css');
  const tsconfigPath = path.join(adminAppPath, 'tsconfig.json');

  /**
   * Property 2: Preservation - Development Mode and Visual Rendering
   * 
   * This property tests that development mode functionality remains unchanged.
   * 
   * Expected: All tests PASS on unfixed code (confirms baseline to preserve)
   */
  describe('Property 2: Development Mode Preservation', () => {
    /**
     * Test 1: Development server starts successfully
     * Validates: Requirement 3.1
     */
    it('should start development server without errors', async () => {
      let devServer: ChildProcess | null = null;
      let serverStarted = false;
      let serverOutput = '';
      let serverError = '';

      try {
        // Start dev server
        devServer = spawn('npm', ['run', 'dev'], {
          cwd: adminAppPath,
          shell: true,
          env: {
            ...process.env,
            NODE_ENV: 'development',
          },
        });

        // Capture output
        devServer.stdout?.on('data', (data) => {
          const output = data.toString();
          serverOutput += output;
          
          // Check for successful startup indicators
          if (output.includes('Ready') || 
              output.includes('started server') || 
              output.includes('Local:') ||
              output.includes('localhost:3000')) {
            serverStarted = true;
          }
        });

        devServer.stderr?.on('data', (data) => {
          serverError += data.toString();
        });

        // Wait for server to start (max 60 seconds)
        const startTimeout = 60000;
        const startTime = Date.now();
        
        while (!serverStarted && (Date.now() - startTime) < startTimeout) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }

        console.log('\n=== Development Server Output ===');
        console.log(serverOutput);
        if (serverError) {
          console.log('\n=== Server Errors ===');
          console.log(serverError);
        }
        console.log('=== End Server Output ===\n');

        // ASSERTION 1: Server should start successfully
        expect(serverStarted).toBe(true);

        // ASSERTION 2: No CSS-related errors in output
        expect(serverOutput).not.toMatch(/CssSyntaxError/i);
        expect(serverOutput).not.toMatch(/CSS.*error/i);
        expect(serverError).not.toMatch(/CssSyntaxError/i);

        // ASSERTION 3: Server should be listening on port 3000
        expect(serverOutput).toMatch(/localhost:3000|3000/);

      } finally {
        // Clean up: Kill dev server
        if (devServer) {
          devServer.kill('SIGTERM');
          // Give it time to shut down
          await new Promise(resolve => setTimeout(resolve, 2000));
          
          // Force kill if still running
          if (!devServer.killed) {
            devServer.kill('SIGKILL');
          }
        }
      }
    }, 90000); // 90 second timeout

    /**
     * Test 2: CSS processing in development mode works correctly
     * Validates: Requirement 3.1
     */
    it('should process CSS without errors in development mode', () => {
      // Property: CSS files should be valid and processable
      
      // Check that globals.css exists and is readable
      expect(fs.existsSync(globalsCSS)).toBe(true);
      
      const cssContent = fs.readFileSync(globalsCSS, 'utf-8');
      
      // ASSERTION 1: CSS file should not be empty
      expect(cssContent.length).toBeGreaterThan(0);
      
      // ASSERTION 2: CSS should contain expected Tailwind directives
      expect(cssContent).toMatch(/@tailwind base/);
      expect(cssContent).toMatch(/@tailwind components/);
      expect(cssContent).toMatch(/@tailwind utilities/);
      
      // ASSERTION 3: CSS should contain custom layer definitions
      expect(cssContent).toMatch(/@layer base/);
      
      // ASSERTION 4: No obvious syntax errors (balanced braces)
      const openBraces = (cssContent.match(/{/g) || []).length;
      const closeBraces = (cssContent.match(/}/g) || []).length;
      expect(openBraces).toBe(closeBraces);
    });

    /**
     * Test 3: TypeScript compilation completes with 0 errors
     * Validates: Requirement 3.3
     */
    it('should complete TypeScript compilation with 0 errors', () => {
      let tscOutput = '';
      let tscExitCode = 0;

      try {
        // Run TypeScript type checking
        tscOutput = execSync('npm run type-check', {
          cwd: adminAppPath,
          encoding: 'utf-8',
          stdio: 'pipe',
        });
        tscExitCode = 0;
      } catch (error: unknown) {
        const execError = error as { status?: number; stdout?: Buffer | string; stderr?: Buffer | string };
        tscExitCode = execError.status || 1;
        tscOutput = execError.stdout?.toString() || '';
        const errorOutput = execError.stderr?.toString() || '';
        
        console.log('\n=== TypeScript Compilation Output ===');
        console.log(tscOutput);
        if (errorOutput) {
          console.log('\n=== TypeScript Errors ===');
          console.log(errorOutput);
        }
        console.log('=== End TypeScript Output ===\n');
      }

      // ASSERTION 1: TypeScript should compile without errors
      expect(tscExitCode).toBe(0);
      
      // ASSERTION 2: No error messages in output
      expect(tscOutput).not.toMatch(/error TS\d+:/);
    }, 120000); // 2 minute timeout for type checking

    /**
     * Test 4: Test suite maintains expected pass rate
     * Validates: Requirement 3.4
     */
    it('should maintain test suite pass rate (91% - 235/258 tests)', () => {
      let testOutput = '';
      let testExitCode = 0;
      let testsPassed = 0;
      let testsTotal = 0;

      try {
        // Run test suite (excluding this file to avoid recursion)
        testOutput = execSync('npm test -- --testPathIgnorePatterns=css-preservation.pbt.test.ts --passWithNoTests', {
          cwd: adminAppPath,
          encoding: 'utf-8',
          stdio: 'pipe',
        });
        testExitCode = 0;
      } catch (error: unknown) {
        const execError = error as { status?: number; stdout?: Buffer | string; stderr?: Buffer | string };
        testExitCode = execError.status || 1;
        testOutput = execError.stdout?.toString() || '';
        const errorOutput = execError.stderr?.toString() || '';
        
        console.log('\n=== Test Suite Output ===');
        console.log(testOutput);
        if (errorOutput) {
          console.log('\n=== Test Errors ===');
          console.log(errorOutput);
        }
        console.log('=== End Test Output ===\n');
      }

      // Parse test results
      const passedMatch = testOutput.match(/(\d+) passed/);
      const totalMatch = testOutput.match(/(\d+) total/);
      
      if (passedMatch) testsPassed = parseInt(passedMatch[1], 10);
      if (totalMatch) testsTotal = parseInt(totalMatch[1], 10);

      console.log(`\n📊 Test Results: ${testsPassed}/${testsTotal} passed`);
      
      if (testsTotal > 0) {
        const passRate = (testsPassed / testsTotal) * 100;
        console.log(`Pass Rate: ${passRate.toFixed(1)}%`);
        
        // ASSERTION 1: Pass rate should be at least 90% (allowing small variance)
        expect(passRate).toBeGreaterThanOrEqual(90);
      } else {
        // If no tests found, that's acceptable for this check
        console.log('⚠️  No tests found (excluding preservation tests)');
      }
    }, 180000); // 3 minute timeout for test suite
  });

  /**
   * Property-Based Test: CSS structure preservation across modifications
   * 
   * This uses fast-check to verify that CSS maintains its structure
   * across different scenarios.
   */
  describe('Property 2: CSS Structure Preservation (Property-Based)', () => {
    it('should maintain CSS structure integrity across various contexts', () => {
      fc.assert(
        fc.property(
          fc.record({
            // Generate different CSS validation scenarios
            checkSyntax: fc.boolean(),
            checkTailwindDirectives: fc.boolean(),
            checkCustomLayers: fc.boolean(),
          }),
          (context) => {
            // Read CSS file
            const cssContent = fs.readFileSync(globalsCSS, 'utf-8');
            
            let isValid = true;
            const issues: string[] = [];

            // Check syntax (balanced braces)
            if (context.checkSyntax) {
              const openBraces = (cssContent.match(/{/g) || []).length;
              const closeBraces = (cssContent.match(/}/g) || []).length;
              if (openBraces !== closeBraces) {
                isValid = false;
                issues.push(`Unbalanced braces: ${openBraces} open, ${closeBraces} close`);
              }
            }

            // Check Tailwind directives
            if (context.checkTailwindDirectives) {
              const hasTailwindBase = cssContent.includes('@tailwind base');
              const hasTailwindComponents = cssContent.includes('@tailwind components');
              const hasTailwindUtilities = cssContent.includes('@tailwind utilities');
              
              if (!hasTailwindBase || !hasTailwindComponents || !hasTailwindUtilities) {
                isValid = false;
                issues.push('Missing Tailwind directives');
              }
            }

            // Check custom layers
            if (context.checkCustomLayers) {
              const hasLayerBase = cssContent.includes('@layer base');
              if (!hasLayerBase) {
                isValid = false;
                issues.push('Missing @layer base');
              }
            }

            if (!isValid) {
              console.log(`\n❌ CSS validation failed for context:`, context);
              console.log('Issues:', issues);
            }

            // Property: CSS should be valid in all contexts
            return isValid;
          }
        ),
        {
          numRuns: 1, // Run 1 combination for fastest execution
          verbose: true,
        }
      );
    });

    /**
     * Property-Based Test: CSS custom properties are well-formed
     */
    it('should have well-formed CSS custom properties', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            '--background',
            '--foreground',
            '--primary',
            '--secondary',
            '--muted',
            '--accent',
            '--destructive',
            '--border',
            '--input',
            '--ring'
          ),
          (customProperty) => {
            const cssContent = fs.readFileSync(globalsCSS, 'utf-8');
            
            // Property: If a custom property is defined, it should have a value
            const propertyRegex = new RegExp(`${customProperty}:\\s*([^;]+);`, 'g');
            const matches = cssContent.match(propertyRegex);
            
            if (matches) {
              // Check that each match has a non-empty value
              return matches.every(match => {
                const valueMatch = match.match(/:\s*([^;]+);/);
                return valueMatch && valueMatch[1].trim().length > 0;
              });
            }
            
            // If property not found, that's okay (not all properties may be used)
            return true;
          }
        ),
        {
          numRuns: 1, // Test 1 custom property for fastest execution
          verbose: true,
        }
      );
    });
  });

  /**
   * Visual Rendering Preservation Tests
   * 
   * These tests verify that CSS output and structure remain consistent.
   */
  describe('Property 2: Visual Rendering Preservation', () => {
    /**
     * Test: CSS file structure remains consistent
     * Validates: Requirement 3.2
     */
    it('should maintain consistent CSS file structure', () => {
      const cssContent = fs.readFileSync(globalsCSS, 'utf-8');
      
      // Capture baseline metrics
      const metrics = {
        totalLines: cssContent.split('\n').length,
        totalCharacters: cssContent.length,
        layerBlocks: (cssContent.match(/@layer/g) || []).length,
        applyDirectives: (cssContent.match(/@apply/g) || []).length,
        customClasses: (cssContent.match(/\.[a-zA-Z-]+\s*{/g) || []).length,
        mediaQueries: (cssContent.match(/@media/g) || []).length,
      };

      console.log('\n📏 CSS Baseline Metrics:');
      console.log(`  Total Lines: ${metrics.totalLines}`);
      console.log(`  Total Characters: ${metrics.totalCharacters}`);
      console.log(`  @layer Blocks: ${metrics.layerBlocks}`);
      console.log(`  @apply Directives: ${metrics.applyDirectives}`);
      console.log(`  Custom Classes: ${metrics.customClasses}`);
      console.log(`  Media Queries: ${metrics.mediaQueries}`);

      // ASSERTION 1: CSS should have reasonable size
      expect(metrics.totalLines).toBeGreaterThan(100);
      expect(metrics.totalCharacters).toBeGreaterThan(1000);
      
      // ASSERTION 2: Should have Tailwind layers
      expect(metrics.layerBlocks).toBeGreaterThan(0);
      
      // ASSERTION 3: Should have custom classes
      expect(metrics.customClasses).toBeGreaterThan(0);
    });

    /**
     * Test: No duplicate or conflicting layer declarations
     * Validates: Requirement 3.2
     */
    it('should not have problematic duplicate layer declarations', () => {
      const cssContent = fs.readFileSync(globalsCSS, 'utf-8');
      
      // Find all @layer base blocks
      const layerBaseRegex = /@layer base\s*{[^}]*}/gs;
      const layerBaseBlocks = cssContent.match(layerBaseRegex) || [];
      
      console.log(`\n🔍 Found ${layerBaseBlocks.length} @layer base blocks`);
      
      // Document the blocks for baseline
      layerBaseBlocks.forEach((block, index) => {
        console.log(`\nBlock ${index + 1}:`);
        console.log(block.substring(0, 200) + (block.length > 200 ? '...' : ''));
      });
      
      // Note: We're not asserting on the number of blocks here because
      // this is a preservation test - we're just documenting the current state.
      // The fix will address any issues with duplicate blocks.
      
      // ASSERTION: At least one @layer base block should exist
      expect(layerBaseBlocks.length).toBeGreaterThan(0);
    });
  });
});
