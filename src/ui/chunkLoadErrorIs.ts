export function chunkLoadErrorIs(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|ChunkLoadError|Unable to preload CSS/i.test(
    message,
  )
}
