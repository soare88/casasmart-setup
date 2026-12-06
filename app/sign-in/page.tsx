import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { auth } from '@/lib/auth'

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (process.env.CASASMART_PUBLIC_ACCESS === 'true') redirect('/')
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user) redirect('/')
  const { next } = await searchParams
  return <AuthForm mode="sign-in" redirectTo={next} />
}
