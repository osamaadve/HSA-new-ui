'use client'

import { useEffect, useState, useCallback, useRef } from 'react'

// =====================================================
// Browser Notifications Hook
// =====================================================
// Provides browser push notification functionality for
// real-time alerts when the user is not focused on the tab.
//
// Features:
//   - Permission management
//   - Click handlers for notifications
//   - Sound alerts (optional)
//   - Focus detection (don't notify if tab is focused)
// =====================================================

export interface BrowserNotificationOptions {
  body?: string
  icon?: string
  tag?: string
  requireInteraction?: boolean
  silent?: boolean
  data?: Record<string, unknown>
  onClick?: () => void
}

export interface UseBrowserNotificationsOptions {
  defaultIcon?: string
  soundUrl?: string
  onlyWhenHidden?: boolean
}

export interface UseBrowserNotificationsResult {
  hasPermission: boolean
  permissionState: NotificationPermission | 'unsupported'
  requestPermission: () => Promise<boolean>
  notify: (title: string, body?: string, options?: BrowserNotificationOptions) => Notification | null
  playSound: () => void
  isSupported: boolean
}

export function useBrowserNotifications(
  options: UseBrowserNotificationsOptions = {}
): UseBrowserNotificationsResult {
  const { defaultIcon = '/icon-192x192.png', soundUrl, onlyWhenHidden = true } = options

  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  )

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const isHiddenRef = useRef(false)

  // Check if notifications are supported
  const isSupported = typeof window !== 'undefined' && 'Notification' in window

  // Track document visibility
  useEffect(() => {
    if (typeof document === 'undefined') return

    const handleVisibilityChange = () => {
      isHiddenRef.current = document.hidden
    }

    isHiddenRef.current = document.hidden
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  // Initialize audio element for notification sounds
  useEffect(() => {
    if (soundUrl && typeof window !== 'undefined') {
      audioRef.current = new Audio(soundUrl)
      audioRef.current.volume = 0.5
    }

    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [soundUrl])

  // Update permission state when it changes externally
  useEffect(() => {
    if (!isSupported) return

    // Check permission on mount
    setPermissionState(Notification.permission)

    // Some browsers support permission change events
    if ('permissions' in navigator) {
      navigator.permissions.query({ name: 'notifications' as PermissionName }).then((status) => {
        status.onchange = () => {
          setPermissionState(Notification.permission)
        }
      }).catch(() => {
        // Permission query not supported, ignore
      })
    }
  }, [isSupported])

  // Request notification permission
  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!isSupported) {
      console.warn('Browser notifications not supported')
      return false
    }

    if (Notification.permission === 'granted') {
      return true
    }

    if (Notification.permission === 'denied') {
      console.warn('Notification permission was denied')
      return false
    }

    try {
      const permission = await Notification.requestPermission()
      setPermissionState(permission)
      return permission === 'granted'
    } catch (error) {
      console.error('Error requesting notification permission:', error)
      return false
    }
  }, [isSupported])

  // Play notification sound
  const playSound = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0
      audioRef.current.play().catch(() => {
        // Audio play failed, likely due to autoplay policy
      })
    }
  }, [])

  // Show a notification
  const notify = useCallback(
    (
      title: string,
      body?: string,
      notificationOptions?: BrowserNotificationOptions
    ): Notification | null => {
      if (!isSupported) {
        console.warn('Browser notifications not supported')
        return null
      }

      if (Notification.permission !== 'granted') {
        console.warn('Notification permission not granted')
        return null
      }

      // Skip if tab is visible and onlyWhenHidden is true
      if (onlyWhenHidden && !isHiddenRef.current) {
        return null
      }

      try {
        const notification = new Notification(title, {
          body: body || notificationOptions?.body,
          icon: notificationOptions?.icon || defaultIcon,
          tag: notificationOptions?.tag,
          requireInteraction: notificationOptions?.requireInteraction,
          silent: notificationOptions?.silent,
          data: notificationOptions?.data,
        })

        // Handle click
        if (notificationOptions?.onClick) {
          notification.onclick = () => {
            notificationOptions.onClick?.()
            notification.close()
            // Focus the window
            window.focus()
          }
        } else {
          notification.onclick = () => {
            notification.close()
            window.focus()
          }
        }

        // Play sound if not silent
        if (!notificationOptions?.silent && soundUrl) {
          playSound()
        }

        return notification
      } catch (error) {
        console.error('Error showing notification:', error)
        return null
      }
    },
    [isSupported, onlyWhenHidden, defaultIcon, soundUrl, playSound]
  )

  return {
    hasPermission: permissionState === 'granted',
    permissionState,
    requestPermission,
    notify,
    playSound,
    isSupported,
  }
}

// =====================================================
// Notification Permission Button Component Hook
// =====================================================

export interface UseNotificationPermissionButtonResult {
  shouldShow: boolean
  buttonText: string
  buttonVariant: 'default' | 'secondary' | 'outline'
  onClick: () => void
  isLoading: boolean
}

export function useNotificationPermissionButton(): UseNotificationPermissionButtonResult {
  const { permissionState, requestPermission, isSupported } = useBrowserNotifications()
  const [isLoading, setIsLoading] = useState(false)

  const handleClick = useCallback(async () => {
    setIsLoading(true)
    await requestPermission()
    setIsLoading(false)
  }, [requestPermission])

  // Determine if button should be shown
  const shouldShow = isSupported && permissionState !== 'granted' && permissionState !== 'denied'

  // Button text based on state
  let buttonText = 'تفعيل الإشعارات'
  let buttonVariant: 'default' | 'secondary' | 'outline' = 'default'

  if (permissionState === 'granted') {
    buttonText = 'الإشعارات مفعّلة ✓'
    buttonVariant = 'secondary'
  } else if (permissionState === 'denied') {
    buttonText = 'الإشعارات محظورة'
    buttonVariant = 'outline'
  } else if (!isSupported) {
    buttonText = 'غير مدعوم'
    buttonVariant = 'outline'
  }

  return {
    shouldShow,
    buttonText,
    buttonVariant,
    onClick: handleClick,
    isLoading,
  }
}

export default useBrowserNotifications
