import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import type { DatasetName } from '@/types/api'

export type ThemePreference = 'dark' | 'light' | 'system'

export interface Preferences {
  theme: ThemePreference
  pageSize: number
  chartAnimations: boolean
  chartGrid: boolean
  sidebarCollapsed: boolean
  dataset: DatasetName | null // null = server default
  lastSeenEventId: number
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'dark',
  pageSize: 25,
  chartAnimations: true,
  chartGrid: true,
  sidebarCollapsed: false,
  dataset: null,
  lastSeenEventId: 0,
}

export const STORAGE_KEY = 'fraudguard.preferences'

function load(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_PREFERENCES
    const parsed = JSON.parse(raw) as Partial<Preferences>
    return { ...DEFAULT_PREFERENCES, ...parsed }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

interface PreferencesContextValue {
  prefs: Preferences
  setPref: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void
  reset: () => void
  resolvedTheme: 'dark' | 'light'
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null)

function systemDark() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(load)
  const [sysDark, setSysDark] = useState<boolean>(systemDark)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const fn = (e: MediaQueryListEvent) => setSysDark(e.matches)
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [])

  const resolvedTheme: 'dark' | 'light' =
    prefs.theme === 'system' ? (sysDark ? 'dark' : 'light') : prefs.theme

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
  }, [resolvedTheme])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      /* storage may be unavailable (private mode) */
    }
  }, [prefs])

  const setPref = useCallback(<K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setPrefs((p) => ({ ...p, [key]: value }))
  }, [])

  const reset = useCallback(() => setPrefs(DEFAULT_PREFERENCES), [])

  const value = useMemo(
    () => ({ prefs, setPref, reset, resolvedTheme }),
    [prefs, setPref, reset, resolvedTheme],
  )
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used inside PreferencesProvider')
  return ctx
}
