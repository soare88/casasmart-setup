import { betterAuth } from 'better-auth'
import { pool } from '@/lib/db'
import { after } from 'next/server'

export const auth = betterAuth({
  database: pool,
  baseURL:
    process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : process.env.V0_RUNTIME_URL),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 3600,
    ...(process.env.RESEND_API_KEY && process.env.AUTH_EMAIL_FROM ? {
      sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
        after(async () => {
          try {
            const response = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                from: process.env.AUTH_EMAIL_FROM, to: [user.email],
                subject: 'Resetare parolă CasaSmart',
                text: 'Pentru o parolă nouă, deschide linkul de mai jos. Linkul expiră într-o oră. Dacă nu ai solicitat resetarea, ignoră mesajul.\n\n' + url,
              }),
              cache: 'no-store',
            })
            if (!response.ok) console.error('Trimiterea mesajului de resetare a eșuat.', response.status)
          } catch {
            console.error('Serviciul de e-mail pentru resetare nu este disponibil.')
          }
        })
      },
    } : {}),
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
          ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
          ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
            : []),
        ]
      : []),
  ],
  session: { expiresIn: 60 * 60 * 24 * 90, updateAge: 60 * 60 * 24 },
  ...(process.env.NODE_ENV === 'development'
    ? {
        advanced: {
          defaultCookieAttributes: { sameSite: 'none' as const, secure: true },
        },
      }
    : {}),
})
