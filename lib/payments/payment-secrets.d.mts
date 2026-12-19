import type { SmartPaySession } from './smartpay.mjs'
type Scope = { householdId: string; billId: string; paymentId: string }
export function sealPaymentTokens(tokens: Pick<SmartPaySession, 'token' | 'refreshToken'>, scope: Scope, env?: NodeJS.ProcessEnv): string
export function openPaymentTokens(sealed: string, scope: Scope, env?: NodeJS.ProcessEnv): Pick<SmartPaySession, 'token' | 'refreshToken'>
export function isPaymentTokenKeyConfigured(env?: NodeJS.ProcessEnv): boolean
