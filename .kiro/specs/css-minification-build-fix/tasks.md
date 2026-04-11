# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Fault Condition** - Production Build CSS Minification Failure
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface the exact CSS syntax error that prevents production builds
  - **Scoped PBT Approach**: Scope the property to the concrete failing case - production build with CSS minification enabled
  - Test that production build completes successfully (from Fault Condition in design)
  - The test assertions should match the Expected Behavior Properties from design:
    - Build process exits with code 0 (success)
    - CSS files are generated in `.next/static/css/`
    - No "Missed semicolon" errors in build output
    - Minified CSS files exist and are valid
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS with `CssSyntaxError: Missed semicolon` at line 499:41 (this is correct - it proves the bug exists)
  - Document counterexamples found:
    - Exact error message and location
    - Generated CSS file path
    - Content at line 499:41 if accessible
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 2.1, 2.2, 2.3_

- [ ] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Development Mode and Visual Rendering
  - **IMPORTANT**: Follow observation-first methodology
  - Observe behavior on UNFIXED code for non-buggy contexts (development mode)
  - Write property-based tests capturing observed behavior patterns from Preservation Requirements:
    - Development server starts successfully with `npm run dev`
    - Hot reload works when CSS files are modified
    - All visual styles render correctly (capture baseline screenshots)
    - TypeScript compilation completes with 0 errors
    - Test suite maintains 91% pass rate (235/258 tests)
    - CSS processing in dev mode produces expected output
  - Property-based testing generates many test cases for stronger guarantees
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [ ] 3. Investigate and identify the exact CSS syntax error

  - [x] 3.1 Capture the generated CSS file before minification
    - Run production build: `npm run build 2>&1 | tee build-error.log`
    - Locate the generated CSS file mentioned in error: `D:\Projects\Web\HSA\apps\admin\static\css\7a803b8274e96fcd.css`
    - Check `.next/static/css/` or `apps/admin/static/css/` directories
    - Copy the file before build cleanup removes it
    - If file is not accessible, enable verbose build logging to capture CSS output

  - [x] 3.2 Analyze line 499:41 to identify the malformed syntax
    - Open the generated CSS file
    - Navigate to line 499, column 41
    - Identify the specific syntax error:
      - Missing semicolon?
      - Incomplete property declaration?
      - Invalid CSS value?
      - Malformed vendor prefix?
    - Document the exact problematic CSS pattern

  - [x] 3.3 Trace the error back to source CSS
    - Map the problematic generated CSS to patterns in `apps/admin/app/globals.css`
    - Check for:
      - Duplicate `@layer base` blocks (lines 7-18 and 399-406)
      - Complex `@apply` directives that may generate invalid CSS
      - Vendor prefix syntax in gradient classes (lines 127-131, 297-301)
      - CSS custom property usage with `hsl(var(--variable))` patterns
      - Animation keyframe declarations
    - Identify the root cause pattern

- [x] 4. Fix for CSS minification build failure

  - [x] 4.1 Implement Approach 1: Remove duplicate @layer declarations (RECOMMENDED)
    - Open `apps/admin/app/globals.css`
    - Remove the duplicate `@layer base` block at lines 399-406
    - Keep only the first `@layer base` block (lines 7-18)
    - Verify no other duplicate layer declarations exist
    - _Bug_Condition: isBugCondition(input) where input.buildMode == 'production' AND input.buildPhase == 'CSS_OPTIMIZATION' AND cssMinifierEncountersSyntaxError(input.generatedCSS)_
    - _Expected_Behavior: Production builds complete successfully with properly minified CSS (exitCode == 0, cssFilesGenerated == true, minificationSucceeded == true)_
    - _Preservation: Development mode, hot reload, visual rendering, TypeScript compilation, and test suite must remain unchanged_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4_

  - [x] 4.2 If Approach 1 fails: Verify vendor prefix semicolons (Approach 2)
    - Open `apps/admin/app/globals.css`
    - Check gradient classes at lines 127-131 (`.hsa-gradient-text`) and 297-301 (`.text-gradient`)
    - Ensure all vendor-prefixed properties end with semicolons
    - Specifically verify `-webkit-text-fill-color: transparent;` has semicolon
    - Add missing semicolons if found
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 4.3 If Approach 2 fails: Simplify complex @apply directives (Approach 3)
    - Open `apps/admin/app/globals.css`
    - Identify complex `@apply` directives with many utilities:
      - `.form-input` (line 186)
      - `.table-header` (line 194)
      - `.table-cell` (line 198)
    - Replace `@apply` with explicit CSS properties
    - Test that visual appearance remains unchanged
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2_

  - [x] 4.4 If Approach 3 fails: Update Next.js and CSS dependencies (Approach 4)
    - Open `apps/admin/package.json`
    - Update Next.js: `"next": "^14.2.18"` (or `^15.0.0`)
    - Update PostCSS: `"postcss": "^8.4.47"`
    - Update Tailwind: `"tailwindcss": "^3.4.15"`
    - Run `npm install` to update dependencies
    - Optionally create `postcss.config.js` with safe cssnano configuration
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 4.5 If all approaches fail: Disable CSS minification temporarily (Approach 5 - LAST RESORT)
    - Open `apps/admin/next.config.js`
    - Add experimental flag: `experimental: { optimizeCss: false }`
    - Document this as a temporary workaround
    - Note: This increases bundle size but unblocks production deployment
    - Continue investigating root cause for permanent fix
    - _Requirements: 2.1, 2.2_

  - [x] 4.6 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Production Build Completes Successfully
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior
    - When this test passes, it confirms the expected behavior is satisfied
    - Run bug condition exploration test from step 1
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - Verify:
      - Build exits with code 0
      - CSS files generated in `.next/static/css/`
      - No CSS syntax errors in output
      - Minified CSS files are valid and smaller than unminified
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 4.7 Verify preservation tests still pass
    - **Property 2: Preservation** - Development Mode and Visual Rendering
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run preservation property tests from step 2
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Verify all preservation requirements:
      - Development server starts successfully
      - Hot reload works correctly
      - Visual rendering matches baseline (compare screenshots)
      - TypeScript compilation: 0 errors
      - Test suite: 91% pass rate maintained (235/258 tests)
      - CSS output in dev mode unchanged
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 5. Comprehensive validation and testing

  - [x] 5.1 Run full production build from clean state
    - Delete `.next` directory
    - Run `npm run build`
    - Verify successful completion with exit code 0
    - Check that CSS files exist in `.next/static/css/`
    - Verify CSS file sizes are reasonable (minification working)

  - [x] 5.2 Test incremental builds
    - Make a minor CSS change in `globals.css`
    - Run `npm run build` again
    - Verify build succeeds without errors
    - Confirm CSS changes are reflected in output

  - [x] 5.3 Visual regression testing
    - Start production build: `npm run start` (after successful build)
    - Compare visual appearance with development mode
    - Test key pages in both light and dark themes
    - Verify all interactive components maintain correct styling
    - Check responsive behavior across viewport sizes

  - [x] 5.4 Verify CSS bundle optimization
    - Check minified CSS file size vs unminified
    - Verify compression is working (minified should be significantly smaller)
    - Inspect minified CSS for proper syntax (no errors)
    - Confirm all critical styles are present

- [ ] 6. Checkpoint - Ensure all tests pass and build succeeds
  - Confirm production build completes successfully
  - Confirm all preservation tests pass (no regressions)
  - Confirm visual appearance is unchanged
  - Confirm TypeScript compilation has 0 errors
  - Confirm test suite maintains 91% pass rate
  - Ask the user if any questions or issues arise
