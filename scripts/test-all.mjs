import { readdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const files = []
for (const directory of ['tests', 'lib/payments']) {
  for (const entry of await readdir(new URL('../' + directory + '/', import.meta.url), { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.test.mjs')) files.push(directory + '/' + entry.name)
  }
}
if (!files.length) throw new Error('Nu au fost găsite teste.')
for (const args of [['--import', 'tsx', '--test', ...files.sort()], ['scripts/test-utility-payments.mjs'],
  ['--import', 'tsx', 'scripts/test-vehicle-inbox.mjs'],
  ['--import', 'tsx', 'scripts/test-finance.mjs'],
  ['--import', 'tsx', 'scripts/test-finance-integration.mjs']]) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
