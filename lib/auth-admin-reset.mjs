import { hashPassword } from 'better-auth/crypto'

// For an operator with direct database access. Never expose this as an HTTP route.
export async function resetCredential(pool, email, password) {
  const normalized = email.trim().toLowerCase()
  if (!normalized || password.length < 8 || password.length > 128) {
    throw new Error('Date de resetare invalide.')
  }
  const hash = await hashPassword(password)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const users = await client.query('SELECT id FROM "user" WHERE email = $1 FOR UPDATE', [normalized])
    if (users.rowCount !== 1) throw new Error('Contul nu a fost identificat unic.')
    const id = users.rows[0].id
    const accounts = await client.query('SELECT id FROM account WHERE "userId" = $1 AND "providerId" = $2 FOR UPDATE', [id, 'credential'])
    if (accounts.rowCount !== 1) throw new Error('Contul nu are o singură acreditare prin parolă.')
    await client.query('UPDATE account SET password = $1, "updatedAt" = NOW() WHERE id = $2', [hash, accounts.rows[0].id])
    await client.query('DELETE FROM session WHERE "userId" = $1', [id])
    await client.query('DELETE FROM verification WHERE value = $1 AND identifier LIKE $2', [id, 'reset-password:%'])
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
