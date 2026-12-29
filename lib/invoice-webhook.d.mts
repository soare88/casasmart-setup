export function verifyInvoiceWebhook(payload: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, secret: string | undefined, now?: number): boolean
export function invoiceRecipientTokens(addresses: unknown, domain: string | null): string[]
export function unprocessedInvoiceConnections<T extends { id: string }>(connections: T[], processedConnectionIds: string[]): T[]
