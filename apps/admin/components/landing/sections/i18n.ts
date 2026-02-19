'use client'

import { createContext, useContext, useState, useCallback, useEffect } from 'react'

/**
 * Supported languages for landing pages
 */
export type Language = 'ar' | 'en'

/**
 * Translation keys for landing page UI elements
 */
export interface LandingTranslations {
    // Header
    menu: string
    closeMenu: string
    switchToLight: string
    switchToDark: string
    selectLanguage: string
    
    // Common section labels
    learnMore: string
    contactUs: string
    readMore: string
    viewAll: string
    
    // FAQ
    faqTitle: string
    
    // Testimonials
    testimonialsTitle: string
    ratingLabel: string
    
    // Contact
    contactTitle: string
    name: string
    email: string
    phone: string
    message: string
    send: string
    sending: string
    messageSent: string
    messageError: string
    required: string
    invalidEmail: string
    invalidPhone: string
    
    // Gallery
    galleryTitle: string
    openImage: string
    closeGallery: string
    previousImage: string
    nextImage: string
    zoomIn: string
    zoomOut: string
    imageOf: string
    
    // Products/Services
    addToCart: string
    outOfStock: string
    price: string
    discount: string
    
    // Statistics
    statisticsTitle: string
    
    // Footer
    allRightsReserved: string
    poweredBy: string
    
    // Loading/Error states
    loading: string
    error: string
    pageNotFound: string
    pageNotPublished: string
}

/**
 * Arabic translations (default)
 */
export const arTranslations: LandingTranslations = {
    // Header
    menu: 'القائمة',
    closeMenu: 'إغلاق القائمة',
    switchToLight: 'التبديل إلى الوضع الفاتح',
    switchToDark: 'التبديل إلى الوضع الداكن',
    selectLanguage: 'اختر اللغة',
    
    // Common
    learnMore: 'اعرف المزيد',
    contactUs: 'تواصل معنا',
    readMore: 'قراءة المزيد',
    viewAll: 'عرض الكل',
    
    // FAQ
    faqTitle: 'الأسئلة الشائعة',
    
    // Testimonials
    testimonialsTitle: 'آراء العملاء',
    ratingLabel: 'التقييم: {rating} من 5 نجوم',
    
    // Contact
    contactTitle: 'تواصل معنا',
    name: 'الاسم',
    email: 'البريد الإلكتروني',
    phone: 'رقم الجوال',
    message: 'الرسالة',
    send: 'إرسال',
    sending: 'جاري الإرسال...',
    messageSent: 'تم إرسال رسالتك بنجاح!',
    messageError: 'حدث خطأ، يرجى المحاولة مرة أخرى',
    required: 'هذا الحقل مطلوب',
    invalidEmail: 'البريد الإلكتروني غير صحيح',
    invalidPhone: 'رقم الجوال غير صحيح',
    
    // Gallery
    galleryTitle: 'معرض الصور',
    openImage: 'فتح الصورة',
    closeGallery: 'إغلاق المعرض',
    previousImage: 'الصورة السابقة',
    nextImage: 'الصورة التالية',
    zoomIn: 'تكبير',
    zoomOut: 'تصغير',
    imageOf: 'صورة {current} من {total}',
    
    // Products/Services
    addToCart: 'أضف للسلة',
    outOfStock: 'نفذت الكمية',
    price: 'السعر',
    discount: 'خصم',
    
    // Statistics
    statisticsTitle: 'إحصائياتنا',
    
    // Footer
    allRightsReserved: 'جميع الحقوق محفوظة',
    poweredBy: 'مدعوم بواسطة',
    
    // Loading/Error
    loading: 'جاري التحميل...',
    error: 'حدث خطأ',
    pageNotFound: 'الصفحة غير متوفرة',
    pageNotPublished: 'لم يتم نشر الصفحة بعد',
}

/**
 * English translations
 */
