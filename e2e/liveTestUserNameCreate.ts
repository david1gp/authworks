import { e2eTestNameCreate } from "./harness/e2eTestNameCreate.js"

/**
 * Unique test-owned user name for one live test attempt. The random part keeps a resumed run from
 * colliding with accounts created before a failure: duplicate registrations are answered without
 * mail by design, so a reused address would stall the verification step.
 */
export function liveTestUserNameCreate(runId: string, label: string): string {
  const attempt = crypto.randomUUID().slice(0, 8)
  return e2eTestNameCreate(runId, `${label}-${attempt}`)
}
