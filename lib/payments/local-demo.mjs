export function isLocalPaymentDemo(env = process.env) {
  if (env.CASASMART_LOCAL_DEMO_MODE !== 'true' || env.NODE_ENV !== 'production' || env.VERCEL || env.VERCEL_ENV) return false
  if (typeof env.DATABASE_URL !== 'string') return false
  try {
    const url = new URL(env.DATABASE_URL)
    return url.protocol === 'postgresql:' && url.hostname === '127.0.0.1' && Boolean(url.port)
      && url.pathname === '/postgres' && url.username === 'postgres'
  } catch { return false }
}
