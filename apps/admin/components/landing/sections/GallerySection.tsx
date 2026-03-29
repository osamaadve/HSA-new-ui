'use client'

import { useState, useEffect, useCallback } from 'react'
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react'
import type { BaseSectionProps, GalleryItem } from './types'
import { getAnimationDelay } from './utils'
import { OptimizedImage } from './OptimizedImage'
import { sanitizeImageUrl } from './security'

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
            aria-label="عرض الصورة"
        >
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/90 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Close Button */}
            <button
                onClick={onClose}
                className="absolute top-4 right-4 z-10 p-2 rounded-full bg-card text-card-foreground/10 hover:bg-card text-card-foreground/20 transition-colors"
                aria-label="إغلاق"
            >
                <X className="h-6 w-6 text-primary-foreground" />
            </button>

            {/* Zoom Button */}
            <button
                onClick={() => setIsZoomed(!isZoomed)}
                className="absolute top-4 left-4 z-10 p-2 rounded-full bg-card text-card-foreground/10 hover:bg-card text-card-foreground/20 transition-colors"
                aria-label={isZoomed ? 'تصغير' : 'تكبير'}
            >
                {isZoomed ? (
                    <ZoomOut className="h-6 w-6 text-primary-foreground" />
                ) : (
                    <ZoomIn className="h-6 w-6 text-primary-foreground" />
                )}
            </button>

            {/* Previous Button */}
            {images.length > 1 && (
                <button
                    onClick={onPrev}
                    className="absolute left-4 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-card text-card-foreground/10 hover:bg-card text-card-foreground/20 transition-colors"
                    aria-label="الصورة السابقة"
                >
                    <ChevronLeft className="h-8 w-8 text-primary-foreground" />
                </button>
            )}

            {/* Next Button */}
            {images.length > 1 && (
                <button
                    onClick={onNext}
                    className="absolute right-4 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-card text-card-foreground/10 hover:bg-card text-card-foreground/20 transition-colors"
                    aria-label="الصورة التالية"
                >
                    <ChevronRight className="h-8 w-8 text-primary-foreground" />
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
                    <p className="text-primary-foreground text-lg mb-2">
                        {currentImage.caption || currentImage.title}
                    </p>
                )}
                {images.length > 1 && (
                    <p className="text-primary-foreground/60 text-sm">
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
            <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
                <div className="max-w-6xl mx-auto text-center">
                    {/* Heading */}
                    {section.content?.heading && (
                        <h2
                            className="lp-section-title lp-heading-gradient lp-animate"
                            style={{
                                fontSize: '2.25rem',
                                fontWeight: 700,
                                marginBottom: '1rem',
                            }}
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

                    {/* Gallery Grid */}
                    {items && (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                            {items.map((item, index) => (
                                <button
                                    key={index}
                                    onClick={() => openLightbox(index)}
                                    className={`relative group overflow-hidden rounded-2xl aspect-square bg-muted lp-animate ${getAnimationDelay(index)} cursor-pointer border-0 p-0`}
                                    style={{ boxShadow: '0 4px 20px rgba(0,0,0,0.06)' }}
                                    aria-label={`فتح ${item.caption || item.title || `صورة ${index + 1}`}`}
                                >
                                    <OptimizedImage
                                        src={item.image_url || item.url || ''}
                                        alt={item.caption || item.title || `صورة ${index + 1}`}
                                        className="w-full h-full transition-transform duration-500 group-hover:scale-110"
                                        fill
                                        objectFit="cover"
                                    />
                                    {/* Hover Overlay */}
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                                        <ZoomIn className="h-8 w-8 text-primary-foreground opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                                    </div>
                                    
                                    {/* Caption */}
                                    {(item.caption || item.title) && (
                                        <div className="absolute inset-x-0 bottom-0 p-4 translate-y-full group-hover:translate-y-0 transition-transform duration-300">
                                            <p className="text-primary-foreground text-sm font-medium text-right">
                                                {item.caption || item.title}
                                            </p>
                                        </div>
                                    )}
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
