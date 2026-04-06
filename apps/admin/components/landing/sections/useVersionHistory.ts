'use client'

import { useState, useCallback, useEffect } from 'react'
import type { LandingPageSection, LandingPageConfig } from '@/lib/types/landing-page'

/**
 * Version snapshot for landing page
 */
export interface LandingPageVersion {
    id: string
    version: number
    name: string
    description?: string
    createdAt: string
    createdBy?: string
    config: Partial<LandingPageConfig>
    sections: LandingPageSection[]
    isAutoSave?: boolean
}

/**
 * Version history state
 */
export interface VersionHistoryState {
    versions: LandingPageVersion[]
    currentVersion: number
    isDirty: boolean
    lastSaved?: string
}

/**
 * Options for useVersionHistory hook
 */
export interface UseVersionHistoryOptions {
    configId: string
    maxVersions?: number
    autoSaveInterval?: number // in milliseconds, 0 to disable
    storageKey?: string
    onSave?: (version: LandingPageVersion) => Promise<void>
    onRestore?: (version: LandingPageVersion) => Promise<void>
}

/**
 * Return type for useVersionHistory hook
 */
export interface UseVersionHistoryReturn {
    versions: LandingPageVersion[]
    currentVersion: number
    isDirty: boolean
    lastSaved?: string
    saveVersion: (name?: string, description?: string) => Promise<LandingPageVersion>
    restoreVersion: (versionId: string) => Promise<void>
    deleteVersion: (versionId: string) => void
    compareVersions: (versionId1: string, versionId2: string) => VersionDiff
    markDirty: () => void
    markClean: () => void
    getVersion: (versionId: string) => LandingPageVersion | undefined
}

/**
 * Difference between two versions
 */
export interface VersionDiff {
    configChanges: string[]
    sectionsAdded: string[]
    sectionsRemoved: string[]
    sectionsModified: string[]
}

/**
 * Generate unique version ID
 */
