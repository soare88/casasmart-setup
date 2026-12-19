const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function escapeText(value) {
  return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,')
}

function fold(line) {
  const parts = []
  let current = ''
  let bytes = 0
  for (const char of line) {
    const size = Buffer.byteLength(char, 'utf8')
    if (bytes + size > 75) {
      parts.push(current)
      current = ' '
      bytes = 1
    }
    current += char
    bytes += size
  }
  parts.push(current)
  return parts.join('\r\n')
}

export function utilityBillCalendar(bill, now = new Date()) {
  if (!idPattern.test(bill.id) || !/^\d{4}-\d{2}-\d{2}$/.test(bill.dueDate)) throw new Error('Invalid calendar event')
  const date = new Date(bill.dueDate + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== bill.dueDate) throw new Error('Invalid calendar date')
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const amount = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON' }).format(Number(bill.amount))
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CasaSmart//Utilitati//RO', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + bill.id + '@casasmart', 'DTSTAMP:' + stamp,
    'DTSTART;VALUE=DATE:' + bill.dueDate.replace(/-/g, ''),
    'SUMMARY:' + escapeText('Scadență ' + bill.provider),
    'DESCRIPTION:' + escapeText('Factură utilități · ' + amount),
    'BEGIN:VALARM', 'TRIGGER:-P2D', 'ACTION:DISPLAY', 'DESCRIPTION:Scadență utilități în două zile', 'END:VALARM',
    'BEGIN:VALARM', 'TRIGGER:PT9H', 'ACTION:DISPLAY', 'DESCRIPTION:Scadență utilități astăzi', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}
