'use client'

import { useState, useEffect, useCallback } from 'react'
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react'
import type { BaseSectionProps, GalleryItem } from './types'
import { getAnimationDelay, useScrollReveal } from './utils'
import { OptimizedImage } from './OptimizedImage'
import { sanitizeImageUrl } from './security'
import { useLanguage, interpolate } from './i18n'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/**
 * Lightbox Component
 * Full-screen image viewer with navigation and zoom
 */
function Lightbox({
    images,
    currentIndex,
    onClose,
    onPrev,
    onNext,
}: {
    images: GalleryItem[]
    currentIndex: number
    onClose: () => void
    onPrev: () => void
    onNext: () => void
}) {
    const [isZoomed, setIsZoomed] = useState(false)
    const currentImage = images[currentIndex]
    const { t } = useLanguage()

    // Keyboard navigation
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            switch (e.key) {
                case 'Escape':
                    onClose()
                    break
                case 'ArrowLeft':
                    onPrev()
                    break
                case 'ArrowRight':
                    onNext()
                    break
            }
        }

        document.addEventListener('keydown', handleKeyDown)
        document.body.style.overflow = 'hidden'

        return () => {
            document.removeEventListener('keydown', handleKeyDown)
            document.body.style.overflow = ''
        }
    }, [onClose, onPrev, onNext])

    // Reset zoom when image changes
    useEffect(() => {
        setIsZoomed(false)
    }, [currentIndex])

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={t.imageView}
        >
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/90 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Close Button */}
            <button
                onClick={onClose}
                className="absolute top-4 end-4 z-10 p-2 rounded-full bg-card text-card-foreground/10 hover:bg-card text-card-foreground/20 transition-colors"
                aria-label={t.closeGallery}
            >
                <X className="h-6 w-6" style={{ color: '#ffffff' }} />
            </button>

            {/* Zoom Button */}
            <button
                onClick={() => setIsZoomed(!isZoomed)}
                className="absolute top-4 start-4 z-10 p-2 rounded-full bg-card text-card-foreground/10 hover:bg-card text-card-foreground/20 transition-colors"
                aria-label={isZoomed ? t.zoomOut : t.zoomIn}
            >
                {isZoomed ? (
                    <ZoomOut className="h-6 w-6" style={{ color: '#ffffff' }} />
                ) : (
                    <ZoomIn className="h-6 w-6" style={{ color: '#ffffff' }} />
                )}
            </button>

            {/* Previous Button */}
            {images.length > 1 && (
                <button
                    onClick={onPrev}
                    className="absolute start-4 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-card text-card-foreground/10 hover:bg-card text-card-foreground/20 transition-colors"
                    aria-label={t.previousImage}
                >
                    <ChevronLeft className="h-8 w-8" style={{ color: '#ffffff' }} />
                </button>
            )}

            {/* Next Button */}
            {images.length > 1 && (
                <button
                    onClick={onNext}
                    className="absolute end-4 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-card text-card-foreground/10 hover:bg-card text-card-foreground/20 transition-colors"
                    aria-label={t.nextImage}
                >
                    <ChevronRight className="h-8 w-8" style={{ color: '#ffffff' }} />
                </button>
            )}

            {/* Image */}
            <div
                className={`relative max-w-[90vw] max-h-[85vh] ${isZoomed ? 'overflow-auto cursor-zoom-out' : 'overflow-hidden cursor-zoom-in'}`}
                onClick={() => !isZoomed && setIsZoomed(true)}
            >
                <img
                    src={sanitizeImageUrl(currentImage.image_url || currentImage.url)}
                    alt={currentImage.caption || currentImage.title || ''}
                    className={`transition-transform duration-300 ${isZoomed ? 'scale-150' : 'scale-100'}`}
                    style={{
                        maxWidth: isZoomed ? 'none' : '90vw',
                        maxHeight: isZoomed ? 'none' : '85vh',
                        objectFit: 'contain',
                    }}
                />
            </div>

            {/* Caption & Counter */}
            <div className="absolute bottom-4 inset-x-0 text-center">
                {(currentImage.caption || currentImage.title) && (
                    <p className="text-lg mb-2" style={{ color: '#ffffff' }}>
                        {currentImage.caption || currentImage.title}
                    </p>
                )}
                {images.length > 1 && (
                    <p className="text-sm" style={{ color: 'rgba(255,255,255,0.6)' }}>
                        {currentIndex + 1} / {images.length}
                    </p>
                )}
            </div>
        </div>
    )
}

