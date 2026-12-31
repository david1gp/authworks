import { demoAdminMachineCredentials } from "../../demo/demoAdminMachineCredentials.js"
import { demoAdminMachineUsers } from "../../demo/demoAdminMachineUsers.js"
import type { MachineCredential } from "../public/machineCredentialSchema.js"
import type { MachineUser } from "../public/machineUserSchema.js"

const credentials: MachineCredential[] = []
const machineUsers: MachineUser[] = []

export const machineAdminDemoRecordStore = {
  credentials,
  machineUsers,
  reset: () => {
    credentials.splice(
      0,
      credentials.length,
      ...demoAdminMachineCredentials.map((item) => ({
        ...item,
        ...(item.name === "Deployment pipeline token" ? { expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000 } : {}),
      })),
    )
    machineUsers.splice(0, machineUsers.length, ...demoAdminMachineUsers.map((item) => ({ ...item })))
  },
}

machineAdminDemoRecordStore.reset()
