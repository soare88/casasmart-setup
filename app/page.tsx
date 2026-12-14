import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { CasaSmartApp } from '@/components/casasmart-app'
import { getDashboardData } from '@/app/actions/casasmart'
import { auth } from '@/lib/auth'

export default async function HomePage() {
  if (process.env.CASASMART_PUBLIC_ACCESS !== 'true') {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user) redirect('/sign-in')
  }
  const initialData = await getDashboardData()
  const now = new Date()
  const timeZone = 'Europe/Bucharest'
  const initialTodayLabel = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', timeZone }).format(now)
  const initialWeekdayLabel = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', timeZone }).format(now).toLocaleUpperCase('ro-RO')
  return <CasaSmartApp initialData={initialData} initialTodayLabel={initialTodayLabel} initialWeekdayLabel={initialWeekdayLabel} />
}