/**
 * Gallery Section Component
 * Masonry-style grid with hover zoom, caption reveal, and lightbox
 */
export function GallerySection({ section, theme }: BaseSectionProps) {
    const {} = theme // colors now via CSS vars (.lp-heading-gradient)
    const items = section.content?.items as GalleryItem[] | undefined
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
    const { ref, isRevealed } = useScrollReveal()
    const { t } = useLanguage()

    const openLightbox = (index: number) => setLightboxIndex(index)
    const closeLightbox = () => setLightboxIndex(null)

    const goToPrev = useCallback(() => {
        if (items && lightboxIndex !== null) {
            setLightboxIndex((lightboxIndex - 1 + items.length) % items.length)
        }
    }, [items, lightboxIndex])

    const goToNext = useCallback(() => {
        if (items && lightboxIndex !== null) {
            setLightboxIndex((lightboxIndex + 1) % items.length)
        }
    }, [items, lightboxIndex])

    return (
        <>
            <section ref={ref as React.RefObject<HTMLElement>} className={`lp-section lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${getSectionVisibilityClass(section.style_overrides)} ${getSectionAnimationClass(section.style_overrides)}`} style={{ ...getSectionStyles(section.style_overrides), ...getSectionAnimationDelay(section.style_overrides) }}>
                {getSectionOverlayStyles(section.style_overrides) && <div style={getSectionOverlayStyles(section.style_overrides) as React.CSSProperties} />}

                {/* Decorative elements */}
                <div className="lp-decoration-ring lp-float-slow" style={{ width: 100, height: 100, top: '5%', right: '4%' }} />
                <div className="lp-decoration-dot lp-float-medium" style={{ bottom: '8%', left: '6%', width: 8, height: 8 }} />

                <div className="lp-container text-center relative z-10" style={getSectionContainerStyles(section.style_overrides)}>
                    {/* Heading */}
                    {section.content?.heading && (
                        <h2
                            className={`lp-section-title ${getSectionHeadingClass(section.style_overrides)} lp-title-accent lp-animate`}
                            style={{ marginBottom: '1.5rem' }}
                        >
                            {section.content.heading}
                        </h2>
                    )}

                    {/* Description */}
                    {section.content?.description && (
                        <p className="text-muted-foreground mb-12 max-w-2xl mx-auto lp-animate lp-animate-delay-1">
                            {section.content.description}
                        </p>
                    )}

                    {/* Gallery Grid — Phase 2 redesign */}
                    {items && (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 lp-stagger-premium">
                            {items.map((item, index) => (
                                <button
                                    key={index}
                                    onClick={() => openLightbox(index)}
                                    className={`lp-gallery-item aspect-square bg-muted lp-animate ${getAnimationDelay(index)} border-0 p-0`}
                                    aria-label={`${t.openImage} ${item.caption || item.title || interpolate(t.imageNumber, { index: index + 1 })}`}
                                >
                                    <OptimizedImage
                                        src={item.image_url || item.url || ''}
                                        alt={item.caption || item.title || interpolate(t.imageNumber, { index: index + 1 })}
                                        className="w-full h-full"
                                        fill
                                        objectFit="cover"
                                    />

                                    {/* Caption slide-up */}
                                    <div className="lp-gallery-caption">
                                        {item.caption || item.title || ''}
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </section>

            {/* Lightbox */}
            {items && lightboxIndex !== null && (
                <Lightbox
                    images={items}
                    currentIndex={lightboxIndex}
                    onClose={closeLightbox}
                    onPrev={goToPrev}
                    onNext={goToNext}
                />
            )}
        </>
    )
}
