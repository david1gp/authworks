const storageKey = "authworks.account.acknowledged-recovery-codes"

let storageOverride: Storage | undefined

const sessionStorageGet = (): Storage | undefined => {
  if (storageOverride !== undefined) return storageOverride
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage
  } catch {
    return undefined
  }
}

const memory = new Set<string>()

const readAll = (): ReadonlySet<string> => {
  const storage = sessionStorageGet()
  if (storage === undefined) return memory
  try {
    const parsed: unknown = JSON.parse(storage.getItem(storageKey) ?? "[]")
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [])
  } catch {
    return memory
  }
}

export const accountRecoveryCodeAcknowledgementStore = {
  acknowledged: (marker: string) => readAll().has(marker),
  acknowledge: (marker: string) => {
    memory.add(marker)
    const storage = sessionStorageGet()
    if (storage === undefined) return
    try {
      storage.setItem(storageKey, JSON.stringify([...readAll(), marker]))
    } catch {}
  },
  markerBuild: (userId: string, issuedAt: number | null | undefined) => `${userId}:${issuedAt ?? "initial"}`,
  storageSet: (storage: Storage | undefined) => {
    storageOverride = storage
    memory.clear()
  },
}
