import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { auth } from '@/lib/auth'

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const redirectTo = next === '/utilities' || next?.startsWith('/join/') ? next : '/'
  if (process.env.CASASMART_PUBLIC_ACCESS === 'true' && redirectTo === '/') redirect('/')
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user) redirect(redirectTo)
  return <AuthForm mode="sign-in" redirectTo={redirectTo} />
}
