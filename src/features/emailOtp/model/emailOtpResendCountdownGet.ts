export function emailOtpResendCountdownGet(retryAt: number, now = Date.now()): number {
  if (!Number.isFinite(retryAt) || retryAt <= now) return 0
  return Math.ceil((retryAt - now) / 1000)
}
