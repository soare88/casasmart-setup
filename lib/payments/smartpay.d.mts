export type SmartPaySession = { paymentId: string; token: string; refreshToken: string }
export type SmartPayInvoice = {
  creditorName: string
  creditorIban: string
  amountInBani: number
  currency: 'RON'
  details: string
  customerId: string
}
export function isValidSmartPayIban(value: string): boolean
export function classifySmartPayStatus(status: string): 'succeeded' | 'failed' | 'cancelled' | 'processing'
export function createSmartPayClient(env?: NodeJS.ProcessEnv): {
  authenticate(): Promise<SmartPaySession>
  refresh(session: SmartPaySession): Promise<SmartPaySession>
  initiate(session: SmartPaySession, invoice: SmartPayInvoice): Promise<{ redirectUrl: string }>
  status(session: SmartPaySession): Promise<{ transactionStatus: string; state: 'succeeded' | 'failed' | 'cancelled' | 'processing'; requiresSignature?: boolean; signatureUrl?: string }>
}
export function parseSmartPayResponse(json: string): unknown
