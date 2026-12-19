import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const worker = fileURLToPath(new URL('../tests/utility-payments.worker.mjs', import.meta.url))
const probe = createServer()
await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
const port = probe.address().port
await new Promise((resolve) => probe.close(resolve))
const db = await PGlite.create()
const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' })
try {
  await server.start()
  const child = spawn(process.execPath, ['--import', 'tsx', worker], {
    cwd: root,
    env: { ...process.env, CASASMART_PAYMENT_TEST: '1', DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:' + port + '/postgres' },
    stdio: 'inherit',
  })
  const timeout = setTimeout(() => child.kill(), 120_000)
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code) => resolve(code ?? 1))
  }).finally(() => clearTimeout(timeout))
  process.exitCode = code
} finally {
  await server.stop()
  await db.close()
}
