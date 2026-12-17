import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/payments/cron-auth.mjs'
import { reconcileSmartPayBatch } from '@/lib/payments/utility-payment-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 180

export async function GET(request: Request) {
  if (!isAuthorizedCron(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }
  if (process.env.SMARTPAY_RECONCILIATION_ENABLED !== 'true') {
    return NextResponse.json({ enabled: false }, { headers: { 'Cache-Control': 'no-store' } })
  }
  try {
    const counts = await reconcileSmartPayBatch()
    return NextResponse.json({ enabled: true, ...counts }, {
      status: counts.errors ? 503 : 200, headers: { 'Cache-Control': 'no-store' },
    })
  } catch {
    return NextResponse.json({ error: 'Reconciliation unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
