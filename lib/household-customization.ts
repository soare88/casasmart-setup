export const defaultInventoryCategories = ['Alimente', 'Curățenie', 'Igienă', 'Bucătărie', 'Casă', 'Altele'] as const

export const accentColors = [
  { id: 'forest', label: 'Pădure', color: '#245c43', dark: '#194631', soft: '#eaf1e9', ring: '#8db99a' },
  { id: 'ocean', label: 'Ocean', color: '#2563a6', dark: '#1e4f86', soft: '#eaf1fa', ring: '#8bb6df' },
  { id: 'plum', label: 'Prună', color: '#76529b', dark: '#5e407c', soft: '#f1ecf7', ring: '#b5a0ce' },
  { id: 'terracotta', label: 'Teracotă', color: '#ad593c', dark: '#8b452f', soft: '#faeee9', ring: '#d9a18e' },
  { id: 'rose', label: 'Vișiniu', color: '#a43e58', dark: '#813047', soft: '#f8ecef', ring: '#d39aaa' },
  { id: 'slate', label: 'Ardezie', color: '#526477', dark: '#3e4d5d', soft: '#edf0f3', ring: '#9eabb8' },
] as const

export type AccentId = typeof accentColors[number]['id']

export const fontScaleOptions = [
  { value: 1, label: 'Normală' },
  { value: 1.15, label: 'Mare' },
  { value: 1.3, label: 'Foarte mare' },
] as const

export function normalizeFontScale(value: unknown) {
  const scale = Number(value)
  return fontScaleOptions.some(option => option.value === scale) ? scale : 1
}

export function normalizeCustomCategory(value: unknown) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (name.length < 2 || name.length > 32 || /[<>\u0000-\u001f]/.test(name)) {
    throw new Error('Categoria trebuie să aibă între 2 și 32 de caractere.')
  }
  if ((defaultInventoryCategories as readonly string[]).some(item => item.toLocaleLowerCase('ro-RO') === name.toLocaleLowerCase('ro-RO'))) {
    throw new Error('Categoria există deja în lista implicită.')
  }
  return name
}

export function normalizeCustomCategories(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const output: string[] = []
  for (const raw of value.slice(0, 40)) {
    try {
      const name = normalizeCustomCategory(raw)
      if (!output.some(item => item.toLocaleLowerCase('ro-RO') === name.toLocaleLowerCase('ro-RO'))) output.push(name)
    } catch { /* Ignore malformed rows already stored in the database. */ }
  }
  return output
}
