export const utilityOperators = [
  { key: 'hidroelectrica', name: 'Hidroelectrica', services: ['electricity'] },
  { key: 'electrica', name: 'Electrica Furnizare', services: ['electricity', 'gas'] },
  { key: 'ppc', name: 'PPC Energie', services: ['electricity', 'gas'] },
  { key: 'eon', name: 'E.ON Energie România', services: ['electricity', 'gas'] },
  { key: 'engie', name: 'ENGIE România', services: ['gas', 'electricity'] },
  { key: 'apanova', name: 'Apa Nova București', services: ['water'] },
  { key: 'digi', name: 'Digi România', services: ['internet', 'mobile'] },
  { key: 'orange', name: 'Orange România', services: ['internet', 'mobile'] },
  { key: 'vodafone', name: 'Vodafone România', services: ['internet', 'mobile'] },
  { key: 'telekom', name: 'Telekom România Mobile', services: ['internet', 'mobile'] },
  { key: 'ebloc', name: 'e-bloc.ro · întreținere', services: ['other'] },
] as const

export const utilityServiceLabels: Record<string, string> = {
  electricity: 'Electricitate', gas: 'Gaze', water: 'Apă', internet: 'Internet', mobile: 'Telefonie mobilă', other: 'Altă utilitate',
}

export function findUtilityOperator(key: string) {
  return utilityOperators.find(operator => operator.key === key)
}

export function inboundDomain() {
  const domain = process.env.INVOICE_INBOUND_DOMAIN?.trim().toLowerCase() ?? ''
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain) ? domain : null
}

export function invoiceInboxConfigurationStatus() {
  const secret = process.env.INVOICE_INBOUND_WEBHOOK_SECRET?.trim() ?? ''
  const encoded = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : ''
  return {
    domain: Boolean(inboundDomain()),
    inboundApiKey: Boolean(process.env.RESEND_INBOUND_API_KEY?.trim()),
    webhookSecret: /^[A-Za-z0-9+/]{43}=$/.test(encoded),
  }
}

export function isInvoiceInboxConfigured() {
  const status = invoiceInboxConfigurationStatus()
  return status.domain && status.inboundApiKey && status.webhookSecret
}
