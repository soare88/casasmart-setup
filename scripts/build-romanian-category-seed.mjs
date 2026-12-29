import { readFile, writeFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

// Generate a small category sample from a local Romanian Open Food Facts export.
// The original export is never modified.
const input = process.argv[2]
if (!input) throw new Error('Usage: node scripts/build-romanian-category-seed.mjs <export.jsonl>')
const original = await readFile(new URL('../lib/data/romanian-product-seed.ts', import.meta.url), 'utf8')
const seen = new Set()
for (const line of original.split(/\r?\n/)) {
  const tuple = line.trim().replace(/,$/, '')
  if (tuple.startsWith('[')) seen.add(JSON.parse(tuple)[0])
}
const clean = value => String(value ?? '').replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).normalize('NFC').trim()
function validCode(code) {
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code) || /^0+$/.test(code)) return false
  let sum = 0
  for (let i = code.length - 2, weight = 3; i >= 0; i--, weight = 4 - weight) sum += Number(code[i]) * weight
  return (10 - sum % 10) % 10 === Number(code.at(-1))
}
const products = []
let malformed = 0
const lines = createInterface({ input: createReadStream(input), crlfDelay: Infinity })
for await (const line of lines) {
  if (!line.trim()) continue
  let product
  try { product = JSON.parse(line) } catch { malformed++; continue }
  if (!Array.isArray(product.countries_tags) || !product.countries_tags.includes('en:romania')) continue
  const code = clean(product.code), name = clean(product.product_name_ro || product.product_name), brand = clean(product.brands)
  // Restricted-circulation codes can identify different products at different retailers.
  if (!validCode(code) || /^(?:2|02|04)/.test(code) || seen.has(code) || !name || name.length > 200 || brand.length > 200 || /[\u0000-\u001f]/.test(name + brand)) continue
  const normalized = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const tag = /\b(?:bere|beer)\b|bierbere/.test(normalized) && !/\b(?:carnati|carnaciori|salam|sos|pui)\b/.test(normalized) ? 'bere' :
    /\b(?:salam|salami)\b/.test(normalized) && !/salam de (?:biscuit|ciocolat)/.test(normalized) ? 'salam' : null
  if (!tag) continue
  seen.add(code)
  products.push([code, name, brand, tag])
}
products.sort((a, b) => a[0].localeCompare(b[0], 'en'))
const output = '// Contains Open Food Facts data under ODbL 1.0. See docs/product-catalog.md.\n' +
  'export const romanianCategorySeed: ReadonlyArray<readonly [string, string, string, \'bere\' | \'salam\']> = [\n' +
  products.map(item => '  ' + JSON.stringify(item) + ',').join('\n') + '\n]\n'
await writeFile(new URL('../lib/data/romanian-category-seed.ts', import.meta.url), output)
console.log(JSON.stringify({ malformed, added: products.length, beer: products.filter(p => p[3] === 'bere').length,
  salami: products.filter(p => p[3] === 'salam').length }))
