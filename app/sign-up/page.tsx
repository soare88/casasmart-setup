import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { auth } from '@/lib/auth'

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user) redirect('/')
  const { next } = await searchParams
  return <AuthForm mode="sign-up" redirectTo={next} />
}
