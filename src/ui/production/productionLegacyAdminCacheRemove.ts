const legacyAdminCachePrefixes = [
  "authworks.admin.users.",
  "authworks.admin.roles.",
  "authworks.admin.realmAdministrators.",
]

export function productionLegacyAdminCacheRemove(readStorage: () => Storage | undefined): void {
  try {
    const storage = readStorage()
    if (storage === undefined) return
    const keys: string[] = []
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (key !== null) keys.push(key)
    }
    for (const key of keys) {
      if (legacyAdminCachePrefixes.some((prefix) => key.startsWith(prefix))) storage.removeItem(key)
    }
  } catch {}
}
