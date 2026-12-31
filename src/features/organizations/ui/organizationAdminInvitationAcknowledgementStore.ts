const storageKey = "authworks.organizations.acknowledged-invitations"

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

export const organizationAdminInvitationAcknowledgementStore = {
  acknowledged: (marker: string) => readAll().has(marker),
  acknowledge: (marker: string) => {
    memory.add(marker)
    const storage = sessionStorageGet()
    if (storage === undefined) return
    try {
      storage.setItem(storageKey, JSON.stringify([...readAll(), marker]))
    } catch {}
  },
  markerBuild: (organizationId: string, fixtureState = "one-time") => `${organizationId}:${fixtureState}`,
  storageSet: (storage: Storage | undefined) => {
    storageOverride = storage
    memory.clear()
  },
}
