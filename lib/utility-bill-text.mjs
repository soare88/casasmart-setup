const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function unique(values) {
  const distinct = [...new Set(values.filter(Boolean))]
  return distinct.length === 1 ? distinct[0] : undefined
}

function dateValue(value) {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const local = value.match(/^(\d{2})[./](\d{2})[./](\d{4})$/)
  const date = iso ? value : local ? local[3] + '-' + local[2] + '-' + local[1] : ''
  if (!date) return undefined
  const parsed = new Date(date + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : undefined
}

function moneyValue(value) {
  // Romanian decimal comma, optional thousands separators, or a decimal point.
  let number = value.replace(/[\s\u00a0]/g, '')
  if (number.includes(',')) {
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(number)) return undefined
    number = number.replace(/\./g, '').replace(',', '.')
  } else if (!/^\d+(?:\.\d{2})?$/.test(number)) return undefined
  const amount = Number(number)
  return amount > 0 && amount <= 1000000 ? amount.toFixed(2) : undefined
}

export function parseUtilityBillText(text) {
  if (typeof text !== 'string' || text.length > 20000) throw new Error('Textul poate avea cel mult 20.000 de caractere.')
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  function values(label) {
    const found = []
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const match = normalize(line).match(label)
      if (!match) continue
      const tail = line.slice(match[0].length)
      if (tail.trim() && !/^\s*[:=–-]/.test(tail) && !/^\s+\d/.test(tail)) continue
      // Match the label on a single line; use the following line only if the label is alone.
      const remainder = tail.replace(/^\s*[:=–-]?\s*/, '')
      if (remainder) found.push(remainder)
      else if (lines[i + 1] && !/^[\p{L} .-]{2,60}[:=]/u.test(lines[i + 1])) found.push(lines[i + 1])
    }
    return found
  }
  const provider = unique(values(/^(?:furnizor(?:ul)?|emitent(?:ul)?)(?=\s|:|=|$)/)
    .map(v => v.length <= 100 && !/[\u0000-\u001f]/.test(v) ? v : undefined))
  const amount = unique(values(/^(?:total (?:de plata|plata)|valoare totala de plata|suma de plata)(?=\s|:|=|$)/)
    .map(v => {
      const match = v.match(/^([\d.,\s\u00a0]+)\s*(?:lei|ron)?\s*$/i)
      return match ? moneyValue(match[1]) : undefined
    }))
  const dueDate = unique(values(/^(?:data scadentei|data scadenta|scadenta la|scadenta|termen de plata)(?=\s|:|=|$)/)
    .map(v => dateValue(v.trim())))
  const billingPeriod = unique(values(/^(?:luna facturii|luna de facturare|perioada de facturare)(?=\s|:|=|$)/)
    .map(v => {
      const iso = v.match(/^(\d{4})-(0[1-9]|1[0-2])$/)
      const local = v.match(/^(0[1-9]|1[0-2])[./](\d{4})$/)
      return iso ? iso[1] + '-' + iso[2] : local ? local[2] + '-' + local[1] : undefined
    }))
  const reference = unique(values(/^(?:numar(?:ul)? (?:de )?factura|nr\.? (?:de )?factura)(?=\s|:|=|$)/)
    .map(v => v.length <= 120 && !/[\u0000-\u001f]/.test(v) ? v : undefined))
  const serviceType = unique(values(/^(?:tip(?:ul)? (?:de )?utilitate|serviciu)(?=\s|:|=|$)/).map(v => {
    const type = normalize(v)
    const types = { electricitate: 'electricity', 'energie electrica': 'electricity', gaze: 'gas', 'gaze naturale': 'gas',
      apa: 'water', internet: 'internet', 'telefonie mobila': 'mobile' }
    return Object.hasOwn(types, type) ? types[type] : undefined
  }))
  return Object.fromEntries(Object.entries({ provider, amount, dueDate, billingPeriod, reference, serviceType }).filter(([, v]) => v !== undefined))
}
