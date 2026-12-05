/** A snapshot is scoped to one realm and one signed-in subject; it never crosses either boundary. */
export type ProductionPageMemoryScope = {
  readonly realmId: string
  readonly subjectId: string
}

/**
 * In-memory, bounded store of last-good page content. It lives only in the JavaScript heap of the current document,
 * so nothing reaches disk and a full page load starts empty.
 *
 * - Entries are keyed by `identity` (the page screen plus its tenant identity) and `query` (search, filters, page
 *   token, sort, tab). Both are combined with the active realm and subject, so another user never reads them.
 * - Without a scope (not signed in, demo, bootstrap pending) nothing is stored or returned.
 * - Changing the scope drops every entry, so a user switch can never show the previous subject's content.
 * - Least recently used entries are evicted once `maxEntries` is reached.
 */
export function productionPageMemoryStoreCreate(options: { readonly maxEntries: number }) {
  const entries = new Map<string, unknown>()
  let scope: ProductionPageMemoryScope | undefined
  let scopeKey: string | undefined

  const keyFor = (identity: string, query: string): string | undefined => {
    if (scopeKey === undefined) return undefined
    return `${scopeKey}\u0000${identity}\u0000${query}`
  }

  return {
    clear: () => {
      entries.clear()
    },
    /** Sets the realm and subject the snapshots belong to. A different scope clears the store. */
    scopeSet: (next: ProductionPageMemoryScope | undefined) => {
      const nextKey = next === undefined ? undefined : `${next.realmId}\u0000${next.subjectId}`
      if (nextKey !== scopeKey) entries.clear()
      scope = next
      scopeKey = nextKey
    },
    scopeGet: () => scope,
    get: <T>(identity: string, query: string): T | undefined => {
      const key = keyFor(identity, query)
      if (key === undefined || !entries.has(key)) return undefined
      const value = entries.get(key) as T
      // Re-insert so the most recently read entry is the last to be evicted.
      entries.delete(key)
      entries.set(key, value)
      return value
    },
    set: (identity: string, query: string, value: unknown): void => {
      const key = keyFor(identity, query)
      if (key === undefined) return
      entries.delete(key)
      entries.set(key, value)
      while (entries.size > options.maxEntries) {
        const oldest = entries.keys().next().value
        if (oldest === undefined) break
        entries.delete(oldest)
      }
    },
    size: () => entries.size,
  }
}
