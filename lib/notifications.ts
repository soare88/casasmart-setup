export type StockAlerts = { lowStock: string[]; expiring: string[] }

export type NotificationStatus = NotificationPermission | 'unsupported'

function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator
}

export async function requestStockNotifications(): Promise<NotificationStatus> {
  if (!notificationsSupported()) return 'unsupported'
  return Notification.requestPermission()
}

function summarizeNames(names: string[]) {
  const shown = names.slice(0, 3).join(', ')
  return names.length > 3 ? `${shown} și încă ${names.length - 3}` : shown
}

// Notifications use fixed tags, so the browser replaces an earlier alert instead of stacking duplicates.
export async function showStockAlerts({ lowStock, expiring }: StockAlerts) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return

  const registration = await navigator.serviceWorker.ready
  const options = { icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', renotify: false, data: { url: '/' } }

  if (lowStock.length > 0) {
    await registration.showNotification('Stoc redus', {
      ...options,
      tag: 'low-stock',
      body: `Aproape pe terminate: ${summarizeNames(lowStock)}.`,
    })
  }
  if (expiring.length > 0) {
    await registration.showNotification('Produse care expiră', {
      ...options,
      tag: 'expiring',
      body: `Verifică data de expirare: ${summarizeNames(expiring)}.`,
    })
  }
}
