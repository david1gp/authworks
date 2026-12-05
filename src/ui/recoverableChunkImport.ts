import { chunkLoadErrorIs } from "./chunkLoadErrorIs.js"

type ChunkStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">

/**
 * Runs a dynamic import. When the chunk cannot be fetched (a stale tab after a deploy), reloads the page once so
 * the shell and chunk hashes match again. The flag is per path in sessionStorage, so a chunk that still fails
 * after the reload rejects normally instead of looping. A successful import clears the flag.
 */
export function recoverableChunkImport<T>(options: {
  readonly load: () => Promise<T>
  readonly pathname?: () => string
  readonly reload?: () => void
  readonly storage?: ChunkStorage
}): Promise<T> {
  const storage = options.storage ?? sessionStorageOrUndefined()
  const flagKey = `chunkReloadAttempted:${(options.pathname ?? windowPathname)()}`
  return options.load().then(
    (module) => {
      storage?.removeItem(flagKey)
      return module
    },
    (error: unknown) => {
      if (!chunkLoadErrorIs(error)) throw error
      if (storage?.getItem(flagKey) === "1") throw error
      storage?.setItem(flagKey, "1")
      ;(options.reload ?? windowReload)()
      // The page is navigating away; never settle so no error UI flashes before the reload.
      return new Promise<T>(() => undefined)
    },
  )
}

function windowPathname(): string {
  return window.location.pathname
}

function windowReload(): void {
  window.location.reload()
}

function sessionStorageOrUndefined(): ChunkStorage | undefined {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}
