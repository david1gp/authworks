const windowMs = 60 * 1_000
const linesPerWindow = 60

type Window = { count: number; startedAt: number; suppressedCount: number }

const windows = new WeakMap<object, Map<string, Window>>()

/**
 * Bounds how many callback failure lines one server process logs per minute. Only log output is limited:
 * requests are never refused, so users who share an address are unaffected. The first line of a window
 * reports how many the previous one dropped.
 */
export function externalIdentityCallbackFailureLogAllow(
  owner: object,
  options: { readonly bucket: "matched" | "unmatched"; readonly now: number },
): { readonly allowed: boolean; readonly suppressedCount: number } {
  const buckets = windows.get(owner) ?? new Map<string, Window>()
  windows.set(owner, buckets)
  const current = buckets.get(options.bucket)
  if (current === undefined || options.now - current.startedAt >= windowMs) {
    buckets.set(options.bucket, { count: 1, startedAt: options.now, suppressedCount: 0 })
    return { allowed: true, suppressedCount: current?.suppressedCount ?? 0 }
  }
  if (current.count >= linesPerWindow) {
    current.suppressedCount += 1
    return { allowed: false, suppressedCount: 0 }
  }
  current.count += 1
  return { allowed: true, suppressedCount: 0 }
}
