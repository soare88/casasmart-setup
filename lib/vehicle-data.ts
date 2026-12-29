export const vehicleFuelTypes = ['benzină', 'motorină', 'hibrid', 'electric', 'GPL', 'altul'] as const

export function validDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function daysUntil(date: string, today: string) {
  if (!validDateOnly(date) || !validDateOnly(today)) return null
  return Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000)
}

export function consumptionPer100(km: number, litres: number) {
  return km > 0 && litres > 0 ? Math.round(litres / km * 10000) / 100 : null
}

const vehicleDeadlines = [
  ['itpDate', 'ITP'],
  ['rcaDate', 'RCA'],
  ['cascoDate', 'CASCO'],
  ['vignetteDate', 'Rovinietă'],
] as const

export function upcomingVehicleDeadlines(
  vehicles: readonly { id: string; name: string; itpDate: string; rcaDate: string; cascoDate: string; vignetteDate: string }[],
  today: string,
  withinDays = 30,
) {
  if (!validDateOnly(today) || !Number.isInteger(withinDays) || withinDays < 0 || withinDays > 365) return []
  return vehicles.flatMap(vehicle => vehicleDeadlines.flatMap(([key, label]) => {
    const date = vehicle[key]
    const days = daysUntil(date, today)
    return days !== null && days <= withinDays ? [{ vehicleId: vehicle.id, vehicleName: vehicle.name, label, date, days }] : []
  })).sort((a, b) => a.days - b.days || a.vehicleName.localeCompare(b.vehicleName, 'ro') || a.label.localeCompare(b.label, 'ro'))
}
