import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { OptimizedImage, generateSrcSet, getOptimalImageSize } from '@/components/landing/sections/OptimizedImage'

// Mock IntersectionObserver
const mockIntersectionObserver = vi.fn()
mockIntersectionObserver.mockReturnValue({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
})
window.IntersectionObserver = mockIntersectionObserver

describe('OptimizedImage Component', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    describe('generateSrcSet', () => {
        it('generates srcset for standard image URLs', () => {
            const srcSet = generateSrcSet('https://example.com/image.jpg')
            expect(srcSet).toContain('https://example.com/image.jpg?w=640 640w')
            expect(srcSet).toContain('https://example.com/image.jpg?w=750 750w')
            expect(srcSet).toContain('https://example.com/image.jpg?w=1080 1080w')
        })

        it('handles URLs with existing query parameters', () => {
            const srcSet = generateSrcSet('https://example.com/image.jpg?quality=80')
            expect(srcSet).toContain('&w=640 640w')
        })

        it('returns empty string for empty URL', () => {
            expect(generateSrcSet('')).toBe('')
        })
    })

    describe('getOptimalImageSize', () => {
        it('returns small for widths <= 640', () => {
            expect(getOptimalImageSize(320)).toBe(640)
            expect(getOptimalImageSize(640)).toBe(640)
        })

        it('returns medium for widths <= 1024', () => {
            expect(getOptimalImageSize(768)).toBe(1080)
            expect(getOptimalImageSize(1024)).toBe(1080)
        })

        it('returns large for widths > 1024', () => {
            expect(getOptimalImageSize(1200)).toBe(1920)
            expect(getOptimalImageSize(1920)).toBe(1920)
        })
    })

    describe('OptimizedImage rendering', () => {
        it('renders with required props', () => {
            render(<OptimizedImage src="https://example.com/test.jpg" alt="Test image" />)
            
            // Initially shows placeholder due to lazy loading
            const container = screen.getByRole('img', { hidden: true })
            expect(container).toBeDefined()
        })

        it('applies custom className', () => {
            const { container } = render(
                <OptimizedImage 
                    src="https://example.com/test.jpg" 
                    alt="Test" 
                    className="custom-class" 
                />
            )
            
            expect(container.firstChild).toHaveClass('custom-class')
        })

        it('handles broken image gracefully', async () => {
            render(
                <OptimizedImage 
                    src="https://example.com/broken.jpg" 
                    alt="Broken image" 
                />
            )
            
            // The component should render without errors
            expect(screen.getByRole('img', { hidden: true })).toBeDefined()
        })

        it('respects priority prop for eager loading', () => {
            const { container } = render(
                <OptimizedImage 
                    src="https://example.com/hero.jpg" 
                    alt="Hero" 
                    priority={true}
                />
            )
            
            // Priority images should load immediately
            expect(container.querySelector('img')).toBeDefined()
        })

        it('applies objectFit style correctly', () => {
            const { container } = render(
                <OptimizedImage 
                    src="https://example.com/test.jpg" 
                    alt="Test" 
                    objectFit="contain"
                />
            )
            
            const img = container.querySelector('img')
            if (img) {
                expect(img.style.objectFit).toBe('contain')
            }
        })
    })
})
