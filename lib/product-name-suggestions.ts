export type ProductNameSuggestion = {
  name: string
  brand: string
  category: 'Alimente'
  categories: string
}

const suggestions: ProductNameSuggestion[] = [
  { name: 'Bere blondă', brand: 'Ursus', category: 'Alimente', categories: 'Bere · blondă' },
  { name: 'Bere blondă', brand: 'Timișoreana', category: 'Alimente', categories: 'Bere · blondă' },
  { name: 'Bere blondă', brand: 'Bergenbier', category: 'Alimente', categories: 'Bere · blondă' },
  { name: 'Bere blondă', brand: 'Ciuc', category: 'Alimente', categories: 'Bere · blondă' },
  { name: 'Bere blondă', brand: 'Skol', category: 'Alimente', categories: 'Bere · blondă' },
  { name: 'Bere blondă', brand: 'Tuborg', category: 'Alimente', categories: 'Bere · blondă' },
  { name: 'Bere blondă', brand: 'Heineken', category: 'Alimente', categories: 'Bere · blondă' },
  { name: 'Bere fără alcool', brand: 'Ursus', category: 'Alimente', categories: 'Bere · fără alcool' },
  { name: 'Bere fără alcool', brand: 'Bergenbier', category: 'Alimente', categories: 'Bere · fără alcool' },
  { name: 'Bere IPA', brand: '', category: 'Alimente', categories: 'Bere · IPA' },
  { name: 'Bere neagră', brand: '', category: 'Alimente', categories: 'Bere · neagră' },
  { name: 'Salam de Sibiu', brand: 'Agricola', category: 'Alimente', categories: 'Salam · crud-uscat' },
  { name: 'Salam de Sibiu', brand: 'Cris-Tim', category: 'Alimente', categories: 'Salam · crud-uscat' },
  { name: 'Salam Victoria', brand: 'Cris-Tim', category: 'Alimente', categories: 'Salam · fiert' },
  { name: 'Salam Victoria', brand: 'Fox', category: 'Alimente', categories: 'Salam · fiert' },
  { name: 'Salam de vară', brand: 'Caroli', category: 'Alimente', categories: 'Salam · fiert-afumat' },
  { name: 'Salam de vară', brand: 'Angst', category: 'Alimente', categories: 'Salam · fiert-afumat' },
  { name: 'Salam crud-uscat', brand: '', category: 'Alimente', categories: 'Salam · crud-uscat' },
  { name: 'Salam picant', brand: '', category: 'Alimente', categories: 'Salam · picant' },
]

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('ro-RO').trim()
}

export function searchLocalProductSuggestions(query: string, limit: number) {
  const normalizedQuery = normalize(query)
  if (normalizedQuery.length < 3) return []

  const matches = suggestions
    .filter((item) => normalize(`${item.name} ${item.brand} ${item.categories}`).includes(normalizedQuery))
  const broadPicks: Array<[string, string]> | null = normalizedQuery === 'bere'
    ? [['Bere blondă', 'Skol'], ['Bere blondă', 'Tuborg'], ['Bere blondă', 'Heineken'], ['Bere blondă', 'Ursus'], ['Bere blondă', 'Timișoreana'], ['Bere fără alcool', 'Bergenbier'], ['Bere IPA', ''], ['Bere neagră', '']]
    : normalizedQuery === 'salam'
      ? [['Salam de Sibiu', 'Agricola'], ['Salam Victoria', 'Cris-Tim'], ['Salam de vară', 'Caroli'], ['Salam crud-uscat', ''], ['Salam picant', '']]
      : null

  if (broadPicks) {
    return broadPicks
      .map(([name, brand]) => matches.find((item) => item.name === name && item.brand === brand))
      .filter((item): item is ProductNameSuggestion => Boolean(item))
      .slice(0, Math.max(0, limit))
  }

  return matches.slice(0, Math.max(0, limit))
}
