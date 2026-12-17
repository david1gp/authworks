/**
 * Password that satisfies the default policy (minimum 12 characters) and is unique per run. Kept
 * out of logs by never being printed; only the live specs that set it use it.
 */
export function liveE2ePasswordCreate(runId: string, label: string): string {
  return `Live-${runId}-${label}-pass-1!`
}
