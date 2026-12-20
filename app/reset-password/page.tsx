import { RecoveryForm } from '@/components/recovery-form'
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams
  return <RecoveryForm mode="reset" token={error ? undefined : token} />
}
