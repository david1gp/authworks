import type { MachineCredential } from "../public/machineCredentialSchema.js"

export type MachineCredentialState = "active" | "expired" | "revoked"

export function machineCredentialStateSelect(credential: MachineCredential, now: number): MachineCredentialState {
  if (credential.revokedAt !== undefined) return "revoked"
  if (credential.expiresAt !== undefined && credential.expiresAt <= now) return "expired"
  return "active"
}
