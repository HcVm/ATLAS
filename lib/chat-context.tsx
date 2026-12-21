"use client"

import type React from "react"
import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react"
import { supabase } from "./supabase"
import { useAuth } from "./auth-context"
import type { RealtimeChannel } from "@supabase/supabase-js"

export interface ChatMessage {
  id: string
  conversation_id: string
  sender_id: string
  content: string
  message_type: string
  file_url?: string
  file_name?: string
  is_edited: boolean
  created_at: string
  expires_at: string
  sender?: {
    id: string
    full_name: string
    avatar_url?: string
    email: string
  }
}

export interface ChatParticipant {
  user_id: string
  full_name: string
  avatar_url?: string
  email: string
  company_id?: string
  company_name?: string
  company_code?: string
  company_color?: string
}

export interface ChatConversation {
  id: string
  name?: string
  is_group: boolean
  company_id?: string
  created_by?: string
  created_at: string
  last_message_at: string
  participants: ChatParticipant[]
  unread_count?: number
  last_message?: ChatMessage
}

export interface UserPresence {
  user_id: string
  is_online: boolean
  last_seen: string
  status: string
}

interface ChatContextType {
  conversations: ChatConversation[]
  currentConversation: ChatConversation | null
  messages: ChatMessage[]
  onlineUsers: Map<string, UserPresence>
  isLoading: boolean
  isChatOpen: boolean
  isWidgetVisible: boolean
  unreadTotal: number
  setIsChatOpen: (open: boolean) => void
  setIsWidgetVisible: (visible: boolean) => void
  selectConversation: (conversation: ChatConversation | null) => void
  sendMessage: (content: string, messageType?: string, file?: File) => Promise<void>
  createConversation: (participantIds: string[], name?: string) => Promise<ChatConversation | null>
  hasOlderMessages: boolean
  loadMoreMessages: () => Promise<void>
  markAsRead: (conversationId: string) => Promise<void>
  refreshConversations: () => Promise<void>
  searchUsers: (query: string) => Promise<ChatParticipant[]>
  updateConversationName: (conversationId: string, name: string) => Promise<void>
  getAllUsers: () => Promise<ChatParticipant[]>
  deleteConversation: (conversationId: string) => Promise<boolean>
}

const ChatContext = createContext<ChatContextType | undefined>(undefined)

export function useChat() {
  const context = useContext(ChatContext)
  if (context === undefined) {
    throw new Error("useChat must be used within a ChatProvider")
  }
  return context
}

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  return <SessionChat key={user?.id}>{children}</SessionChat>
}

