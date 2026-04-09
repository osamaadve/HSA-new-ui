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
    
    // Section heading fallbacks
    heroTitle: string
    featuresTitle: string
    servicesTitle: string
    productsTitle: string
    aboutTitle: string
    pricingTitle: string
    
    // FAQ
    faqTitle: string
    
    // Testimonials
    testimonialsTitle: string
    ratingLabel: string
    testimonialFrom: string
    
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
    connectionError: string
    required: string
    nameRequired: string
    emailRequired: string
    messageRequired: string
    messageTooShort: string
    invalidEmail: string
    invalidPhone: string
    namePlaceholder: string
    emailPlaceholder: string
    phonePlaceholder: string
    messagePlaceholder: string
    sendMessage: string
    sendUsMessage: string
    emailLabel: string
    phoneLabel: string
    addressLabel: string
    
    // Gallery
    galleryTitle: string
    openImage: string
    closeGallery: string
    previousImage: string
    nextImage: string
    zoomIn: string
    zoomOut: string
    imageOf: string
    imageView: string
    imageNumber: string
    
    // Products/Services
    addToCart: string
    outOfStock: string
    currentlyUnavailable: string
    soldOut: string
    featured: string
    free: string
    currency: string
    hour: string
    price: string
    discount: string
    discountPercent: string
    
    // Pricing
    mostPopular: string
    
    // Statistics
    statisticsTitle: string
    
    // Messaging channels
    whatsapp: string
    messenger: string
    instagram: string
    telegram: string
    
    // Footer
    allRightsReserved: string
    poweredBy: string
    
    // Navigation (auto-generated section labels)
    navHome: string
    navFeatures: string
    navServices: string
    navProducts: string
    navAbout: string
    navStatistics: string
    navTestimonials: string
    navFaq: string
    navContact: string
    navGallery: string
    navPricing: string
    
    // Accessibility
    mainNavigation: string
    socialLinks: string
    followUsOn: string
    opensInNewWindow: string
    navigationMenu: string
    skipToContent: string
    
    // Loading/Error states
    loading: string
    error: string
    imageLoadError: string
    pageNotFound: string
    pageNotPublished: string
    pageNotPublishedDesc: string
    
    // Auth
    login: string
    signup: string
    phoneNumber: string
    sendOtp: string
    verifyOtp: string
    otpCode: string
    otpSending: string
    otpVerifying: string
    otpSentWhatsApp: string
    otpSentSms: string
    otpResend: string
    otpWait: string
    otpChangeNumber: string
    otpInvalid: string
    otpExpired: string
    emailMethod: string
    phoneMethod: string
    
    // Misc UI
    close: string
    avatarFallback: string
    languageArabic: string
    languageEnglish: string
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
    
    // Section heading fallbacks
    heroTitle: 'مرحباً بك',
    featuresTitle: 'مميزاتنا',
    servicesTitle: 'خدماتنا',
    productsTitle: 'منتجاتنا',
    aboutTitle: 'من نحن',
    pricingTitle: 'الأسعار',
    
    // FAQ
    faqTitle: 'الأسئلة الشائعة',
    
    // Testimonials
    testimonialsTitle: 'آراء العملاء',
    ratingLabel: 'التقييم: {rating} من 5 نجوم',
    testimonialFrom: 'شهادة من {name}',
    
    // Contact
    contactTitle: 'تواصل معنا',
    name: 'الاسم',
    email: 'البريد الإلكتروني',
    phone: 'رقم الهاتف',
    message: 'الرسالة',
    send: 'إرسال',
    sending: 'جاري الإرسال...',
    messageSent: 'تم إرسال رسالتك بنجاح! سنتواصل معك قريباً.',
    messageError: 'حدث خطأ أثناء إرسال الرسالة. حاول مرة أخرى.',
    connectionError: 'حدث خطأ في الاتصال. حاول مرة أخرى.',
    required: 'هذا الحقل مطلوب',
    nameRequired: 'الاسم مطلوب',
    emailRequired: 'البريد الإلكتروني مطلوب',
    messageRequired: 'الرسالة مطلوبة',
    messageTooShort: 'الرسالة قصيرة جداً',
    invalidEmail: 'البريد الإلكتروني غير صالح',
    invalidPhone: 'رقم الهاتف غير صحيح',
    namePlaceholder: 'أدخل اسمك',
    emailPlaceholder: 'example@email.com',
    phonePlaceholder: '+966 5XX XXX XXXX',
    messagePlaceholder: 'اكتب رسالتك هنا...',
    sendMessage: 'إرسال الرسالة',
    sendUsMessage: 'أرسل لنا رسالة',
    emailLabel: 'البريد الإلكتروني',
    phoneLabel: 'الهاتف',
    addressLabel: 'العنوان',
    
    // Gallery
    galleryTitle: 'معرض الصور',
    openImage: 'فتح الصورة',
    closeGallery: 'إغلاق المعرض',
    previousImage: 'الصورة السابقة',
    nextImage: 'الصورة التالية',
    zoomIn: 'تكبير',
    zoomOut: 'تصغير',
    imageOf: 'صورة {current} من {total}',
    imageView: 'عرض الصورة',
    imageNumber: 'صورة {index}',
    
    // Products/Services
    addToCart: 'أضف للسلة',
    outOfStock: 'غير متوفر',
    currentlyUnavailable: 'غير متوفر حالياً',
    soldOut: 'نفذت الكمية',
    featured: 'مميز',
    free: 'مجاني',
    currency: 'ريال',
    hour: 'ساعة',
    price: 'السعر',
    discount: 'خصم',
    discountPercent: 'خصم {percent}%',
    
    // Pricing
    mostPopular: 'الأكثر طلباً',
    
    // Statistics
    statisticsTitle: 'إحصائياتنا',
    
    // Messaging channels
    whatsapp: 'واتساب',
    messenger: 'ماسنجر',
    instagram: 'انستغرام',
    telegram: 'تيليجرام',
    
    // Footer
    allRightsReserved: 'جميع الحقوق محفوظة',
    poweredBy: 'مدعوم بواسطة',
    
    // Navigation (auto-generated section labels)
    navHome: 'الرئيسية',
    navFeatures: 'المميزات',
    navServices: 'الخدمات',
    navProducts: 'المنتجات',
    navAbout: 'من نحن',
    navStatistics: 'الإحصائيات',
    navTestimonials: 'آراء العملاء',
    navFaq: 'الأسئلة الشائعة',
    navContact: 'تواصل معنا',
    navGallery: 'معرض الصور',
    navPricing: 'الأسعار',
    
    // Accessibility
    mainNavigation: 'التنقل الرئيسي',
    socialLinks: 'روابط التواصل الاجتماعي',
    followUsOn: 'تابعنا على {platform} (يفتح في نافذة جديدة)',
    opensInNewWindow: '(يفتح في نافذة جديدة)',
    navigationMenu: 'قائمة التنقل',
    skipToContent: 'تخطي إلى المحتوى الرئيسي',
    
    // Loading/Error
    loading: 'جاري التحميل...',
    error: 'حدث خطأ',
    imageLoadError: 'فشل تحميل الصورة',
    pageNotFound: 'الصفحة غير متوفرة',
    pageNotPublished: 'لم يتم نشر الصفحة بعد',
    pageNotPublishedDesc: 'الموقع الإلكتروني لم يتم نشرها بعد',
    
    // Auth
    login: 'تسجيل الدخول',
    signup: 'إنشاء حساب',
    phoneNumber: 'رقم الهاتف',
    sendOtp: 'إرسال رمز التحقق',
    verifyOtp: 'تأكيد',
    otpCode: 'رمز التحقق',
    otpSending: 'جاري الإرسال...',
    otpVerifying: 'جاري التحقق...',
    otpSentWhatsApp: 'تم إرسال الرمز عبر واتساب',
    otpSentSms: 'تم إرسال الرمز عبر SMS',
    otpResend: 'إعادة إرسال الرمز',
    otpWait: 'إعادة الإرسال بعد {seconds} ثانية',
    otpChangeNumber: 'تغيير الرقم',
    otpInvalid: 'رمز التحقق غير صحيح',
    otpExpired: 'انتهت صلاحية الرمز. يرجى طلب رمز جديد.',
    emailMethod: 'البريد الإلكتروني',
    phoneMethod: 'رقم الهاتف',
    
    // Misc UI
    close: 'إغلاق',
    avatarFallback: '؟',
    languageArabic: 'العربية',
    languageEnglish: 'English',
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
    
    // Section heading fallbacks
    heroTitle: 'Welcome',
    featuresTitle: 'Our Features',
    servicesTitle: 'Our Services',
    productsTitle: 'Our Products',
    aboutTitle: 'About Us',
    pricingTitle: 'Pricing',
    
    // FAQ
    faqTitle: 'Frequently Asked Questions',
    
    // Testimonials
    testimonialsTitle: 'Customer Reviews',
    ratingLabel: 'Rating: {rating} out of 5 stars',
    testimonialFrom: 'Testimonial from {name}',
    
    // Contact
    contactTitle: 'Contact Us',
    name: 'Name',
    email: 'Email',
    phone: 'Phone',
    message: 'Message',
    send: 'Send',
    sending: 'Sending...',
    messageSent: 'Your message has been sent successfully! We will get back to you soon.',
    messageError: 'An error occurred while sending your message. Please try again.',
    connectionError: 'A connection error occurred. Please try again.',
    required: 'This field is required',
    nameRequired: 'Name is required',
    emailRequired: 'Email is required',
    messageRequired: 'Message is required',
    messageTooShort: 'Message is too short',
    invalidEmail: 'Invalid email address',
    invalidPhone: 'Invalid phone number',
    namePlaceholder: 'Enter your name',
    emailPlaceholder: 'example@email.com',
    phonePlaceholder: '+966 5XX XXX XXXX',
    messagePlaceholder: 'Write your message here...',
    sendMessage: 'Send Message',
    sendUsMessage: 'Send Us a Message',
    emailLabel: 'Email',
    phoneLabel: 'Phone',
    addressLabel: 'Address',
    
    // Gallery
    galleryTitle: 'Gallery',
    openImage: 'Open Image',
    closeGallery: 'Close Gallery',
    previousImage: 'Previous Image',
    nextImage: 'Next Image',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    imageOf: 'Image {current} of {total}',
    imageView: 'View Image',
    imageNumber: 'Image {index}',
    
    // Products/Services
    addToCart: 'Add to Cart',
    outOfStock: 'Out of Stock',
    currentlyUnavailable: 'Currently Unavailable',
    soldOut: 'Sold Out',
    featured: 'Featured',
    free: 'Free',
    currency: 'SAR',
    hour: 'hour',
    price: 'Price',
    discount: 'Discount',
    discountPercent: '{percent}% OFF',
    
    // Pricing
    mostPopular: 'Most Popular',
    
    // Statistics
    statisticsTitle: 'Our Statistics',
    
    // Messaging channels
    whatsapp: 'WhatsApp',
    messenger: 'Messenger',
    instagram: 'Instagram',
    telegram: 'Telegram',
    
    // Footer
    allRightsReserved: 'All Rights Reserved',
    poweredBy: 'Powered by',
    
    // Navigation (auto-generated section labels)
    navHome: 'Home',
    navFeatures: 'Features',
    navServices: 'Services',
    navProducts: 'Products',
    navAbout: 'About',
    navStatistics: 'Statistics',
    navTestimonials: 'Testimonials',
    navFaq: 'FAQ',
    navContact: 'Contact',
    navGallery: 'Gallery',
    navPricing: 'Pricing',
    
    // Accessibility
    mainNavigation: 'Main Navigation',
    socialLinks: 'Social Media Links',
    followUsOn: 'Follow us on {platform} (opens in new window)',
    opensInNewWindow: '(opens in new window)',
    navigationMenu: 'Navigation Menu',
    skipToContent: 'Skip to main content',
    
    // Loading/Error
    loading: 'Loading...',
    error: 'Error',
    imageLoadError: 'Failed to load image',
    pageNotFound: 'Page Not Found',
    pageNotPublished: 'Page Not Published Yet',
    pageNotPublishedDesc: 'This website has not been published yet',
    
    // Auth
    login: 'Log In',
    signup: 'Sign Up',
    phoneNumber: 'Phone Number',
    sendOtp: 'Send Verification Code',
    verifyOtp: 'Verify',
    otpCode: 'Verification Code',
    otpSending: 'Sending...',
    otpVerifying: 'Verifying...',
    otpSentWhatsApp: 'Code sent via WhatsApp',
    otpSentSms: 'Code sent via SMS',
    otpResend: 'Resend Code',
    otpWait: 'Resend in {seconds} seconds',
    otpChangeNumber: 'Change Number',
    otpInvalid: 'Invalid verification code',
    otpExpired: 'Code expired. Please request a new one.',
    emailMethod: 'Email',
    phoneMethod: 'Phone',
    
    // Misc UI
    close: 'Close',
    avatarFallback: '?',
    languageArabic: 'العربية',
    languageEnglish: 'English',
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
