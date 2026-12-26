"use client"

import type React from "react"

import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { useState } from "react"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error) throw error
      window.location.replace("/")
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "Não foi possível entrar.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div lang="pt-BR" className="min-h-dvh bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-4 sm:mb-8">
          <img src="/logomarca.svg" alt="" width={44} height={44} />
          <h1 className="text-2xl font-semibold text-white">Orbit</h1>
        </div>

        {/* Login Form */}
        <div className="bg-card rounded-xl p-4 sm:p-8 border border-neutral-800">
          <h2 className="text-2xl font-semibold text-white mb-2">Entre no Orbit</h2>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label htmlFor="email" className="text-gray-300 uppercase tracking-wider text-xs font-bold">
                E-mail
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                placeholder="voce@exemplo.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 h-11 bg-background border-gray-700 text-white placeholder:text-gray-500"
              />
            </div>

            <div>
              <Label htmlFor="password" className="text-gray-300 uppercase tracking-wider text-xs font-bold">
                Senha
              </Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 h-11 bg-background border-gray-700 text-white"
              />
            </div>

            {error && <p role="alert" className="text-sm text-red-400 bg-red-950/20 p-3 rounded">{error}</p>}

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full bg-green-600 hover:bg-green-700 text-white h-11"
            >
              {isLoading ? "Entrando…" : "Entrar"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-400">
            Ainda sem conta?{" "}
            <Link href="/auth/sign-up" className="text-green-500 hover:text-green-400 font-medium">
              Criar conta
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
