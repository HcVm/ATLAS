"use client"

import { useCallback, useEffect, useRef } from "react"

// Each independent list owns its cancellation scope. Never cancel mutations.
export function useLatestRead() {
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  return useCallback(() => {
    active.current?.abort()
    active.current = new AbortController()
    return active.current.signal
  }, [])
}
