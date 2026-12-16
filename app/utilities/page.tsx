import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAuthenticatedDashboardData, getUtilityBills } from '@/app/actions/casasmart'
import { CasaSmartApp } from '@/components/casasmart-app'
import { auth } from '@/lib/auth'
import { getCasaSmartDateLabels } from '@/lib/date-labels'

export default async function UtilitiesPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in?next=%2Futilities')

  const initialData = await getAuthenticatedDashboardData()
  const initialUtilityBills = await getUtilityBills()
  const { todayLabel: initialTodayLabel, weekdayLabel: initialWeekdayLabel } = getCasaSmartDateLabels()
  return <CasaSmartApp initialData={initialData} initialView="utilities" initialUtilityBills={initialUtilityBills} initialTodayLabel={initialTodayLabel} initialWeekdayLabel={initialWeekdayLabel} />
}
