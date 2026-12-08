// cuRaven: a live chat application.
// Copyright (C) 2026 Davis Stanko (https://davisstanko.com)
// License: GPL-3.0-only (see LICENSE.md).
'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/client'

type AuthContextType = {
  user: User | null
  session: Session | null
  loading: boolean
  username: string | null
  profileLoading: boolean
  setUsername: (username: string | null) => void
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
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    const checkUser = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession()
        if (error) {
          console.error('Error fetching session:', error)
        }
        setSession(session)
        setUser(session?.user ?? null)
      } catch (error) {
        console.error('Unexpected error checking session:', error)
      } finally {
        setLoading(false)
      }
    }

    checkUser()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session)
        setUser(session?.user ?? null)
        setLoading(false)
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  }, [supabase])

  useEffect(() => {
    if (!user) {
      setUsername(null)
      setProfileLoading(false)
      setUserMenuOpen(false)
      return
    }

    let cancelled = false
    setProfileLoading(true)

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

    fetchProfile()

    return () => {
      cancelled = true
    }
  }, [user, supabase])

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
