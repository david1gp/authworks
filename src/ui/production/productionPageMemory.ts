import { productionPageMemoryStoreCreate } from "./productionPageMemoryStoreCreate.js"

/**
 * Last-good page content for client navigation and revisits, bounded to 50 screens. Page states read it before
 * fetching (rendering it dimmed while the refetch runs) and write it after each successful load. Every non-GET
 * request drops it (see `productionFetchMutationResetInstall`), so a snapshot never predates a write; a realm or
 * subject change drops it through `scopeSet`.
 */
export const productionPageMemory = productionPageMemoryStoreCreate({ maxEntries: 50 })
