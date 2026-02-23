# Bugfix Requirements Document

## Introduction

The HSA admin application's production build process fails during the CSS minification phase with a "Missed semicolon" error. This prevents deployment to production environments. The error occurs in Next.js's CSS optimization step, specifically when processing the compiled CSS output from Tailwind CSS and PostCSS. While development mode works correctly and the source CSS file (`apps/admin/app/globals.css`) contains no syntax errors, the production build's CSS minifier encounters a syntax issue in the generated CSS file.

This bug blocks production deployments and must be resolved to enable optimized builds with properly minified CSS assets.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN running `npm run build` for production THEN the build process crashes with `CssSyntaxError: Missed semicolon` at line 499:41 in the generated CSS file

1.2 WHEN Next.js processes CSS through the minification pipeline THEN the CSS minifier fails to parse the generated CSS output

1.3 WHEN the build reaches the CSS optimization phase THEN the process terminates with exit code 1 and no production bundle is created

### Expected Behavior (Correct)

2.1 WHEN running `npm run build` for production THEN the build process SHALL complete successfully without CSS syntax errors

2.2 WHEN Next.js processes CSS through the minification pipeline THEN the CSS minifier SHALL successfully parse and minify all generated CSS

2.3 WHEN the build reaches the CSS optimization phase THEN the process SHALL produce optimized, minified CSS files in the `.next/static/css/` directory

### Unchanged Behavior (Regression Prevention)

3.1 WHEN running `npm run dev` in development mode THEN the application SHALL CONTINUE TO start and serve CSS without errors

3.2 WHEN viewing the application in a browser THEN all existing styles and visual appearance SHALL CONTINUE TO render correctly

3.3 WHEN TypeScript compilation runs THEN it SHALL CONTINUE TO complete with 0 errors

3.4 WHEN running the test suite THEN the 91% pass rate (235/258 tests) SHALL CONTINUE TO be maintained or improved
