import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAuthenticatedDashboardData, getDiscountOffers, getUtilityBills } from '@/app/actions/casasmart'
import { CasaSmartApp } from '@/components/casasmart-app'
import { auth } from '@/lib/auth'

export default async function UtilitiesPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in?next=%2Futilities')

  const initialData = await getAuthenticatedDashboardData()
  const [initialUtilityBills, initialDiscountOffers] = await Promise.all([getUtilityBills(), getDiscountOffers()])
  return <CasaSmartApp initialData={initialData} initialView="utilities" initialUtilityBills={initialUtilityBills} initialDiscountOffers={initialDiscountOffers} />
}
