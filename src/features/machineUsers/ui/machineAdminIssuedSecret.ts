import type { MachineCredentialKind } from "../public/machineCredentialKindSchema.js"

export type MachineAdminIssuedSecret = {
  readonly clientId?: string
  readonly kind: MachineCredentialKind
  readonly machineUserId: string
  readonly machineUserName: string
  readonly name: string
  readonly secret: string
}
