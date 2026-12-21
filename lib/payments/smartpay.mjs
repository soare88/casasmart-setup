import https from 'node:https'
import { randomUUID } from 'node:crypto'

const hosts = {
  sandbox: 'mtls.sandbox.pay.smartfintech.eu',
  production: 'mtls.pay.smartfintech.eu',
}
const checkoutHosts = {
  sandbox: 'sandbox.pay.smartfintech.eu',
  production: 'pay.smartfintech.eu',
}
const statuses = new Set(['INIT', 'RCVD', 'ABND', 'ACTC', 'ACCP', 'ACSP', 'PDNG', 'ACSC', 'ACCC', 'PATC', 'RJCT', 'CANC', 'BLOCKED'])

function required(value, label) {
  if (typeof value !== 'string' || !value.trim() || /[\u0000-\u001f\u007f]/.test(value)) throw new Error('Invalid SmartPay ' + label)
  return value.trim()
}

function pem(value, label) {
  const encoded = required(value, label)
  const decoded = Buffer.from(encoded, 'base64')
  if (decoded.toString('base64') !== encoded || !decoded.toString('utf8').includes('-----BEGIN ')) throw new Error('Invalid SmartPay ' + label)
  return decoded
}

export function isValidSmartPayIban(value) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return false
  let remainder = 0
  for (const char of value.slice(4) + value.slice(0, 4)) {
    const digits = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97
  }
  return remainder === 1
}

function paymentId(value) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new Error('Invalid SmartPay payment ID')
  const id = String(value ?? '')
  if (!/^\d{1,20}$/.test(id)) throw new Error('Invalid SmartPay payment ID')
  return id
}

// OpenAPI declares paymentId as an integer without a maximum precision.
export function parseSmartPayResponse(json) {
  return JSON.parse(json, (key, value, context) => {
    if (key !== 'paymentId' || typeof value !== 'number' || Number.isSafeInteger(value)) return value
    if (!context?.source || !/^\d{1,20}$/.test(context.source)) throw new Error('Invalid SmartPay payment ID')
    return context.source
  })
}

function trustedProviderUrl(value, environment) {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.hostname !== checkoutHosts[environment] || url.port || url.username || url.password) return undefined
    return url.toString()
  } catch { return undefined }
}

export function classifySmartPayStatus(status) {
  if (!statuses.has(status)) throw new Error('Unknown SmartPay transaction status')
  if (status === 'ACSC' || status === 'ACCC') return 'succeeded'
  if (status === 'RJCT' || status === 'BLOCKED') return 'failed'
  if (status === 'CANC' || status === 'ABND') return 'cancelled'
  return 'processing'
}

function requestJson({ hostname, path, method, cert, key, headers, body, form }) {
  return new Promise((resolve, reject) => {
    const boundary = form ? 'casasmart-' + randomUUID() : null
    const data = form
      ? Object.entries(form).map(([name, value]) => '--' + boundary + '\r\nContent-Disposition: form-data; name="' + name + '"\r\n\r\n' + value + '\r\n').join('') + '--' + boundary + '--\r\n'
      : body === undefined ? undefined : JSON.stringify(body)
    const req = https.request({
      hostname, path, method, cert, key, rejectUnauthorized: true,
      headers: { Accept: 'application/json', ...(data ? { 'Content-Type': boundary ? 'multipart/form-data; boundary=' + boundary : 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...headers },
    }, (res) => {
      let size = 0
      const chunks = []
      res.on('data', (chunk) => {
        size += chunk.length
        if (size > 65536) {
          res.destroy()
          reject(new Error('SmartPay response too large'))
          return
        }
        chunks.push(chunk)
      })
      res.on('error', () => reject(new Error('SmartPay response interrupted')))
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error('SmartPay HTTP request failed'))
        try { resolve(parseSmartPayResponse(Buffer.concat(chunks).toString('utf8'))) }
        catch { reject(new Error('Invalid SmartPay response')) }
      })
    })
    req.setTimeout(15000, () => req.destroy(new Error('timeout')))
    req.on('error', () => reject(new Error('SmartPay connection failed')))
    if (data) req.write(data)
    req.end()
  })
}

