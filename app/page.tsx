import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { CasaSmartApp } from '@/components/casasmart-app'
import { getDashboardData, getDiscountOffers } from '@/app/actions/casasmart'
import { auth } from '@/lib/auth'

export default async function HomePage() {
  if (process.env.CASASMART_PUBLIC_ACCESS !== 'true') {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user) redirect('/sign-in')
  }
  const [initialData, initialDiscountOffers] = await Promise.all([getDashboardData(), getDiscountOffers()])
  return <CasaSmartApp initialData={initialData} initialDiscountOffers={initialDiscountOffers} />
}
