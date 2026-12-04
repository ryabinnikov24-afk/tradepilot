export const instant = false

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data?.claims) {
    redirect('/login')
  }

  async function handleLogout() {
    'use server'

    const supabase = await createClient()
    await supabase.auth.signOut()
    redirect('/login')
  }

  const email = data.claims.email

  return (
    <main className="min-h-screen bg-zinc-50 px-6 py-12">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-zinc-200 pb-6">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">
              TradePilot
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              Risk operating system for futures traders
            </p>
          </div>

          <form action={handleLogout}>
            <button
              type="submit"
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            >
              Log out
            </button>
          </form>
        </header>

        <section className="mt-10 rounded-xl border border-zinc-200 bg-white p-8">
          <h2 className="text-xl font-semibold text-zinc-900">
            Welcome to TradePilot
          </h2>
          <p className="mt-3 text-sm text-zinc-600">
            You are logged in as {email}.
          </p>
          <p className="mt-6 text-sm text-zinc-500">
            Your risk management workspace is being prepared.
          </p>
        </section>
      </div>
    </main>
  )
}
