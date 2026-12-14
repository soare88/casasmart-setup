import { cookies } from 'next/headers'
import {
  getUtilitiesAccessCookieValue,
  isUtilitiesLinkTokenValid,
  UTILITIES_ACCESS_COOKIE,
} from '@/lib/utility-access'

export const runtime = 'nodejs'

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  maxAge: 60 * 60 * 24 * 7,
}

export async function POST(request: Request) {
  if (process.env.CASASMART_PUBLIC_ACCESS !== 'true') {
    return Response.json({ error: 'Accesul familiei nu este configurat.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }

  const requestOrigin = new URL(request.url).origin
  if (request.headers.get('origin') !== requestOrigin) {
    return Response.json({ error: 'Cerere nepermisă.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
  }

  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return Response.json({ error: 'Cerere invalidă.' }, { status: 415, headers: { 'Cache-Control': 'no-store' } })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Cerere invalidă.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
  }

  const token = typeof body === 'object' && body !== null && 'token' in body
    ? (body as { token?: unknown }).token
    : undefined
  if (!isUtilitiesLinkTokenValid(token)) {
    return Response.json({ error: 'Linkul privat nu este valid sau a fost dezactivat.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
  }

  const value = getUtilitiesAccessCookieValue()
  if (!value) {
    return Response.json({ error: 'Accesul familiei nu este configurat.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }

  const cookieStore = await cookies()
  cookieStore.set(UTILITIES_ACCESS_COOKIE, value, cookieOptions)
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function DELETE() {
  const cookieStore = await cookies()
  cookieStore.delete(UTILITIES_ACCESS_COOKIE)
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
