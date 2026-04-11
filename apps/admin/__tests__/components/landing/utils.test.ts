import { describe, it, expect } from 'vitest'
import {
    hexToRgb,
    getAnimationDelay,
    isSystemFont,
    getGoogleFontUrl,
    SYSTEM_FONTS,
} from '@/components/landing/sections/utils'

describe('Landing Page Utils', () => {
    describe('hexToRgb', () => {
        it('converts standard hex colors to RGB', () => {
            expect(hexToRgb('#3B82F6')).toBe('59, 130, 246')
            expect(hexToRgb('#FF0000')).toBe('255, 0, 0')
            expect(hexToRgb('#00FF00')).toBe('0, 255, 0')
            expect(hexToRgb('#0000FF')).toBe('0, 0, 255')
        })

        it('handles hex colors without hash', () => {
            expect(hexToRgb('3B82F6')).toBe('59, 130, 246')
            expect(hexToRgb('FFFFFF')).toBe('255, 255, 255')
            expect(hexToRgb('000000')).toBe('0, 0, 0')
        })

        it('handles lowercase hex colors', () => {
            expect(hexToRgb('#ff5733')).toBe('255, 87, 51')
            expect(hexToRgb('aabbcc')).toBe('170, 187, 204')
        })

        it('returns default value for invalid hex', () => {
            expect(hexToRgb('')).toBe('59, 130, 246')
            expect(hexToRgb('invalid')).toBe('59, 130, 246')
            expect(hexToRgb('#GGG')).toBe('59, 130, 246')
        })
    })

    describe('getAnimationDelay', () => {
        it('returns correct delay class for indices 0-4', () => {
            expect(getAnimationDelay(0)).toBe('lp-animate-delay-1')
            expect(getAnimationDelay(1)).toBe('lp-animate-delay-2')
            expect(getAnimationDelay(2)).toBe('lp-animate-delay-3')
            expect(getAnimationDelay(3)).toBe('lp-animate-delay-4')
            expect(getAnimationDelay(4)).toBe('lp-animate-delay-5')
        })

        it('caps delay at 5 for indices >= 4', () => {
            expect(getAnimationDelay(5)).toBe('lp-animate-delay-5')
            expect(getAnimationDelay(10)).toBe('lp-animate-delay-5')
            expect(getAnimationDelay(100)).toBe('lp-animate-delay-5')
        })
    })

    describe('isSystemFont', () => {
        it('returns true for system fonts', () => {
            expect(isSystemFont('system-ui')).toBe(true)
            expect(isSystemFont('sans-serif')).toBe(true)
            expect(isSystemFont('serif')).toBe(true)
            expect(isSystemFont('monospace')).toBe(true)
            expect(isSystemFont('Arial')).toBe(true)
            expect(isSystemFont('Helvetica')).toBe(true)
        })

        it('returns true for case-insensitive system fonts', () => {
            expect(isSystemFont('ARIAL')).toBe(true)
            expect(isSystemFont('arial')).toBe(true)
            expect(isSystemFont('SYSTEM-UI')).toBe(true)
        })

        it('returns true for fonts containing system font names', () => {
            expect(isSystemFont('Arial, sans-serif')).toBe(true)
            expect(isSystemFont('Helvetica Neue')).toBe(true)
        })

        it('returns false for Google Fonts', () => {
            expect(isSystemFont('Roboto')).toBe(false)
            expect(isSystemFont('Open Sans')).toBe(false)
            expect(isSystemFont('Tajawal')).toBe(false)
            expect(isSystemFont('Cairo')).toBe(false)
        })
    })

    describe('getGoogleFontUrl', () => {
        it('generates correct URL for font family', () => {
            const url = getGoogleFontUrl('Roboto')
            expect(url).toBe('https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;600;700&display=swap')
        })

        it('encodes font names with spaces', () => {
            const url = getGoogleFontUrl('Open Sans')
            expect(url).toBe('https://fonts.googleapis.com/css2?family=Open%20Sans:wght@300;400;500;600;700&display=swap')
        })

        it('encodes Arabic font names', () => {
            const url = getGoogleFontUrl('Tajawal')
            expect(url).toContain('family=Tajawal')
            expect(url).toContain('display=swap')
        })
    })

    describe('SYSTEM_FONTS', () => {
        it('contains expected system fonts', () => {
            expect(SYSTEM_FONTS).toContain('system-ui')
            expect(SYSTEM_FONTS).toContain('sans-serif')
            expect(SYSTEM_FONTS).toContain('serif')
            expect(SYSTEM_FONTS).toContain('monospace')
            expect(SYSTEM_FONTS).toContain('Arial')
            expect(SYSTEM_FONTS).toContain('Helvetica')
        })

        it('has correct length', () => {
            expect(SYSTEM_FONTS.length).toBe(6)
        })
    })
})
