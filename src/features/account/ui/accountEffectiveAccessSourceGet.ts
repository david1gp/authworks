import type { AccountEffectiveAccessEntry } from "../public/accountEffectiveAccessEntrySchema.js"

export function accountEffectiveAccessSourceGet(entry: AccountEffectiveAccessEntry): string {
  if (entry.grant === undefined) return entry.source
  return `${entry.source} · ${entry.grant.id}`
}
