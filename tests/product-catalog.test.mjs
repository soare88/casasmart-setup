import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function loadTypeScriptModule(path) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  runInNewContext(output, { exports })
  return exports
}

const { romanianProductSeed } = loadTypeScriptModule('../lib/data/romanian-product-seed.ts')
const { searchLocalProductSuggestions } = loadTypeScriptModule('../lib/product-name-suggestions.ts')

function validGtin(code) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false
  let sum = 0
  for (let i = code.length - 2, weight = 3; i >= 0; i--, weight = 4 - weight) {
    sum += Number(code[i]) * weight
  }
  return (10 - sum % 10) % 10 === Number(code.at(-1))
}

test('catalogul conține coduri GTIN valide și unice', () => {
  const codes = romanianProductSeed.map(([code]) => code)
  assert.ok(codes.length >= 500)
  assert.equal(new Set(codes).size, codes.length)
  for (const [code, name] of romanianProductSeed) {
    assert.ok(validGtin(code), code)
    assert.ok(name.trim(), code)
  }
})

test('bere și salam oferă sugestii de mărci', () => {
  const brands = searchLocalProductSuggestions('bere', 8).map((item) => item.brand)
  for (const brand of ['Skol', 'Tuborg', 'Heineken']) assert.ok(brands.includes(brand))
  assert.ok(searchLocalProductSuggestions('salam', 8).length > 0)
})
