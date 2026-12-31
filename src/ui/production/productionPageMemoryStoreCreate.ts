export type ProductionPageMemoryScope = {
  readonly realmId: string
  readonly subjectId: string
}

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
