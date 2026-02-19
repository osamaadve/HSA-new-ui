'use client'

import type { TenantSectionProps } from './types'
import { DynamicProductsSection } from '../dynamic-products-section'

/**
 * Products Section Component
 * Displays products from dynamic catalog
 */
export function ProductsSection({ section, theme, tenantSlug }: TenantSectionProps) {
    const { primary, secondary, accent } = theme

    return (
        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
            <div className="max-w-6xl mx-auto">
                <DynamicProductsSection
                    tenantSlug={tenantSlug}
                    heading={section.content?.heading || 'منتجاتنا'}
                    description={section.content?.description}
                    categoryId={section.content?.category_id}
                    featuredOnly={section.content?.featured_only}
                    maxItems={section.content?.max_items || 6}
                    displayStyle={section.content?.display_style || 'grid'}
                    colorPrimary={primary}
                    colorSecondary={secondary}
                    colorAccent={accent}
                />
            </div>
        </section>
    )
}