function generateVersionId(): string {
    return `v_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * Hook for managing landing page version history
 */
export function useVersionHistory(
    currentConfig: Partial<LandingPageConfig>,
    currentSections: LandingPageSection[],
    options: UseVersionHistoryOptions
): UseVersionHistoryReturn {
    const {
        configId,
        maxVersions = 50,
        autoSaveInterval = 0,
        storageKey,
        onSave,
        onRestore,
    } = options

    const [state, setState] = useState<VersionHistoryState>({
        versions: [],
        currentVersion: 0,
        isDirty: false,
    })

    // Load versions from localStorage on mount
    useEffect(() => {
        if (storageKey && typeof window !== 'undefined') {
            const saved = localStorage.getItem(`${storageKey}-${configId}`)
            if (saved) {
                try {
                    const parsed = JSON.parse(saved) as VersionHistoryState
                    setState(parsed)
                } catch (e) {
                    console.error('Failed to parse version history:', e)
                }
            }
        }
    }, [storageKey, configId])

    // Save versions to localStorage when they change
    useEffect(() => {
        if (storageKey && typeof window !== 'undefined') {
            localStorage.setItem(`${storageKey}-${configId}`, JSON.stringify(state))
        }
    }, [state, storageKey, configId])

    // Auto-save functionality
    useEffect(() => {
        if (autoSaveInterval > 0 && state.isDirty) {
            const timer = setTimeout(() => {
                saveVersion('Auto-save', undefined, true)
            }, autoSaveInterval)

            return () => clearTimeout(timer)
        }
    }, [autoSaveInterval, state.isDirty])

    const saveVersion = useCallback(async (
        name?: string,
        description?: string,
        isAutoSave = false
    ): Promise<LandingPageVersion> => {
        const newVersion: LandingPageVersion = {
            id: generateVersionId(),
            version: state.currentVersion + 1,
            name: name || `Version ${state.currentVersion + 1}`,
            description,
            createdAt: new Date().toISOString(),
            config: { ...currentConfig },
            sections: JSON.parse(JSON.stringify(currentSections)),
            isAutoSave,
        }

        // Call external save handler if provided
        if (onSave) {
            await onSave(newVersion)
        }

        setState(prev => {
            // Remove old auto-saves if this is an auto-save
            let versions = prev.versions
            if (isAutoSave) {
                versions = versions.filter(v => !v.isAutoSave)
            }

            // Add new version
            versions = [newVersion, ...versions]

            // Limit to maxVersions
            if (versions.length > maxVersions) {
                versions = versions.slice(0, maxVersions)
            }

            return {
                versions,
                currentVersion: newVersion.version,
                isDirty: false,
                lastSaved: newVersion.createdAt,
            }
        })

        return newVersion
    }, [currentConfig, currentSections, state.currentVersion, maxVersions, onSave])

    const restoreVersion = useCallback(async (versionId: string): Promise<void> => {
        const version = state.versions.find(v => v.id === versionId)
        if (!version) {
            throw new Error(`Version ${versionId} not found`)
        }

        // Call external restore handler if provided
        if (onRestore) {
            await onRestore(version)
        }

        setState(prev => ({
            ...prev,
            currentVersion: version.version,
            isDirty: false,
            lastSaved: new Date().toISOString(),
        }))
    }, [state.versions, onRestore])

    const deleteVersion = useCallback((versionId: string): void => {
        setState(prev => ({
            ...prev,
            versions: prev.versions.filter(v => v.id !== versionId),
        }))
    }, [])

    const compareVersions = useCallback((
        versionId1: string,
        versionId2: string
    ): VersionDiff => {
        const v1 = state.versions.find(v => v.id === versionId1)
        const v2 = state.versions.find(v => v.id === versionId2)

        if (!v1 || !v2) {
            return {
                configChanges: [],
                sectionsAdded: [],
                sectionsRemoved: [],
                sectionsModified: [],
            }
        }

        const configChanges: string[] = []
        const v1Config = v1.config as Record<string, unknown>
        const v2Config = v2.config as Record<string, unknown>

        // Compare config
        for (const key of Object.keys({ ...v1Config, ...v2Config })) {
            if (JSON.stringify(v1Config[key]) !== JSON.stringify(v2Config[key])) {
                configChanges.push(key)
            }
        }

        // Compare sections
        const v1SectionIds = new Set(v1.sections.map(s => s.id))
        const v2SectionIds = new Set(v2.sections.map(s => s.id))

        const sectionsAdded = v2.sections
            .filter(s => !v1SectionIds.has(s.id))
            .map(s => s.section_key)

        const sectionsRemoved = v1.sections
            .filter(s => !v2SectionIds.has(s.id))
            .map(s => s.section_key)

        const sectionsModified: string[] = []
        for (const s1 of v1.sections) {
            const s2 = v2.sections.find(s => s.id === s1.id)
            if (s2 && JSON.stringify(s1) !== JSON.stringify(s2)) {
                sectionsModified.push(s1.section_key)
            }
        }

        return {
            configChanges,
            sectionsAdded,
            sectionsRemoved,
            sectionsModified,
        }
    }, [state.versions])

    const markDirty = useCallback(() => {
        setState(prev => ({ ...prev, isDirty: true }))
    }, [])

    const markClean = useCallback(() => {
        setState(prev => ({ ...prev, isDirty: false }))
    }, [])

    const getVersion = useCallback((versionId: string): LandingPageVersion | undefined => {
        return state.versions.find(v => v.id === versionId)
    }, [state.versions])

    return {
        versions: state.versions,
        currentVersion: state.currentVersion,
        isDirty: state.isDirty,
        lastSaved: state.lastSaved,
        saveVersion,
        restoreVersion,
        deleteVersion,
        compareVersions,
        markDirty,
        markClean,
        getVersion,
    }
}

/**
 * Format version date for display
 */
export function formatVersionDate(dateString: string, locale = 'ar-SA'): string {
    const date = new Date(dateString)
    return new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

/**
 * Get relative time string (e.g., "5 minutes ago")
 */
export function getRelativeTime(dateString: string, locale = 'ar-SA'): string {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })

    if (diffMins < 1) return locale.startsWith('ar') ? '\u0627\u0644\u0622\u0646' : 'Just now'
    if (diffMins < 60) return rtf.format(-diffMins, 'minute')
    if (diffHours < 24) return rtf.format(-diffHours, 'hour')
    if (diffDays < 30) return rtf.format(-diffDays, 'day')

    return formatVersionDate(dateString, locale)
}
