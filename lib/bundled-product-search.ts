import { romanianProductSeed } from '@/lib/data/romanian-product-seed'
import { searchLocalProductSuggestions } from '@/lib/product-name-suggestions'

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

function productFromSeed([barcode, name, brand, beer]: typeof romanianProductSeed[number]) {
  return {
    barcode, name, brand, quantity: '', categories: beer ? 'bere, beer' : '',
    productType: 'Aliment', category: 'Alimente', imageUrl: '',
    productUrl: `https://world.openfoodfacts.org/product/${barcode}`,
  }
}

export function findBundledProduct(barcode: string) {
  const item = romanianProductSeed.find(([code]) => code === barcode)
  return item ? productFromSeed(item) : null
}

type ProductSearchResult = {
  barcode: string | null
  suggestion?: boolean
  name: string
  brand: string
  quantity: string
  categories: string
  productType: string
  category: string
  imageUrl: string
  productUrl: string
}

export function searchBundledProducts(query: string): ProductSearchResult[] {
  const q = normalize(query)
  if (q.length < 3) return []
  const matches = romanianProductSeed.map(productFromSeed)
    .filter((item) => normalize(`${item.name} ${item.brand} ${item.categories}`).includes(q))
    .slice(0, 8)
  const suggestions = searchLocalProductSuggestions(query, 8).map((item) => ({
    ...item, barcode: null, quantity: '', productType: 'Sugestie orientativă',
    imageUrl: '', productUrl: '', suggestion: true,
  }))
  return [...matches, ...suggestions]
}
