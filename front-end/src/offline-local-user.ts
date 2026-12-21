import { decryptOfflineData, encryptOfflineData, type EncryptedOfflineData } from './offline-queue'

const databaseName = 'fogo-paixao-local-users-v1'
const storeName = 'users'
const passwordIterations = 310_000

type LocalUserRecord = {
  id: string
  email: string
  displayName: string
  salt: number[]
  passwordHash: number[]
  encryptedProfile: EncryptedOfflineData
  createdAt: string
}

export type OfflineLocalUser = { id: string; email: string; displayName: string; profile: unknown; createdAt: string }

const openDatabase = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(databaseName, 1)
  request.onupgradeneeded = () => {
    const db = request.result
    if (!db.objectStoreNames.contains(storeName)) {
      const store = db.createObjectStore(storeName, { keyPath: 'id' })
      store.createIndex('email', 'email', { unique: true })
    }
  }
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error || new Error('Não foi possível abrir as contas locais.'))
})

const derivePasswordHash = async (password: string, salt: Uint8Array) => {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const result = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: passwordIterations }, material, 256)
  return Array.from(new Uint8Array(result))
}

const sameBytes = (left: number[], right: number[]) => {
  if (left.length !== right.length) return false
  let difference = 0
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index]
  return difference === 0
}

const getByEmail = (store: IDBObjectStore, email: string) => new Promise<LocalUserRecord | undefined>((resolve, reject) => {
  const request = store.index('email').get(email)
  request.onsuccess = () => resolve(request.result as LocalUserRecord | undefined)
  request.onerror = () => reject(request.error)
})

export const createOfflineLocalUser = async (displayName: string, emailValue: string, password: string, initialProfile: unknown) => {
  const displayNameValue = displayName.trim()
  const email = emailValue.trim().toLowerCase()
  if (displayNameValue.length < 2) throw new Error('Informe seu nome para criar a conta local.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Informe um e-mail válido para esta conta local.')
  if (password.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.')
  const db = await openDatabase()
  try {
    const store = db.transaction(storeName, 'readonly').objectStore(storeName)
    if (await getByEmail(store, email)) throw new Error('Já existe uma conta local com este e-mail neste aparelho.')
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const id = `offline:${crypto.randomUUID()}`
    const encryptedProfile = await encryptOfflineData(initialProfile)
    const account: LocalUserRecord = {
      id,
      email,
      displayName: displayNameValue,
      salt: Array.from(salt),
      passwordHash: await derivePasswordHash(password, salt),
      encryptedProfile,
      createdAt: new Date().toISOString(),
    }
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).add(account)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
    return { id: account.id, email: account.email, displayName: account.displayName, profile: initialProfile, createdAt: account.createdAt }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'ConstraintError') throw new Error('Já existe uma conta local com este e-mail neste aparelho.')
    throw error
  } finally { db.close() }
}

export const authenticateOfflineLocalUser = async (emailValue: string, password: string) => {
  const email = emailValue.trim().toLowerCase()
  const db = await openDatabase()
  try {
    const account = await getByEmail(db.transaction(storeName, 'readonly').objectStore(storeName), email)
    if (!account || !sameBytes(account.passwordHash, await derivePasswordHash(password, new Uint8Array(account.salt)))) throw new Error('E-mail ou senha local incorretos.')
    return {
      id: account.id,
      email: account.email,
      displayName: account.displayName,
      profile: await decryptOfflineData(account.encryptedProfile),
      createdAt: account.createdAt,
    }
  } finally { db.close() }
}

export const getOfflineLocalUser = async (id: string): Promise<OfflineLocalUser | null> => {
  const db = await openDatabase()
  try {
    const account = await new Promise<LocalUserRecord | undefined>((resolve, reject) => {
      const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(id)
      request.onsuccess = () => resolve(request.result as LocalUserRecord | undefined)
      request.onerror = () => reject(request.error)
    })
    if (!account) return null
    return { id: account.id, email: account.email, displayName: account.displayName, profile: await decryptOfflineData(account.encryptedProfile), createdAt: account.createdAt }
  } finally { db.close() }
}

export const saveOfflineLocalUserProfile = async (id: string, profile: unknown) => {
  const db = await openDatabase()
  try {
    const account = await new Promise<LocalUserRecord | undefined>((resolve, reject) => {
      const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(id)
      request.onsuccess = () => resolve(request.result as LocalUserRecord | undefined)
      request.onerror = () => reject(request.error)
    })
    if (!account) throw new Error('A conta local deste aparelho não foi encontrada.')
    const updated = { ...account, encryptedProfile: await encryptOfflineData(profile) }
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).put(updated)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}