export function createSmartPayClient(env = process.env, transport = requestJson) {
  const environment = env.SMARTPAY_ENV || 'sandbox'
  if (!Object.hasOwn(hosts, environment)) throw new Error('Invalid SmartPay environment')
  if (environment === 'production' && env.SMARTPAY_ENABLE_LIVE !== 'true') throw new Error('SmartPay production is disabled')
  const clientId = required(env.SMARTPAY_CLIENT_ID, 'client ID')
  const cert = pem(env.SMARTPAY_CERT_BASE64, 'certificate')
  const key = pem(env.SMARTPAY_KEY_BASE64, 'private key')
  const returnUrl = new URL(required(env.SMARTPAY_RETURN_URL, 'return URL'))
  if (returnUrl.protocol !== 'https:' || returnUrl.username || returnUrl.password || returnUrl.hash) throw new Error('Invalid SmartPay return URL')
  const call = (path, method, headers = {}, body, form) => transport({ hostname: hosts[environment], path, method, cert, key, headers, body, form })

  return {
    async authenticate() {
      const result = await call('/gateway/authenticate/rest/api/token?client_id=' + encodeURIComponent(clientId), 'POST')
      if (result?.status !== 200) throw new Error('SmartPay authentication failed')
      const token = required(result?.result?.access_token, 'access token')
      return { paymentId: paymentId(result?.result?.paymentId), token, refreshToken: required(result?.result?.refresh_token, 'refresh token') }
    },
    async refresh(session) {
      const id = paymentId(session.paymentId)
      const token = required(session.token, 'access token')
      const refreshToken = required(session.refreshToken, 'refresh token')
      const result = await call('/gateway/authenticate/rest/api/refreshToken', 'POST', { access_token: token }, undefined, {
        client_id: clientId, refresh_token: refreshToken,
      })
      if (result?.status !== 200 || paymentId(result?.result?.paymentId) !== id) throw new Error('SmartPay token refresh failed')
      return { paymentId: id, token: required(result?.result?.access_token, 'access token'), refreshToken: required(result?.result?.refresh_token, 'refresh token') }
    },
    // The caller must obtain creditor details from a verified supplier/invoice source.
    async initiate(session, invoice) {
      const id = paymentId(session.paymentId)
      const token = required(session.token, 'access token')
      const creditorName = required(invoice.creditorName, 'creditor name')
      const creditorIban = required(invoice.creditorIban, 'creditor IBAN').replace(/\s/g, '').toUpperCase()
      if (!isValidSmartPayIban(creditorIban)) throw new Error('Invalid SmartPay creditor IBAN')
      const details = required(invoice.details, 'payment details')
      if (details.length > 140 || creditorName.length > 140 || invoice.currency !== 'RON') throw new Error('Invalid SmartPay invoice')
      const cents = invoice.amountInBani
      if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 100000000) throw new Error('Invalid SmartPay amount')
      const result = await call('/gateway/core/rest/api/initPayment/' + id, 'POST', { Authorisation: 'Bearer ' + token }, {
        creditorName, creditorIban, amount: cents / 100, details, redirectURL: returnUrl.toString(),
        psuIntermediarId: required(invoice.customerId, 'customer ID'),
      })
      if (result?.status !== 200 || typeof result.redirectUri !== 'string') throw new Error('SmartPay initiation failed')
      const redirectUrl = trustedProviderUrl(result.redirectUri, environment)
      if (!redirectUrl) throw new Error('Invalid SmartPay checkout URL')
      return { redirectUrl }
    },
    async status(session) {
      const id = paymentId(session.paymentId)
      const token = required(session.token, 'access token')
      const result = await call('/gateway/core/rest/api/status/' + id, 'GET', { Authorisation: 'Bearer ' + token })
      if (result?.status !== 200) throw new Error('SmartPay status request failed')
      const transactionStatus = typeof result?.payload === 'string' ? result.payload : result?.payload?.transactionStatus
      const state = classifySmartPayStatus(transactionStatus)
      if (transactionStatus === 'PATC') {
        return { transactionStatus, state, requiresSignature: true, signatureUrl: trustedProviderUrl(result?.payload?.signatureUrl, environment) }
      }
      return { transactionStatus, state }
    },
  }
}
