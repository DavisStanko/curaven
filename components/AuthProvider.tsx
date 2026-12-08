// cuRaven: a live chat application.
// Copyright (C) 2026 Davis Stanko (https://davisstanko.com)
// License: GPL-3.0-only (see LICENSE.md).
'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { User, Session, isAuthApiError } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/client'

export type BlockedUser = {
  id: string
  username: string | null
}

type AuthContextType = {
  user: User | null
  session: Session | null
  loading: boolean
  username: string | null
  profileLoading: boolean
  setUsername: (username: string | null) => void
  blockedUsers: BlockedUser[]
  blockedUserIds: Set<string>
  blockUser: (blockedId: string, blockedUsername?: string | null) => Promise<boolean>
  unblockUser: (blockedId: string) => Promise<boolean>
  userMenuOpen: boolean
  setUserMenuOpen: (open: boolean) => void
  openNameSetup: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  username: null,
  profileLoading: false,
  setUsername: () => {},
  blockedUsers: [],
  blockedUserIds: new Set<string>(),
  blockUser: async () => false,
  unblockUser: async () => false,
  userMenuOpen: false,
  setUserMenuOpen: () => {},
  openNameSetup: () => {},
  signOut: async () => {},
})

export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [username, setUsername] = useState<string | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([])
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    let mounted = true

    const checkUser = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession()
        if (error) {
          console.error('Error fetching session:', error)
        }

        if (!session) {
          if (mounted) {
            setSession(null)
            setUser(null)
          }
          return
        }

        // Verify the cached JWT against Supabase Auth so deleted/revoked users
        // do not remain signed in with a stale local session.
        const { data: { user: verifiedUser }, error: userError } = await supabase.auth.getUser()
        const isInvalidSession =
          (!userError && !verifiedUser) ||
          (isAuthApiError(userError) &&
            (userError.status === 401 ||
              userError.status === 403 ||
              userError.status === 404))

        if (isInvalidSession) {
          await supabase.auth.signOut({ scope: 'local' })
          if (mounted) {
            setSession(null)
            setUser(null)
          }
          return
        }

        if (mounted) {
          setSession(session)
          setUser(verifiedUser ?? session.user)
        }
      } catch (error) {
        console.error('Unexpected error checking session:', error)
      } finally {
        if (mounted) {
          setLoading(false)
        }
      }
    }

    checkUser()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (mounted) {
          setSession(session)
          setUser(session?.user ?? null)
          setLoading(false)
        }
      }
    )

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [supabase])

  useEffect(() => {
    if (!user) {
      setUsername(null)
      setProfileLoading(false)
      setBlockedUsers([])
      setUserMenuOpen(false)
      return
    }

    let cancelled = false
    setProfileLoading(true)
    setBlockedUsers([])

    const fetchProfile = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle()

      if (cancelled) return

      if (error) {
        console.error('Error fetching profile:', error)
        setUsername(null)
      } else {
        setUsername(data?.username || null)
      }
      setProfileLoading(false)
    }

    const fetchBlockedUsers = async () => {
      const { data: blockRows, error: blocksError } = await supabase
        .from('user_blocks')
        .select('blocked_id, created_at')
        .eq('blocker_id', user.id)
        .order('created_at', { ascending: false })

      if (cancelled) return

      if (blocksError) {
        console.error('Error fetching blocked users:', blocksError)
        setBlockedUsers([])
        return
      }

      const blockedIds = (blockRows ?? []).map((row) => row.blocked_id)
      if (blockedIds.length === 0) {
        setBlockedUsers([])
        return
      }

      const { data: profileRows, error: profilesError } = await supabase
        .from('profiles')
        .select('id, username')
        .in('id', blockedIds)

      if (cancelled) return

      if (profilesError) {
        console.error('Error fetching blocked user profiles:', profilesError)
      }

      const usernameById = new Map(
        (profileRows ?? []).map((profile) => [profile.id, profile.username ?? null]),
      )

      setBlockedUsers(
        blockedIds.map((id) => ({
          id,
          username: usernameById.get(id) ?? null,
        })),
      )
    }

    fetchProfile()
    fetchBlockedUsers()

    return () => {
      cancelled = true
    }
  }, [user, supabase])

  const blockedUserIds = useMemo(
    () => new Set(blockedUsers.map((entry) => entry.id)),
    [blockedUsers],
  )

  const blockUser = useCallback(
    async (blockedId: string, blockedUsername?: string | null) => {
      if (!user || blockedId === user.id) return false

      setBlockedUsers((prev) => {
        if (prev.some((entry) => entry.id === blockedId)) return prev
        return [{ id: blockedId, username: blockedUsername ?? null }, ...prev]
      })

      const { error } = await supabase
        .from('user_blocks')
        .insert({ blocker_id: user.id, blocked_id: blockedId })

      if (error && error.code !== '23505') {
        console.error('Error blocking user:', error)
        setBlockedUsers((prev) => prev.filter((entry) => entry.id !== blockedId))
        return false
      }

      return true
    },
    [user, supabase],
  )

  const unblockUser = useCallback(
    async (blockedId: string) => {
      if (!user) return false

      const removedIndex = blockedUsers.findIndex((entry) => entry.id === blockedId)
      const removedEntry = removedIndex >= 0 ? blockedUsers[removedIndex] : undefined

      setBlockedUsers((prev) => prev.filter((entry) => entry.id !== blockedId))

      const { error } = await supabase
        .from('user_blocks')
        .delete()
        .eq('blocker_id', user.id)
        .eq('blocked_id', blockedId)

      if (error) {
        console.error('Error unblocking user:', error)
        if (removedEntry) {
          setBlockedUsers((prev) => {
            if (prev.some((entry) => entry.id === blockedId)) return prev
            const next = [...prev]
            next.splice(Math.min(removedIndex, next.length), 0, removedEntry)
            return next
          })
        }
        return false
      }

      return true
    },
    [user, supabase, blockedUsers],
  )

  const openNameSetup = useCallback(() => {
    setUserMenuOpen(true)
  }, [])

  const signOut = async () => {
    setUserMenuOpen(false)
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        username,
        profileLoading,
        setUsername,
        blockedUsers,
        blockedUserIds,
        blockUser,
        unblockUser,
        userMenuOpen,
        setUserMenuOpen,
        openNameSetup,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