function SessionChat({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [conversations, setConversations] = useState<ChatConversation[]>([])
  const [currentConversation, setCurrentConversation] = useState<ChatConversation | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [onlineUsers, setOnlineUsers] = useState<Map<string, UserPresence>>(new Map())
  const [isLoading, setIsLoading] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(false)
  const [isWidgetVisible, setIsWidgetVisible] = useState(true)
  const unreadTotal = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0)
  const [hasOlderMessages, setHasOlderMessages] = useState(false)
  const inboxRequest = useRef<AbortController | null>(null)
  const historySnapshot = useRef<ChatMessage[]>([])
  useEffect(() => { historySnapshot.current = messages }, [messages])
  const historyRequest = useRef<AbortController | null>(null)
  const seenEvents = useRef(new Set<string>())
  useEffect(() => () => {
    inboxRequest.current?.abort()
    historyRequest.current?.abort()
  }, [])

  const channelRef = useRef<RealtimeChannel | null>(null)
  const presenceChannelRef = useRef<RealtimeChannel | null>(null)
  const currentConversationRef = useRef<ChatConversation | null>(null)
  const isChatOpenRef = useRef(false)
  const conversationsRef = useRef<ChatConversation[]>([])
  const notificationAudioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    notificationAudioRef.current = new Audio("/sounds/notification.mp3")
    notificationAudioRef.current.volume = 0.5
  }, [])

  const playNotificationSound = useCallback(() => {
    if (notificationAudioRef.current) {
      notificationAudioRef.current.currentTime = 0
      notificationAudioRef.current.play().catch((error) => {
        console.log("Error playing notification sound:", error)
      })
    }
  }, [])

  useEffect(() => {
    currentConversationRef.current = currentConversation
  }, [currentConversation])

  useEffect(() => {
    isChatOpenRef.current = isChatOpen
  }, [isChatOpen])

  useEffect(() => {
    conversationsRef.current = conversations
  }, [conversations])

  const notified = useRef(new Set<string>())
  const notifyNew = useCallback((messages: ChatMessage[]) => {
    let play = false
    for (const message of messages) {
      if (message.sender_id === user?.id || notified.current.has(message.id)) continue
      notified.current.add(message.id)
      if (notified.current.size > 500) notified.current.delete(notified.current.values().next().value!)
      play = true
    }
    if (play) playNotificationSound()
  }, [user?.id, playNotificationSound])

  const loadConversations = useCallback(async (recovering = false) => {
    if (!user) return
    inboxRequest.current?.abort()
    const request = new AbortController()
    inboxRequest.current = request
    try {
      setIsLoading(true)
      const response = await fetch("/api/chat/conversations", { signal: request.signal })
      if (!response.ok) throw new Error("Failed to load conversations")
      const { conversations: data } = await response.json()
      if (request.signal.aborted) return
      const inbox: ChatConversation[] = data ?? []
      if (recovering) {
        const previous = new Map(conversationsRef.current.map(c => [c.id, c]))
        // Un único aviso por lote, aunque también se reanude el canal en tiempo real.
        notifyNew(inbox.flatMap(c => {
          const last = c.last_message
          return c.unread_count && last && last.id !== previous.get(c.id)?.last_message?.id ? [last] : []
        }))
      }
      conversationsRef.current = inbox
      setConversations(inbox)
    } catch (error) {
      if (!request.signal.aborted) console.error("Error loading conversations:", error)
    } finally {
      if (!request.signal.aborted) setIsLoading(false)
    }
  }, [user?.id, notifyNew])

  const loadMessages = useCallback(async (conversationId: string, offset = 0, reconnect = false) => {
    if (offset && historyRequest.current) return false
    historyRequest.current?.abort()
    const request = new AbortController()
    historyRequest.current = request
    const before = reconnect ? new Set(historySnapshot.current.map(m => m.id)) : null
    try {
      const response = await fetch(`/api/chat/messages?conversation_id=${conversationId}&offset=${offset}&limit=50&newest=1`,
        { signal: request.signal })
      if (!response.ok) throw new Error("Failed to load messages")
      const { messages: rows }: { messages: ChatMessage[] } = await response.json()
      if (request.signal.aborted || currentConversationRef.current?.id !== conversationId) return false
      // Keep older pages if the new window overlaps. A long disconnect requires
      // restarting pagination, otherwise the offset would skip the gap.
      if (before) {
        const overlap = rows.some(row => before.has(row.id))
        setHasOlderMessages(hadMore => rows.length === 50 && (!overlap || hadMore))
        setMessages(prev => {
          const ids = new Set(rows.map(row => row.id))
          const older = overlap && rows.length === 50 ? prev.filter(m => before.has(m.id) && !ids.has(m.id)) : []
          const live = prev.filter(m => !before.has(m.id) && !ids.has(m.id))
          return [...older, ...rows, ...live]
        })
        return true
      }
      setHasOlderMessages(rows.length === 50)
      setMessages(prev => {
        const ids = new Set(prev.map(m => m.id))
        return [...rows.filter(m => !ids.has(m.id)), ...prev]
      })
      return true
    } catch (error) {
      if (!request.signal.aborted) console.error("Error loading messages:", error)
      return false
    } finally {
      if (historyRequest.current === request) historyRequest.current = null
    }
  }, [])

  const markAsRead = useCallback(
    async (conversationId: string) => {
      if (!user) return

      try {
        const response = await fetch("/api/chat/conversations/mark-read", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ conversation_id: conversationId }),
        })

        if (!response.ok) {
          throw new Error("Failed to mark as read")
        }

        setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, unread_count: 0 } : c)))

      } catch (error) {
        console.error("Error marking as read:", error)
      }
    },
    [user?.id],
  )

  useEffect(() => {
    const syncRead = () => {
      const active = currentConversationRef.current
      if (!active || document.hidden || (!isChatOpen && window.location.pathname !== "/chat")) return
      if (conversationsRef.current.some(c => c.id === active.id && c.unread_count)) void markAsRead(active.id)
    }
    syncRead()
    document.addEventListener("visibilitychange", syncRead)
    return () => document.removeEventListener("visibilitychange", syncRead)
  }, [isChatOpen, markAsRead])

  const selectConversation = useCallback(
    async (conversation: ChatConversation | null) => {
      historyRequest.current?.abort()
      currentConversationRef.current = conversation
      setCurrentConversation(conversation)
      setHasOlderMessages(false)
      setMessages([])
      if (conversation && await loadMessages(conversation.id)) await markAsRead(conversation.id)
    },
    [loadMessages, markAsRead],
  )

  const sendMessage = useCallback(
    async (content: string, messageType = "text", file?: File) => {
      if (!user || !currentConversation) return

      try {
        let fileUrl: string | undefined
        let fileName: string | undefined

        if (file) {
          const formData = new FormData()
          formData.append("file", file)
          formData.append("conversationId", currentConversation.id)

          const uploadResponse = await fetch("/api/chat/upload", {
            method: "POST",
            body: formData,
          })

          if (!uploadResponse.ok) {
            const errorData = await uploadResponse.json()
            throw new Error(errorData.error || "Error al subir archivo")
          }

          const uploadData = await uploadResponse.json()
          fileUrl = uploadData.url
          fileName = uploadData.name

          if (file.type.startsWith("image/")) {
            messageType = "image"
          } else {
            messageType = "file"
          }
        }

        const messageData: any = {
          conversation_id: currentConversation.id,
          sender_id: user.id,
          content: content.trim() || fileName || "Archivo adjunto",
          message_type: messageType,
        }

        if (fileUrl) {
          messageData.file_url = fileUrl
          messageData.file_name = fileName
        }

        const { error } = await supabase.from("chat_messages").insert(messageData)

        if (error) throw error
      } catch (error) {
        console.error("Error sending message:", error)
        throw error
      }
    },
    [user, currentConversation],
  )

  const createConversation = useCallback(
    async (participantIds: string[], name?: string): Promise<ChatConversation | null> => {
      if (!user) return null

      try {
        if (participantIds.length === 1) {
          const existingConv = conversations.find(
            (c) =>
              !c.is_group && c.participants.length === 2 && c.participants.some((p) => p.user_id === participantIds[0]),
          )
          if (existingConv) {
            console.log("[v0] Found existing 1:1 conversation in cache:", existingConv.id)
            return existingConv
          }
        }

        console.log("[v0] Creating conversation via API with participants:", participantIds)

        const response = await fetch("/api/chat/conversations", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            participant_ids: participantIds,
            name: name || null,
          }),
        })

        if (!response.ok) {
          const errorData = await response.json()
          console.error("[v0] API error:", errorData)
          throw new Error(errorData.error || "Error al crear conversación")
        }

        const { conversation, existing } = await response.json()

        console.log("[v0] API returned conversation:", conversation.id, "existing:", existing)

        await loadConversations()
        const match = conversationsRef.current.find(c => c.id === conversation.id)
        if (match) return match
        await loadConversations()
        return conversationsRef.current.find(c => c.id === conversation.id) ?? null
      } catch (error) {
        console.error("[v0] Error creating conversation:", error)
        return null
      }
    },
    [user, conversations, loadConversations],
  )

  const loadMoreMessages = useCallback(async () => {
    if (!currentConversation) return
    await loadMessages(currentConversation.id, messages.length)
  }, [currentConversation, messages.length, loadMessages])

  const searchUsers = useCallback(
    async (query: string): Promise<ChatParticipant[]> => {
      if (!user || !query.trim()) return []

      try {
        const response = await fetch(`/api/chat/users/search?q=${encodeURIComponent(query)}`)

        if (!response.ok) {
          throw new Error("Failed to search users")
        }

        const { users } = await response.json()

        return (users || []).map((u: any) => ({
          user_id: u.id,
          full_name: u.full_name,
          avatar_url: u.avatar_url,
          email: u.email,
          company_id: u.company_id,
          company_name: u.companies?.name,
          company_code: u.companies?.code,
          company_color: u.companies?.color,
        }))
      } catch (error) {
        console.error("Error searching users:", error)
        return []
      }
    },
    [user],
  )

  const updatePresence = useCallback(
    async (isOnline: boolean) => {
      if (!user) return

      try {
        const response = await fetch("/api/chat/presence", {
          keepalive: !isOnline,
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ is_online: isOnline }),
        })
        if (!response.ok) throw new Error("No se pudo actualizar la presencia")
      } catch (error) {
        console.error("Error updating presence:", error)
      }
    },
    [user?.id],
  )

  const updateConversationName = useCallback(
    async (conversationId: string, name: string) => {
      if (!user) return

      try {
        const response = await fetch(`/api/chat/conversations/${conversationId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name }),
        })

        if (!response.ok) {
          throw new Error("Failed to update conversation name")
        }

        setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, name } : c)))
        if (currentConversation?.id === conversationId) {
          setCurrentConversation((prev) => (prev ? { ...prev, name } : null))
        }
      } catch (error) {
        console.error("Error updating conversation name:", error)
        throw error
      }
    },
    [user, currentConversation],
  )

  const getAllUsers = useCallback(async (): Promise<ChatParticipant[]> => {
    if (!user) return []

    try {
      const response = await fetch("/api/chat/users/all")

      if (!response.ok) {
        throw new Error("Failed to load users")
      }

      const { users } = await response.json()

      return (users || []).map((u: any) => ({
        user_id: u.id,
        full_name: u.full_name,
        avatar_url: u.avatar_url,
        email: u.email,
        company_id: u.company_id,
        company_name: u.companies?.name,
        company_code: u.companies?.code,
        company_color: u.companies?.color,
      }))
    } catch (error) {
      console.error("Error loading all users:", error)
      return []
    }
  }, [user])

  const deleteConversation = useCallback(
    async (conversationId: string): Promise<boolean> => {
      if (!user) return false

      try {
        const response = await fetch(`/api/chat/conversations/${conversationId}`, {
          method: "DELETE",
        })

        if (!response.ok) {
          throw new Error("Failed to delete conversation")
        }

        const { permanently_deleted } = await response.json()

        setConversations((prev) => prev.filter((c) => c.id !== conversationId))



        if (currentConversation?.id === conversationId) {
          await selectConversation(null)
        }

        return permanently_deleted
      } catch (error) {
        console.error("Error deleting conversation:", error)
        throw error
      }
    },
    [user, currentConversation, selectConversation],
  )

  useEffect(() => {
    if (!user) return

    let disconnected = false
    let disposed = false
    const recover = async () => {
      if (disposed) return
      const room = currentConversationRef.current?.id
      void updatePresence(!document.hidden)
      const inbox = loadConversations(true)
      if (!room) return
      const [loaded] = await Promise.all([loadMessages(room, 0, true), inbox])
      if (!loaded) return
      if (!disposed && currentConversationRef.current?.id === room && !document.hidden &&
          (isChatOpenRef.current || window.location.pathname === "/chat")) {
        await markAsRead(room)
      }
    }
    window.addEventListener?.("online", recover)

    const participantsChannel = supabase
      .channel(`chat_participants_${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_participants",
          filter: `user_id=eq.${user.id}`,
        },
        async (payload) => {
          await loadConversations()
        },
      )
      .subscribe()

    channelRef.current = supabase
      .channel(`chat_messages_${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
        },
        async (payload) => {
          const newMessage = payload.new as ChatMessage

          const seen = seenEvents.current
          if (seen.has(newMessage.id)) return
          seen.add(newMessage.id)
          if (seen.size > 500) seen.delete(seen.values().next().value!)
          const conversation = conversationsRef.current.find(c => c.id === newMessage.conversation_id)
          if (!conversation) {
            await loadConversations(true)
            return
          }
          const incoming = newMessage.sender_id !== user.id
          if (incoming) notifyNew([newMessage])
          const participant = conversation.participants?.find(p => p.user_id === newMessage.sender_id)
          const message: ChatMessage = {
            ...newMessage,
            sender: participant && { ...participant, id: participant.user_id },
          }
          const selected = currentConversationRef.current?.id === conversation.id
          const visible = selected && !document.hidden && (isChatOpenRef.current || window.location.pathname === "/chat")
          if (selected) {
            setMessages(prev => prev.some(m => m.id === message.id) ? prev : [...prev, message])
          }
          setConversations(prev => prev.map(c => {
            if (c.id !== conversation.id || c.last_message?.id === message.id) return c
            return {
              ...c, last_message_at: message.created_at, last_message: message,
              unread_count: (c.unread_count || 0) + (incoming && !visible ? 1 : 0),
            }
          }).sort((a, b) => Date.parse(b.last_message_at) - Date.parse(a.last_message_at)))
          if (visible && incoming) await markAsRead(conversation.id)
        },
      )
      .subscribe(status => {
        if (status === "SUBSCRIBED") {
          if (disconnected) void recover()
          disconnected = false
        } else {
          disconnected = true
        }
      })

    const presenceChannel = supabase
      .channel("online_users")
      .on("presence", { event: "sync" }, () => {
        if (disposed) return
        const state = presenceChannel.presenceState()
        if (state) {
          const newOnlineUsers = new Map<string, UserPresence>()
          Object.values(state).forEach((presences: any) => {
            presences.forEach((presence: any) => {
              newOnlineUsers.set(presence.user_id, {
                user_id: presence.user_id,
                is_online: true,
                last_seen: new Date().toISOString(),
                status: presence.status || "available",
              })
            })
          })
          setOnlineUsers(newOnlineUsers)
        }
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          if (disposed || document.hidden) return
          await presenceChannel.track({
            user_id: user.id,
            status: "available",
          })
        }
      })

    presenceChannelRef.current = presenceChannel
    loadConversations()

    updatePresence(!document.hidden)

    return () => {
      disposed = true
      window.removeEventListener?.("online", recover)
      participantsChannel?.unsubscribe()
      channelRef.current?.unsubscribe()
      presenceChannel.unsubscribe()
      updatePresence(false)
    }
  }, [user?.id, loadConversations, loadMessages, updatePresence, markAsRead, notifyNew])

  useEffect(() => {
    const handleVisibilityChange = () => {
      const presence = presenceChannelRef.current
      if (document.hidden) void presence?.untrack()
      else if (user) void presence?.track({ user_id: user.id, status: "available" })
      updatePresence(!document.hidden)
    }

    // Renovar solo pestañas visibles. La API descarta sesiones sin señal durante tres minutos.
    const heartbeat = window.setInterval?.(() => {
      if (!document.hidden) void updatePresence(true)
    }, 60_000)
    const leave = () => { void updatePresence(false) }
    window.addEventListener?.("pagehide", leave)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      window.clearInterval?.(heartbeat)
      window.removeEventListener?.("pagehide", leave)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [updatePresence, user?.id])

  const value: ChatContextType = {
    conversations,
    currentConversation,
    messages,
    onlineUsers,
    isLoading,
    isChatOpen,
    isWidgetVisible,
    unreadTotal,
    setIsChatOpen,
    setIsWidgetVisible,
    selectConversation,
    sendMessage,
    createConversation,
    hasOlderMessages,
    loadMoreMessages,
    markAsRead,
    refreshConversations: loadConversations,
    searchUsers,
    updateConversationName,
    getAllUsers,
    deleteConversation,
  }

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}
