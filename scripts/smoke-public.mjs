import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

export async function runPublicSmoke(baseUrl) {
  const base = new URL(baseUrl)
  if (base.username || base.password || (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname)))) {
    throw new Error('Folosește o adresă HTTPS fără acreditări.')
  }
  const get = path => fetch(new URL(path, base.origin), { redirect: 'manual', signal: AbortSignal.timeout(15000), cache: 'no-store' })
  for (const path of ['/sign-in', '/sign-up', '/forgot-password', '/manifest.webmanifest']) {
    const response = await get(path)
    assert.equal(response.status, 200, path + ' a răspuns cu ' + response.status)
    await response.body?.cancel()
  }
  const session = await get('/api/auth/get-session')
  assert.equal(session.status, 200, 'Verificarea sesiunii a eșuat')
  assert.equal(await session.json(), null, 'Sesiunea anonimă nu trebuie să conțină un cont')
  const utilities = await get('/utilities')
  assert.ok([302, 303, 307, 308].includes(utilities.status), 'Utilitățile trebuie să ceară autentificare')
  const location = utilities.headers.get('location')
  assert.ok(location && new URL(location, base.origin).pathname === '/sign-in', 'Redirecționare neașteptată')
  await utilities.body?.cancel()
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.CASASMART_BASE_URL) throw new Error('Configurează CASASMART_BASE_URL.')
  await runPublicSmoke(process.env.CASASMART_BASE_URL)
  console.log('Verificarea publică a trecut.')
}
