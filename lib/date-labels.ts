export function getCasaSmartDateLabels(date = new Date()) {
  const timeZone = 'Europe/Bucharest'
  return {
    todayLabel: new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', timeZone }).format(date),
    weekdayLabel: new Intl.DateTimeFormat('ro-RO', { weekday: 'long', timeZone }).format(date).toLocaleUpperCase('ro-RO'),
  }
}
