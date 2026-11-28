type CacheEntry = {
  value: unknown
  expiresAt: number
}

const STORAGE_KEY = 'shavtsak-redis'

function readStore(): Record<string, CacheEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as Record<string, CacheEntry>
  } catch {
    return {}
  }
}

function writeStore(store: Record<string, CacheEntry>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
}

export function cacheGet<T>(key: string): T | null {
  const store = readStore()
  const entry = store[key]
  if (!entry) return null
  if (Date.now() >= entry.expiresAt) {
    delete store[key]
    writeStore(store)
    return null
  }
  return entry.value as T
}

export function cacheSet<T>(key: string, value: T, ttlMs: number) {
  const store = readStore()
  store[key] = { value, expiresAt: Date.now() + ttlMs }
  writeStore(store)
}

export function cacheDelete(key: string) {
  const store = readStore()
  delete store[key]
  writeStore(store)
}
