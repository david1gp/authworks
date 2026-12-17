import { mfaTotpCodeCreate } from "../src/features/mfa/domain/mfaTotpCodeCreate.js"

const stepMs = 30_000

/**
 * Generates a TOTP code with the product implementation. The server rejects a time step it already
 * accepted (replay protection) and tolerates one step of drift, so a second code for the same secret
 * uses the next step (`afterStep + 1`) unless the clock is already past it.
 */
export function liveTotpCodeCreate(
  secret: string,
  afterStep?: number,
): { readonly code: string; readonly step: number } {
  const currentStep = Math.floor(Date.now() / stepMs)
  const step = afterStep === undefined ? currentStep : Math.max(currentStep, afterStep + 1)
  const code = mfaTotpCodeCreate(secret, step)
  if (!code.success) throw new Error(code.errorMessage)
  return { code: code.data, step }
}

/** A six-digit code that is wrong for the secret at the current step and its neighbours. */
export function liveTotpWrongCodeCreate(secret: string): string {
  const currentStep = Math.floor(Date.now() / stepMs)
  const valid = new Set<string>()
  for (let offset = -2; offset <= 2; offset += 1) {
    const code = mfaTotpCodeCreate(secret, Math.max(0, currentStep + offset))
    if (code.success) valid.add(code.data)
  }
  for (let candidate = 123_456; ; candidate += 1) {
    const text = String(candidate % 1_000_000).padStart(6, "0")
    if (!valid.has(text)) return text
  }
}
