import { cookies, headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { guestCookieName, readGuestSession } from '@/lib/guest-session.mjs'

export async function getCurrentCasaSmartUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user) return session.user
  if (process.env.CASASMART_PUBLIC_ACCESS === 'true') {
    const id = readGuestSession((await cookies()).get(guestCookieName)?.value, process.env.BETTER_AUTH_SECRET)
    if (id) return { id: 'guest:' + id, name: 'Vizitator', email: '' }
  }
  return null
}
