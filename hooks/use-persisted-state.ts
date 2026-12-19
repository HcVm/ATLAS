"use client"

import { useState, useEffect, useCallback, type Dispatch, type SetStateAction } from "react"

export function buildStorageKey(
  scope: string,
  userId?: string | null,
  companyId?: string | null,
): string {
  const userPart = userId ? String(userId).trim() : "anon"
  const companyPart = companyId ? String(companyId).trim() : "global"
  return `atlas:pref:${scope}:${userPart}:${companyPart}`
}

export function readPersistedValue<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writePersistedValue<T>(key: string, value: T): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function usePersistedState<T>(
  scope: string,
  fallback: T,
  userId?: string | null,
  companyId?: string | null,
): [T, Dispatch<SetStateAction<T>>, () => void] {
  const key = buildStorageKey(scope, userId, companyId)
  const [value, setValue] = useState<T>(() => readPersistedValue(key, fallback))

  useEffect(() => {
    setValue(readPersistedValue(key, fallback))
  }, [key])

  const updateValue: Dispatch<SetStateAction<T>> = useCallback(
    (next) => {
      setValue((prev) => {
        const resolved = typeof next === "function" ? (next as (prevState: T) => T)(prev) : next
        writePersistedValue(key, resolved)
        return resolved
      })
    },
    [key],
  )

  const reset = useCallback(() => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(key)
      } catch {
        // Ignore storage errors
      }
    }
    setValue(fallback)
  }, [key, fallback])

  return [value, updateValue, reset]
}
