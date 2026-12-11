import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAuthenticatedDashboardData, getUtilityBills } from '@/app/actions/casasmart'
import { CasaSmartApp } from '@/components/casasmart-app'
import { auth } from '@/lib/auth'

export default async function UtilitiesPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in?next=%2Futilities')

  const [initialData, initialUtilityBills] = await Promise.all([
    getAuthenticatedDashboardData(),
    getUtilityBills(),
  ])
  return <CasaSmartApp initialData={initialData} initialView="utilities" initialUtilityBills={initialUtilityBills} />
}
