import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getAuthenticatedDashboardData, getDiscountOffers } from '@/app/actions/casasmart'
import { CasaSmartApp } from '@/components/casasmart-app'

export default async function VehiclesPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in?next=%2Fauto')
  const [initialData, initialDiscountOffers] = await Promise.all([getAuthenticatedDashboardData(), getDiscountOffers()])
  return <CasaSmartApp initialData={initialData} initialView="auto" initialDiscountOffers={initialDiscountOffers} />
}
