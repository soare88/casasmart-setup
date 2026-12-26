import { createPrivateKey, X509Certificate } from 'node:crypto'
import { createSmartPayClient } from '../lib/payments/smartpay.mjs'
import { isPaymentTokenKeyConfigured } from '../lib/payments/payment-secrets.mjs'
import { pathToFileURL } from 'node:url'

// This command never calls initiate(), reads a database, or prints credentials.
export async function checkSmartPaySandbox(env, authenticate = false) {
  if (env.SMARTPAY_ENV !== 'sandbox' || env.SMARTPAY_ENABLE_LIVE === 'true' || env.VERCEL_ENV === 'production') {
    throw new Error('Verificarea este permisă exclusiv în sandbox, cu plățile reale dezactivate.')
  }
  const required = ['SMARTPAY_CLIENT_ID', 'SMARTPAY_CERT_BASE64', 'SMARTPAY_KEY_BASE64', 'SMARTPAY_RETURN_URL']
  const missing = required.filter(name => !env[name]?.trim())
  if (missing.length) throw new Error('Lipsesc variabilele ' + missing.join(', '))
  let cert, key
  try {
    cert = new X509Certificate(Buffer.from(env.SMARTPAY_CERT_BASE64, 'base64'))
    key = createPrivateKey(Buffer.from(env.SMARTPAY_KEY_BASE64, 'base64'))
    if (!cert.checkPrivateKey(key)) throw new Error()
  } catch { throw new Error('Certificatul și cheia privată trebuie să fie valide și să corespundă.') }
  const now = Date.now()
  if (now < Date.parse(cert.validFrom) || now > Date.parse(cert.validTo)) {
    throw new Error('Certificatul nu este în perioada de valabilitate.')
  }
  let client
  try { client = createSmartPayClient(env) }
  catch { throw new Error('Configurația SmartPay nu este validă. Verifică ID-ul, certificatele și URL-ul HTTPS.') }
  const result = { configuration: 'valid', paymentTokenKeyConfigured: isPaymentTokenKeyConfigured(env), authenticated: false }
  if (authenticate) {
    try { await client.authenticate() }
    catch { throw new Error('Autentificarea în sandbox a eșuat. Verifică accesul de partener și certificatul.') }
    result.authenticated = true
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (args.some(arg => !['--authenticate', '--check-config'].includes(arg))) {
    console.error('Utilizare: node scripts/check-smartpay-sandbox.mjs [--check-config|--authenticate]')
    process.exitCode = 1
  } else {
    try { console.log(JSON.stringify(await checkSmartPaySandbox(process.env, args.includes('--authenticate')), null, 2)) }
    catch (error) { console.error(error.message); process.exitCode = 1 }
  }
}
