import test from 'node:test'
import assert from 'node:assert/strict'
import { accentColors, defaultInventoryCategories, normalizeCustomCategories, normalizeCustomCategory, fontScaleOptions, normalizeFontScale } from '../lib/household-customization.ts'

test('Paleta are identificatori unici și tema implicită este pădure', () => {
  assert.equal(accentColors[0].id, 'forest')
  assert.equal(new Set(accentColors.map(color => color.id)).size, accentColors.length)
  assert.ok(defaultInventoryCategories.includes('Alimente'))
})

test('Numele categoriilor sunt normalizate și duplicatele implicite sunt respinse', () => {
  assert.equal(normalizeCustomCategory('  Produse   pentru   grădină '), 'Produse pentru grădină')
  assert.throws(() => normalizeCustomCategory('alimente'), /există deja/)
  assert.throws(() => normalizeCustomCategory('<script>'), /caractere/)
  assert.throws(() => normalizeCustomCategory('x'), /2 și 32/)
})

test('Categoriile salvate sunt curățate de duplicate și valori invalide', () => {
  assert.deepEqual(normalizeCustomCategories(['Grădină', ' grădină ', 'Casă', '<x>', 'Atelier']), ['Grădină', 'Atelier'])
})

test('Dimensiunile textului permit doar opțiunile lizibile definite', () => {
  assert.deepEqual(fontScaleOptions.map(option => option.value), [1, 1.15, 1.3])
  assert.equal(normalizeFontScale(1.15), 1.15)
  assert.equal(normalizeFontScale(99), 1)
  assert.equal(normalizeFontScale('invalid'), 1)
})
