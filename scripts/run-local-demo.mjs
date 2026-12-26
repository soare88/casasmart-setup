import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

if (process.env.NODE_ENV === 'production' || process.env.DATABASE_URL || process.env.VERCEL || process.env.VERCEL_ENV) {
  throw new Error('Demonstrația cere baze temporare și nu poate porni cu DATABASE_URL sau NODE_ENV=production.')
}

const root = fileURLToPath(new URL('../', import.meta.url))
let activeChild
let stopRequested = false
function run(args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: root, env, stdio: 'inherit' })
    activeChild = child
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      activeChild = undefined
      if (code === 0 || stopRequested) resolve()
      else reject(new Error(`Comanda s-a oprit cu ${signal || `cod ${code}`}.`))
    })
  })
}

process.once('SIGINT', () => { stopRequested = true; activeChild?.kill('SIGINT') })
process.once('SIGTERM', () => { stopRequested = true; activeChild?.kill('SIGTERM') })

const buildEnv = {
  ...process.env,
  BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
  BETTER_AUTH_URL: 'http://127.0.0.1:3000',
  NEXT_TELEMETRY_DISABLED: '1',
}

await run(['scripts/prepare-ocr-assets.mjs'], buildEnv)
await run(['node_modules/next/dist/bin/next', 'build', '--webpack'], buildEnv)
await run(['scripts/start-local-demo.mjs'])
