import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

function runDemoWith(overrides) {
  const env = { ...process.env }
  delete env.DATABASE_URL
  delete env.NODE_ENV
  Object.assign(env, overrides)
  const result = spawnSync(process.execPath, ['scripts/run-local-demo.mjs'], {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 5000,
  })
  if (result.error) throw result.error
  return { status: result.status, output: (result.stdout || '') + (result.stderr || '') }
}

test('demo refuses DATABASE_URL and production NODE_ENV before build or database access', () => {
  const secretSentinel = 'postgresql://demo-secret-must-not-appear'
  for (const overrides of [
    { DATABASE_URL: secretSentinel },
    { NODE_ENV: 'production' },
  ]) {
    const result = runDemoWith(overrides)
    assert.notEqual(result.status, 0)
    assert.match(result.output, /Demonstrația cere baze temporare/)
    assert.doesNotMatch(result.output, /demo-secret-must-not-appear/)
  }
})
