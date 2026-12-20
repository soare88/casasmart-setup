import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { Pool } from 'pg'
import { resetCredential } from '../lib/auth-admin-reset.mjs'

if (!process.stdin.isTTY || !process.stdout.isTTY || !process.env.DATABASE_URL) {
  console.error('Este necesar un terminal interactiv și DATABASE_URL configurat.')
  process.exit(1)
}
const silent = new Writable({ write(_chunk, _encoding, callback) { callback() } })
const input = createInterface({ input: process.stdin, output: silent, terminal: true })
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 })
async function ask(prompt) {
  process.stdout.write(prompt)
  const answer = await input.question('')
  process.stdout.write('\n')
  return answer
}
try {
  console.log('Resetare cont existent. Facturile și gospodăria sunt păstrate.')
  console.log('Server PostgreSQL: ' + new URL(process.env.DATABASE_URL).hostname)
  if (await ask('Scrie RESETARE pentru a confirma: ') !== 'RESETARE') throw new Error('Anulat.')
  const email = await ask('E-mailul contului: ')
  const confirmation = await ask('Repetă e-mailul pentru confirmare: ')
  if (email.trim().toLowerCase() !== confirmation.trim().toLowerCase()) throw new Error('E-mailurile diferă.')
  const password = await ask('Parola nouă (nu se afișează): ')
  const repeated = await ask('Repetă parola: ')
  if (password !== repeated) throw new Error('Parolele diferă.')
  await resetCredential(pool, email, password)
  console.log('Parola a fost resetată. Sesiunile vechi au fost închise.')
} catch {
  console.error('Resetarea nu a fost efectuată. Verifică datele și conexiunea proiectului.')
  process.exitCode = 1
} finally {
  input.close()
  await pool.end()
}
