import assert from 'node:assert/strict'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { verifyPassword } from 'better-auth/crypto'
import { resetCredential } from '../lib/auth-admin-reset.mjs'

test('resetează doar acreditarea contului și păstrează gospodăria', async () => {
  const db = await PGlite.create()
  const pool = { async connect() { return {
    async query(sql, params) {
      const result = await db.query(sql, params)
      return { rows: result.rows, rowCount: result.rows.length }
    },
    release() {},
  } } }
  try {
    await db.exec(`CREATE TABLE "user" (id text PRIMARY KEY, email text UNIQUE);
      CREATE TABLE account (id text PRIMARY KEY, "userId" text, "providerId" text, password text, "updatedAt" timestamp);
      CREATE TABLE session ("userId" text);
      CREATE TABLE verification (identifier text, value text);
      CREATE TABLE household (id text PRIMARY KEY, "userId" text);
      CREATE TABLE bill (id text PRIMARY KEY, "householdId" text);
      INSERT INTO "user" VALUES ('u1','one@example.com'),('u2','two@example.com');
      INSERT INTO account VALUES ('a1','u1','credential','old',NOW()),('a2','u2','credential','other',NOW());
      INSERT INTO session VALUES ('u1'),('u2');
      INSERT INTO verification VALUES ('reset-password:old','u1'),('reset-password:other','u2');
      INSERT INTO household VALUES ('h1','u1'); INSERT INTO bill VALUES ('b1','h1');`)
    await assert.rejects(() => resetCredential(pool, 'missing@example.com', 'A-valid-new-password'))
    await resetCredential(pool, ' ONE@example.com ', 'A-valid-new-password')
    const accounts = (await db.query('SELECT id, password FROM account ORDER BY id')).rows
    assert.equal(await verifyPassword({ hash: accounts[0].password, password: 'A-valid-new-password' }), true)
    assert.equal(accounts[1].password, 'other')
    assert.deepEqual((await db.query('SELECT "userId" FROM session')).rows, [{ userId: 'u2' }])
    assert.deepEqual((await db.query('SELECT identifier FROM verification')).rows, [{ identifier: 'reset-password:other' }])
    assert.deepEqual((await db.query('SELECT id FROM household')).rows, [{ id: 'h1' }])
    assert.deepEqual((await db.query('SELECT id FROM bill')).rows, [{ id: 'b1' }])
  } finally { await db.close() }
})
