"use client"

import { useState } from "react"

type Draft = { text: string; file: File | null }
const empty: Draft = { text: "", file: null }

// Keep drafts in this session only. A slow send can complete after switching rooms.
export function useChatDraft(room?: string) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const draft = (room && drafts[room]) || empty
  function update(change: Partial<Draft>) {
    if (!room) return
    setDrafts(prev => ({ ...prev, [room]: { ...(prev[room] || empty), ...change } }))
  }
  function sent() {
    if (!room) return
    setDrafts(prev => {
      if (prev[room] !== draft) return prev
      const next = { ...prev }
      delete next[room]
      return next
    })
  }
  return {
    messageInput: draft.text,
    attachedFile: draft.file,
    setMessageInput: (text: string) => update({ text }),
    setAttachedFile: (file: File | null) => update({ file }),
    sent,
  }
}
