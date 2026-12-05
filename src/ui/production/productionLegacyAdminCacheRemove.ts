/** Key prefixes of the admin list caches that used to be written to localStorage (users, roles, realm administrators). */
const legacyAdminCachePrefixes = [
  "authworks.admin.users.",
  "authworks.admin.roles.",
  "authworks.admin.realmAdministrators.",
]

/**
 * Removes the admin list snapshots an earlier build wrote to localStorage, so stale user data does not linger on disk.
 * Best effort: a blocked or unavailable storage is ignored.
 */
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
  } catch {
    // Storage may be blocked; nothing on disk can be removed then.
  }
}
