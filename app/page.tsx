import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { CasaSmartApp } from '@/components/casasmart-app'
import { getDashboardData } from '@/app/actions/casasmart'
import { auth } from '@/lib/auth'
import { getCasaSmartDateLabels } from '@/lib/date-labels'

export default async function HomePage() {
  if (process.env.CASASMART_PUBLIC_ACCESS !== 'true') {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user) redirect('/sign-in')
  }
  const initialData = await getDashboardData()
  const { todayLabel: initialTodayLabel, weekdayLabel: initialWeekdayLabel } = getCasaSmartDateLabels()
  return <CasaSmartApp initialData={initialData} initialTodayLabel={initialTodayLabel} initialWeekdayLabel={initialWeekdayLabel} />
}
