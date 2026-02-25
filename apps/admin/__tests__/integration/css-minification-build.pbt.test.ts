/**
 * Bug Condition Exploration Test - CSS Minification Build Failure
 * 
 * **Validates: Requirements 2.1, 2.2, 2.3**
 * 
 * This test explores the bug condition where production builds fail during CSS minification.
 * 
 * CRITICAL: This test is EXPECTED TO FAIL on unfixed code - failure confirms the bug exists.
 * 
 * Expected Behavior (after fix):
 * - Build process exits with code 0 (success)
 * - CSS files are generated in `.next/static/css/`
 * - No "Missed semicolon" errors in build output
 * - Minified CSS files exist and are valid
 * 
 * Bug Condition:
 * - Production build crashes with `CssSyntaxError: Missed semicolon` at line 499:41
 * - Build process exits with non-zero code
 * - No CSS files generated or incomplete generation
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as fc from 'fast-check';

describe('CSS Minification Build - Bug Condition Exploration', () => {
  const adminAppPath = path.resolve(__dirname, '../..');
  const nextBuildDir = path.join(adminAppPath, '.next');
  const cssOutputDir = path.join(nextBuildDir, 'static', 'css');

  /**
   * Property 1: Fault Condition - Production Build CSS Minification Failure
   * 
   * This property tests that production builds complete successfully with properly minified CSS.
   * 
   * On UNFIXED code: This test will FAIL with CSS syntax error (expected - confirms bug exists)
   * On FIXED code: This test will PASS (confirms bug is resolved)
   */
  describe('Property 1: Production Build Completes Successfully', () => {
    // Increase timeout for build process (production builds can take time)
    const BUILD_TIMEOUT = 600000; // 10 minutes
    jest.setTimeout(BUILD_TIMEOUT);

    it('should complete production build without CSS syntax errors', () => {
      // Property: For any production build execution, the build SHALL complete successfully
      // without CSS minification errors
      
      let buildOutput = '';
      let buildExitCode = 0;
      let buildError: Error | null = null;

      try {
        // Run production build and capture output
        buildOutput = execSync('npm run build', {
          cwd: adminAppPath,
          encoding: 'utf-8',
          stdio: 'pipe',
          env: {
            ...process.env,
            NODE_ENV: 'production',
          },
        });
        buildExitCode = 0;
      } catch (error: unknown) {
        // Build failed - capture error details
        const execError = error as { status?: number; stdout?: Buffer | string; stderr?: Buffer | string };
        buildExitCode = execError.status || 1;
        buildOutput = execError.stdout?.toString() || '';
        const errorOutput = execError.stderr?.toString() || '';
        buildError = error;

        console.log('\n=== BUILD FAILURE DETECTED ===');
        console.log('Exit Code:', buildExitCode);
        console.log('\n--- Build Output (stdout) ---');
        console.log(buildOutput);
        console.log('\n--- Build Errors (stderr) ---');
        console.log(errorOutput);
        console.log('\n=== END BUILD OUTPUT ===\n');

        // Check for the specific CSS syntax error
        const hasCssSyntaxError = 
          errorOutput.includes('CssSyntaxError') || 
          errorOutput.includes('Missed semicolon') ||
          buildOutput.includes('CssSyntaxError') ||
          buildOutput.includes('Missed semicolon');

        if (hasCssSyntaxError) {
          // Extract error location if present
          const errorLocationMatch = errorOutput.match(/\.css:(\d+):(\d+)/);
          if (errorLocationMatch) {
            const [, line, column] = errorLocationMatch;
            console.log(`\n🔍 CSS Syntax Error Location: line ${line}, column ${column}`);
          }

          // Try to find the generated CSS file mentioned in the error
          const cssFileMatch = errorOutput.match(/([^\s]+\.css):(\d+):(\d+)/);
          if (cssFileMatch) {
            const [, cssFilePath, line, column] = cssFileMatch;
            console.log(`\n📄 Problematic CSS File: ${cssFilePath}`);
            
            // Try to read the file if it exists
            if (fs.existsSync(cssFilePath)) {
              try {
                const cssContent = fs.readFileSync(cssFilePath, 'utf-8');
                const lines = cssContent.split('\n');
                const lineNum = parseInt(line, 10);
                const colNum = parseInt(column, 10);
                
                console.log(`\n📝 Content at line ${line}:`);
                // Show context: 2 lines before and after
                for (let i = Math.max(0, lineNum - 3); i < Math.min(lines.length, lineNum + 2); i++) {
                  const marker = i === lineNum - 1 ? '>>> ' : '    ';
                  console.log(`${marker}${i + 1}: ${lines[i]}`);
                  if (i === lineNum - 1) {
                    // Show column pointer
                    console.log(`    ${' '.repeat(String(i + 1).length + 2 + colNum)}^`);
                  }
                }
              } catch (readError) {
                console.log(`⚠️  Could not read CSS file: ${readError}`);
              }
            } else {
              console.log(`⚠️  CSS file not found at: ${cssFilePath}`);
            }
          }

          console.log('\n✅ COUNTEREXAMPLE DOCUMENTED: CSS minification fails with syntax error');
          console.log('This is the EXPECTED outcome for unfixed code - the bug exists.');
        }
      }

      // ASSERTION 1: Build process should exit with code 0 (success)
      expect(buildExitCode).toBe(0);

      // ASSERTION 2: No CSS syntax errors in build output
      expect(buildOutput).not.toMatch(/CssSyntaxError/i);
      expect(buildOutput).not.toMatch(/Missed semicolon/i);

      // ASSERTION 3: CSS output directory should exist
      expect(fs.existsSync(cssOutputDir)).toBe(true);

      // ASSERTION 4: CSS files should be generated
      if (fs.existsSync(cssOutputDir)) {
        const cssFiles = fs.readdirSync(cssOutputDir).filter(f => f.endsWith('.css'));
        expect(cssFiles.length).toBeGreaterThan(0);

        // ASSERTION 5: CSS files should be valid (non-empty and minified)
        cssFiles.forEach(cssFile => {
          const cssPath = path.join(cssOutputDir, cssFile);
          const cssContent = fs.readFileSync(cssPath, 'utf-8');
          
          // Should not be empty
          expect(cssContent.length).toBeGreaterThan(0);
          
          // Minified CSS should have minimal whitespace
          // (not a perfect check, but reasonable indicator)
          const whitespaceRatio = (cssContent.match(/\s/g) || []).length / cssContent.length;
          expect(whitespaceRatio).toBeLessThan(0.1); // Less than 10% whitespace
        });
      }
    });

    /**
     * Property-Based Test: Build succeeds across different build contexts
     * 
     * This uses fast-check to generate different build scenarios and verify
     * that the build succeeds in all cases.
     */
    it('should handle various build contexts without CSS errors (property-based)', () => {
      fc.assert(
        fc.property(
          fc.record({
            // Generate different build scenarios
            cleanBuild: fc.boolean(),
            nodeEnv: fc.constantFrom('production', 'production'),
          }),
          (buildContext) => {
            // If cleanBuild is true, remove .next directory first
            if (buildContext.cleanBuild && fs.existsSync(nextBuildDir)) {
              fs.rmSync(nextBuildDir, { recursive: true, force: true });
            }

            let buildSucceeded = false;
            let buildOutput = '';

            try {
              buildOutput = execSync('npm run build', {
                cwd: adminAppPath,
                encoding: 'utf-8',
                stdio: 'pipe',
                env: {
                  ...process.env,
                  NODE_ENV: buildContext.nodeEnv,
                },
              });
              buildSucceeded = true;
            } catch (error: unknown) {
              const execError = error as { stdout?: Buffer | string; stderr?: Buffer | string };
              buildOutput = execError.stdout?.toString() || '';
              const errorOutput = execError.stderr?.toString() || '';
              
              console.log(`\n❌ Build failed for context:`, buildContext);
              console.log('Error output:', errorOutput);
            }

            // Property: Build should succeed regardless of context
            return buildSucceeded && 
                   !buildOutput.includes('CssSyntaxError') &&
                   !buildOutput.includes('Missed semicolon');
          }
        ),
        {
          numRuns: 2, // Run 2 times (clean and incremental build)
          verbose: true,
        }
      );
    });
  });

  /**
   * Cleanup after tests
   */
  afterAll(() => {
    // Optional: Clean up .next directory after tests
    // Uncomment if you want to clean up after test runs
    // if (fs.existsSync(nextBuildDir)) {
    //   fs.rmSync(nextBuildDir, { recursive: true, force: true });
    // }
  });
});
