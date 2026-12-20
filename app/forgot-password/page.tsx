import { RecoveryForm } from '@/components/recovery-form'
export const dynamic = 'force-dynamic'
export default function ForgotPasswordPage() {
  return <RecoveryForm mode="request" available={Boolean(process.env.RESEND_API_KEY && process.env.AUTH_EMAIL_FROM)} />
}
