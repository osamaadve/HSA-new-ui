'use client'

import { useState, useEffect, useRef } from 'react'
import { useLanguage } from './i18n'

interface OptimizedImageProps {
    src: string
    alt: string
    className?: string
    style?: React.CSSProperties
    width?: number
    height?: number
    priority?: boolean
    fill?: boolean
    objectFit?: 'cover' | 'contain' | 'fill' | 'none'
    placeholder?: 'blur' | 'empty'
    blurDataURL?: string
    onLoad?: () => void
    onClick?: () => void
}

/**
 * Optimized Image Component
 * - Lazy loading with Intersection Observer
 * - Blur placeholder while loading
 * - Error fallback
 * - Progressive enhancement
 */
export function OptimizedImage({
    src,
    alt,
    className = '',
    style = {},
    width,
    height,
    priority = false,
    fill = false,
    objectFit = 'cover',
    placeholder = 'blur',
    blurDataURL,
    onLoad,
    onClick,
}: OptimizedImageProps) {
    const { t } = useLanguage()
    const [isLoaded, setIsLoaded] = useState(false)
    const [isInView, setIsInView] = useState(priority)
    const [hasError, setHasError] = useState(false)
    const imgRef = useRef<HTMLDivElement>(null)

    // Intersection Observer for lazy loading
    useEffect(() => {
        if (priority || isInView) return

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsInView(true)
                    observer.disconnect()
                }
            },
            {
                rootMargin: '200px', // Load 200px before entering viewport
                threshold: 0,
            }
        )

        if (imgRef.current) {
            observer.observe(imgRef.current)
        }

        return () => observer.disconnect()
    }, [priority, isInView])

    const handleLoad = () => {
        setIsLoaded(true)
        onLoad?.()
    }

    const handleError = () => {
        setHasError(true)
    }

    // Default blur placeholder (low-quality base64)
    const defaultBlurDataURL = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjZTVlN2ViIi8+PC9zdmc+'

    // Error fallback
    if (hasError) {
        return (
            <div
                ref={imgRef}
                className={`flex items-center justify-center bg-muted ${className}`}
                style={{
                    ...style,
                    width: fill ? '100%' : width,
                    height: fill ? '100%' : height,
                }}
            >
                <div className="text-center text-muted-foreground">
                    <svg
                        className="w-8 h-8 mx-auto mb-2"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.5}
                            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                        />
                    </svg>
                    <span className="text-xs">{t.imageLoadError}</span>
                </div>
            </div>
        )
    }

    return (
        <div
            ref={imgRef}
            className={`relative overflow-hidden ${className}`}
            style={{
                ...style,
                width: fill ? '100%' : width,
                height: fill ? '100%' : height,
            }}
            onClick={onClick}
        >
            {/* Blur placeholder */}
            {placeholder === 'blur' && !isLoaded && (
                <div
                    className="absolute inset-0 bg-cover bg-center animate-pulse"
                    style={{
                        backgroundImage: `url(${blurDataURL || defaultBlurDataURL})`,
                        filter: 'blur(20px)',
                        transform: 'scale(1.1)',
                    }}
                />
            )}

            {/* Actual image */}
            {isInView && (
                <img
                    src={src}
                    alt={alt}
                    loading={priority ? 'eager' : 'lazy'}
                    decoding="async"
                    onLoad={handleLoad}
                    onError={handleError}
                    className={`transition-opacity duration-300 ${
                        isLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                    style={{
                        width: '100%',
                        height: '100%',
                        objectFit,
                        position: fill ? 'absolute' : undefined,
                        inset: fill ? 0 : undefined,
                    }}
                />
            )}
        </div>
    )
}

/**
 * Generate srcset for responsive images
 */
export function generateSrcSet(baseUrl: string, widths: number[] = [320, 640, 960, 1280]): string {
    // For Supabase storage URLs, we can add width transformation
    if (baseUrl.includes('supabase')) {
        return widths
            .map(w => `${baseUrl}?width=${w} ${w}w`)
            .join(', ')
    }
    // For other URLs, return as-is
    return baseUrl
}

/**
 * Get optimal image size based on container width
 */
export function getOptimalImageSize(containerWidth: number): number {
    const sizes = [320, 640, 960, 1280, 1920]
    const devicePixelRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
    const targetWidth = containerWidth * devicePixelRatio
    
    return sizes.find(size => size >= targetWidth) || sizes[sizes.length - 1]
}
