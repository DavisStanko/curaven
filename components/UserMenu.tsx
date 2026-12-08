// cuRaven: a live chat application.
// Copyright (C) 2026 Davis Stanko (https://davisstanko.com)
// License: GPL-3.0-only (see LICENSE.md).
'use client'

import { useState } from 'react'
import { useAuth } from '@/components/AuthProvider'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { LogOut, Pencil, Check, X, User } from 'lucide-react'
import { toast } from 'sonner'
import { containsProfanity } from '@/lib/profanity'
import { stringToColor } from '@/lib/utils'

export function UserMenu() {
  const {
    user,
    username,
    setUsername,
    blockedUsers,
    unblockUser,
    userMenuOpen,
    setUserMenuOpen,
    signOut,
  } = useAuth()
  const supabase = createClient()
  const [isEditing, setIsEditing] = useState(false)
  const [editValue, setEditValue] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const hasUsername = Boolean(username)
  const displayName = username || 'Set Name'
  const showInput = isEditing || !hasUsername

  const handleOpenChange = (open: boolean) => {
    setUserMenuOpen(open)
    if (open && !username) {
      setEditValue('')
      setIsEditing(true)
    } else if (!open) {
      setIsEditing(false)
      setEditValue('')
    }
  }

  const handleStartEditing = () => {
    setEditValue(username || '')
    setIsEditing(true)
  }

  const handleCancel = () => {
    setIsEditing(false)
    setEditValue('')
    if (!hasUsername) {
      setUserMenuOpen(false)
    }
  }

  const handleSave = async () => {
    const trimmed = editValue.trim()

    if (trimmed.length < 3) {
      toast.error('Display name must be at least 3 characters')
      return
    }

    if (trimmed === username) {
      setIsEditing(false)
      setEditValue('')
      return
    }

    if (containsProfanity(trimmed)) {
      toast.error('That username is not allowed')
      return
    }

    setIsSaving(true)

    const payload = {
      username: trimmed,
      updated_at: new Date().toISOString(),
    }

    const { data: updatedProfile, error: updateError } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', user!.id)
      .select('id')
      .maybeSingle()

    let saveError = updateError

    if (!saveError && !updatedProfile) {
      const { error: insertError } = await supabase
        .from('profiles')
        .insert({ id: user!.id, ...payload })
      saveError = insertError
    }

    if (saveError) {
      console.error('Error updating display name:', saveError)
      if (saveError.code === '23505') {
        toast.error('That display name is already taken')
      } else if (saveError.code === '23503') {
        toast.error('Your session is no longer valid. Please sign in again.')
        setUserMenuOpen(false)
        await supabase.auth.signOut({ scope: 'local' })
      } else if (saveError.code === '23514') {
        toast.error('Display name does not meet requirements')
      } else if (saveError.code === '42501') {
        toast.error('Permission denied updating display name (RLS policy)')
      } else {
        toast.error(
          saveError.message
            ? `Failed to update display name: ${saveError.message}`
            : 'Failed to update display name',
        )
      }
    } else {
      const previousName = username
      setUsername(trimmed)
      toast.success(previousName ? 'Display name updated!' : 'Display name set!')
      setIsEditing(false)
      setEditValue('')

      if (previousName) {
        const { data: existingMessage, error: messageCheckError } = await supabase
          .from('messages')
          .select('id')
          .eq('user_id', user!.id)
          .not('is_system_message', 'is', true)
          .limit(1)
          .maybeSingle()

        if (!messageCheckError && existingMessage) {
          await supabase.from('messages').insert({
            content: `${previousName} is now known as ${trimmed}`,
            user_id: user!.id,
            author_name: 'System',
            is_system_message: true,
          })
        }
      } else {
        setUserMenuOpen(false)
      }
    }

    setIsSaving(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSave()
    } else if (e.key === 'Escape') {
      if (hasUsername) {
        e.preventDefault()
        e.stopPropagation()
      }
      handleCancel()
    }
  }

  const handleUnblock = async (blockedId: string, blockedName: string) => {
    const ok = await unblockUser(blockedId)
    if (ok) {
      toast.success(`Unblocked ${blockedName}`)
    } else {
      toast.error('Failed to unblock user')
    }
  }

  if (!user) return null

  return (
    <Popover open={userMenuOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium transition-colors hover:bg-white/10"
          style={hasUsername ? { color: stringToColor(displayName) } : undefined}
        >
          <User className="h-3.5 w-3.5 text-white/60" />
          <span
            className={
              hasUsername
                ? 'max-w-[100px] truncate'
                : 'max-w-[100px] truncate text-white/80'
            }
          >
            {displayName}
          </span>
          {!hasUsername && (
            <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-64 border-white/10 bg-zinc-900/95 p-0 backdrop-blur-xl"
      >
        {/* Account section: display name and muted email caption */}
        <div className="border-b border-white/10 px-4 py-3">
          {showInput ? (
            <div className="flex items-center gap-1.5">
              <Input
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isSaving}
                autoFocus
                className="h-7 flex-1 border-white/15 bg-white/5 text-sm text-white placeholder:text-zinc-500 focus-visible:ring-0 focus-visible:ring-offset-0"
                placeholder={hasUsername ? 'Enter new name…' : 'Choose a name…'}
                maxLength={24}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={handleSave}
                disabled={isSaving}
                aria-label="Save display name"
                className="h-7 w-7 shrink-0 text-emerald-400 hover:bg-emerald-400/10 hover:text-emerald-300"
              >
                <Check className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={handleCancel}
                disabled={isSaving}
                aria-label="Cancel editing display name"
                className="h-7 w-7 shrink-0 text-white/40 hover:bg-white/10 hover:text-white/60"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleStartEditing}
              className="group -mx-1.5 -my-1 flex w-[calc(100%+0.75rem)] items-center justify-between gap-2 rounded-sm px-1.5 py-1 text-left transition-colors hover:bg-white/5"
            >
              <span
                className="truncate text-sm font-semibold"
                style={{ color: stringToColor(displayName) }}
              >
                {displayName}
              </span>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-white/40 transition-colors group-hover:text-white/70" />
            </button>
          )}

          {user.email && (
            <p className="mt-1 truncate text-xs text-white/40">
              {user.email}
            </p>
          )}
        </div>

        {/* Blocked users (only shown when non-empty) */}
        {blockedUsers.length > 0 && (
          <div className="border-b border-white/10 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-white/40">
              Blocked users
            </p>

            <ul className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
              {blockedUsers.map((blocked) => {
                const label = blocked.username || 'Unknown'
                return (
                  <li
                    key={blocked.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span
                      className="truncate text-xs font-medium"
                      style={{ color: stringToColor(label) }}
                    >
                      {label}
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => handleUnblock(blocked.id, label)}
                      className="h-6 shrink-0 px-2 text-xs text-white/60 hover:bg-white/10 hover:text-white"
                    >
                      Unblock
                    </Button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {/* Sign out */}
        <div className="px-2 py-1.5">
          <button
            type="button"
            onClick={signOut}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-red-400 transition-colors hover:bg-red-400/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
