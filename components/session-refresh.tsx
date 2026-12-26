'use client'

import { authClient } from '@/lib/auth-client'

// Fetching the session through the auth endpoint lets it refresh its cookie.
export function SessionRefresh() {
  authClient.useSession()
  return null
}
