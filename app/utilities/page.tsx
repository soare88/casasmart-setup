import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAuthenticatedDashboardData, getDashboardData, getUtilityBills } from '@/app/actions/casasmart'
import { CasaSmartApp } from '@/components/casasmart-app'
import { auth } from '@/lib/auth'

export default async function UtilitiesPage() {
  const publicAccess = process.env.CASASMART_PUBLIC_ACCESS === 'true'
  if (!publicAccess) {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user) redirect('/sign-in?next=%2Futilities')
  }

  const initialData = publicAccess ? await getDashboardData() : await getAuthenticatedDashboardData()
  const initialUtilityBills = await getUtilityBills()
  return <CasaSmartApp initialData={initialData} initialView="utilities" initialUtilityBills={initialUtilityBills} />
}
