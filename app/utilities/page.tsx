import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAuthenticatedDashboardData, getDashboardData, getUtilityBills } from '@/app/actions/casasmart'
import { CasaSmartApp } from '@/components/casasmart-app'
import { auth } from '@/lib/auth'
import { hasUtilitiesAccessCookie } from '@/lib/utility-access'

export default async function UtilitiesPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  const hasPrivateLinkAccess = process.env.CASASMART_PUBLIC_ACCESS === 'true' && await hasUtilitiesAccessCookie()
  if (!session?.user && !hasPrivateLinkAccess) redirect('/sign-in?next=%2Futilities')

  const initialData = session?.user ? await getAuthenticatedDashboardData() : await getDashboardData()
  const initialUtilityBills = await getUtilityBills()
  return <CasaSmartApp initialData={initialData} initialView="utilities" initialUtilityBills={initialUtilityBills} />
}
