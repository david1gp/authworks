import type { User } from "../../users/public/userSchema.js"

export function impersonationAdminUserLabel(user: User): string {
  return user.profile.displayName ?? user.userName
}
