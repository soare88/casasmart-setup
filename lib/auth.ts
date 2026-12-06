import { betterAuth } from 'better-auth'
import { after } from 'next/server'
import { pool } from '@/lib/db'

export const auth = betterAuth({
  database: pool,
  baseURL:
    process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_URL
        ? 'https://' + process.env.VERCEL_URL
        : process.env.V0_RUNTIME_URL),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      after(async () => {
        const apiKey = process.env.RESEND_API_KEY
        const from = process.env.RESEND_FROM_EMAIL

        if (!apiKey || !from) {
          console.error('[CasaSmart] Password reset email is not configured in the deployment environment.')
          return
        }

        try {
          const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + apiKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from,
              to: [user.email],
              subject: 'Resetare parolă CasaSmart',
              text: 'Ai solicitat resetarea parolei CasaSmart. Deschide acest link într-o oră pentru a alege o parolă nouă: ' + url + '\n\nDacă nu ai solicitat această resetare, ignoră acest mesaj.',
            }),
          })

          if (!response.ok) {
            console.error('[CasaSmart] Password reset email provider returned status ' + response.status + '.')
          }
        } catch {
          console.error('[CasaSmart] Password reset email could not be delivered.')
        }
      })
    },
  },
  trustedOrigins: [
    ...(process.env.NODE_ENV === 'development'
      ? [
          'http://localhost:3000',
          ...(process.env.V0_RUNTIME_URL ? [process.env.V0_RUNTIME_URL] : []),
          ...(process.env.V0_DEV_APP_URL ? [process.env.V0_DEV_APP_URL] : []),
          ...(process.env.V0_BUILD_URL ? [process.env.V0_BUILD_URL] : []),
          ...(process.env.V0_SANDBOX_URL ? [process.env.V0_SANDBOX_URL] : []),
        ]
      : []),
    ...(process.env.NODE_ENV === 'production'
      ? [
          ...(process.env.VERCEL_URL ? ['https://' + process.env.VERCEL_URL] : []),
          ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? ['https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL]
            : []),
        ]
      : []),
  ],
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  ...(process.env.NODE_ENV === 'development'
    ? {
        advanced: {
          defaultCookieAttributes: { sameSite: 'none' as const, secure: true },
        },
      }
    : {}),
})
