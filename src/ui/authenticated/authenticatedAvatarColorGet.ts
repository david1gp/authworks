const avatarColorClasses = [
  "bg-accent-soft text-accent",
  "bg-danger-soft text-danger",
  "bg-success-soft text-success",
  "bg-warning-soft text-warning",
  "bg-muted text-muted-foreground",
] as const

export function authenticatedAvatarColorGet(seed: string): string {
  let hash = 2166136261
  for (const character of seed) {
    hash ^= character.codePointAt(0) ?? 0
    hash = Math.imul(hash, 16777619)
  }
  return avatarColorClasses[Math.abs(hash) % avatarColorClasses.length] as string
}
