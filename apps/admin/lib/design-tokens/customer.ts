/**
 * Customer UI Design System - Design Tokens
 * 
 * Centralized design constants for the customer-facing interface.
 * Includes colors, typography, spacing, and other visual tokens.
 */

export const designTokens = {
    // Brand Colors
    colors: {
        // Primary palette (Enova purple)
        primary: {
            50: '#F3EEFA',
            100: '#E2D6F5',
            200: '#C5ADEB',
            300: '#A884E0',
            400: '#8B5BD6',
            500: '#7038BE', // Main primary
            600: '#5F2DA5',
            700: '#4E238C',
            800: '#3D1A73',
            900: '#2C115A',
        },

        // Semantic colors
        success: {
            light: '#D1FAE5',
            DEFAULT: '#2E7D32',
            dark: '#1B5E20',
        },
        warning: {
            light: '#FFF3E0',
            DEFAULT: '#F57C00',
            dark: '#E65100',
        },
        danger: {
            light: '#FFEBEE',
            DEFAULT: '#D32F2F',
            dark: '#B71C1C',
        },
        info: {
            light: '#E1F5FE',
            DEFAULT: '#0288D1',
            dark: '#01579B',
        },

        // Ticket status colors
        ticketStatus: {
            open: '#3B82F6',      // Blue
            in_progress: '#F59E0B', // Amber
            pending: '#A855F7',   // Purple
            solved: '#8B5CF6',    // Purple (distinct from pending)
            resolved: '#10B981',  // Green
            closed: '#6B7280',    // Gray
        },

        // Priority colors
        priority: {
            critical: {
                color: '#DC2626',
                bg: '#FEE2E2',
                border: '#EF4444',
            },
            high: {
                color: '#F97316',
                bg: '#FFEDD5',
                border: '#FB923C',
            },
            medium: {
                color: '#F59E0B',
                bg: '#FEF3C7',
                border: '#FBBF24',
            },
            low: {
                color: '#10B981',
                bg: '#D1FAE5',
                border: '#34D399',
            },
        },

        // Neutral grays
        gray: {
            50: '#F9FAFB',
            100: '#F3F4F6',
            200: '#E5E7EB',
            300: '#D1D5DB',
            400: '#9CA3AF',
            500: '#6B7280',
            600: '#4B5563',
            700: '#374151',
            800: '#1F2937',
            900: '#111827',
        },
    },

    // Typography
    typography: {
        fontFamily: {
            sans: ['Inter', 'system-ui', 'sans-serif'],
            arabic: ['Cairo', 'system-ui', 'sans-serif'],
            mono: ['Menlo', 'Monaco', 'Courier New', 'monospace'],
        },

        fontSize: {
            xs: '0.75rem',    // 12px
            sm: '0.875rem',   // 14px
            base: '1rem',    // 16px
            lg: '1.125rem',   // 18px
            xl: '1.25rem',    // 20px
            '2xl': '1.5rem',  // 24px
            '3xl': '1.875rem', // 30px
            '4xl': '2rem',    // 32px
        },

        fontWeight: {
            normal: 400,
            medium: 500,
            semibold: 600,
            bold: 700,
        },

        lineHeight: {
            tight: 1.25,
            normal: 1.5,
            relaxed: 1.75,
        },
    },

    // Spacing scale (based on 4px grid)
    spacing: {
        0: '0',
        1: '0.25rem',  // 4px
        2: '0.5rem',   // 8px
        3: '0.75rem',  // 12px
        4: '1rem',     // 16px
        5: '1.25rem',  // 20px
        6: '1.5rem',   // 24px
        8: '2rem',     // 32px
        10: '2.5rem',  // 40px
        12: '3rem',    // 48px
        16: '4rem',    // 64px
        20: '5rem',    // 80px
    },

    // Border radius
    borderRadius: {
        none: '0',
        sm: '0.25rem',   // 4px
        DEFAULT: '0.5rem', // 8px
        md: '0.75rem',   // 12px
        lg: '1rem',      // 16px
        xl: '1.5rem',    // 24px
        full: '9999px',
    },

    // Shadows
    shadows: {
        sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        DEFAULT: '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)',
        md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
        lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
        xl: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
    },

    // Breakpoints
    breakpoints: {
        mobile: '0px',
        tablet: '640px',
        desktop: '1024px',
        wide: '1280px',
    },

    // Z-index scale
    zIndex: {
        base: 0,
        dropdown: 1000,
        sticky: 1100,
        modal: 1200,
        popover: 1300,
        tooltip: 1400,
    },

    // Transitions
    transitions: {
        fast: '150ms',
        normal: '300ms',
        slow: '500ms',
    },
} as const

// Helper functions
export const getStatusColor = (status: string) => {
    return designTokens.colors.ticketStatus[status as keyof typeof designTokens.colors.ticketStatus] || designTokens.colors.gray[500]
}

export const getPriorityConfig = (level: number) => {
    const priorities = ['low', 'low', 'medium', 'high', 'critical']
    const priorityName = priorities[Math.min(level, 4)] as keyof typeof designTokens.colors.priority
    return designTokens.colors.priority[priorityName]
}

export type DesignTokens = typeof designTokens
