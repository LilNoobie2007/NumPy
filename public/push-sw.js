// Loaded by the generated service worker (see vite.config.ts → workbox.importScripts).
// Shows a reminder when a push arrives, and opens the app when it is tapped.

self.addEventListener('push', (event) => {
  let data = {}
  if (event.data) {
    try {
      data = event.data.json()
    } catch {
      data = { body: event.data.text() }
    }
  }
  const title = typeof data.title === 'string' && data.title ? data.title.slice(0, 60) : 'NumPy'
  const body = typeof data.body === 'string' ? data.body.slice(0, 300) : ''
  const tag = typeof data.tag === 'string' && data.tag ? data.tag : 'numpy'
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192.png',
      badge: '/pwa-192.png',
      tag,
      renotify: true,
      data: { url: typeof data.url === 'string' ? data.url : '/app' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // only ever open pages of this app
  let target = new URL('/app', self.location.origin)
  try {
    const u = new URL(event.notification.data && event.notification.data.url, self.location.origin)
    if (u.origin === self.location.origin) target = u
  } catch {
    /* keep the default */
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          if ('navigate' in c) c.navigate(target.href)
          return c.focus()
        }
      }
      return self.clients.openWindow(target.href)
    }),
  )
})