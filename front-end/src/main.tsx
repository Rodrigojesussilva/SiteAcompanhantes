import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'
import './seductive-red-theme.css'
import { startOfflineSync } from './offline-queue'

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
  startOfflineSync()
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    void navigator.serviceWorker.register('/service-worker.js', { scope: '/' }).catch(error => {
      console.warn('Não foi possível ativar o modo offline.', error)
    })
  }
  try {
    await removeLegacyMockWorker()
  } catch (error) {
    console.warn('Não foi possível remover o antigo service worker de demonstração.', error)
  }
  ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
}

start()
