"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000

export interface StoredDraft<T> {
  updatedAt: number
  data: T
}

export function buildDraftKey(
  formKey: string,
  userId?: string | null,
  companyId?: string | null,
): string {
  const userPart = userId ? String(userId).trim() : "anon"
  const companyPart = companyId ? String(companyId).trim() : "global"
  return `atlas:draft:${formKey}:${userPart}:${companyPart}`
}

export function readDraft<T>(key: string, now: number = Date.now()): StoredDraft<T> | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredDraft<T>>
    if (!parsed || typeof parsed !== "object" || typeof parsed.updatedAt !== "number" || !("data" in parsed)) {
      window.localStorage.removeItem(key)
      return null
    }
    if (now - parsed.updatedAt > DRAFT_TTL_MS || parsed.updatedAt > now + 60_000) {
      window.localStorage.removeItem(key)
      return null
    }
    return {
      updatedAt: parsed.updatedAt,
      data: parsed.data as T,
    }
  } catch {
    return null
  }
}

export function writeDraft<T>(key: string, data: T, now: number = Date.now()): boolean {
  if (typeof window === "undefined") return false
  try {
    const payload: StoredDraft<T> = { updatedAt: now, data }
    window.localStorage.setItem(key, JSON.stringify(payload))
    return true
  } catch {
    return false
  }
}

export function clearDraft(key: string): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export interface UseFormDraftOptions {
  formKey: string
  userId?: string | null
  companyId?: string | null
  enabled?: boolean
}

export interface UseFormDraftResult<T> {
  draftKey: string
  restoredDraft: T | null
  restoredAt: number | null
  hasRestoredDraft: boolean
  saveDraft: (data: T) => void
  discardDraft: () => void
  clearSavedDraft: () => void
}

export function useFormDraft<T>({
  formKey,
  userId,
  companyId,
  enabled = true,
}: UseFormDraftOptions): UseFormDraftResult<T> {
  const draftKey = useMemo(
    () => buildDraftKey(formKey, userId, companyId),
    [formKey, userId, companyId],
  )
  const loadedKeyRef = useRef<string | null>(null)
  const [restoredDraft, setRestoredDraft] = useState<T | null>(null)
  const [restoredAt, setRestoredAt] = useState<number | null>(null)
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false)

  useEffect(() => {
    if (!enabled || !userId || !companyId) {
      setRestoredDraft(null)
      setRestoredAt(null)
      setHasRestoredDraft(false)
      loadedKeyRef.current = null
      return
    }
    if (loadedKeyRef.current === draftKey) return
    loadedKeyRef.current = draftKey

    const stored = readDraft<T>(draftKey)
    if (stored) {
      setRestoredDraft(stored.data)
      setRestoredAt(stored.updatedAt)
      setHasRestoredDraft(true)
    } else {
      setRestoredDraft(null)
      setRestoredAt(null)
      setHasRestoredDraft(false)
    }
  }, [draftKey, enabled, userId, companyId])

  const saveDraft = useCallback(
    (data: T) => {
      if (!enabled || !userId || !companyId) return
      writeDraft(draftKey, data)
    },
    [draftKey, enabled, userId, companyId],
  )

  const clearSavedDraft = useCallback(() => {
    clearDraft(draftKey)
    setRestoredDraft(null)
    setRestoredAt(null)
    setHasRestoredDraft(false)
  }, [draftKey])

  const discardDraft = clearSavedDraft

  return {
    draftKey,
    restoredDraft,
    restoredAt,
    hasRestoredDraft,
    saveDraft,
    discardDraft,
    clearSavedDraft,
  }
}
