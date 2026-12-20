export function parseUtilityBillText(text: string): Partial<{
  provider: string
  amount: string
  dueDate: string
  billingPeriod: string
  reference: string
  serviceType: string
}>
