"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { Bell } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { getUnreadNotificationsCount } from "@/lib/notifications"
import { NotificationDropdown } from "./notification-dropdown"
import { supabase } from "@/lib/supabase"

export function NotificationBadge() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const userId = user?.id
  const companyId = user?.role === "admin" ? selectedCompany?.id : undefined
  const scope = JSON.stringify([userId, companyId])
  const [count, setCount] = useState({ scope, value: 0 })
  const unreadCount = count.scope === scope ? count.value : 0
  const setUnreadCount = useCallback((value: number) => setCount({ scope, value }), [scope])
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [revision, setRevision] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const invalidate = useCallback(() => {
    if (timer.current) return
    timer.current = setTimeout(() => {
      timer.current = undefined
      setRevision(n => n + 1)
    }, 180)
  }, [])

  useEffect(() => {
    if (!userId) return
    const channel = supabase.channel("notifications-changes-" + userId)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "notifications", filter: "user_id=eq." + userId,
      }, invalidate)
      .subscribe()
    const sync = () => { if (!document.hidden) invalidate() }
    document.addEventListener("visibilitychange", sync)
    window.addEventListener("online", sync)
    const interval = setInterval(sync, 30000)
    return () => {
      clearInterval(interval)
      clearTimeout(timer.current)
      timer.current = undefined
      document.removeEventListener("visibilitychange", sync)
      window.removeEventListener("online", sync)
      supabase.removeChannel(channel)
    }
  }, [userId, invalidate])

  useEffect(() => {
    if (!userId || isDropdownOpen) return
    let current = true
    getUnreadNotificationsCount(userId, companyId).then(value => {
      if (current) setUnreadCount(value)
    })
    return () => { current = false }
  }, [userId, companyId, revision, isDropdownOpen, setUnreadCount])

  return (
    <DropdownMenu onOpenChange={setIsDropdownOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-slate-600 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800"
        >
          <Bell className="h-5 w-5 text-slate-600 dark:text-slate-400" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs bg-red-500 text-white animate-pulse"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80 sm:w-96 p-0" align="end">
        {isDropdownOpen && <NotificationDropdown key={scope} revision={revision} invalidate={invalidate} onCountChange={setUnreadCount} />}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
