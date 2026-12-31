import { chunkLoadErrorIs } from "./chunkLoadErrorIs.js"

type ChunkStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">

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
