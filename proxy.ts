import { NextResponse, type NextRequest } from 'next/server'
import { createGuestSession, guestCookieName, guestLifetimeSeconds, readGuestSession } from './lib/guest-session.mjs'

export function proxy(request: NextRequest) {
  if (process.env.CASASMART_PUBLIC_ACCESS !== 'true') return NextResponse.next()
  const secret = process.env.BETTER_AUTH_SECRET
  if (readGuestSession(request.cookies.get(guestCookieName)?.value, secret)) return NextResponse.next()
  let token: string
  try { token = createGuestSession(secret) } catch { return NextResponse.next() }
  request.cookies.set(guestCookieName, token)
  const response = NextResponse.next({ request: { headers: request.headers } })
  response.cookies.set(guestCookieName, token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: guestLifetimeSeconds,
  })
  return response
}

export const config = { matcher: ['/'] }
