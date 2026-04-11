import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

// Mock theme for testing
const mockTheme = {
    primary: '#3B82F6',
    secondary: '#1E40AF',
    accent: '#F59E0B',
    background: '#FFFFFF',
    text: '#1F2937',
    primaryRgb: '59, 130, 246',
    secondaryRgb: '30, 64, 175',
}

// Mock section data
const mockFaqSection = {
    id: 'faq-1',
    config_id: 'config-1',
    section_key: 'faq',
    section_type: 'faq' as const,
    is_visible: true,
    order_index: 1,
    display_order: 1,
    style_overrides: {},
    created_at: '2024-01-01',
    updated_at: '2024-01-01',
    content: {
        heading: 'الأسئلة الشائعة',
        items: [
            { question: 'سؤال 1؟', answer: 'جواب 1' },
            { question: 'سؤال 2؟', answer: 'جواب 2' },
        ],
    },
}

const mockTestimonialsSection = {
    id: 'testimonials-1',
    config_id: 'config-1',
    section_key: 'testimonials',
    section_type: 'testimonials' as const,
    is_visible: true,
    order_index: 2,
    display_order: 2,
    style_overrides: {},
    created_at: '2024-01-01',
    updated_at: '2024-01-01',
    content: {
        heading: 'آراء العملاء',
        items: [
            { name: 'أحمد', content: 'خدمة ممتازة', rating: 5 },
            { name: 'محمد', content: 'تجربة رائعة', rating: 4, role: 'عميل' },
        ],
    },
}

describe('FAQ Section', () => {
    it('renders FAQ heading', async () => {
        const { FaqSection } = await import('@/components/landing/sections/FaqSection')
        
        render(<FaqSection section={mockFaqSection} theme={mockTheme} />)
        
        expect(screen.getByText('الأسئلة الشائعة')).toBeDefined()
    })

    it('renders all FAQ items', async () => {
        const { FaqSection } = await import('@/components/landing/sections/FaqSection')
        
        render(<FaqSection section={mockFaqSection} theme={mockTheme} />)
        
        expect(screen.getByText('سؤال 1؟')).toBeDefined()
        expect(screen.getByText('سؤال 2؟')).toBeDefined()
    })

    it('expands FAQ item on click', async () => {
        const { FaqSection } = await import('@/components/landing/sections/FaqSection')
        
        render(<FaqSection section={mockFaqSection} theme={mockTheme} />)
        
        const button = screen.getByText('سؤال 1؟').closest('button')
        expect(button).toBeDefined()
        
        if (button) {
            expect(button.getAttribute('aria-expanded')).toBe('false')
            
            fireEvent.click(button)
            
            expect(button.getAttribute('aria-expanded')).toBe('true')
        }
    })

    it('has proper ARIA attributes', async () => {
        const { FaqSection } = await import('@/components/landing/sections/FaqSection')
        
        render(<FaqSection section={mockFaqSection} theme={mockTheme} />)
        
        const buttons = screen.getAllByRole('button')
        
        buttons.forEach((button, index) => {
            expect(button.getAttribute('aria-expanded')).toBeDefined()
            expect(button.getAttribute('aria-controls')).toBe(`faq-panel-${index}`)
        })
    })
})

describe('Testimonials Section', () => {
    it('renders testimonials heading', async () => {
        const { TestimonialsSection } = await import('@/components/landing/sections/TestimonialsSection')
        
        render(<TestimonialsSection section={mockTestimonialsSection} theme={mockTheme} />)
        
        expect(screen.getByText('آراء العملاء')).toBeDefined()
    })

    it('renders all testimonial items', async () => {
        const { TestimonialsSection } = await import('@/components/landing/sections/TestimonialsSection')
        
        render(<TestimonialsSection section={mockTestimonialsSection} theme={mockTheme} />)
        
        expect(screen.getByText('خدمة ممتازة')).toBeDefined()
        expect(screen.getByText('تجربة رائعة')).toBeDefined()
    })

    it('renders author names', async () => {
        const { TestimonialsSection } = await import('@/components/landing/sections/TestimonialsSection')
        
        render(<TestimonialsSection section={mockTestimonialsSection} theme={mockTheme} />)
        
        expect(screen.getByText('أحمد')).toBeDefined()
        expect(screen.getByText('محمد')).toBeDefined()
    })

    it('renders star ratings with ARIA labels', async () => {
        const { TestimonialsSection } = await import('@/components/landing/sections/TestimonialsSection')
        
        render(<TestimonialsSection section={mockTestimonialsSection} theme={mockTheme} />)
        
        // Check for ARIA label on rating
        const ratingElements = screen.getAllByRole('img')
        expect(ratingElements.length).toBeGreaterThan(0)
        
        const fiveStarRating = ratingElements.find(el => 
            el.getAttribute('aria-label')?.includes('5')
        )
        expect(fiveStarRating).toBeDefined()
    })

    it('renders role when provided', async () => {
        const { TestimonialsSection } = await import('@/components/landing/sections/TestimonialsSection')
        
        render(<TestimonialsSection section={mockTestimonialsSection} theme={mockTheme} />)
        
        expect(screen.getByText('عميل')).toBeDefined()
    })
})