export const enTranslations: LandingTranslations = {
    // Header
    menu: 'Menu',
    closeMenu: 'Close Menu',
    switchToLight: 'Switch to Light Mode',
    switchToDark: 'Switch to Dark Mode',
    selectLanguage: 'Select Language',
    
    // Common
    learnMore: 'Learn More',
    contactUs: 'Contact Us',
    readMore: 'Read More',
    viewAll: 'View All',
    
    // FAQ
    faqTitle: 'Frequently Asked Questions',
    
    // Testimonials
    testimonialsTitle: 'Customer Reviews',
    ratingLabel: 'Rating: {rating} out of 5 stars',
    
    // Contact
    contactTitle: 'Contact Us',
    name: 'Name',
    email: 'Email',
    phone: 'Phone',
    message: 'Message',
    send: 'Send',
    sending: 'Sending...',
    messageSent: 'Your message has been sent successfully!',
    messageError: 'An error occurred, please try again',
    required: 'This field is required',
    invalidEmail: 'Invalid email address',
    invalidPhone: 'Invalid phone number',
    
    // Gallery
    galleryTitle: 'Gallery',
    openImage: 'Open Image',
    closeGallery: 'Close Gallery',
    previousImage: 'Previous Image',
    nextImage: 'Next Image',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    imageOf: 'Image {current} of {total}',
    
    // Products/Services
    addToCart: 'Add to Cart',
    outOfStock: 'Out of Stock',
    price: 'Price',
    discount: 'Discount',
    
    // Statistics
    statisticsTitle: 'Our Statistics',
    
    // Footer
    allRightsReserved: 'All Rights Reserved',
    poweredBy: 'Powered by',
    
    // Loading/Error
    loading: 'Loading...',
    error: 'Error',
    pageNotFound: 'Page Not Found',
    pageNotPublished: 'Page Not Published Yet',
}

/**
 * All translations map
 */
export const translations: Record<Language, LandingTranslations> = {
    ar: arTranslations,
    en: enTranslations,
}

/**
 * Get text direction for language
 */
export function getDirection(lang: Language): 'rtl' | 'ltr' {
    return lang === 'ar' ? 'rtl' : 'ltr'
}

/**
 * Get font family for language
 */
export function getFontFamily(lang: Language): string {
    return lang === 'ar' ? "'Tajawal', 'Cairo', sans-serif" : "'Inter', 'Roboto', sans-serif"
}

/**
 * Interpolate translation string with values
 * Example: interpolate("Image {current} of {total}", { current: 1, total: 5 })
 */
export function interpolate(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? `{${key}}`))
}

/**
 * Language context interface
 */
export interface LanguageContextValue {
    language: Language
    setLanguage: (lang: Language) => void
    t: LandingTranslations
    dir: 'rtl' | 'ltr'
    fontFamily: string
    interpolate: (template: string, values: Record<string, string | number>) => string
}

/**
 * Default context value
 */
const defaultContextValue: LanguageContextValue = {
    language: 'ar',
    setLanguage: () => {},
    t: arTranslations,
    dir: 'rtl',
    fontFamily: getFontFamily('ar'),
    interpolate,
}

/**
 * Language context
 */
export const LanguageContext = createContext<LanguageContextValue>(defaultContextValue)

/**
 * Hook to use language context
 */
export function useLanguage(): LanguageContextValue {
    const context = useContext(LanguageContext)
    if (!context) {
        return defaultContextValue
    }
    return context
}

/**
 * Hook to create language state (used in provider)
 */
export function useLanguageState(
    initialLanguage: Language = 'ar',
    availableLanguages: Language[] = ['ar', 'en'],
    storageKey?: string
): LanguageContextValue {
    const [language, setLanguageState] = useState<Language>(initialLanguage)

    // Load from localStorage on mount
    useEffect(() => {
        if (storageKey && typeof window !== 'undefined') {
            const saved = localStorage.getItem(storageKey) as Language | null
            if (saved && availableLanguages.includes(saved)) {
                setLanguageState(saved)
            }
        }
    }, [storageKey, availableLanguages])

    // Update document direction when language changes
    useEffect(() => {
        if (typeof document !== 'undefined') {
            document.documentElement.dir = getDirection(language)
            document.documentElement.lang = language
        }
    }, [language])

    const setLanguage = useCallback((lang: Language) => {
        if (availableLanguages.includes(lang)) {
            setLanguageState(lang)
            if (storageKey && typeof window !== 'undefined') {
                localStorage.setItem(storageKey, lang)
            }
        }
    }, [availableLanguages, storageKey])

    return {
        language,
        setLanguage,
        t: translations[language],
        dir: getDirection(language),
        fontFamily: getFontFamily(language),
        interpolate,
    }
}
