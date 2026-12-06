import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AcceptInvite } from '@/components/accept-invite'
import { auth } from '@/lib/auth'

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  if (process.env.CASASMART_PUBLIC_ACCESS === 'true') redirect('/')
  const { token } = await params
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect(`/sign-in?next=${encodeURIComponent(`/join/${token}`)}`)
  return <main className="auth-page"><section className="auth-card invite-card"><a className="brand auth-brand" href="/"><span className="brand-mark"><span /></span><span>casa<span className="brand-accent">smart</span></span></a><AcceptInvite token={token} /></section></main>
}
