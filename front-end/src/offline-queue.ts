type QueueRecord = {
  id: string
  path: string
  method: string
  iv: Uint8Array
  encryptedBody: ArrayBuffer
  createdAt: number
  lastError?: string
}

const databaseName = 'fogo-paixao-offline'
const storeName = 'pending-submissions'
const keyStoreName = 'device-key'
const changedEvent = 'fogo:offline-queue-changed'
const syncablePaths = new Set([
  '/api/verifications',
  '/api/visitor/age-verification',
  '/api/privacy/requests',
  '/api/reports',
  '/api/advertiser/profile',
  '/api/advertiser/identity/selfie',
  '/api/advertiser/vip-photos',
])

export class OfflineSubmissionQueuedError extends Error {
  readonly queueId: string

  constructor(queueId: string) {
    super('Sem conexão com o servidor. O envio foi criptografado e guardado neste aparelho; ele será reenviado automaticamente quando a conexão voltar.')
    this.name = 'OfflineSubmissionQueuedError'
    this.queueId = queueId
  }
}

export type EncryptedOfflineData = { iv: number[]; ciphertext: number[] }

export const encryptOfflineData = async (value: unknown): Promise<EncryptedOfflineData> => {
  const db = await openDatabase()
  try {
    const key = await getDeviceKey(db)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)))
    return { iv: Array.from(iv), ciphertext: Array.from(new Uint8Array(ciphertext)) }
  } finally { db.close() }
}

export const decryptOfflineData = async <T>(value: EncryptedOfflineData): Promise<T> => {
  const db = await openDatabase()
  try {
    const key = await getDeviceKey(db)
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(value.iv) }, key, new Uint8Array(value.ciphertext))
    return JSON.parse(new TextDecoder().decode(plaintext)) as T
  } finally { db.close() }
}

export const queueOfflineSubmission = async (path: string, method: string, body: string) => {
  if (!syncablePaths.has(path)) throw new Error('Este envio não pode ser guardado para sincronização offline.')
  return new OfflineSubmissionQueuedError(await enqueue(path, method, body))
}

const openDatabase = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(databaseName, 1)
  request.onupgradeneeded = () => {
    const db = request.result
    if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName, { keyPath: 'id' })
    if (!db.objectStoreNames.contains(keyStoreName)) db.createObjectStore(keyStoreName)
  }
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento offline.'))
})

const getDeviceKey = async (db: IDBDatabase) => {
  const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const request = db.transaction(keyStoreName).objectStore(keyStoreName).get('aes-gcm-v1')
    request.onsuccess = () => resolve(request.result as CryptoKey | undefined)
    request.onerror = () => reject(request.error || new Error('Não foi possível carregar a chave local.'))
  })
  if (existing) return existing
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(keyStoreName, 'readwrite')
    transaction.objectStore(keyStoreName).put(key, 'aes-gcm-v1')
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error || new Error('Não foi possível guardar a chave local.'))
  })
  return key
}

const notifyQueueChange = async () => {
  try {
    const count = await getOfflineQueueCount()
    window.dispatchEvent(new CustomEvent(changedEvent, { detail: { pending: count } }))
  } catch { /* IndexedDB indisponível: a tela ainda poderá usar o servidor normalmente. */ }
}

export const getOfflineQueueCount = async () => {
  const db = await openDatabase()
  try {
    return await new Promise<number>((resolve, reject) => {
      const request = db.transaction(storeName).objectStore(storeName).count()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

const enqueue = async (path: string, method: string, body: string) => {
  void navigator.storage?.persist?.().catch(() => false)
  const db = await openDatabase()
  try {
    const key = await getDeviceKey(db)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const encryptedBody = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(body))
    const record: QueueRecord = { id: crypto.randomUUID(), path, method, iv, encryptedBody, createdAt: Date.now() }
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).add(record)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
    await notifyQueueChange()
    return record.id
  } finally { db.close() }
}

const getAllRecords = (db: IDBDatabase) => new Promise<QueueRecord[]>((resolve, reject) => {
  const request = db.transaction(storeName).objectStore(storeName).getAll()
  request.onsuccess = () => resolve(request.result as QueueRecord[])
  request.onerror = () => reject(request.error)
})

const deleteRecord = (db: IDBDatabase, id: string) => new Promise<void>((resolve, reject) => {
  const transaction = db.transaction(storeName, 'readwrite')
  transaction.objectStore(storeName).delete(id)
  transaction.oncomplete = () => resolve()
  transaction.onerror = () => reject(transaction.error)
})

export const flushOfflineQueue = async () => {
  if (!navigator.onLine) return
  const db = await openDatabase()
  try {
    const key = await getDeviceKey(db)
    const records = (await getAllRecords(db)).sort((a, b) => a.createdAt - b.createdAt)
    for (const record of records) {
      let body: string
      try {
        const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv }, key, record.encryptedBody)
        body = new TextDecoder().decode(plaintext)
      } catch {
        await deleteRecord(db, record.id)
        continue
      }
      try {
        const response = await fetch(record.path, {
          method: record.method,
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Offline-Submission-Id': record.id },
          body,
          signal: AbortSignal.timeout(20_000),
        })
        if (response.ok) {
          await deleteRecord(db, record.id)
          continue
        }
        if (response.status < 500 && response.status !== 408 && response.status !== 429) {
          record.lastError = `O servidor recusou o envio (${response.status}). Entre novamente ou revise o formulário.`
          const transaction = db.transaction(storeName, 'readwrite')
          transaction.objectStore(storeName).put(record)
          break
        }
        break
      } catch { break }
    }
  } finally {
    db.close()
    await notifyQueueChange()
  }
}

export const startOfflineSync = () => {
  const sync = () => { void flushOfflineQueue().catch(() => undefined) }
  window.addEventListener('online', sync)
  window.addEventListener('focus', sync)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync() })
  const retryTimer = window.setInterval(sync, 30_000)
  if (navigator.onLine) window.setTimeout(sync, 500)
  return () => {
    window.removeEventListener('online', sync)
    window.removeEventListener('focus', sync)
    window.clearInterval(retryTimer)
  }
}

export const offlineQueueChangedEvent = changedEvent
