import React from 'react'
import ReactDOM from 'react-dom/client'
import AdminApp from '../AdminApp'
import '../admin.css'

async function removeLegacyMockWorker() {
  if (!('serviceWorker' in navigator)) return
  const registrations = await navigator.serviceWorker.getRegistrations()
  const oldMockWorkers = registrations.filter(registration =>
    [registration.active, registration.waiting, registration.installing].some(worker => worker?.scriptURL.endsWith('/mockServiceWorker.js')),
  )
  if (oldMockWorkers.length === 0) return
  await Promise.all(oldMockWorkers.map(registration => registration.unregister()))
  if (navigator.serviceWorker.controller?.scriptURL.endsWith('/mockServiceWorker.js')) {
    window.location.reload()
    return
  }
}

async function start() {
  try {
    await removeLegacyMockWorker()
  } catch (error) {
    console.warn('Não foi possível remover o antigo service worker de demonstração.', error)
  }
  ReactDOM.createRoot(document.getElementById('admin-root')!).render(<React.StrictMode><AdminApp /></React.StrictMode>)
}

start()
