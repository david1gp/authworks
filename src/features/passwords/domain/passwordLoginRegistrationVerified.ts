import type { UserRow } from "../../users/persistence/userTable.js"

export function passwordLoginRegistrationVerified(user: UserRow): boolean {
  if (user.registrationVerifiedAt === null || user.registrationVerificationMethod === null) return false
  if (user.registrationVerificationMethod === "email") return true
  if (user.registrationVerificationMethod === "whatsapp") return user.phoneNumberVerifiedAt !== null
  return false
}
