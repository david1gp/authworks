/** True when a rejected dynamic import failed to fetch its chunk, the usual symptom of a deploy under a stale tab. */
export function chunkLoadErrorIs(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|ChunkLoadError|Unable to preload CSS/i.test(
    message,
  )
}
