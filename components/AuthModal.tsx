// cuRaven: a live chat application.
// Copyright (C) 2026 Davis Stanko (https://davisstanko.com)
// License: GPL-3.0-only (see LICENSE.md).
'use client'

import { useState } from 'react'
import * as z from 'zod'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'

const REMEMBERED_EMAIL_KEY = 'curaven_remembered_email'

const emailSchema = z.string().email({
  message: 'Please enter a valid email address.',
})

type LoadingAction = 'google' | 'signin' | 'signup' | 'forgot' | 'resend' | null

export function AuthModal() {
  const [isOpen, setIsOpen] = useState(false)
  const [loadingAction, setLoadingAction] = useState<LoadingAction>(null)
  const isLoading = loadingAction !== null
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberEmail, setRememberEmail] = useState(false)
  const [authError, setAuthError] = useState('')
  const [canResendConfirmation, setCanResendConfirmation] = useState(false)
  const supabase = createClient()

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    setAuthError('')
    setCanResendConfirmation(false)
    if (open) {
      const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY)
      if (savedEmail) {
        setEmail(savedEmail)
        setRememberEmail(true)
      }
    }
  }

  const persistRememberedEmail = (trimmedEmail: string) => {
    if (rememberEmail) {
      localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmedEmail)
    } else {
      localStorage.removeItem(REMEMBERED_EMAIL_KEY)
    }
  }

  const handleAuthError = (error: { message: string; status?: number }) => {
    const message = error?.message?.toLowerCase() || ''
    setCanResendConfirmation(message.includes('not confirmed'))
    if (
      message.includes('rate limit') ||
      message.includes('too many requests') ||
      message.includes('limit exceeded') ||
      error?.status === 429
    ) {
      setAuthError('Daily signup limit reached. Resetting at midnight.')
    } else {
      setAuthError(error.message)
    }
  }

  const validateCredentials = (requireMinPassword: boolean) => {
    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setAuthError('Please enter both email and password.')
      return null
    }

    const emailResult = emailSchema.safeParse(trimmedEmail)
    if (!emailResult.success) {
      setAuthError(emailResult.error.issues[0].message)
      return null
    }

    if (requireMinPassword && password.length < 6) {
      setAuthError('Password must be at least 6 characters.')
      return null
    }

    return trimmedEmail
  }

  async function onSignIn(e: React.FormEvent) {
    e.preventDefault()
    setAuthError('')
    setCanResendConfirmation(false)

    const trimmedEmail = validateCredentials(false)
    if (!trimmedEmail) return

    setLoadingAction('signin')
    const { error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    })

    if (error) {
      handleAuthError(error)
    } else {
      persistRememberedEmail(trimmedEmail)
      toast.success('Successfully logged in')
      setIsOpen(false)
    }
    setLoadingAction(null)
  }

  async function onSignUp() {
    setAuthError('')
    setCanResendConfirmation(false)

    const trimmedEmail = validateCredentials(true)
    if (!trimmedEmail) return

    setLoadingAction('signup')
    const { error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (error) {
      handleAuthError(error)
    } else {
      persistRememberedEmail(trimmedEmail)
      toast.success('Check your email to confirm your account')
      setIsOpen(false)
    }
    setLoadingAction(null)
  }

  async function onGoogleSignIn() {
    setAuthError('')
    setCanResendConfirmation(false)
    setLoadingAction('google')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (error) {
      handleAuthError(error)
      setLoadingAction(null)
    }
  }

  async function onForgotPassword() {
    setAuthError('')
    setCanResendConfirmation(false)
    const trimmedEmail = email.trim()

    if (!trimmedEmail || !emailSchema.safeParse(trimmedEmail).success) {
      setAuthError('Please enter your email address first.')
      return
    }

    setLoadingAction('forgot')
    const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
      redirectTo: `${window.location.origin}/auth/callback?next=/update-password`,
    })

    if (error) {
      handleAuthError(error)
    } else {
      toast.success('Password reset email sent')
    }
    setLoadingAction(null)
  }

  async function onResendConfirmation() {
    setAuthError('')
    const trimmedEmail = email.trim()
    if (!trimmedEmail || !emailSchema.safeParse(trimmedEmail).success) {
      setAuthError('Please enter a valid email address first.')
      return
    }

    setLoadingAction('resend')
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: trimmedEmail,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (error) {
      handleAuthError(error)
    } else {
      setCanResendConfirmation(false)
      toast.success('Verification email sent')
    }
    setLoadingAction(null)
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">Sign In</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md border-white/10 bg-black/80 backdrop-blur-xl text-white shadow-[0_0_80px_rgba(0,0,0,0.6)] p-8 rounded-xl">
        <DialogHeader className="space-y-2 text-center sm:text-center">
          <DialogTitle className="text-2xl font-bold tracking-tight text-white">
            Authentication
          </DialogTitle>
          <DialogDescription className="text-sm text-white/60">
            Sign in or create an account to start chatting.
          </DialogDescription>
        </DialogHeader>

        {authError && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-300">
            <p>{authError}</p>
            {canResendConfirmation && (
              <button
                type="button"
                onClick={onResendConfirmation}
                disabled={isLoading}
                className="mt-1.5 text-xs font-medium text-white underline underline-offset-4 hover:text-white/80"
              >
                Resend verification email
              </button>
            )}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          disabled={isLoading}
          onClick={onGoogleSignIn}
          className="h-11 w-full justify-center gap-3 rounded-lg border-white/15 bg-white/5 font-medium text-white hover:bg-white/10 hover:text-white"
        >
          {loadingAction === 'google' ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          )}
          Continue with Google
        </Button>

        <div className="flex items-center gap-4 my-1">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-sm text-white/40">or</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={onSignIn} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="auth-email" className="text-sm font-medium text-white/80">
              Email
            </Label>
            <Input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              disabled={isLoading}
              className="h-10 rounded-lg border-white/15 bg-white/5 px-3.5 text-white placeholder:text-zinc-500 focus-visible:border-white/40 focus-visible:ring-0"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="auth-password" className="text-sm font-medium text-white/80">
              Password
            </Label>
            <Input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              disabled={isLoading}
              className="h-10 rounded-lg border-white/15 bg-white/5 px-3.5 text-white placeholder:text-zinc-500 focus-visible:border-white/40 focus-visible:ring-0"
            />
          </div>

          <div className="flex items-center justify-between">
            <label
              htmlFor="remember-email"
              className="flex items-center gap-2 text-sm text-white/60 select-none cursor-pointer"
            >
              <input
                id="remember-email"
                type="checkbox"
                checked={rememberEmail}
                onChange={(e) => setRememberEmail(e.target.checked)}
                disabled={isLoading}
                className="h-4 w-4 rounded border-white/20 bg-white/5 accent-white"
              />
              Remember email
            </label>
            <button
              type="button"
              onClick={onForgotPassword}
              disabled={isLoading}
              className="text-sm text-white/70 hover:text-white hover:underline transition-colors disabled:opacity-50"
            >
              Forgot password?
            </button>
          </div>

          <div className="flex gap-3 pt-1">
            <Button
              type="submit"
              disabled={isLoading}
              className="h-10 flex-1 rounded-lg bg-white font-semibold text-black hover:bg-white/90 transition-colors"
            >
              {loadingAction === 'signin' && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Sign In
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isLoading}
              onClick={onSignUp}
              className="h-10 flex-1 rounded-lg border-white/15 bg-white/5 font-semibold text-white hover:bg-white/10 hover:text-white transition-colors"
            >
              {loadingAction === 'signup' && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Sign Up
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
