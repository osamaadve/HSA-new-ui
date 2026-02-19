'use client'

import { ReactNode } from 'react'
import { LanguageContext, useLanguageState, Language } from './i18n'

interface LanguageProviderProps {
    children: ReactNode
    initialLanguage?: Language
    availableLanguages?: Language[]
    storageKey?: string
}

/**
 * Language Provider Component
 * Wraps landing page with language context for i18n support
 */
export function LanguageProvider({
    children,
    initialLanguage = 'ar',
    availableLanguages = ['ar', 'en'],
    storageKey = 'landing-language',
}: LanguageProviderProps) {
    const languageState = useLanguageState(initialLanguage, availableLanguages, storageKey)

    return (
        <LanguageContext.Provider value={languageState}>
            <div
                dir={languageState.dir}
                lang={languageState.language}
                style={{ fontFamily: languageState.fontFamily }}
            >
                {children}
            </div>
        </LanguageContext.Provider>
    )
}
