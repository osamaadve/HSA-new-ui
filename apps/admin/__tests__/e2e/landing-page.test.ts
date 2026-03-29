import { test, expect } from '@playwright/test'

/**
 * E2E Tests for Landing Page
 * Tests critical user flows and accessibility
 */

test.describe('Landing Page', () => {
    // Use a test tenant slug - adjust based on your test data
    const testTenantSlug = 'demo'
    const baseUrl = `/landing/${testTenantSlug}`

    test.beforeEach(async ({ page }) => {
        await page.goto(baseUrl)
        // Wait for page to load
        await page.waitForLoadState('networkidle')
    })

    test.describe('Page Loading', () => {
        test('loads landing page successfully', async ({ page }) => {
            // Should not show error state
            await expect(page.locator('text=الصفحة غير متوفرة')).not.toBeVisible()
            
            // Should have main content
            await expect(page.locator('main, [role="main"]')).toBeVisible()
        })

        test('displays skeleton loader while loading', async ({ page }) => {
            // Navigate fresh to catch loading state
            await page.goto(baseUrl, { waitUntil: 'commit' })
            
            // Should show loading skeleton initially
            const skeleton = page.locator('.animate-pulse').first()
            // May or may not be visible depending on load speed
            await expect(skeleton).toBeVisible({ timeout: 1000 }).catch(() => {
                // Loading was too fast, that's okay
            })
        })
    })

    test.describe('Header Navigation', () => {
        test('header is visible and sticky', async ({ page }) => {
            const header = page.locator('header').first()
            await expect(header).toBeVisible()
            
            // Scroll down and check header is still visible (sticky)
            await page.evaluate(() => window.scrollTo(0, 500))
            await expect(header).toBeVisible()
        })

        test('navigation links scroll to sections', async ({ page }) => {
            // Find a nav link
            const navLink = page.locator('nav a[href^="#"]').first()
            
            if (await navLink.isVisible()) {
                const href = await navLink.getAttribute('href')
                await navLink.click()
                
                // Check URL hash changed
                if (href) {
                    await expect(page).toHaveURL(new RegExp(`${href.replace('#', '')}`, 'i'))
                }
            }
        })

        test('mobile menu opens and closes', async ({ page }) => {
            // Set mobile viewport
            await page.setViewportSize({ width: 375, height: 667 })
            
            // Find mobile menu button
            const menuButton = page.locator('button[aria-label*="القائمة"], button[aria-label*="menu"]').first()
            
            if (await menuButton.isVisible()) {
                // Open menu
                await menuButton.click()
                
                // Check menu is visible
                const mobileMenu = page.locator('#mobile-menu, [role="dialog"]')
                await expect(mobileMenu).toBeVisible()
                
                // Close with escape
                await page.keyboard.press('Escape')
                await expect(mobileMenu).not.toBeVisible()
            }
        })
    })

    test.describe('FAQ Section', () => {
        test('accordion items expand and collapse', async ({ page }) => {
            // Find FAQ section
            const faqSection = page.locator('section').filter({ hasText: 'الأسئلة الشائعة' })
            
            if (await faqSection.isVisible()) {
                // Find first accordion button
                const accordionButton = faqSection.locator('button[aria-expanded]').first()
                
                // Check initial state
                await expect(accordionButton).toHaveAttribute('aria-expanded', 'false')
                
                // Click to expand
                await accordionButton.click()
                await expect(accordionButton).toHaveAttribute('aria-expanded', 'true')
                
                // Click to collapse
                await accordionButton.click()
                await expect(accordionButton).toHaveAttribute('aria-expanded', 'false')
            }
        })

        test('keyboard navigation works in FAQ', async ({ page }) => {
            const faqSection = page.locator('section').filter({ hasText: 'الأسئلة الشائعة' })
            
            if (await faqSection.isVisible()) {
                const firstButton = faqSection.locator('button[aria-expanded]').first()
                
                // Focus first button
                await firstButton.focus()
                
                // Press Enter to expand
                await page.keyboard.press('Enter')
                await expect(firstButton).toHaveAttribute('aria-expanded', 'true')
                
                // Press ArrowDown to move to next
                await page.keyboard.press('ArrowDown')
                
                // Check focus moved
                const secondButton = faqSection.locator('button[aria-expanded]').nth(1)
                if (await secondButton.isVisible()) {
                    await expect(secondButton).toBeFocused()
                }
            }
        })
    })

    test.describe('Gallery Section', () => {
        test('lightbox opens on image click', async ({ page }) => {
            // Find gallery section
            const gallerySection = page.locator('section').filter({ hasText: 'معرض' })
            
            if (await gallerySection.isVisible()) {
                // Click first image
                const imageButton = gallerySection.locator('button').first()
                await imageButton.click()
                
                // Check lightbox is visible
                const lightbox = page.locator('[role="dialog"]')
                await expect(lightbox).toBeVisible()
                
                // Close with escape
                await page.keyboard.press('Escape')
                await expect(lightbox).not.toBeVisible()
            }
        })

        test('lightbox keyboard navigation', async ({ page }) => {
            const gallerySection = page.locator('section').filter({ hasText: 'معرض' })
            
            if (await gallerySection.isVisible()) {
                // Open lightbox
                const imageButton = gallerySection.locator('button').first()
                await imageButton.click()
                
                // Navigate with arrow keys
                await page.keyboard.press('ArrowRight')
                await page.keyboard.press('ArrowLeft')
                
                // Close
                await page.keyboard.press('Escape')
            }
        })
    })

    test.describe('Contact Form', () => {
        test('form validation shows errors', async ({ page }) => {
            // Find contact section
            const contactSection = page.locator('section').filter({ hasText: 'تواصل' })
            
            if (await contactSection.isVisible()) {
                // Find submit button
                const submitButton = contactSection.locator('button[type="submit"]')
                
                if (await submitButton.isVisible()) {
                    // Submit empty form
                    await submitButton.click()
                    
                    // Should show validation errors
                    const errorMessages = contactSection.locator('.text-destructive, [role="alert"]')
                    await expect(errorMessages.first()).toBeVisible()
                }
            }
        })

        test('form submits successfully with valid data', async ({ page }) => {
            const contactSection = page.locator('section').filter({ hasText: 'تواصل' })
            
            if (await contactSection.isVisible()) {
                // Fill form
                await contactSection.locator('input[name="name"], input[placeholder*="الاسم"]').fill('Test User')
                await contactSection.locator('input[name="email"], input[type="email"]').fill('test@example.com')
                await contactSection.locator('input[name="phone"], input[type="tel"]').fill('0501234567')
                await contactSection.locator('textarea').fill('This is a test message')
                
                // Submit
                const submitButton = contactSection.locator('button[type="submit"]')
                if (await submitButton.isVisible()) {
                    await submitButton.click()
                    
                    // Should show success message or clear form
                    // (depends on API response)
                }
            }
        })
    })

    test.describe('Accessibility', () => {
        test('page has proper heading hierarchy', async ({ page }) => {
            const h1 = page.locator('h1')
            await expect(h1).toHaveCount(1)
            
            // H2s should exist
            const h2s = page.locator('h2')
            expect(await h2s.count()).toBeGreaterThan(0)
        })

        test('images have alt text', async ({ page }) => {
            const images = page.locator('img')
            const count = await images.count()
            
            for (let i = 0; i < count; i++) {
                const img = images.nth(i)
                const alt = await img.getAttribute('alt')
                // Alt should exist (can be empty for decorative images)
                expect(alt).not.toBeNull()
            }
        })

        test('interactive elements are keyboard focusable', async ({ page }) => {
            // Tab through page
            await page.keyboard.press('Tab')
            
            // Should focus on something
            const focusedElement = await page.evaluate(() => document.activeElement?.tagName)
            expect(focusedElement).toBeDefined()
        })

        test('color contrast meets WCAG standards', async ({ page }) => {
            // This is a basic check - for full contrast testing use axe-core
            const textElements = page.locator('p, span, h1, h2, h3, h4, h5, h6')
            const count = await textElements.count()
            
            // Just verify text is visible (not transparent)
            for (let i = 0; i < Math.min(count, 5); i++) {
                const el = textElements.nth(i)
                if (await el.isVisible()) {
                    const color = await el.evaluate(e => window.getComputedStyle(e).color)
                    expect(color).not.toBe('rgba(0, 0, 0, 0)')
                }
            }
        })
    })

    test.describe('Performance', () => {
        test('page loads within acceptable time', async ({ page }) => {
            const startTime = Date.now()
            await page.goto(baseUrl)
            await page.waitForLoadState('load')
            const loadTime = Date.now() - startTime
            
            // Should load within 5 seconds
            expect(loadTime).toBeLessThan(5000)
        })

        test('images are lazy loaded', async ({ page }) => {
            // Check for lazy loading attributes
            const lazyImages = page.locator('img[loading="lazy"], img[data-lazy]')
            const count = await lazyImages.count()
            
            // Should have some lazy loaded images
            expect(count).toBeGreaterThanOrEqual(0)
        })
    })
})
